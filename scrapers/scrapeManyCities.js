const selectors = require("./selectors");
const autoScroll = require("../helpers/autoScroll");
const { readMapResultUrls } = require("./mapsDom");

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
    await sleepInterruptibly(500, shouldStop);
    await autoScroll(page, selectors.resultsBox, {
      maxScrolls: options.maxScrolls || 45,
      stableLimit: options.stableLimit || 3,
      delayMinMs: options.scrollDelayMinMs,
      delayMaxMs: options.scrollDelayMaxMs,
      shouldStop,
    });
    await sleepInterruptibly(200, shouldStop);

    data.allUrls = await readMapResultUrls(page, selectors);
    return data;
  } catch (err) {
    if (isStopError(err) && shouldStop()) throw stopError();
    data.error = err.message;
    console.log("scrapeManyCities error:", err.message);
    return data;
  }
};

module.exports = scrapeManyCities;
