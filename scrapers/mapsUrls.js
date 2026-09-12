const selectors = require("./selectors");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stopError() {
  return new Error("Scraping stopped by user.");
}

async function sleepInterruptibly(ms, shouldStop) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (shouldStop?.()) throw stopError();
    await sleep(Math.min(250, deadline - Date.now()));
  }
}

const mapsUrl = async (page, searchQuery, options = {}) => {
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const timeout = Number.isFinite(Number(options.timeoutMs)) ? Number(options.timeoutMs) : 20000;
  const query = String(searchQuery || "").trim();

  if (!query) throw new Error("Search query is required.");
  if (shouldStop()) throw stopError();

  await page.waitForSelector(selectors.searchInput, { timeout: 10000 });
  const previousUrl = page.url();

  await page.click(selectors.searchInput, { clickCount: 3 }).catch(() => {});
  await page.keyboard.down("Control").catch(() => {});
  await page.keyboard.press("A").catch(() => {});
  await page.keyboard.up("Control").catch(() => {});
  await page.keyboard.press("Backspace").catch(() => {});
  await page.type(selectors.searchInput, query, { delay: 8 });
  await page.keyboard.press("Enter");

  await Promise.race([
    page
      .waitForFunction(
        (lastUrl) =>
          location.href !== lastUrl &&
          (Boolean(
            document.querySelector(
              'a.hfpxzc[href], a[href*="/maps/place/"], a[href*="google.com/maps/place/"]'
            )
          ) ||
            Boolean(document.querySelector('div[role="feed"]')) ||
            /\/maps\/(?:search|place)\//i.test(location.href)),
        { timeout },
        previousUrl
      )
      .catch(() => null),
    sleepInterruptibly(timeout, shouldStop),
  ]);

  if (shouldStop()) throw stopError();
  await sleepInterruptibly(500, shouldStop);

  const currentUrl = page.url();
  if (currentUrl === previousUrl) {
    throw new Error(`Google Maps did not navigate to results for "${query}".`);
  }

  if (!/\/maps\/(?:search|place)\//i.test(currentUrl)) {
    throw new Error(`Google Maps did not load a search or place page for "${query}".`);
  }

  return currentUrl;
};

module.exports = mapsUrl;
