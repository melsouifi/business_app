const puppeteer = require("puppeteer-core");
const delay = require("../helpers/delay");
const sanitizeEmail = require("../helpers/sanitaizeEmails");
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

  return null;
}

const chromePath = getChromePath();

// -------- Email Validation Function -------- //
function isValidEmail(email) {
  // Convert to lowercase for checking
  const lowerEmail = email.toLowerCase();
  
  // List of file extensions to exclude
  const invalidExtensions = [
    '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.svg', '.webp', '.ico',
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    '.zip', '.rar', '.tar', '.gz', '.7z',
    '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm',
    '.mp3', '.wav', '.ogg', '.flac',
    '.css', '.js', '.json', '.xml', '.html', '.htm',
    '.woff', '.woff2', '.ttf', '.eot', '.otf'
  ];
  
  // Check if email ends with any invalid extension
  if (invalidExtensions.some(ext => lowerEmail.endsWith(ext))) {
    return false;
  }
  
  // Check for common placeholder/example emails
  const placeholderPatterns = [
    'example.com',
    'test.com',
    'domain.com',
    'email.com',
    'yourcompany.com',
    'yourdomain.com',
    'sample.com',
    'placeholder.com'
  ];
  
  if (placeholderPatterns.some(pattern => lowerEmail.includes(pattern))) {
    return false;
  }
  
  // Check for suspicious patterns
  const suspiciousPatterns = [
    /@\d+x\d+\./,  // Matches image dimensions like @300x200.
    /@.*\.(png|jpg|jpeg|gif|svg|webp|ico|css|js)/i,
    /no-?reply@/i,
    /noreply@/i,
    /donotreply@/i
  ];
  
  if (suspiciousPatterns.some(pattern => pattern.test(lowerEmail))) {
    return false;
  }
  
  // Basic email format validation
  const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
  if (!emailRegex.test(email)) {
    return false;
  }
  
  // Check for valid TLD (at least 2 characters)
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  
  const domainParts = parts[1].split('.');
  const tld = domainParts[domainParts.length - 1];
  if (tld.length < 2) return false;
  
  return true;
}

// -------- Browser Launcher -------- //
async function launchBrowser({ headless }) {
  const args = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--disable-gpu",
    "--disable-web-security",
    "--disable-features=IsolateOrigins,site-per-process"
  ];

  if (chromePath) {
    console.log("Using system Chrome:", chromePath);
    return await puppeteer.launch({
      executablePath: chromePath,
      headless,
      args,
    });
  }

  console.log("⚠ No Chrome detected — using bundled Chromium.");
  return await puppeteer.launch({ headless, args });
}

// -------- Main Function -------- //
module.exports = getAllEmailsAndSocialLinks = async (data) => {
  // PRE-FILTER: Remove items without websites BEFORE launching browsers
  const validData = data.filter(item => {
    const website = item["Website"]?.trim();
    return website && website.length > 0;
  });

  const invalidData = data.filter(item => {
    const website = item["Website"]?.trim();
    return !website || website.length === 0;
  });

  // Initialize empty fields for invalid data
  invalidData.forEach(item => {
    item["email 1"] = "";
    item["email 2"] = "";
    item["email 3"] = "";
    item["Facebook"] = "";
    item["Instagram"] = "";
    item["YouTube"] = "";
    item["LinkedIn"] = "";
  });

  console.log(`📊 Total records: ${data.length}`);
  console.log(`✅ Valid websites: ${validData.length}`);
  console.log(`⚠️  Skipped (no website): ${invalidData.length}`);

  // If no valid data, return early
  if (validData.length === 0) {
    console.log("No valid websites to scrape.");
    return data;
  }

  const maxBrowsers = 4;
  const total = validData.length;
  const chunkSize = Math.ceil(total / maxBrowsers);

  // Split valid data into chunks
  const chunks = [];
  for (let i = 0; i < total; i += chunkSize) {
    chunks.push(validData.slice(i, i + chunkSize));
  }

  const activeChunks = chunks.slice(0, maxBrowsers);
  console.log(`🚀 Launching ${activeChunks.length} parallel browsers for ${validData.length} websites...`);

  const results = await Promise.all(
    activeChunks.map((chunk, idx) => scrapeChunk(chunk, idx + 1))
  );

  const scrapedData = results.flat();
  
  // Merge scraped data with skipped data
  const finalData = [...scrapedData, ...invalidData];
  
  console.log("✅ All scraping tasks finished.");
  return finalData;
};

// -------- Scrape Chunk Function -------- //
const scrapeChunk = async (chunk, browserIndex) => {
  const browser = await launchBrowser({ headless: 'new' });
  const page = await browser.newPage();
  
  // Optimize page settings
  await page.setDefaultNavigationTimeout(10000);
  await page.setDefaultTimeout(10000);
  
  // Block unnecessary resources for faster loading
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const resourceType = req.resourceType();
    if (['image', 'stylesheet', 'font', 'media'].includes(resourceType)) {
      req.abort();
    } else {
      req.continue();
    }
  });

  console.log(`🟢 Browser ${browserIndex} started with ${chunk.length} records.`);

  for (let i = 0; i < chunk.length; i++) {
    const item = chunk[i];
    const website = item["Website"].trim();

    // Initialize fields
    item["email 1"] = "";
    item["email 2"] = "";
    item["email 3"] = "";
    item["Facebook"] = "";
    item["Instagram"] = "";
    item["YouTube"] = "";
    item["LinkedIn"] = "";

    // Normalize URL
    let url = website;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }

    console.log(`Browser ${browserIndex}: ${i + 1}/${chunk.length} → ${website}`);

    try {
      // Run email and social scraping in parallel
      const [emails, socialLinks] = await Promise.all([
        getEmails(url, page),
        getSocialLinks(url, page)
      ]);

      // Add emails (up to 3)
      emails.slice(0, 3).forEach((email, index) => {
        item[`email ${index + 1}`] = sanitizeEmail(email.toLowerCase());
      });

      // Add social links
      Object.assign(item, socialLinks);

    } catch (err) {
      console.error(`❌ Browser ${browserIndex} → Error on ${website}:`, err.message);
    }
  }

  await browser.close();
  console.log(`🔴 Browser ${browserIndex} closed.`);
  return chunk;
};

// -------- Email Extraction -------- //
const getEmails = async (url, page) => {
  try {
    await page.goto(url, { 
      timeout: 10000, 
      waitUntil: "domcontentloaded" 
    });

    // Extract emails directly from page content
    const emails = await page.evaluate(() => {
      const tags = [
        "span", "a", "h1", "h2", "h3", "h4", "h5", "h6",
        "li", "td", "th", "strong", "em", "b", "i", "u", "p", "div"
      ];
      
      const regex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
      const foundEmails = new Set();

      tags.forEach(tag => {
        const elements = document.querySelectorAll(tag);
        elements.forEach(el => {
          const matches = el.textContent.match(regex);
          if (matches) {
            matches.forEach(email => foundEmails.add(email));
          }
        });
      });

      return Array.from(foundEmails);
    });

    // Filter emails using the validation function
    const validEmails = emails.filter(email => isValidEmail(email));
    
    console.log(`   Found ${emails.length} emails, ${validEmails.length} valid after filtering`);
    
    return validEmails.slice(0, 3);
  } catch (e) {
    console.error("Email extraction error:", e.message);
    return [];
  }
};

// -------- Social Links Extraction -------- //
const getSocialLinks = async (url, page) => {
  try {
    // Extract social links from already loaded page
    const socialLinks = await page.evaluate(() => {
      const anchors = document.querySelectorAll("a");
      const links = Array.from(anchors).map(a => a.href);

      const socialPatterns = {
        Facebook: /facebook\.com/i,
        Instagram: /instagram\.com/i,
        YouTube: /youtube\.com|youtu\.be/i,
        LinkedIn: /linkedin\.com/i,
      };

      const result = {};
      for (const [key, pattern] of Object.entries(socialPatterns)) {
        const match = links.find(href => pattern.test(href));
        if (match) result[key] = match;
      }

      return result;
    });

    return socialLinks;
  } catch (e) {
    console.error("Social link extraction error:", e.message);
    return {};
  }
};