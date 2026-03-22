const selectors = require("./selectors");
const delay = require("../helpers/delay");
const autoScroll = require("../helpers/autoScroll");

module.exports = async (page, searchQuery) => {
  // 1. Trigger the search
  await page.type(selectors.searchInput, searchQuery);
  await page.keyboard.press('Enter');
  
  // Wait for the results list to appear
  await page.waitForSelector("a.hfpxzc", { timeout: 10000 }).catch(() => {});
  await delay(2);

  // 2. Scroll the results list to load all items
  await autoScroll(page, selectors.resultsBox);

  // 3. Collect all unique URLs
  const allUrls = await page.evaluate(() => {
    const urls = Array.from(document.querySelectorAll("a.hfpxzc"));
    return urls.map((url) => url.href);
  });

  const browser = page.browser();
  const CONCURRENCY_LIMIT = 5; // Adjust based on your PC speed
  const allData = [];

  // Parallel Worker Function
  const scrapePlace = async (url) => {
    const newPage = await browser.newPage();
    
    // Set a realistic User Agent to avoid being blocked
    await newPage.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");

    try {
      // Navigate and wait for network to be quiet so images/reviews load
      await newPage.goto(url, { 
        timeout: 60000, 
        waitUntil: "networkidle2" 
      });

      // --- TRICK: Trigger Lazy Loading ---
      // We wait for the name, then scroll slightly to force the image/reviews to render
      await newPage.waitForSelector(selectors.placeName, { timeout: 10000 }).catch(() => {});
      await newPage.evaluate(() => window.scrollBy(0, 300));
      await delay(1); 

      const result = await newPage.evaluate((sel, url) => {
        const getTxt = (s) => document.querySelector(s)?.textContent.trim() || "";
        
        // 1. Extract Rating (e.g., "4.5")
        const ratingEl = document.querySelector('span[role="img"][aria-label*="stars"]') || 
                         document.querySelector('span[aria-label*="stars"]');
        let rating = "";
        if (ratingEl) {
          const rMatch = (ratingEl.ariaLabel || ratingEl.textContent).match(/[\d,.]+/);
          rating = rMatch ? rMatch[0] : "";
        }

        // 2. Extract Number of Reviews (e.g., "1,250")
        const reviewEl = document.querySelector('button[aria-label*="reviews"]') || 
                         document.querySelector('span[aria-label*="reviews"]');
        let reviewsCount = "";
        if (reviewEl) {
          const revMatch = (reviewEl.ariaLabel || reviewEl.textContent).replace(/,/g, '').match(/\d+/g);
          reviewsCount = revMatch ? revMatch[revMatch.length - 1] : "";
        }

        // 3. Extract Main Image
        // Targeted selector for the high-res hero image
        const imgEl = document.querySelector('button[jsaction*="pane.heroHeaderImage"] img') || 
                      document.querySelector('img[decoding="async"][src^="https://lh5.googleusercontent.com"]') ||
                      document.querySelector('img[src*="googleusercontent"]');
        
        let mainImage = imgEl ? imgEl.src : "";
        // Convert thumbnail to high resolution if possible
        if (mainImage.includes('=w')) {
            mainImage = mainImage.split('=s')[0].split('=w')[0] + '=w1000-h1000';
        }

        // 4. Website Logic (Filtered)
        const webEl = document.querySelector('a[aria-label*="website"]') || document.querySelector(sel.website);
        let website = webEl ? webEl.href : "";
        const blocked = ["business.google.com", "facebook.com", "fb.com", "whatsapp", "instagram"];
        if (blocked.some(b => website.includes(b))) website = "";

        // 5. Phone Logic
        let phone = "";
        const buttons = Array.from(document.querySelectorAll("button.CsEnBe"));
        const phoneBtn = buttons.find(b => b.dataset.itemId?.includes("phone"));
        if (phoneBtn) {
          phone = phoneBtn.textContent.trim().replace(/^[^a-zA-Z0-9]+/, "");
        }

        return {
          "Map Url": url,
          "Place Name": getTxt(sel.placeName),
          "Category": getTxt(".DkEaL"),
          "rating": rating,
          "Number Of Reviews": reviewsCount,
          "Website": website,
          "Phone Number": phone,
          "Address": getTxt(sel.fullAddress).replace(/^[^a-zA-Z0-9]+/, ""),
          "Main Image": mainImage
        };
      }, selectors, url);

      return result;

    } catch (err) {
      console.error(`Skipping ${url} due to error:`, err.message);
      return null;
    } finally {
      await newPage.close();
    }
  };

  // 4. Chunk Processing (Parallel)
  for (let i = 0; i < allUrls.length; i += CONCURRENCY_LIMIT) {
    const chunk = allUrls.slice(i, i + CONCURRENCY_LIMIT);
    const results = await Promise.all(chunk.map(url => scrapePlace(url)));
    
    // Filter out nulls from failed pages and add to main array
    allData.push(...results.filter(r => r !== null));
  }

  return allData;
};