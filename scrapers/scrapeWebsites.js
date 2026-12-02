const puppeteer = require("puppeteer-core");
const delay = require("../helpers/delay");
const { withQuietChromiumArgs } = require("../helpers/chromiumFlags");
const fs = require('fs');
const path = require('path');


function getChromePath() {
  const platform = process.platform;

  if (platform === "win32") {
    const windowsPaths = [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      path.join(
        process.env.LOCALAPPDATA || "",
        "Google\\Chrome\\Application\\chrome.exe"
      ),
    ];
    return windowsPaths.find((p) => fs.existsSync(p)) || null;
  }

  if (platform === "darwin") {
    const macPaths = [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta",
      "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    ];
    return macPaths.find((p) => fs.existsSync(p)) || null;
  }

  return null; // Linux user — fallback to bundled Chromium
}

const chromePath = getChromePath();

function normalizeWebsiteUrl(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

// -------- Browser Launcher (Unified) -------- //

async function launchBrowser({ headless }) {
  if (chromePath) {
    console.log("Using system Chrome:", chromePath);
    return await puppeteer.launch({
      executablePath: chromePath,
      headless,
      args: withQuietChromiumArgs(["--no-sandbox", "--disable-setuid-sandbox"]),
    });
  }

  console.log("⚠ No Chrome detected — using bundled Chromium.");

  return await puppeteer.launch({
    headless,
    args: withQuietChromiumArgs(["--no-sandbox", "--disable-setuid-sandbox"]),
  });
}


// Concurrency limit
const MAX_CONCURRENT_BROWSERS = 5;

async function takeEmailAllowance(options, count) {
  const requested = Math.max(0, Math.floor(Number(count || 0)));
  if (!requested) return 0;
  if (!options?.emailLimiter || typeof options.emailLimiter.take !== "function") return requested;
  const reservation = await options.emailLimiter.take(requested, { allowPartial: true });
  return Math.max(0, Math.floor(Number(reservation?.amount || 0)));
}

module.exports = getAllEmailsAndSocialLinks = async (rows, options = {}) => {
  
  const data = rows.map(r => ({ ...r })); // clone rows

  console.log('from scrape websites',data)
  let index = 0;

  // Pool of concurrent browser tasks
  const runNext = async () => {
    if (index >= rows.length) return;

    const currentIndex = index++;
    const website = rows[currentIndex]['Website']?.trim();
    if (!website) return runNext();

    const browser = await launchBrowser({headless:'new'})
    const page = await browser.newPage();

    try {
      const emails = await getEmails(website, page);
      const socialLinks = await getSocialLinks(website, page);
      data[currentIndex].Website = normalizeWebsiteUrl(website);

      // Ensure unique emails across email 1, email 2, email 3
      const uniqueEmails = [...new Set(emails)];
      const allowedEmailCount = await takeEmailAllowance(options, Math.min(3, uniqueEmails.length));

      delete data[currentIndex].email1;
      delete data[currentIndex].email2;
      delete data[currentIndex].email3;
      data[currentIndex]["email 1"] = uniqueEmails[0] && allowedEmailCount >= 1 ? uniqueEmails[0] : "";
      data[currentIndex]["email 2"] = uniqueEmails[1] && allowedEmailCount >= 2 ? uniqueEmails[1] : "";
      data[currentIndex]["email 3"] = uniqueEmails[2] && allowedEmailCount >= 3 ? uniqueEmails[2] : "";

      // Flatten socials
      data[currentIndex].Facebook = socialLinks.Facebook?.[0] || "";
      data[currentIndex].Instagram = socialLinks.Instagram?.[0] || "";
      data[currentIndex].YouTube = socialLinks.YouTube?.[0] || "";
      data[currentIndex].Twitter = socialLinks.Twitter?.[0] || "";
      data[currentIndex].LinkedIn = socialLinks.LinkedIn?.[0] || "";

      console.log(`✅ Finished: ${website}`);
    } catch (e) {
      if (e?.code === "TRIAL_LIMIT_REACHED") throw e;
      console.error(`❌ Error scraping ${website}:`, e.message);
    } finally {
      await browser.close();
      await runNext(); // start next task in the pool
    }
  };

  // Start initial batch
  const tasks = [];
  for (let i = 0; i < Math.min(MAX_CONCURRENT_BROWSERS, rows.length); i++) {
    tasks.push(runNext());
  }

  await Promise.all(tasks); // wait for all to finish
  // console.log('from scrape websites', data)
  // console.log("Final Data:", data[0].results);
  return data;
};

// --- Helper functions ---
const getEmails = async (url, page) => {
  try {
    await page.goto(normalizeWebsiteUrl(url), { timeout: 20000, waitUntil: "domcontentloaded" });
    await delay(1);

    const textContent = await page.evaluate(() => document.body.innerText);
    const htmlContent = await page.content();
    const hrefs = await page.$$eval("a", anchors => anchors.map(a => a.href || a.getAttribute("href") || ""));
    const combinedContent = textContent + "\n" + htmlContent + "\n" + hrefs.join("\n");

    // 1. Broad regex to find potential matches
    const regex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    let foundEmails = combinedContent.match(regex) || [];

    // 2. Define exclusions
    const invalidExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.css', '.js', '.json', '.xml', '.jif'];
    const junkKeywords = ['sentry', 'example', 'noreply', 'no-reply', 'donotreply'];

    // 3. Filter the results
    let emails = foundEmails
      .map(e => e.toLowerCase().trim())
      .filter(email => {
        // Check if it ends with an image extension
        const isImage = invalidExtensions.some(ext => email.endsWith(ext));
        // Check if it contains junk keywords
        const isJunk = junkKeywords.some(word => email.includes(word));
        
        return !isImage && !isJunk;
      });
    
    // Remove duplicates and return up to 3
    emails = [...new Set(emails)];

    return emails.slice(0, 3);
  } catch (e) {
    console.error("getEmails error:", e.message);
    return [];
  }
};
const getSocialLinks = async (url, page) => {
  try {
    const links = await page.$$eval("a", anchors => anchors.map(a => a.href || ""));

    const socialMediaDomains = {
      Facebook: /facebook\.com/i,
      Instagram: /instagram\.com/i,
      YouTube: /youtube\.com/i,
      Twitter: /twitter\.com|x\.com/i,
      LinkedIn: /linkedin\.com/i,
    };

    const socialLinks = {};
    const badSocialPath = /(share|sharer|intent|dialog|plugins|privacy|policy|terms|login|signup)/i;
    for (const [key, regex] of Object.entries(socialMediaDomains)) {
      const matchedLinks = links.filter(link => {
        if (!regex.test(link)) return false;
        try {
          return !badSocialPath.test(new URL(link).pathname);
        } catch (_) {
          return false;
        }
      });
      if (matchedLinks.length) socialLinks[key] = [...new Set(matchedLinks)];
    }

    return socialLinks;
  } catch (e) {
    console.error("getSocialLinks error:", e.message);
    return {};
  }
};
