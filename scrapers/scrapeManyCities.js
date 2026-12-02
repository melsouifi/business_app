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

const scrapeManyCities = async (page, data, options = {}) => {
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const timeout = readLimit(options.timeoutMs, 30000, 5000, 90000);

  if (!data) return null;
  data.allUrls = [];

  try {
    throwIfStopped(shouldStop);

    if (!data.mapUrl) {
      data.error = data.error || "No Google Maps search URL was generated.";
      return data;
    }

    await page.goto(data.mapUrl, { waitUntil: "domcontentloaded", timeout });
    await sleepInterruptibly(800, shouldStop);
    const collected = await collectMapResultUrls(page, {
      timeoutMs: options.resultsTimeoutMs || timeout,
      maxScrolls: options.maxScrolls || 160,
      stableLimit: options.stableLimit || 8,
      scrollDelayMinMs: options.scrollDelayMinMs,
      scrollDelayMaxMs: options.scrollDelayMaxMs,
      initialWaitMs: options.initialWaitMs,
      finalWaitMs: options.finalWaitMs,
      shouldStop,
      onScroll: options.onScroll,
    });

    data.allUrls = collected.urls;
    data.scrollStats = collected.scrollStats;
    return data;
  } catch (err) {
    if (isStopError(err) && shouldStop()) throw stopError();
    data.error = err.message;
    console.log("scrapeManyCities error:", err.message);
    return data;
  }
};

module.exports = scrapeManyCities;
