const puppeteer = require("puppeteer-core");
const delay = require("../helpers/delay");
const selectors = require("./selectors");
const path = require("path");
const fs = require("fs");
const scrapeEmails = require('./scrapeEmails');

// Helper to safely get text or attributes without crashing the loop
const safeExtract = async (page, selector, attr = "textContent") => {
    try {
        return await page.$eval(selector, (el, property) => {
            const val = property === "textContent" ? el.textContent : el[property];
            return val ? val.trim() : "";
        }, attr);
    } catch {
        return "";
    }
};

const getChromePath = () => {
    const platform = process.platform;
    const winPaths = [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    ];
    const macPaths = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta",
        "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    ];

    const paths = platform === "win32" ? winPaths : platform === "darwin" ? macPaths : [];
    return paths.find((p) => fs.existsSync(p)) || null;
};

const chromePath = getChromePath();

async function launchBrowser({ headless }) {
    const options = {
        executablePath: chromePath || undefined,
        headless,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage", // Prevents crashes in memory-constrained environments
            "--disable-notifications",
            "--window-size=1280,720"
        ],
    };
    return await puppeteer.launch(options);
}

const scrapeManyCitiesData = async (page, data, emails) => {
    if (!data.allUrls || data.allUrls.length === 0) return [];

    const maxBrowsers = 9; // Recommended: 4-6 to avoid CPU pegging
    const total = data.allUrls.length;
    const chunkSize = Math.ceil(total / maxBrowsers);
    const chunks = [];

    
    for (let i = 0; i < total; i += chunkSize) {
        chunks.push(data.allUrls.slice(i, i + chunkSize));
    }

    // FIXED: Removed .slice(0, maxBrowsers) so all URLs are processed
    const results = await Promise.all(
        chunks.map((chunk, idx) => scrapeChunk(chunk, idx + 1))
    );

    data.results = results.flat();
    console.log('from scrape many cities data',data)
    if(emails) data.results = await scrapeEmails(data.results)
   
   // return data.results;
};

const scrapeChunk = async (urls, browserIndex) => {
    const browser = await launchBrowser({ headless: 'new'});
    const page = await browser.newPage();

    // OPTIMIZATION: Block fonts and stylesheets to speed up loading
    await page.setRequestInterception(true);
    page.on('request', (req) => {
        if (['font', 'stylesheet'].includes(req.resourceType())) {
            req.abort();
        } else {
            req.continue();
        }
    });

    const chunkResults = [];

    for (const url of urls) {
        try {
            // networkidle2 is more reliable for Google Maps JS rendering
            await page.goto(url, { waitUntil: "networkidle2", timeout: 25000 });

            // Give the page a moment to settle
            await delay(2.5);

            const placeName = await safeExtract(page, selectors.placeName);
            const mainImage = await safeExtract(page, selectors.mainImage, "src");
            const category = await safeExtract(page, ".DkEaL");
            const ratingFull = await safeExtract(page, selectors.ratingsNumber);
            const rating = ratingFull.slice(0, 3);
            const fullAddress = (await safeExtract(page, selectors.fullAddress)).replace(/^[^a-zA-Z0-9]+/, "");

            const website = await page.$eval(selectors.website, (el) => {
                const forbidden = ["business.google.com", "facebook.com", "fb.com", "whatsapp", "instagram"];
                const isForbidden = forbidden.some(site => el.href.includes(site));
                return isForbidden ? "" : el.href;
            }).catch(() => "");

            const phoneNumber = await page.evaluate(() => {
                const sections = document.querySelectorAll("button.CsEnBe");
                for (const section of sections) {
                    if (section.dataset.itemId?.includes("phone")) {
                        return section.textContent.trim().replace(/^[^a-zA-Z0-9+]+/, "");
                    }
                }
                return "";
            });

            chunkResults.push({
                ["Map Url"]: url,
                ["Place Name"]: placeName,
                ["Category"]: category,
                ["Rating"]: rating,
                ["Website"]: website,
                ["Phone Number"]: phoneNumber,
                ["Address"]: fullAddress,
                ["Main Image"]: mainImage,
            });

            console.log(`Browser ${browserIndex} -> Scraped: ${placeName}`);

        } catch (err) {
            console.error(`Browser ${browserIndex} → Error loading ${url}:`, err.message);
        }
    }

    await browser.close();
    return chunkResults;
};

module.exports = scrapeManyCitiesData;