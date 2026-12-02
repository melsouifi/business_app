const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");
const scrapeEmails = require("./scrapeEmails");
const { withQuietChromiumArgs } = require("../helpers/chromiumFlags");
const { configureLeanPage, scrapePlaceDetails } = require("./placeDetails");
const { dedupePlaceRows, hasUsefulPlaceData, uniqueMapUrls } = require("../helpers/placeDedupe");

function getChromePath() {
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
  return paths.find((item) => fs.existsSync(item)) || null;
}

const chromePath = getChromePath();

async function launchBrowser({ headless }) {
  const options = {
    executablePath: chromePath || undefined,
    headless,
    args: withQuietChromiumArgs([
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-notifications",
      "--window-size=1280,720",
    ]),
  };
  return puppeteer.launch(options);
}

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

async function createWorkerPage(parentPage, headless) {
  try {
    const parentBrowser = parentPage?.browser?.();
    if (parentBrowser && parentBrowser.isConnected?.() !== false) {
      return { browser: parentBrowser, page: await parentBrowser.newPage(), ownsBrowser: false };
    }
  } catch (_) {}

  const browser = await launchBrowser({ headless });
  return { browser, page: await browser.newPage(), ownsBrowser: true };
}

function notifyDuplicate(options, row) {
  try {
    options.onDuplicate?.(row);
  } catch (_) {}
}

async function releaseReservation(options, reservation) {
  if (!reservation || typeof options.releaseItem !== "function") return;
  await options.releaseItem(reservation).catch(() => {});
}

const scrapeManyCitiesData = async (page, data, emails, options = {}) => {
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;
  const rawUrls = Array.isArray(data?.allUrls) ? data.allUrls : [];

  if (!data) return [];
  if (!rawUrls.length) {
    data.results = [];
    return [];
  }

  let urls = rawUrls.map((url) => String(url || "").trim()).filter(Boolean);
  if (options.dedupeUrls !== false) {
    const urlResult = uniqueMapUrls(urls, options.seenUrlKeys || new Set());
    urls = urlResult.unique;
    data.allUrls = urls;
    urlResult.duplicates.forEach((url) => notifyDuplicate(options, { "Map Url": url }));
  } else {
    data.allUrls = urls;
  }

  if (!urls.length) {
    data.results = [];
    return [];
  }

  data.results = [];

  const concurrency = Math.min(readLimit(options.concurrency, 5, 1, 8), urls.length);
  const timeout = readLimit(options.detailTimeoutMs || options.timeoutMs, 20000, 5000, 60000);
  const selectorTimeout = readLimit(options.selectorTimeoutMs, 5000, 1000, 20000);
  const settleMs = readLimit(options.settleMs, 250, 0, 5000);
  const headless = options.headless === undefined ? "new" : options.headless;
  const results = new Array(urls.length);
  let nextIndex = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async (_, workerIndex) => {
      let browser = null;
      let detailPage = null;
      let ownsBrowser = false;

      try {
        const worker = await createWorkerPage(page, headless);
        browser = worker.browser;
        detailPage = worker.page;
        ownsBrowser = worker.ownsBrowser;
        await configureLeanPage(detailPage, {
          blockImages: options.blockImages !== false,
          blockStylesheets: Boolean(options.blockStylesheets),
        });

        while (nextIndex < urls.length) {
          throwIfStopped(shouldStop);
          const index = nextIndex++;
          const url = urls[index];
          let error = null;
          let reservation = null;

          try {
            options.onProgress?.({ index: index + 1, total: urls.length, url });
            if (typeof options.reserveItem === "function") {
              reservation = await options.reserveItem({ index: index + 1, total: urls.length, url });
              if (reservation === false) throw stopError();
            }
            const row = await scrapePlaceDetails(detailPage, url, {
              timeout,
              selectorTimeout,
              settleMs,
            });
            if (!hasUsefulPlaceData(row)) {
              throw new Error("No usable business details found.");
            }

            if (options.seenResultKeys) {
              const deduped = dedupePlaceRows([row], options.seenResultKeys);
              if (deduped.unique.length) {
                results[index] = deduped.unique[0];
                data.results.push(results[index]);
                reservation = null;
              } else {
                await releaseReservation(options, reservation);
                reservation = null;
                notifyDuplicate(options, row);
              }
            } else {
              results[index] = row;
              data.results.push(row);
              reservation = null;
            }

            console.log(`Browser ${workerIndex + 1} -> Scraped: ${row["Place Name"] || url}`);
          } catch (err) {
            error = err;
            await releaseReservation(options, reservation);
            reservation = null;
            if (isStopError(err) && shouldStop()) throw stopError();
            if (err?.code === "TRIAL_LIMIT_REACHED") throw err;
            console.error(`Browser ${workerIndex + 1} -> Error loading ${url}:`, err.message);
          } finally {
            options.onItem?.({
              index: index + 1,
              total: urls.length,
              url,
              row: results[index] || null,
              error: error?.message || "",
            });
          }
        }
      } finally {
        if (detailPage && !detailPage.isClosed?.()) await detailPage.close().catch(() => {});
        if (ownsBrowser && browser) await browser.close().catch(() => {});
      }
    })
  );

  let rows = results.filter(Boolean);
  if (!options.seenResultKeys) {
    const deduped = dedupePlaceRows(rows);
    rows = deduped.unique;
    deduped.duplicates.forEach((row) => notifyDuplicate(options, row));
  }

  data.results = rows;

  if (emails) {
    throwIfStopped(shouldStop);
    data.results = await scrapeEmails(data.results, {
      emailLimiter: options.emailLimiter,
      shouldStop,
    });
  }

  return data.results;
};

module.exports = scrapeManyCitiesData;
