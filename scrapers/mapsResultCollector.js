const selectors = require("./selectors");
const autoScroll = require("../helpers/autoScroll");
const { readMapResultUrls } = require("./mapsDom");
const { uniqueMapUrls } = require("../helpers/placeDedupe");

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

async function sleepInterruptibly(ms, shouldStop) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    throwIfStopped(shouldStop);
    await sleep(Math.min(250, deadline - Date.now()));
  }
}

async function waitForMapResults(page, timeoutMs, shouldStop) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    throwIfStopped(shouldStop);

    const ready = await page
      .evaluate((sel) => {
        return Boolean(
          document.querySelector(sel.resultsBox) ||
            document.querySelector(sel.placeName) ||
            document.querySelector('a.hfpxzc[href], a[href*="/maps/place/"], a[href*="google.com/maps/place/"]') ||
            /\/maps\/(?:search|place)\//i.test(location.href)
        );
      }, selectors)
      .catch(() => false);

    if (ready) return true;
    await sleepInterruptibly(500, shouldStop);
  }

  return false;
}

async function collectMapResultUrls(page, options = {}) {
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const timeoutMs = readLimit(options.timeoutMs, 30000, 5000, 90000);
  const maxScrolls = readLimit(options.maxScrolls, 160, 1, 1000);
  const stableLimit = readLimit(options.stableLimit, 8, 1, 30);
  const delayMinMs = readLimit(options.scrollDelayMinMs, 900, 100, 10000);
  const delayMaxMs = readLimit(options.scrollDelayMaxMs, 1600, delayMinMs, 15000);
  const initialWaitMs = readLimit(options.initialWaitMs, 1200, 0, 10000);
  const finalWaitMs = readLimit(options.finalWaitMs, 1200, 0, 10000);
  const seenUrlKeys = new Set();
  const urls = [];

  const ingestVisibleUrls = async () => {
    throwIfStopped(shouldStop);
    const visibleUrls = await readMapResultUrls(page, selectors).catch(() => []);
    const urlResult = uniqueMapUrls(visibleUrls, seenUrlKeys);

    if (urlResult.unique.length) {
      urls.push(...urlResult.unique);
    }

    return {
      added: urlResult.unique.length,
      visibleCount: visibleUrls.length,
      urlCount: urls.length,
    };
  };

  await waitForMapResults(page, timeoutMs, shouldStop);
  if (initialWaitMs) await sleepInterruptibly(initialWaitMs, shouldStop);

  await ingestVisibleUrls();

  const scrollStats = await autoScroll(page, selectors.resultsBox, {
    maxScrolls,
    stableLimit,
    delayMinMs,
    delayMaxMs,
    shouldStop,
    onScroll: async (metrics) => {
      const urlStats = await ingestVisibleUrls();
      await options.onScroll?.({ ...metrics, ...urlStats, maxScrolls });
    },
  });

  if (finalWaitMs) await sleepInterruptibly(finalWaitMs, shouldStop);
  const finalUrlStats = await ingestVisibleUrls();

  return {
    urls,
    scrollStats: {
      ...scrollStats,
      ...finalUrlStats,
      maxScrolls,
    },
  };
}

module.exports = {
  collectMapResultUrls,
  waitForMapResults,
};
