const selectors = require("./selectors");
const { dedupePlaceRows, hasUsefulPlaceData, uniqueMapUrls } = require("../helpers/placeDedupe");
const { configureLeanPage, scrapePlaceDetails } = require("./placeDetails");
const { collectMapResultUrls } = require("./mapsResultCollector");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readLimit(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function stopError() {
  return new Error("Scraping stopped by user.");
}

function throwIfStopped(shouldStop) {
  if (shouldStop?.()) throw stopError();
}

function isStopError(err) {
  return /stop|target closed|browser has disconnected|session closed/i.test(String(err?.message || err));
}

async function sleepInterruptibly(ms, shouldStop) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    throwIfStopped(shouldStop);
    await sleep(Math.min(250, deadline - Date.now()));
  }
}

async function scrapeDetails(browser, urls, options = {}) {
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const concurrency = readLimit(options.concurrency, 5, 1, 8);
  const timeout = readLimit(options.detailTimeoutMs || options.timeoutMs, 20000, 5000, 60000);
  const selectorTimeout = readLimit(options.selectorTimeoutMs, 5000, 1000, 20000);
  const settleMs = readLimit(options.settleMs, 250, 0, 5000);
  const rows = new Array(urls.length);
  let nextIndex = 0;

  const workerCount = Math.min(concurrency, urls.length);
  await Promise.all(
    Array.from({ length: workerCount }, async (_, workerIndex) => {
      const detailPage = await browser.newPage();
      await configureLeanPage(detailPage, {
        blockImages: options.blockImages !== false,
        blockStylesheets: Boolean(options.blockStylesheets),
      });

      try {
        while (nextIndex < urls.length) {
          throwIfStopped(shouldStop);
          const index = nextIndex++;
          const url = urls[index];
          let error = null;

          try {
            const row = await scrapePlaceDetails(detailPage, url, {
              timeout,
              selectorTimeout,
              settleMs,
            });
            if (!hasUsefulPlaceData(row)) {
              throw new Error("No usable business details found.");
            }
            rows[index] = row;
            options.onRow?.(row, {
              index: index + 1,
              total: urls.length,
              url,
            });
          } catch (err) {
            error = err;
            if (isStopError(err) && shouldStop()) throw stopError();
            console.error(`Browser ${workerIndex + 1} -> Error loading ${url}:`, err.message);
          } finally {
            options.onItem?.({
              index: index + 1,
              total: urls.length,
              url,
              row: rows[index] || null,
              error: error?.message || "",
            });
          }
        }
      } finally {
        await detailPage.close().catch(() => {});
      }
    })
  );

  return rows.filter(Boolean);
}

module.exports = async (page, searchQuery, options = {}) => {
  const query = String(searchQuery || "").trim();
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const searchTimeout = readLimit(options.searchTimeoutMs, 18000, 5000, 60000);

  if (!query) return [];
  throwIfStopped(shouldStop);

  await page.waitForSelector(selectors.searchInput, { timeout: 10000 });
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
        (placeNameSelector) =>
          Boolean(
            document.querySelector(
              'a.hfpxzc[href], a[href*="/maps/place/"], a[href*="google.com/maps/place/"]'
            )
          ) ||
          Boolean(document.querySelector(placeNameSelector)) ||
          /\/maps\/(?:search|place)\//i.test(location.href),
        { timeout: searchTimeout },
        selectors.placeName
      )
      .catch(() => null),
    sleepInterruptibly(searchTimeout, shouldStop),
  ]);

  await sleepInterruptibly(500, shouldStop);
  const collected = await collectMapResultUrls(page, {
    timeoutMs: options.resultsTimeoutMs || searchTimeout,
    maxScrolls: options.maxScrolls || 160,
    stableLimit: options.stableLimit || 8,
    scrollDelayMinMs: options.scrollDelayMinMs,
    scrollDelayMaxMs: options.scrollDelayMaxMs,
    initialWaitMs: options.initialWaitMs,
    finalWaitMs: options.finalWaitMs,
    shouldStop,
    onScroll: options.onScroll,
  });

  throwIfStopped(shouldStop);

  const urlResult = uniqueMapUrls(collected.urls);
  const urls = urlResult.unique;
  options.onUrls?.({ urls, duplicates: urlResult.duplicates });

  if (!urls.length) return [];

  const rows = await scrapeDetails(page.browser(), urls, options);
  return dedupePlaceRows(rows).unique;
};
