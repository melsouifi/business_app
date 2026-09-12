const { app, BrowserWindow, ipcMain, shell, safeStorage, Notification } = require("electron");
const path = require("path");
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const { Client, LocalAuth } = require('whatsapp-web.js');
const { MessageMedia } = require('whatsapp-web.js');
const nodemailer = require('nodemailer');
const mimeTypes = require('mime-types');

const CREDS_PATH = path.join(app.getPath('userData'), 'email_credentials.json');


const { dialog } = require('electron'); 

const delay = require("./helpers/delay");
const filterMapUrls = require("./helpers/filterMapUrls");
const sortByEmails = require("./helpers/sortByEmails");
const calcTime = require("./helpers/calcTime");
const mainData = require("./scrapers/mainData");
const scrapeManyCities = require("./scrapers/scrapeManyCities");
const scrapeEmails = require("./scrapers/scrapeEmails");
const scrapeWebsites = require("./scrapers/scrapeWebsites");
const scrapeReviews = require("./scrapers/scrape_reviews");
const mapsUrl = require("./scrapers/mapsUrls");
const scrapeManyCitiesData = require("./scrapers/scrapeManyCitiesData");
const mapsLang = require("./scrapers/mapsLang");
const removeDuplicateUrls = require("./helpers/removeDuplicateUrls");
const { dedupePlaceRows, uniqueMapUrls } = require("./helpers/placeDedupe");
const { configureLeanPage } = require("./scrapers/placeDetails");
const selectors = require("./scrapers/selectors");
const log = require("electron-log");
const createFacebookService = require("./scrapers/facebook");
const { createWhatsAppCrmService } = require("./scrapers/whatsapp/whatsappCrmService");
const { startWhatsAppCrmHttpServer } = require("./scrapers/whatsapp/whatsappHttpServer");
const { createNgrokTunnelService } = require("./scrapers/whatsapp/ngrokTunnelService");
const {
  buildWhatsAppRecipientTargets,
} = require("./scrapers/whatsapp/whatsappSenderUtils");
const { applyQuietElectronLogging, withQuietChromiumArgs } = require("./helpers/chromiumFlags");

if (process.platform === "win32") {
  app.setAppUserModelId("com.business.finder");
}

applyQuietElectronLogging(app);
log.initialize({ preload: true });

// Ensure userData/logs folder exists BEFORE logging
function ensureLogDir() {
  const logDir = path.join(app.getPath("userData"), "logs");

  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
}
ensureLogDir();

log.transports.file.resolvePathFn = () =>
  path.join(app.getPath("userData"), "logs", "app.log");

log.transports.file.level = "info";     // log all info + errors
log.transports.console.level = "info";  // also show logs in terminal

log.transports.file.resolvePathFn = () =>
  path.join(app.getPath("userData"), "logs", "app.log");

process.on("uncaughtException", (err) => {
  log.error("❌ Uncaught Exception:", err);
});

process.on("unhandledRejection", (reason) => {
  log.error("❌ Unhandled Promise Rejection:", reason);
});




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
function getPackagedChromePath() {
    const platform = process.platform;

    // ── Windows ──────────────────────────────────────────────────────────────
    if (platform === 'win32') {
        const winPaths = [
            // Standard installs
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            // Per-user install
            path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
            path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
            // Chrome Beta / Canary fallbacks
            "C:\\Program Files\\Google\\Chrome Beta\\Application\\chrome.exe",
            path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome Beta\\Application\\chrome.exe"),
        ];
        const found = winPaths.find(p => fs.existsSync(p));
        if (found) return found;

        // ✅ Last resort: check registry via environment (packaged apps sometimes lose env)
        const localAppData = process.env.LOCALAPPDATA
            || path.join(require('os').homedir(), 'AppData', 'Local');
        const fallback = path.join(localAppData, "Google\\Chrome\\Application\\chrome.exe");
        return fs.existsSync(fallback) ? fallback : null;
    }

    // ── macOS ─────────────────────────────────────────────────────────────────
    if (platform === 'darwin') {
        const macPaths = [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta",
            "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
            path.join(require('os').homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        ];
        return macPaths.find(p => fs.existsSync(p)) || null;
    }

    // ── Linux ─────────────────────────────────────────────────────────────────
    if (platform === 'linux') {
        const linuxPaths = [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium-browser",
            "/usr/bin/chromium",
            "/snap/bin/chromium",
        ];
        return linuxPaths.find(p => fs.existsSync(p)) || null;
    }

    return null;
}
const chromePath = getChromePath();
const facebookService = createFacebookService({
  userDataPath: app.getPath("userData"),
  chromePath: getPackagedChromePath() || chromePath,
  log,
});
const whatsappCrmService = createWhatsAppCrmService({
  userDataPath: app.getPath("userData"),
  safeStorage,
  log,
});
const ngrokTunnelService = createNgrokTunnelService({
  userDataPath: app.getPath("userData"),
  safeStorage,
  log,
});
let whatsappCrmServer = null;

// -------- Browser Launcher (Unified) -------- //

async function launchBrowser({ headless }) {
  try {
    if (chromePath) {
      log.info("Using system Chrome:", chromePath);
      return await puppeteer.launch({
        executablePath: chromePath,
        headless,
        args: withQuietChromiumArgs([
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-notifications",
        ]),
      });
    }

    log.warn("No Chrome detected — using bundled Chromium.");
    return await puppeteer.launch({
      headless,
      args: withQuietChromiumArgs([
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-notifications",
      ]),
    });

  } catch (err) {
    log.error("Puppeteer launch error:", err);
    throw err;
  }
}


let mainWindow;
let isScraping = false;
let browserInstances = [];
let allData = [];
let currentData = [];
let stopResultSent = false;
let shutdownInProgress = false;

function truncateNotificationText(value, maxLength = 140) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function focusMainWindow() {
  const targetWindow = mainWindow && !mainWindow.isDestroyed()
    ? mainWindow
    : BrowserWindow.getAllWindows().find((win) => !win.isDestroyed());
  if (!targetWindow) return null;
  if (targetWindow.isMinimized()) targetWindow.restore();
  targetWindow.show();
  targetWindow.focus();
  return targetWindow;
}

function showWhatsAppCrmNotification(update) {
  const messages = Array.isArray(update.messages) ? update.messages : [];
  if (!messages.length || !Notification.isSupported?.()) return;

  const first = messages[0];
  const contactName = first.contact?.name || first.conversation?.title || first.contact?.phone || "WhatsApp";
  const extra = messages.length > 1 ? ` (+${messages.length - 1} more)` : "";
  const body = truncateNotificationText(first.message?.body || `${first.message?.type || "New"} message`);
  const notification = new Notification({
    title: `WhatsApp message from ${contactName}`,
    body: `${body}${extra}`,
    silent: false,
  });

  notification.on("click", () => {
    const targetWindow = focusMainWindow();
    if (targetWindow) {
      targetWindow.webContents.send("whatsapp-crm-open-conversation", {
        conversationId: first.conversation?.id || first.message?.conversationId || "",
      });
    }
  });
  notification.show();
}

function broadcastWhatsAppCrmUpdate(update = {}) {
  const payload = {
    ...update,
    receivedAt: update.receivedAt || new Date().toISOString(),
  };
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("whatsapp-crm-update", payload);
  }
  showWhatsAppCrmNotification(payload);
}

whatsappCrmService.on("webhook-event", broadcastWhatsAppCrmUpdate);
whatsappCrmService.on("campaign-event", (update = {}) => {
  broadcastWhatsAppCrmUpdate({
    type: "campaign",
    campaign: update.campaign || null,
    removedCampaignId: update.removedCampaignId || "",
    receivedAt: update.at || new Date().toISOString(),
  });
});
whatsappCrmService.startCampaignScheduler();

// Helper to gracefully stop long-running loops
function checkIfStopped() {
  if (!isScraping) throw new Error("⛔ Scraping stopped by user.");
}

function isStopError(err) {
  return /stop|target closed|browser has disconnected|session closed/i.test(String(err?.message || err));
}

function normalizeSearchTarget(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function cleanLocationPart(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function buildMapsSearchQuery(search, countryName = "", stateName = "", cityName = "") {
  const baseSearch = String(search || "").trim();
  const seen = new Set();
  const location = [cityName, stateName, countryName]
    .map(cleanLocationPart)
    .filter((part) => {
      if (!part) return false;
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");

  return location ? `${baseSearch} in ${location}` : baseSearch;
}

function buildLocationTargets(search, countries) {
  const targets = [];
  const seen = new Set();

  for (const [countryName, states] of Object.entries(countries || {})) {
    const stateEntries = Object.entries(states || {});

    if (stateEntries.length === 0) {
      const query = buildMapsSearchQuery(search, countryName);
      const key = normalizeSearchTarget(query);
      if (!seen.has(key)) {
        seen.add(key);
        targets.push({ country: countryName, state: "", city: "", query });
      }
      continue;
    }

    for (const [stateName, cities] of stateEntries) {
      const uniqueCities = Array.from(new Set(Array.isArray(cities) ? cities.filter(Boolean) : []));

      if (uniqueCities.length === 0) {
        const query = buildMapsSearchQuery(search, countryName, stateName);
        const key = normalizeSearchTarget(query);
        if (!seen.has(key)) {
          seen.add(key);
          targets.push({ country: countryName, state: stateName, city: "", query });
        }
        continue;
      }

      for (const city of uniqueCities) {
        const query = buildMapsSearchQuery(search, countryName, stateName, city);
        const key = normalizeSearchTarget(query);
        if (!seen.has(key)) {
          seen.add(key);
          targets.push({ country: countryName, state: stateName, city, query });
        }
      }
    }
  }

  return targets;
}

async function runLimitedQueue(items, concurrency, worker) {
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(concurrency, 1), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async (_, workerIndex) => {
      while (nextIndex < items.length) {
        const itemIndex = nextIndex++;
        await worker(items[itemIndex], itemIndex, workerIndex);
      }
    })
  );
}

async function createMapsPage(browser, langEng) {
  const page = await browser.newPage();
  await configureLeanPage(page, { blockImages: true }).catch(() => {});
  await page.setViewport({ width: 1366, height: 900 }).catch(() => {});
  await page.goto(langEng ? "https://www.google.com/maps?hl=en" : "https://www.google.com/maps", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await page.waitForSelector(selectors.searchInput, { timeout: 10000 }).catch(() => {});
  return page;
}

function flattenLocationData(data) {
  return (Array.isArray(data) ? data : []).flatMap((item) => {
    if (item && Array.isArray(item.results)) {
      return item.results.map((row) => ({
        country: item.country || "",
        state: item.state || "",
        cities: item.city || (Array.isArray(item.cities) ? item.cities.join(", ") : ""),
        ...row,
      }));
    }
    return item && typeof item === "object" ? [item] : [];
  });
}

function createProgressState() {
  return {
    phase: "Starting",
    searchesTotal: 0,
    searchesDone: 0,
    listsTotal: 0,
    listsDone: 0,
    detailsTotal: 0,
    detailsDone: 0,
    duplicatesSkipped: 0,
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 800,
    icon: path.join(__dirname, "assets/images/map.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
    contextIsolation: true,   // if true, file.path works BUT only in preload-exposed APIs
        nodeIntegration: false,
    },
  });

  mainWindow.webContents.on("render-process-gone", (event, details) => {
  log.error("Renderer crashed:", details);
});

mainWindow.webContents.on("unresponsive", () => {
  log.error("Window became unresponsive");
});

mainWindow.webContents.on("crashed", () => {
  log.error("Window crashed");
});

mainWindow.webContents.on("console-message", (event, level, message, line, sourceId) => {
  const text = String(message || "");
  if (!app.isPackaged && (text.startsWith("[vite] ") || text.includes("Electron Security Warning"))) return;

  const entry = `Renderer console: ${text} (${sourceId}:${line})`;
  if (level >= 3) log.error(entry);
  else if (level === 2) log.warn(entry);
  else log.info(entry);
});
app.on("renderer-process-crashed", (event, webContents, killed) => {
  log.error("Renderer process crashed:", { killed });
});
  if (!app.isPackaged) {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "dist/index.html"));
  }
}

async function startApp() {
  try {
    whatsappCrmServer = await startWhatsAppCrmHttpServer({
      service: whatsappCrmService,
      log,
    });
  } catch (err) {
    log.error("WhatsApp CRM local API failed to start:", err.message);
  }

  createWindow();

  if (whatsappCrmServer) {
    autoStartNgrokWebhookTunnel("app-start").catch((err) => {
      log.warn("ngrok tunnel auto-start task failed:", err.message);
    });
  }
}

app.whenReady().then(startApp);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

async function shutdownBackgroundServices() {
  whatsappCrmService.stopCampaignScheduler();
  await Promise.all([
    facebookService.close().catch((err) => log.warn("Facebook browser close failed:", err.message)),
    ngrokTunnelService.stop().catch((err) => log.warn("ngrok tunnel close failed:", err.message)),
    whatsappCrmServer
      ? whatsappCrmServer.close().catch((err) => log.warn("WhatsApp CRM server close failed:", err.message))
      : Promise.resolve(),
  ]);
}

app.on("before-quit", (event) => {
  if (shutdownInProgress) return;
  event.preventDefault();
  shutdownInProgress = true;
  shutdownBackgroundServices().finally(() => app.quit());
});

ipcMain.on("start-scraping-optimized", async (event, params) => {
  if (isScraping) return;

  allData = [];
  currentData = [];
  browserInstances = [];
  isScraping = true;
  stopResultSent = false;

  const startTime = new Date();
  const progressState = createProgressState();
  let lastProgressAt = 0;

  const updateProgress = (patch = {}, force = false) => {
    Object.assign(progressState, patch);
    if (!isScraping && !force) return;

    const now = Date.now();
    if (!force && now - lastProgressAt < 350) return;
    lastProgressAt = now;

    const snapshot = JSON.parse(JSON.stringify(allData));
    const seenRows = new Set();
    let dataCollected = 0;
    let snapshotDuplicates = 0;

    for (const item of snapshot) {
      if (!item || !Array.isArray(item.results)) continue;
      const deduped = dedupePlaceRows(item.results, seenRows);
      item.results = deduped.unique;
      snapshotDuplicates += deduped.duplicates.length;
      dataCollected += item.results.length;
    }

    currentData = snapshot.filter(Boolean);
    mainWindow.webContents.send("scraping-progress", {
      ...progressState,
      duplicatesSkipped: progressState.duplicatesSkipped + snapshotDuplicates,
      dataCollected,
      results: currentData,
    });
  };

  const addDuplicates = (count) => {
    if (count > 0) progressState.duplicatesSkipped += count;
  };

  updateProgress({ phase: "Starting" }, true);

  try {
    const search = String(params.search || "").trim();
    if (!search) throw new Error("Search term is required.");

    const displayWindow = Boolean(params.displayWindow);
    const scrapeEmailsCheck = Boolean(params.scrapeEmails);
    const lang_eng = Boolean(params.lang_eng);
    const countries = params.country || {};
    const hasLocations = Object.keys(countries).length > 0;

    const browser = await launchBrowser({ headless: !displayWindow });
    browserInstances.push(browser);

    if (!hasLocations) {
      checkIfStopped();
      updateProgress(
        {
          phase: "Finding search pages",
          searchesTotal: 1,
          searchesDone: 0,
          listsTotal: 1,
          listsDone: 0,
        },
        true
      );

      const page = await createMapsPage(browser, lang_eng);
      try {
        const singleSearchData = {
          country: "",
          state: "",
          city: "",
          query: search,
          mapUrl: "",
          allUrls: [],
          results: [],
          duplicatesSkipped: 0,
        };
        allData.push(singleSearchData);

        singleSearchData.mapUrl = await mapsUrl(page, search, {
          shouldStop: () => !isScraping,
          timeoutMs: 20000,
        });

        progressState.searchesDone += 1;
        updateProgress({ phase: "Loading result lists" }, true);

        await scrapeManyCities(page, singleSearchData, {
          maxScrolls: 45,
          shouldStop: () => !isScraping,
        });

        const urlResult = uniqueMapUrls(singleSearchData.allUrls);
        singleSearchData.allUrls = urlResult.unique;
        singleSearchData.duplicatesSkipped += urlResult.duplicates.length;
        addDuplicates(urlResult.duplicates.length);
        progressState.listsDone += 1;
        progressState.detailsTotal = singleSearchData.allUrls.length;

        updateProgress(
          { phase: singleSearchData.allUrls.length ? "Scraping details" : "Loading result lists" },
          true
        );

        if (!singleSearchData.allUrls.length) {
          mainWindow.webContents.send("scraping-progress", {
            ...progressState,
            warning: singleSearchData.error
              ? `No result URLs for "${search}": ${singleSearchData.error}`
              : `No result URLs found for "${search}".`,
            results: currentData,
          });
        } else {
          await scrapeManyCitiesData(page, singleSearchData, scrapeEmailsCheck, {
            dedupeUrls: false,
            seenResultKeys: new Set(),
            concurrency: displayWindow ? 2 : 5,
            shouldStop: () => !isScraping,
            onItem: () => {
              progressState.detailsDone += 1;
              updateProgress({ phase: "Scraping details" });
            },
            onDuplicate: () => {
              addDuplicates(1);
              updateProgress({ phase: "Scraping details" });
            },
          });
        }

        if (singleSearchData.results.length) {
          const deduped = dedupePlaceRows(singleSearchData.results);
          singleSearchData.results = deduped.unique;
          singleSearchData.duplicatesSkipped += deduped.duplicates.length;
          addDuplicates(deduped.duplicates.length);
        }

        updateProgress(
          {
            phase: "Finalizing",
            searchesDone: 1,
            listsDone: 1,
          },
          true
        );
      } finally {
        await page.close().catch(() => {});
      }
    } else {
      const targets = buildLocationTargets(search, countries);
      if (targets.length === 0) {
        throw new Error("No country, state, or city targets were selected.");
      }

      updateProgress(
        {
          phase: "Finding search pages",
          searchesTotal: targets.length,
          listsTotal: targets.length,
        },
        true
      );

      const seenUrlKeys = new Set();
      const seenResultKeys = new Set();
      let nextTargetIndex = 0;
      const targetConcurrency = Math.min(displayWindow ? 1 : 2, targets.length);

      const targetWorkers = Array.from({ length: targetConcurrency }, async () => {
        const workPage = await createMapsPage(browser, lang_eng);

        try {
          while (nextTargetIndex < targets.length) {
            checkIfStopped();

            const targetIndex = nextTargetIndex++;
            const target = targets[targetIndex];
            const item = {
              country: target.country,
              state: target.state,
              city: target.city,
              query: target.query,
              mapUrl: "",
              allUrls: [],
              results: [],
              duplicatesSkipped: 0,
            };
            let searchCounted = false;
            let listCounted = false;

            allData[targetIndex] = item;

            try {
              updateProgress({ phase: "Finding search pages" });

              item.mapUrl = await mapsUrl(workPage, target.query, {
                shouldStop: () => !isScraping,
                timeoutMs: 20000,
              });

              progressState.searchesDone += 1;
              searchCounted = true;
              updateProgress({ phase: "Loading result lists" }, true);

              await scrapeManyCities(workPage, item, {
                maxScrolls: 45,
                shouldStop: () => !isScraping,
              });

              const urlResult = uniqueMapUrls(item.allUrls, seenUrlKeys);
              item.allUrls = urlResult.unique;
              item.duplicatesSkipped += urlResult.duplicates.length;
              addDuplicates(urlResult.duplicates.length);
              progressState.detailsTotal += item.allUrls.length;
              progressState.listsDone += 1;
              listCounted = true;

              updateProgress(
                { phase: item.allUrls.length ? "Scraping details" : "Loading result lists" },
                true
              );

              if (!item.allUrls.length) {
                mainWindow.webContents.send("scraping-progress", {
                  ...progressState,
                  warning: item.error
                    ? `No result URLs for "${target.query}": ${item.error}`
                    : `No result URLs found for "${target.query}".`,
                  results: currentData,
                });
                continue;
              }

              await scrapeManyCitiesData(workPage, item, scrapeEmailsCheck, {
                dedupeUrls: false,
                seenResultKeys,
                concurrency: displayWindow ? 2 : 5,
                shouldStop: () => !isScraping,
                onItem: () => {
                  progressState.detailsDone += 1;
                  updateProgress({ phase: "Scraping details" });
                },
                onDuplicate: () => {
                  addDuplicates(1);
                  updateProgress({ phase: "Scraping details" });
                },
              });

              updateProgress({ phase: "Scraping details" }, true);
            } catch (targetErr) {
              if (isStopError(targetErr) && !isScraping) throw targetErr;

              item.error = targetErr.message;
              if (!searchCounted) progressState.searchesDone += 1;
              if (!listCounted) progressState.listsDone += 1;

              updateProgress({ phase: "Continuing" }, true);
              mainWindow.webContents.send("scraping-progress", {
                ...progressState,
                warning: `Skipped "${target.query}": ${targetErr.message}`,
                results: currentData,
              });
            }
          }
        } finally {
          await workPage.close().catch(() => {});
        }
      });

      await Promise.all(targetWorkers);
      allData = allData.filter(Boolean);
    }

    checkIfStopped();

    const finalSeenRows = new Set();
    for (const item of allData) {
      if (!Array.isArray(item.results)) continue;
      const deduped = dedupePlaceRows(item.results, finalSeenRows);
      item.results = deduped.unique;
      item.duplicatesSkipped = (item.duplicatesSkipped || 0) + deduped.duplicates.length;
      addDuplicates(deduped.duplicates.length);
    }

    const endTime = new Date();
    const timeExecuted = calcTime(startTime, endTime);
    const outputData = scrapeEmailsCheck ? dedupePlaceRows(flattenLocationData(allData)).unique : allData;

    updateProgress({ phase: "Complete" }, true);
    mainWindow.webContents.send("scraping-result", {
      success: true,
      results: {
        allData: outputData,
        emailDone: scrapeEmailsCheck,
        meta: {
          duplicatesSkipped: progressState.duplicatesSkipped,
          dataCollected: flattenLocationData(allData).length,
        },
      },
      time: timeExecuted,
    });
  } catch (err) {
    const message = String(err?.message || err);
    const isStopped =
      !isScraping ||
      message.toLowerCase().includes("stop") ||
      /target closed|browser has disconnected|session closed/i.test(message);

    console.error(isStopped ? "Scraping stopped by user" : "Scraping error:", message);
    log.error("IPC start-scraping error:", err);

    if (!stopResultSent) {
      mainWindow.webContents.send("scraping-result", {
        success: isStopped,
        stopped: isStopped,
        partialResults: true,
        results: {
          allData: currentData.length ? currentData : allData,
          emailDone: false,
          meta: { duplicatesSkipped: progressState.duplicatesSkipped },
        },
        time: isStopped ? "Partial results (stopped by user)" : undefined,
        error: isStopped
          ? "Scraping was stopped by user."
          : `An error occurred: ${message}. Showing collected results so far.`,
      });
    }
  } finally {
    isScraping = false;
    for (const b of browserInstances) {
      try { await b.close(); } catch (_) {}
    }
    browserInstances.length = 0;
  }
});

ipcMain.on("start-scraping", async (event, params) => {
  if (isScraping) return;
  await delay(4);
  // ✅ Reset state cleanly before every new scrape
  allData = [];
  currentData = [];
  browserInstances = [];
  isScraping = true;

  const startTime = new Date();

  const updateProgress = () => {
    if (!isScraping) return;
    let dataCollected = 0;
    const snapshot = JSON.parse(JSON.stringify(allData));
    for (let i = 0; i < snapshot.length; i++) {
      if (snapshot[i].results) {
        snapshot[i].results = snapshot[i].results.filter((item)=>{
          return item['mapUrl'] != ''
        })
        dataCollected += snapshot[i].results.length;
      }
    }
    currentData = snapshot;
    mainWindow.webContents.send("scraping-progress", {
      dataCollected,
      results: currentData,
    });
  };

  updateProgress();
  //console.log("Received scrape request:", JSON.stringify(params, null, 2));

  try {
    const search = params.search;
    let displayWindow = params.displayWindow;
    let scrapeEmailsCheck = params.scrapeEmails;
    const lang_eng = params.lang_eng;
    const countries = params.country || {};
    const CONCURRENCY = 2;
    const BATCH_SIZE = 6;

    //console.log("countries:", countries);

    if (Object.keys(countries).length === 0) {
      console.log("🌍 No country/state provided, running plain search...");
      checkIfStopped();

      const browser = await launchBrowser({headless:!displayWindow})

      const page = await browser.newPage();
      await configureLeanPage(page, { blockImages: true }).catch(() => {});
      browserInstances.push(browser);

      await page.goto("https://www.google.com/maps");
      await delay(4);

      if (lang_eng) await mapsLang(page);
      checkIfStopped();
      await delay(3)
      let data = await mainData(page, search, {
        concurrency: displayWindow ? 3 : 5,
        maxScrolls: 45,
        shouldStop: () => !isScraping,
        onItem: updateProgress,
      });
    
      //data = filterMapUrls(data);
      //data = await scrapeEmails(data);
      //data.sort(sortByEmails);

      allData.push({
        country: "",
        state: "",
        city: "",
        results: data,
      });

     // updateProgress();
      await browser.close();

    } else {

     //const headlessMode = displayWindow ? false : true;
      const browser = await launchBrowser({headless:!displayWindow})
      const page = await browser.newPage();
      await configureLeanPage(page, { blockImages: true }).catch(() => {});
      //await page.setViewport({ width: 1400, height: 900 });
      browserInstances.push(browser);

      await page.goto("https://www.google.com/maps");
      await delay(2);
      if (lang_eng) await mapsLang(page);

      for (const [countryName, states] of Object.entries(countries)) {
        checkIfStopped();
        const stateEntries = Object.entries(states || {});

        if (stateEntries.length === 0) {
          try {
            const searchQuery = buildMapsSearchQuery(search, countryName);
            const mapUrl = await mapsUrl(page, searchQuery, {
              shouldStop: () => !isScraping,
              timeoutMs: 20000,
            });
            allData.push({
              country: countryName,
              state: "",
              city: "",
              query: searchQuery,
              mapUrl,
              allUrls: [],
              results: [],
            });
            updateProgress();
            await delay(2);
          } catch (countryErr) {
            console.error(`Skipping country ${countryName}:`, countryErr.message);
            mainWindow.webContents.send("scraping-progress", {
              warning: `Skipped country "${countryName}": ${countryErr.message}`,
              results: currentData,
            });
          }
          continue;
        }

        for (const [stateName, cities] of stateEntries) {
          checkIfStopped();
          if (cities && cities.length > 0) {
            console.log(`🌍 Scraping ${countryName} → ${stateName} → Cities:`, cities);
            for (let i = 0; i < cities.length; i++) {
              checkIfStopped();
              try {
                const searchQuery = buildMapsSearchQuery(search, countryName, stateName, cities[i]);
                const mapUrl = await mapsUrl(page, searchQuery, {
                  shouldStop: () => !isScraping,
                  timeoutMs: 20000,
                });
                allData.push({
                  country: countryName,
                  state: stateName,
                  city: cities[i],
                  query: searchQuery,
                  mapUrl,
                  allUrls: [],
                  results: [],
                });
                updateProgress();
              } catch (cityErr) {
                console.error(`⚠️ Skipping city ${cities[i]}:`, cityErr.message);
                mainWindow.webContents.send("scraping-progress", {
                  warning: `Skipped city "${cities[i]}": ${cityErr.message}`,
                  results: currentData,
                });
              }
            }

            await delay(3)
          } else {
            console.log(`🌍 Scraping ${countryName} → ${stateName} (no cities)`);
            const stateBrowser = await launchBrowser({headless:!displayWindow}) ;
            const statePage = await stateBrowser.newPage();
            await configureLeanPage(statePage, { blockImages: true }).catch(() => {});
            browserInstances.push(stateBrowser);

            await statePage.goto("https://www.google.com/maps");
            await delay(3);
            if (lang_eng) await mapsLang(statePage);

            const searchQuery = buildMapsSearchQuery(search, countryName, stateName);
            const mapUrl = await mapsUrl(statePage, searchQuery, {
              shouldStop: () => !isScraping,
              timeoutMs: 20000,
            });

            allData.push({
              country: countryName,
              state: stateName,
              city: "",
              query: searchQuery,
              mapUrl: mapUrl,
              allUrls: [],
              results: [],
            });

            await stateBrowser.close();
          }
        }
      }

      console.log('allData: ', allData)

      for (let i = 0; i < allData.length; i += BATCH_SIZE) {
        checkIfStopped();
        const batch = allData.slice(i, i + BATCH_SIZE);

        for (let j = 0; j < batch.length; j++) {
          checkIfStopped();
         await delay(2)
          await scrapeManyCities(page, batch[j], { shouldStop: () => !isScraping });
          await delay(2)
          //updateProgress();
        }

        console.log('batch : --- ',batch )

         //removeDuplicateUrls(batch);
        let uniqueBatch = batch;
       // console.log('unique batch', uniqueBatch)
       for (let j = 0; j < uniqueBatch.length; j++) {
          checkIfStopped();
          try {
            await scrapeManyCitiesData(page, uniqueBatch[j], scrapeEmailsCheck, {
              shouldStop: () => !isScraping,
              onItem: updateProgress,
            });
          } catch (detailErr) {
            const label = uniqueBatch[j].city || uniqueBatch[j].state || 'unknown';
            console.error(`⚠️ Detail scrape failed for ${label}:`, detailErr.message);
            mainWindow.webContents.send("scraping-progress", {
              warning: `Detail scrape failed for "${label}" — continuing...`,
              results: currentData,
            });
          }
          updateProgress();
        }
        for (let j = 0; j < uniqueBatch.length; j++) {
          allData[i + j] = uniqueBatch[j];
        }
      }

      console.log("✅ All data processed successfully!");
      await browser.close();
    }

  if (scrapeEmailsCheck){

        if (Array.isArray(allData) && allData.length > 0) {
        allData = allData.flatMap((item) => {
            if (item && Array.isArray(item.results)) {
                return item.results.map((r) => ({
                    country: item.country || "",
                    state: item.state || "",
                    cities: Array.isArray(item.cities)
                        ? item.cities.join(", ")
                        : "",
                    ...r,
                }));
            } else if (item && typeof item === "object") {
                return [item];
            } else {
                console.warn("⚠️ Skipping invalid item:", item);
                return [];
            }
        });
    }

   // allData = await scrapeWebsites(allData)
}

    const endTime = new Date();
    const timeExecuted = calcTime(startTime, endTime);

    mainWindow.webContents.send("scraping-result", {
      success: true,
      results: {allData,emailDone:scrapeEmailsCheck},
      time: timeExecuted,

    });
 } catch (err) {
    const isStopped = err.message?.toLowerCase().includes('stop');
    console.error(isStopped ? "🛑 Stopped by user" : "❌ Scraping error:", err.message);
    log.error("IPC start-scraping error:", err);

    // ✅ Always send whatever data was collected so far — never lose results
    mainWindow.webContents.send("scraping-result", {
      success: false,
      stopped: isStopped,
      partialResults: true,
      results: { allData, emailDone: false },
      error: isStopped ? "Scraping was stopped by user." : `An error occurred: ${err.message}. Showing collected results so far.`,
    });
  } finally {
    isScraping = false;
    // Close any leaked browser instances
    for (const b of browserInstances) {
      try { await b.close(); } catch (_) {}
    }
    browserInstances.length = 0;
  }
});

// 🪟 Open final result window
ipcMain.on("scraping-result", (event, payload) => {

  const resultWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,   // if true, file.path works BUT only in preload-exposed APIs
        nodeIntegration: false,
    },
  });

  resultWindow.loadURL(
    `http://localhost:5173/#/results?data=${encodeURIComponent(JSON.stringify(payload))}`
  );
});

// 🧩 Partial results view
ipcMain.on("request-partial-result", () => {
  console.log("📊 Opening Current Data View with partial results...");
  const partialWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,   // if true, file.path works BUT only in preload-exposed APIs
        nodeIntegration: false,
    },
  });

  if (!app.isPackaged) {
    partialWindow.loadURL("http://localhost:5173/#/current-data-view");
  } else {
    partialWindow.loadFile(path.join(__dirname, "dist/index.html"), {
      hash: "/current-data-view",
    });
  }

  partialWindow.webContents.on("did-finish-load", () => {
    partialWindow.webContents.send("current-data", {
      success: true,
      results: JSON.parse(JSON.stringify(currentData)),
      time: "Partial results (live)",
    });
  });
});

// 🌐 Scrape websites
ipcMain.handle("scrape-websites", async (event, data) => {
  try {
    const result = await scrapeWebsites(data);

    return result; // already structured correctly
  } catch (err) {
     log.error("IPC scrape-websites error:", err);
    return [{ url: "", error: err.message }];

  }
});

// 🌟 Scrape reviews
ipcMain.handle("scrape-reviews", async (event, data) => {
  try {

    return await scrapeReviews(data);
  } catch (err) {
     log.error("IPC scrape-reviews error:", err);

    return [{ urls, error: err.message }];
  }
});

// 🛑 Stop scrapers completely
ipcMain.on("stop-scraping", async () => {
  await stopAllScrapers();
});



ipcMain.on("renderer-ready", (event) => {
  console.log("✅ Renderer is ready, sending current data...");
  event.sender.send("current-data", {
    success: true,
    results: JSON.parse(JSON.stringify(currentData)),
    time: "Partial results (live)",
  });
});

async function stopAllScrapers() {
  if (!isScraping) return;

  console.log("🛑 Stop signal received. Attempting graceful shutdown...");
  isScraping = false; // this triggers checkIfStopped() to throw in the loop

  try {
    // Send partial results BEFORE clearing — don't reset allData here
    // The finally block in the scraping handler will clean up
    const snapshot = JSON.parse(JSON.stringify(currentData));
    if (snapshot.length > 0) {
      stopResultSent = true;
      mainWindow.webContents.send("scraping-result", {
        success: true,
        stopped: true,
        partialResults: true,
        results: { allData: snapshot, emailDone: false },
        time: "Partial results (stopped by user)",
        message: "⛔ Scraping stopped by user.",
      });
    } else {
      stopResultSent = true;
      mainWindow.webContents.send("scraping-result", {
        success: true,
        stopped: true,
        partialResults: true,
        results: { allData: [], emailDone: false },
        time: "Partial results (stopped by user)",
        message: "Scraping stopped before any data was collected.",
      });
      mainWindow.webContents.send("scraping-progress", {
        message: "⛔ Scraping stopped. No data collected yet.",
        results: [],
      });
    }

    // Close browsers — allData/currentData reset happens in the handler's finally block
    for (const browser of browserInstances) {
      try { await browser.close(); } catch (e) {
        console.warn("⚠️ Failed to close browser:", e.message);
      }
    }

    console.log("✅ Stop signal processed. Waiting for handler cleanup...");
  } catch (e) {
    console.error("Error during stopAllScrapers:", e.message);
  }
}
// At the top of your main.js, outside the ipcMain handler
let activeClient = null;
let activeClientReady = false;
let activeClientInitPromise = null;
let senderWhatsAppModule = null;

const WHATSAPP_WEB_VERSION = "2.3000.1015901620";
const WHATSAPP_WEB_CACHE_URL = `https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/${WHATSAPP_WEB_VERSION}.html`;

function replyWhatsApp(sender, channel, payload) {
  try {
    if (!sender || sender.isDestroyed?.()) return false;
    sender.send(channel, payload);
    return true;
  } catch (err) {
    log.warn(`Could not send ${channel}:`, err.message);
    return false;
  }
}

function loadSenderWhatsAppModule() {
  if (senderWhatsAppModule) return senderWhatsAppModule;

  const possiblePaths = app.isPackaged
    ? [
        path.join(process.resourcesPath, "app.asar.unpacked", "node_modules", "whatsapp-web.js", "index.js"),
        path.join(process.resourcesPath, "app.asar.unpacked", "node_modules", "whatsapp-web.js"),
      ]
    : [
        path.join(__dirname, "node_modules", "whatsapp-web.js", "index.js"),
        path.join(__dirname, "node_modules", "whatsapp-web.js"),
      ];

  let resolvedPath = null;
  for (const candidate of possiblePaths) {
    const indexPath = candidate.endsWith("index.js") ? candidate : path.join(candidate, "index.js");
    log.info("Checking whatsapp-web.js path:", indexPath, "exists:", fs.existsSync(indexPath));
    if (fs.existsSync(indexPath)) {
      resolvedPath = indexPath;
      break;
    }
  }

  if (!resolvedPath) throw new Error("whatsapp-web.js not found in any expected location");
  const wwjs = require(resolvedPath);
  senderWhatsAppModule = {
    Client: wwjs.Client,
    LocalAuth: wwjs.LocalAuth,
    MessageMedia: wwjs.MessageMedia,
  };
  log.info("Using whatsapp-web.js from:", resolvedPath);
  return senderWhatsAppModule;
}

function getSenderChromePath() {
  const browserPath = getPackagedChromePath() || chromePath;
  log.info("WhatsApp sender Chrome path:", browserPath);
  log.info("WhatsApp sender Chrome exists:", browserPath ? fs.existsSync(browserPath) : false);
  if (!browserPath || !fs.existsSync(browserPath)) {
    throw new Error("Google Chrome not found. Please install Chrome from https://www.google.com/chrome and try again.");
  }
  return browserPath;
}

function getSenderAuthPath() {
  const authPath = path.join(app.getPath("userData"), "wwebjs_auth");
  if (!fs.existsSync(authPath)) fs.mkdirSync(authPath, { recursive: true });
  return authPath;
}

function clearSenderSession() {
  try {
    const sessionPath = path.join(getSenderAuthPath(), "session-main");
    if (fs.existsSync(sessionPath)) {
      fs.rmSync(sessionPath, { recursive: true, force: true });
      log.info("Cleared WhatsApp sender session:", sessionPath);
    }
  } catch (err) {
    log.warn("Could not clear WhatsApp sender session:", err.message);
  }
}

function createSenderWhatsAppClient(sender) {
  const { Client: WAClient, LocalAuth: WALocalAuth } = loadSenderWhatsAppModule();
  const authPath = getSenderAuthPath();
  const browserPath = getSenderChromePath();

  const client = new WAClient({
    authStrategy: new WALocalAuth({
      clientId: "main",
      dataPath: authPath,
    }),
    webVersion: WHATSAPP_WEB_VERSION,
    webVersionCache: {
      type: "remote",
      remotePath: WHATSAPP_WEB_CACHE_URL,
    },
    puppeteer: {
      executablePath: browserPath,
      headless: false,
      args: withQuietChromiumArgs([
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--no-first-run",
        "--no-zygote",
        "--disable-gpu",
        "--disable-web-security",
        "--allow-running-insecure-content",
      ]),
    },
  });

  client.__senderClosing = false;

  client.on("loading_screen", (percent, message) => {
    log.info(`WhatsApp sender loading: ${percent}% - ${message}`);
    replyWhatsApp(sender, "whatsapp-loading", { percent, message });
  });

  client.on("authenticated", () => {
    log.info("WhatsApp sender authenticated");
  });

  client.on("qr", (qr) => {
    log.info("WhatsApp sender QR received");
    const QRCode = require("qrcode");
    QRCode.toDataURL(qr, (err, url) => {
      if (err) {
        log.error("Could not render WhatsApp QR:", err.message);
        return;
      }
      replyWhatsApp(sender, "whatsapp-qr", url);
    });
  });

  client.on("auth_failure", (msg) => {
    log.error("WhatsApp sender auth failure:", msg);
    clearSenderSession();
  });

  client.on("disconnected", (reason) => {
    log.warn("WhatsApp sender disconnected:", reason);
    const wasReady = activeClient === client && activeClientReady;
    if (activeClient === client) {
      activeClient = null;
      activeClientReady = false;
      activeClientInitPromise = null;
    }
    if (wasReady && !client.__senderClosing) {
      replyWhatsApp(sender, "whatsapp-error", { message: `WhatsApp disconnected: ${reason}` });
    }
  });

  return client;
}

async function closeActiveWhatsAppSenderClient() {
  const client = activeClient;
  activeClient = null;
  activeClientReady = false;
  activeClientInitPromise = null;

  if (!client) return;
  try {
    client.__senderClosing = true;
    await client.destroy();
  } catch (err) {
    log.warn("Could not destroy WhatsApp sender client:", err.message);
  }
}

async function ensureWhatsAppSenderClient(sender, { mode = "session" } = {}) {
  if (activeClient && activeClientReady) {
    replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
    return activeClient;
  }

  if (activeClientInitPromise) {
    const client = await activeClientInitPromise;
    replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
    return client;
  }

  log.info("Creating WhatsApp sender client");
  const client = createSenderWhatsAppClient(sender);
  activeClient = client;
  activeClientReady = false;

  const initPromise = new Promise((resolve, reject) => {
    let settled = false;
    let initTimeout = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (initTimeout) clearTimeout(initTimeout);
      fn(value);
    };

    initTimeout = setTimeout(() => {
      finish(reject, new Error("WhatsApp browser took too long to open. Check that Chrome is installed and not blocked by antivirus."));
    }, 180000);

    client.once("ready", () => {
      log.info("WhatsApp sender client ready");
      activeClientReady = true;
      replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
      finish(resolve, client);
    });

    client.once("auth_failure", () => {
      finish(reject, new Error("WhatsApp authentication failed. Please try again."));
    });

    client.once("disconnected", (reason) => {
      if (!activeClientReady) finish(reject, new Error(`WhatsApp disconnected: ${reason}`));
    });

    client.initialize().catch((err) => {
      finish(reject, err);
    });
  });

  activeClientInitPromise = initPromise;

  try {
    return await initPromise;
  } catch (err) {
    if (activeClient === client) {
      await closeActiveWhatsAppSenderClient();
    }
    throw err;
  } finally {
    if (activeClientInitPromise === initPromise) activeClientInitPromise = null;
  }
}

async function prepareWhatsAppSenderAttachments({ mediaPath, mediaPaths } = {}) {
  const { MessageMedia: WAMessageMedia } = loadSenderWhatsAppModule();
  const rawMediaPaths = Array.isArray(mediaPaths) ? mediaPaths : (mediaPath ? [mediaPath] : []);
  const selectedMediaPaths = [...new Set(
    rawMediaPaths
      .map((filePath) => String(filePath || "").trim())
      .filter(Boolean)
  )];
  const attachments = [];

  for (const filePath of selectedMediaPaths) {
    log.info("WhatsApp sender media path:", filePath);
    if (!fs.existsSync(filePath)) throw new Error(`Media file not found: ${filePath}`);

    const stat = fs.statSync(filePath);
    if (!stat.isFile()) throw new Error(`Media path is not a file: ${filePath}`);

    const b64Data = fs.readFileSync(filePath, { encoding: "base64" });
    const mime = mimeTypes.lookup(filePath) || "application/octet-stream";
    const filename = path.basename(filePath);
    const media = new WAMessageMedia(mime, b64Data, filename, stat.size);
    attachments.push({
      media,
      filename,
      mime,
      sendAsDocument: !/^(image|video|audio)\//i.test(mime),
    });
    log.info("WhatsApp sender attachment ready:", filename, mime);
  }

  return attachments;
}

async function sendPreparedWhatsAppMessage(client, chatId, messageText, attachments) {
  if (!chatId) throw new Error("Missing WhatsApp chat id");

  if (attachments.length) {
    for (let mediaIndex = 0; mediaIndex < attachments.length; mediaIndex++) {
      const attachment = attachments[mediaIndex];
      const opts = {};
      if (mediaIndex === 0 && messageText) opts.caption = messageText;
      if (attachment.sendAsDocument) opts.sendMediaAsDocument = true;
      await client.sendMessage(chatId, attachment.media, opts);
      if (mediaIndex < attachments.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }
    return;
  }

  if (!messageText) throw new Error("Empty message");
  await client.sendMessage(chatId, messageText);
}

const EMPTY_WHATSAPP_CHAT_COUNTS = Object.freeze({ all: 0, direct: 0, group: 0, list: 0, other: 0 });

function emptyWhatsAppChatCounts() {
  return { ...EMPTY_WHATSAPP_CHAT_COUNTS };
}

function countWhatsAppChatRows(rows = []) {
  return rows.reduce((acc, chat) => {
    const key = chat.type || "other";
    if (key === "direct" || key === "group" || key === "other") {
      acc[key] = (acc[key] || 0) + 1;
    }
    if (key === "list" || chat.isList || (Array.isArray(chat.listNames) && chat.listNames.length)) {
      acc.list += 1;
    }
    acc.all += 1;
    return acc;
  }, emptyWhatsAppChatCounts());
}

function friendlyWhatsAppError(err, fallback = "Could not load previous chats.") {
  const raw = String(err?.message || err || "").trim();
  if (!raw || raw === "[object Object]" || raw.length <= 2) return fallback;
  if (/detached Frame|Execution context was destroyed|Cannot find context/i.test(raw)) {
    return "WhatsApp Web refreshed while chats were loading. Please wait a few seconds and try again.";
  }
  return raw;
}

function isTransientWhatsAppFrameError(err) {
  return /detached Frame|Execution context was destroyed|Cannot find context|Navigating frame was detached|Target closed/i
    .test(String(err?.message || err || ""));
}

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readWhatsAppChatsFromStore(client, maxRows) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) throw new Error("WhatsApp browser is not open.");

  await page.waitForFunction(() => {
    return Boolean(window.Store?.Chat && typeof window.Store.Chat.getModelsArray === "function");
  }, { timeout: 30000 });

  return await page.evaluate((rowLimit) => {
    const text = (value) => {
      if (value === null || value === undefined) return "";
      if (typeof value === "string") return value.trim();
      if (typeof value === "number" || typeof value === "boolean") return String(value);
      return "";
    };

    const firstText = (...values) => {
      for (const value of values) {
        const result = text(value);
        if (result) return result;
      }
      return "";
    };

    const serializedId = (value) => {
      if (!value) return "";
      if (typeof value === "string") return value;
      if (typeof value._serialized === "string") return value._serialized;
      if (value.user && value.server) return `${value.user}@${value.server}`;
      return "";
    };

    const normalizePhone = (value) => String(value || "").replace(/\D/g, "");
    const phoneFromChatId = (chatId) => {
      const id = serializedId(chatId);
      return /@(c\.us|lid)$/.test(id) ? normalizePhone(id.split("@")[0]) : "";
    };

    const number = (value) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };

    const modelsArray = (collection) => {
      try {
        if (Array.isArray(collection)) return collection;
        if (typeof collection?.getModelsArray === "function") return collection.getModelsArray() || [];
        if (Array.isArray(collection?._models)) return collection._models;
        if (Array.isArray(collection?.models)) return collection.models;
      } catch (_) {}
      return [];
    };

    const getStoreContact = (chat, id) => {
      const candidates = [chat?.contact, chat?.__x_contact];
      try {
        const contactStore = window.Store?.Contact;
        if (contactStore && typeof contactStore.get === "function") {
          if (chat?.id) candidates.push(contactStore.get(chat.id));
          if (id) candidates.push(contactStore.get(id));
        }
      } catch (_) {}
      return candidates.find(Boolean) || null;
    };

    const getContactPhone = (contact, id) => {
      if (!contact) return phoneFromChatId(id);
      return normalizePhone(
        contact.number ||
        contact.userid ||
        serializedId(contact.phoneNumber).split("@")[0] ||
        phoneFromChatId(contact.id) ||
        phoneFromChatId(id)
      );
    };

    const getLastMessage = (chat, serialized) => {
      const direct = chat?.lastMessage || serialized?.lastMessage;
      if (direct) return direct;
      const messages = modelsArray(chat?.msgs || serialized?.msgs);
      return messages.length ? messages[messages.length - 1] : null;
    };

    const serializedObject = (value) => {
      if (!value || typeof value !== "object") return {};
      try {
        return typeof value.serialize === "function" ? (value.serialize() || {}) : {};
      } catch (_) {
        return {};
      }
    };

    const looksLikeChatId = (value) => {
      const id = serializedId(value).toLowerCase();
      return Boolean(id && id !== "status@broadcast" && /@(c\.us|g\.us|lid|broadcast)$/.test(id));
    };

    const chatIdsFromValue = (value, depth = 0, seen = new WeakSet()) => {
      if (!value || depth > 4) return [];
      const id = serializedId(value);
      if (looksLikeChatId(id)) return [id];
      if (typeof value !== "object") return [];
      if (seen.has(value)) return [];
      seen.add(value);

      const ids = [];
      const add = (entry) => {
        for (const chatId of chatIdsFromValue(entry, depth + 1, seen)) {
          if (looksLikeChatId(chatId)) ids.push(chatId);
        }
      };

      try {
        if (Array.isArray(value)) {
          value.forEach(add);
        } else if (value instanceof Set) {
          Array.from(value).forEach(add);
        } else if (value instanceof Map) {
          Array.from(value.values()).forEach(add);
        } else {
          const serialized = depth < 2 ? serializedObject(value) : {};
          const preferredKeys = [
            "chatId",
            "chatIds",
            "chatWid",
            "chatWids",
            "chatWidList",
            "chatWidSet",
            "conversationId",
            "conversationIds",
            "jid",
            "jids",
            "parentId",
            "remote",
            "remoteJid",
            "wid",
            "wids",
          ];
          for (const key of preferredKeys) {
            add(value[key]);
            add(serialized[key]);
          }
          if (depth <= 2) {
            for (const [key, entry] of Object.entries(value)) {
              if (/chat|conversation|jid|wid|parent|remote/i.test(key)) add(entry);
            }
            for (const [key, entry] of Object.entries(serialized)) {
              if (/chat|conversation|jid|wid|parent|remote/i.test(key)) add(entry);
            }
          }
        }
      } catch (_) {}

      seen.delete(value);
      return Array.from(new Set(ids));
    };

    const listNameFromModel = (model, serialized = {}) => firstText(
      model?.name,
      model?.displayName,
      model?.title,
      model?.label,
      model?.listName,
      model?.filterName,
      serialized.name,
      serialized.displayName,
      serialized.title,
      serialized.label,
      serialized.listName,
      serialized.filterName
    );

    const isBuiltinChatFilterName = (name) => /^(all|chats?|unread|read|groups?|archived)$/i.test(String(name || "").trim());

    const collectListMemberships = () => {
      const memberships = new Map();
      const addMembership = (chatId, listName) => {
        const id = serializedId(chatId);
        const name = text(listName);
        if (!looksLikeChatId(id) || !name || isBuiltinChatFilterName(name)) return;
        if (!memberships.has(id)) memberships.set(id, new Set());
        memberships.get(id).add(name);
      };

      try {
        const labels = modelsArray(window.Store?.Label);
        for (const label of labels) {
          const serialized = serializedObject(label);
          const labelName = listNameFromModel(label, serialized);
          if (!labelName) continue;

          const labelItems = modelsArray(
            label?.labelItemCollection ||
            serialized.labelItemCollection ||
            label?.items ||
            serialized.items
          );
          for (const item of labelItems) {
            const itemSerialized = serializedObject(item);
            const parentType = firstText(item?.parentType, itemSerialized.parentType).toLowerCase();
            if (parentType && parentType !== "chat") continue;
            for (const chatId of chatIdsFromValue(
              item?.parentId || itemSerialized.parentId || item?.chatId || itemSerialized.chatId || item
            )) {
              addMembership(chatId, labelName);
            }
          }

          for (const chatId of chatIdsFromValue(label)) addMembership(chatId, labelName);
        }
      } catch (_) {}

      const candidateModules = [];
      const pushCandidate = (name, value) => {
        if (value && typeof value === "object") candidateModules.push({ name, value });
      };

      try {
        for (const [key, value] of Object.entries(window.Store || {})) {
          if (/chat.*(list|filter)|custom.*list|label/i.test(key)) pushCandidate(key, value);
        }
      } catch (_) {}

      if (typeof window.require === "function") {
        [
          "WAWebChatlistFilterCollection",
          "WAWebChatListFilterCollection",
          "WAWebChatlistFilters",
          "WAWebChatListFilters",
          "WAWebChatlistFilterStore",
          "WAWebChatListFilterStore",
          "WAWebChatFilterCollection",
          "WAWebChatFilterStore",
          "WAWebCustomChatFilterCollection",
          "WAWebCustomChatFilterStore",
          "WAWebChatListsCollection",
          "WAWebChatListCollection",
          "WAWebChatListsStore",
          "WAWebChatListStore",
        ].forEach((moduleName) => {
          try {
            pushCandidate(moduleName, window.require(moduleName));
          } catch (_) {}
        });
      }

      const processListModel = (model) => {
        const serialized = serializedObject(model);
        const name = listNameFromModel(model, serialized);
        if (!name || isBuiltinChatFilterName(name)) return;

        const ids = new Set([
          ...chatIdsFromValue(model?.chatIds),
          ...chatIdsFromValue(model?.chatWidList),
          ...chatIdsFromValue(model?.chatWids),
          ...chatIdsFromValue(model?.conversationIds),
          ...chatIdsFromValue(model?.members),
          ...chatIdsFromValue(model?.participants),
          ...chatIdsFromValue(serialized.chatIds),
          ...chatIdsFromValue(serialized.chatWidList),
          ...chatIdsFromValue(serialized.chatWids),
          ...chatIdsFromValue(serialized.conversationIds),
          ...chatIdsFromValue(serialized.members),
          ...chatIdsFromValue(serialized.participants),
        ]);

        if (!ids.size) {
          for (const chatId of chatIdsFromValue(model)) ids.add(chatId);
          for (const chatId of chatIdsFromValue(serialized)) ids.add(chatId);
        }

        ids.forEach((chatId) => addMembership(chatId, name));
      };

      const processCandidate = (candidate, depth = 0, seen = new WeakSet()) => {
        if (!candidate || depth > 3 || typeof candidate !== "object" || seen.has(candidate)) return;
        seen.add(candidate);

        const models = modelsArray(candidate);
        if (models.length) models.forEach(processListModel);
        else if (Array.isArray(candidate)) candidate.forEach(processListModel);
        else {
          processListModel(candidate);
          for (const [key, value] of Object.entries(candidate)) {
            if (!value || typeof value !== "object") continue;
            if (!/(list|filter|label|collection|store|model|default)/i.test(key) && !modelsArray(value).length) continue;
            processCandidate(value, depth + 1, seen);
          }
        }

        seen.delete(candidate);
      };

      candidateModules.forEach(({ value }) => processCandidate(value));
      return memberships;
    };

    const listMemberships = collectListMemberships();

    const makeRow = (chat) => {
      if (!chat) return null;

      let serialized = {};
      try {
        serialized = typeof chat.serialize === "function" ? (chat.serialize() || {}) : {};
      } catch (_) {
        serialized = {};
      }

      const id = serializedId(serialized.id || chat.id);
      if (!id) return null;

      const lowerId = id.toLowerCase();
      const contact = getStoreContact(chat, id);
      const lastMessage = getLastMessage(chat, serialized);
      const isChannel = Boolean(chat.isChannel || serialized.isChannel || chat.newsletterMetadata || lowerId.includes("@newsletter"));
      const isGroup = Boolean(chat.isGroup || serialized.isGroup || chat.groupMetadata || lowerId.endsWith("@g.us"));
      const isBroadcast = Boolean(chat.isBroadcast || serialized.isBroadcast || lowerId.endsWith("@broadcast") || lowerId.includes("broadcast"));
      const listNames = Array.from(listMemberships.get(id) || []);
      const type = isChannel
        ? "other"
        : isGroup
          ? "group"
          : isBroadcast
            ? (lowerId === "status@broadcast" ? "other" : "list")
            : /@(c\.us|lid)$/.test(lowerId)
              ? "direct"
              : "other";
      const phone = getContactPhone(contact, id);
      const timestamp = number(chat.t || chat.timestamp || serialized.t || serialized.timestamp || lastMessage?.t || lastMessage?.timestamp);
      const name = firstText(
        chat.formattedTitle,
        serialized.formattedTitle,
        chat.name,
        serialized.name,
        contact?.formattedName,
        contact?.name,
        contact?.pushname,
        contact?.shortName,
        phone,
        id
      );
      const lastMessageBody = firstText(lastMessage?.body, lastMessage?.caption, lastMessage?.type);
      const isReadOnly = Boolean(chat.isReadOnly || serialized.isReadOnly || chat.groupMetadata?.announce);

      return {
        id,
        name,
        phone,
        type,
        isGroup: type === "group",
        isList: type === "list" || listNames.length > 0,
        isOther: type === "other",
        listNames,
        isArchived: Boolean(chat.archive || chat.archived || serialized.archive || serialized.archived),
        isPinned: Boolean(chat.pin || chat.pinned || serialized.pin || serialized.pinned),
        isMuted: Boolean(chat.mute?.expiration || chat.isMuted || serialized.isMuted),
        isReadOnly,
        unreadCount: number(chat.unreadCount || serialized.unreadCount),
        timestamp,
        lastMessageBody,
        sendable: Boolean(id && lowerId !== "status@broadcast" && !isReadOnly && type !== "other"),
      };
    };

    const rows = [];
    const chats = modelsArray(window.Store.Chat)
      .sort((a, b) => number(b?.t || b?.timestamp) - number(a?.t || a?.timestamp));

    for (const chat of chats) {
      if (rows.length >= rowLimit) break;
      try {
        const row = makeRow(chat);
        if (row?.id) rows.push(row);
      } catch (_) {}
    }

    return rows;
  }, maxRows);
}

async function loadWhatsAppPreviousChats(client, { limit = 1000 } = {}) {
  const maxRows = Math.min(Math.max(Number(limit) || 1000, 1), 5000);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const rows = await readWhatsAppChatsFromStore(client, maxRows);
      return { chats: rows, counts: countWhatsAppChatRows(rows) };
    } catch (err) {
      if (attempt === 3 || !isTransientWhatsAppFrameError(err)) throw err;
      log.warn(`WhatsApp chat store read interrupted, retrying (${attempt}/3):`, err.message);
      await delayMs(1200);
    }
  }

  throw new Error("Could not load previous chats.");
}

ipcMain.handle("whatsapp-load-chats", async (event, args = {}) => {
  try {
    const client = await ensureWhatsAppSenderClient(event.sender, { mode: "session" });
    const result = await loadWhatsAppPreviousChats(client, args);
    replyWhatsApp(event.sender, "whatsapp-chats", result);
    return { success: true, ...result };
  } catch (err) {
    const message = friendlyWhatsAppError(err);
    log.error("WhatsApp load previous chats failed:", err.stack || err.message || err);
    return { success: false, error: message, chats: [], counts: emptyWhatsAppChatCounts() };
  }
});

ipcMain.handle("whatsapp-disconnect", async () => {
  await closeActiveWhatsAppSenderClient();
  return { success: true };
});

async function runWhatsAppSender(event, payload = {}) {
  const {
    numbers = [],
    chatTargets = [],
    message,
    mediaPath,
    mediaPaths,
    keepSession = false,
  } = payload;

  const requestedDelayMin = Number(payload.delayMin);
  const requestedDelayMax = Number(payload.delayMax);
  const delayMin = Math.max(Number.isFinite(requestedDelayMin) ? requestedDelayMin : 10000, 0);
  const delayMax = Math.max(Number.isFinite(requestedDelayMax) ? requestedDelayMax : 20000, delayMin);
  const targets = buildWhatsAppRecipientTargets({ numbers, chatTargets });

  log.info("=== start-whatsapp fired ===");
  log.info("WhatsApp sender targets:", targets.length);

  if (!targets.length) {
    event.reply("whatsapp-error", { message: "Please provide at least one phone number or previous chat." });
    return;
  }

  const hadReusableClient = Boolean(activeClient && activeClientReady);
  const shouldKeepSession = Boolean(keepSession || hadReusableClient || targets.some((target) => target.type === "chat"));
  const messageText = String(message || "").trim();
  let attachments = [];

  try {
    attachments = await prepareWhatsAppSenderAttachments({ mediaPath, mediaPaths });
  } catch (err) {
    log.error("WhatsApp media prep error:", err.message);
    event.reply("whatsapp-error", { message: err.message });
    return;
  }

  let client;
  try {
    client = await ensureWhatsAppSenderClient(event.sender, { mode: "send" });
  } catch (err) {
    log.error("WhatsApp failed to start:", err.message);
    event.reply("whatsapp-error", { message: `WhatsApp failed to start: ${err.message}` });
    return;
  }

  const campaignResults = [];
  const replyResult = (count, target, status, success, chatId = "") => {
    const result = {
      phone: target.phone || target.raw || "",
      name: target.name || target.label || "",
      chatId: chatId || target.chatId || "",
      targetType: target.type,
      status,
      success,
    };
    campaignResults.push(result);
    event.reply("whatsapp-progress", {
      count,
      currentPhone: result.phone || result.chatId || result.name,
      currentName: result.name,
      chatId: result.chatId,
      targetType: result.targetType,
      status,
      success,
    });
  };

  try {
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      let statusText = "Sent Successfully";
      let isSuccess = false;
      let chatId = target.chatId || "";

      try {
        if (target.type === "number") {
          if (!target.phone || target.phone.length < 7) {
            statusText = "Invalid Number";
            replyResult(i + 1, target, statusText, false);
            continue;
          }

          const numberId = await client.getNumberId(target.phone);
          if (!numberId) {
            statusText = "Not on WhatsApp";
            replyResult(i + 1, target, statusText, false);
            continue;
          }
          chatId = numberId._serialized;
        }

        await sendPreparedWhatsAppMessage(client, chatId, messageText, attachments);
        isSuccess = true;
      } catch (sendErr) {
        log.error(`WhatsApp send error for ${target.label || target.phone || target.chatId}:`, sendErr.message);
        statusText = sendErr.message === "Empty message"
          ? "Empty Message"
          : `Failed: ${sendErr.message.substring(0, 50)}`;
      }

      replyResult(i + 1, target, statusText, isSuccess, chatId);

      if (i < targets.length - 1) {
        const waitMs = delayMin + Math.random() * (delayMax - delayMin);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    if (!shouldKeepSession) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await closeActiveWhatsAppSenderClient();
    }

    const sent = campaignResults.filter((result) => result.success).length;
    const failed = campaignResults.filter((result) => !result.success).length;
    event.reply("whatsapp-finished", {
      total: campaignResults.length,
      sent,
      failed,
      results: campaignResults,
      connected: Boolean(activeClient && activeClientReady),
    });
    log.info("WhatsApp sender campaign complete");
  } catch (err) {
    log.error("WhatsApp sender campaign failed:", err.message);
    if (!hadReusableClient) await closeActiveWhatsAppSenderClient();
    event.reply("whatsapp-error", { message: err.message });
  }
}

ipcMain.on('start-whatsapp', async (event, payload = {}) => {
    return runWhatsAppSender(event, payload);
    log.info('=== start-whatsapp fired ===');
    log.info('app.isPackaged:', app.isPackaged);
    log.info('process.resourcesPath:', process.resourcesPath);

    // ── Step 1: Resolve Chrome ──────────────────────────────────────────────
    const chromePath = getPackagedChromePath();
    log.info('Chrome path:', chromePath);
    log.info('Chrome exists:', chromePath ? fs.existsSync(chromePath) : false);

    if (!chromePath || !fs.existsSync(chromePath)) {
        log.error('Chrome not found');
        event.reply('whatsapp-error', {
            message: 'Google Chrome not found. Please install Chrome from https://www.google.com/chrome and try again.'
        });
        return;
    }

    // ── Step 2: Resolve whatsapp-web.js safely across dev + packaged ────────
    let WAClient, WALocalAuth, WAMessageMedia;
    try {
        // In packaged builds, node_modules lives in app.asar.unpacked
        // In dev, it's just next to electron_main.js
const possiblePaths = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'whatsapp-web.js', 'index.js'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'whatsapp-web.js'),
      ]
    : [
        path.join(__dirname, 'node_modules', 'whatsapp-web.js', 'index.js'),
        path.join(__dirname, 'node_modules', 'whatsapp-web.js'),
      ];

        let wwjsResolved = null;
        for (const p of possiblePaths) {
            const indexPath = p.endsWith('index.js') ? p : path.join(p, 'index.js');
            log.info('Checking wwjs path:', indexPath, '→ exists:', fs.existsSync(indexPath));
            if (fs.existsSync(indexPath)) {
                wwjsResolved = indexPath;
                break;
            }
        }

        if (!wwjsResolved) {
            throw new Error('whatsapp-web.js not found in any expected location');
        }
log.info('Using whatsapp-web.js from:', wwjsResolved);

const wwjs = require(wwjsResolved);


// Restore original NODE_PATH

        WAClient = wwjs.Client;
        WALocalAuth = wwjs.LocalAuth;
        WAMessageMedia = wwjs.MessageMedia;
    } catch (err) {
        log.error('Failed to load whatsapp-web.js:', err.message);
        event.reply('whatsapp-error', {
            message: `Failed to load WhatsApp module: ${err.message}`
        });
        return;
    }

    // Step 3: Prepare attachments
    const rawMediaPaths = Array.isArray(mediaPaths) ? mediaPaths : (mediaPath ? [mediaPath] : []);
    const selectedMediaPaths = [...new Set(
        rawMediaPaths
            .map(filePath => String(filePath || '').trim())
            .filter(Boolean)
    )];
    const attachments = [];

    for (const filePath of selectedMediaPaths) {
        log.info('Media path received:', filePath);
        if (!fs.existsSync(filePath)) {
            log.error('Media file not found:', filePath);
            event.reply('whatsapp-error', { message: `Media file not found: ${filePath}` });
            return;
        }

        try {
            const stat = fs.statSync(filePath);
            if (!stat.isFile()) {
                event.reply('whatsapp-error', { message: `Media path is not a file: ${filePath}` });
                return;
            }

            const b64Data = fs.readFileSync(filePath, { encoding: 'base64' });
            const mime = mimeTypes.lookup(filePath) || 'application/octet-stream';
            const filename = path.basename(filePath);
            const media = new WAMessageMedia(mime, b64Data, filename, stat.size);
            attachments.push({
                media,
                filename,
                mime,
                sendAsDocument: !/^(image|video|audio)\//i.test(mime),
            });
            log.info('Attachment ready:', filename, mime);
        } catch (err) {
            log.error('Media prep error:', err.message);
            event.reply('whatsapp-error', { message: `Failed to read media file: ${err.message}` });
            return;
        }
    }

    // ── Step 4: Setup auth path ──────────────────────────────────────────────
    const authPath = path.join(app.getPath('userData'), 'wwebjs_auth');
    try {
        if (!fs.existsSync(authPath)) fs.mkdirSync(authPath, { recursive: true });
        log.info('Auth path:', authPath);
    } catch (err) {
        log.error('Cannot create auth path:', err.message);
        event.reply('whatsapp-error', { message: `Cannot create auth directory: ${err.message}` });
        return;
    }

    // ── Step 5: Create client ────────────────────────────────────────────────
    log.info('Creating WhatsApp client...');
    let client;
    try {
      client = new WAClient({
    authStrategy: new WALocalAuth({
        clientId: 'main',
        dataPath: authPath,
    }),
    // ✅ Use a specific known working WhatsApp Web version
    webVersion: '2.3000.1015901620',
    webVersionCache: {
        type: 'remote',
        remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.3000.1015901620.html',
    },
    puppeteer: {
        executablePath: chromePath,
        headless: false,
        args: withQuietChromiumArgs([
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--disable-web-security',
            '--allow-running-insecure-content',
        ]),
    },
});
    } catch (err) {
        log.error('Failed to create WhatsApp client:', err.message);
        event.reply('whatsapp-error', { message: `Failed to create WhatsApp client: ${err.message}` });
        return;
    }

    client.on('loading_screen', (percent, message) => {
    log.info(`⏳ Loading WhatsApp: ${percent}% — ${message}`);
});

client.on('authenticated', () => {
    log.info('🔐 WhatsApp authenticated successfully');
});
client.on('loading_screen', (percent, message) => {
    log.info(`⏳ WhatsApp loading: ${percent}% — ${message}`);
    event.reply('whatsapp-loading', { percent, message });
});
client.on('auth_failure', (msg) => {
    log.error('❌ Auth failure:', msg);
});

    // ── Step 6: Wire up events ───────────────────────────────────────────────
    client.on('qr', (qr) => {
        log.info('QR code received');
        const QRCode = require('qrcode');
        QRCode.toDataURL(qr, (err, url) => {
            if (!err) event.reply('whatsapp-qr', url);
        });
    });

    client.on('auth_failure', (msg) => {
        log.error('Auth failure:', msg);
        // Clear corrupted session
        try {
            const sessionPath = path.join(authPath, 'session-main');
            if (fs.existsSync(sessionPath)) {
                fs.rmSync(sessionPath, { recursive: true, force: true });
                log.info('Cleared corrupted session at:', sessionPath);
            }
        } catch (e) {
            log.warn('Could not clear session:', e.message);
        }
        event.reply('whatsapp-error', { message: 'WhatsApp authentication failed. Please try again.' });
    });

    client.on('disconnected', (reason) => {
        log.warn('WhatsApp disconnected:', reason);
        event.reply('whatsapp-error', { message: `WhatsApp disconnected: ${reason}` });
    });

  client.on('ready', async () => {
    log.info('✅ WhatsApp client ready. Numbers to send:', numbers.length);
    log.info('Numbers list:', JSON.stringify(numbers));
    event.reply('whatsapp-progress', { count: 0, currentPhone: 'Connected' });
    const messageText = String(message || '').trim();
    const campaignResults = [];
    const replyResult = (count, currentPhone, status, success) => {
        const payload = {
            count,
            currentPhone,
            status,
            success,
        };
        campaignResults.push({
            phone: currentPhone,
            status,
            success,
        });
        event.reply('whatsapp-progress', payload);
    };

    for (let i = 0; i < numbers.length; i++) {
        const raw = numbers[i];
        const cleanNumber = String(raw).replace(/\D/g, '');
        let statusText = 'Sent Successfully';
        let isSuccess = false;

        log.info(`\n[${i + 1}/${numbers.length}] Raw: "${raw}" → Clean: "${cleanNumber}"`);

        // ── Guard: skip empty numbers ──────────────────────────────────────
        if (!cleanNumber || cleanNumber.length < 7) {
            log.warn(`  ⚠️ Skipping invalid number: "${cleanNumber}"`);
            statusText = 'Invalid Number';
            replyResult(i + 1, raw, statusText, false);
            continue;
        }

        try {
            log.info(`  🔍 Looking up: ${cleanNumber}`);
            const numberId = await client.getNumberId(cleanNumber);
            log.info(`  📋 getNumberId result:`, JSON.stringify(numberId));

            if (numberId) {
                const chatId = numberId._serialized;
                log.info(`  📨 Sending to chatId: ${chatId}`);
                log.info(`  Message: "${messageText}"`);
                log.info(`  Attachments: ${attachments.length}`);

                if (attachments.length) {
                    for (let mediaIndex = 0; mediaIndex < attachments.length; mediaIndex++) {
                        const attachment = attachments[mediaIndex];
                        const opts = {};
                        if (mediaIndex === 0 && messageText) opts.caption = messageText;
                        if (attachment.sendAsDocument) opts.sendMediaAsDocument = true;
                        log.info(`  Sending attachment ${mediaIndex + 1}/${attachments.length}: ${attachment.filename}`);
                        await client.sendMessage(chatId, attachment.media, opts);
                        if (mediaIndex < attachments.length - 1) {
                            await new Promise(r => setTimeout(r, 750));
                        }
                    }
                } else {
                    if (!messageText) {
                        log.warn('Message is empty; skipping send');
                        statusText = 'Empty Message';
                        replyResult(i + 1, raw, statusText, false);
                        continue;
                    }
                    await client.sendMessage(chatId, messageText);
                }

                isSuccess = true;
                log.info(`  ✅ Successfully sent to ${cleanNumber}`);
            } else {
                statusText = 'Not on WhatsApp';
                log.warn(`  ⚠️ Number not found on WhatsApp: ${cleanNumber}`);
            }
        } catch (sendErr) {
            log.error(`  ❌ Send error for ${cleanNumber}:`, sendErr.message);
            log.error(`  ❌ Stack:`, sendErr.stack);
            statusText = `Failed: ${sendErr.message.substring(0, 50)}`;
        }

        replyResult(i + 1, raw, statusText, isSuccess);

        // ── Delay between messages ─────────────────────────────────────────
        if (i < numbers.length - 1) {
            const waitMs = delayMin + Math.random() * (delayMax - delayMin);
            log.info(`  ⏳ Waiting ${(waitMs / 1000).toFixed(1)}s before next...`);
            await new Promise(r => setTimeout(r, waitMs));
        }
    }

    log.info('\n🏁 All messages processed.');
    await new Promise(r => setTimeout(r, 5000));
    log.info('🔌 Destroying client...');
    try { await client.destroy(); } catch (_) {}
    const sent = campaignResults.filter(result => result.success).length;
    const failed = campaignResults.filter(result => !result.success).length;
    event.reply('whatsapp-finished', {
        total: campaignResults.length,
        sent,
        failed,
        results: campaignResults,
    });
    log.info('✅ WhatsApp campaign complete.');
});

    // ── Step 7: Initialize with timeout ─────────────────────────────────────
    log.info('Calling client.initialize()...');

    const initTimeout = setTimeout(() => {
        log.error('client.initialize() timed out after 60s');
        event.reply('whatsapp-error', {
            message: 'WhatsApp browser took too long to open. Check that Chrome is installed and not blocked by antivirus.'
        });
        try { client.destroy(); } catch (_) {}
    }, 60000);

    try {
        await client.initialize();
        clearTimeout(initTimeout);
        log.info('client.initialize() resolved successfully');
    } catch (err) {
        clearTimeout(initTimeout);
        log.error('client.initialize() threw:', err.message);
        log.error('Stack:', err.stack);
        event.reply('whatsapp-error', {
            message: `WhatsApp failed to start: ${err.message}`
        });
    }
});

ipcMain.handle('open-media-dialog', async () => {
    const result = await dialog.showOpenDialog({
        title: 'Select Files & Media',
        filters: [
            {
                name: 'Files & Media',
                extensions: [
                    'jpg', 'jpeg', 'png',
                    'mp4', '3gp',
                    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
                    'txt', 'csv', 'zip',
                ],
            },
            { name: 'All Files', extensions: ['*'] },
        ],
        properties: ['openFile', 'multiSelections']
    });

    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths.map((filePath) => {
        let size = 0;
        try {
            size = fs.statSync(filePath).size;
        } catch (_) {}
        return {
            path: filePath,
            name: path.basename(filePath),
            size,
            mimeType: mimeTypes.lookup(filePath) || "",
        };
    });
});





// Save credentials
ipcMain.handle('save-email-credentials', async (event, creds) => {
    try {
        fs.writeFileSync(CREDS_PATH, JSON.stringify(creds, null, 2));
        console.log('✅ Credentials saved to:', CREDS_PATH);
        return true;
    } catch (err) {
        console.error('❌ Failed to save credentials:', err);
        return false;
    }
});

// Load credentials
ipcMain.handle('load-email-credentials', async () => {
    try {
        if (fs.existsSync(CREDS_PATH)) {
            const data = fs.readFileSync(CREDS_PATH, 'utf8');
            return JSON.parse(data);
        }
        return null;
    } catch (err) {
        console.error('❌ Failed to load credentials:', err);
        return null;
    }
});

// Open any file dialog (for attachments)
ipcMain.handle('open-any-file-dialog', async () => {
    const result = await dialog.showOpenDialog({
        title: 'Select Attachment',
        properties: ['openFile']
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
});

// Send email campaign
ipcMain.on('start-email-campaign', async (event, { emails, subject, body, attachmentPath, credentials }) => {
    console.log(`📧 Starting email campaign: ${emails.length} recipients`);

    // Create transporter
    const transporter = nodemailer.createTransport({
        host: credentials.host,
        port: credentials.port,
        secure: credentials.secure,
        auth: {
            user: credentials.user,
            pass: credentials.pass,
        },
    });

    // Verify connection first
    try {
        await transporter.verify();
        console.log('✅ SMTP connection verified');
    } catch (err) {
        console.error('❌ SMTP verification failed:', err.message);
        event.reply('email-error', { message: `SMTP connection failed: ${err.message}` });
        return;
    }

    // Build attachment if provided
    let attachments = [];
    if (attachmentPath && fs.existsSync(attachmentPath)) {
        attachments = [{ path: attachmentPath, filename: path.basename(attachmentPath) }];
        console.log(`📎 Attachment: ${path.basename(attachmentPath)}`);
    }

    // Send to each recipient
    for (let i = 0; i < emails.length; i++) {
        const email = emails[i];
        let statusText = 'Sent Successfully';
        let isSuccess = false;

        console.log(`\n📤 [${i+1}/${emails.length}] → ${email}`);

        try {
            await transporter.sendMail({
                from: credentials.user,
                to: email,
                subject: subject,
                html: body,
                attachments,
            });
            isSuccess = true;
            console.log(`   ✅ Sent`);
        } catch (err) {
            console.error(`   ❌ Failed:`, err.message);
            statusText = 'Failed to Send';
        }

        event.reply('email-progress', {
            count: i + 1,
            email,
            status: statusText,
            success: isSuccess,
        });

        // Delay between emails (3–7 seconds)
        if (i < emails.length - 1) {
            const delay = 3000 + Math.random() * 4000;
            console.log(`⏳ Waiting ${(delay/1000).toFixed(1)}s...`);
            await new Promise(r => setTimeout(r, delay));
        }
    }

    // Wait before closing
    await new Promise(r => setTimeout(r, 3000));
    event.reply('email-finished');
    console.log('🏁 Email campaign done.');
});

// ── Open log file location in Explorer ──────────────────────────────────────
ipcMain.handle('get-log-path', () => {
    return path.join(app.getPath('userData'), 'logs', 'app.log');
});

ipcMain.handle('read-log', () => {
    const logPath = path.join(app.getPath('userData'), 'logs', 'app.log');
    try {
        if (fs.existsSync(logPath)) {
            // Return last 200 lines only — avoid sending huge files to renderer
            const content = fs.readFileSync(logPath, 'utf8');
            const lines = content.split('\n');
            return {
                path: logPath,
                content: lines.slice(-200).join('\n'),
                totalLines: lines.length,
            };
        }
        return { path: logPath, content: 'Log file not found yet.', totalLines: 0 };
    } catch (err) {
        return { path: logPath, content: `Error reading log: ${err.message}`, totalLines: 0 };
    }
});

ipcMain.handle('open-log-folder', () => {
    const logDir = path.join(app.getPath('userData'), 'logs');
    require('electron').shell.openPath(logDir);
    return logDir;
});

// ── Write a manual test log entry to verify logging works ───────────────────
ipcMain.handle("open-external", async (_event, url) => {
  if (!url) return false;
  await shell.openExternal(url);
  return true;
});

ipcMain.handle("facebook-check-session", async (_event, args = {}) => {
  try {
    return await facebookService.checkSession(args);
  } catch (err) {
    log.error("Facebook check-session IPC error:", err.message);
    return { status: "login_error", loggedIn: false, error: err.message };
  }
});

ipcMain.handle("facebook-login", async (event, args = {}) => {
  log.info("Facebook login started");
  const sendStatus = (payload) => event.sender.send("facebook-login-status", payload);
  return await facebookService.login({
    email: String(args?.email || ""),
    password: String(args?.password || ""),
    onStatus: sendStatus,
  });
});

ipcMain.handle("facebook-open", async (_event, url) => {
  try {
    const currentUrl = await facebookService.openFacebook(url);
    return { success: true, url: currentUrl };
  } catch (err) {
    log.error("Facebook open failed:", err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("facebook-logout", async () => {
  return await facebookService.logout();
});

function sendIfAlive(webContents, channel, payload) {
  try {
    if (!webContents || webContents.isDestroyed?.()) return false;
    webContents.send(channel, payload);
    return true;
  } catch (err) {
    log.warn(`Could not send ${channel}:`, err.message);
    return false;
  }
}

ipcMain.handle("facebook-load-profiles", async () => {
  return facebookService.readProfiles();
});

ipcMain.handle("facebook-save-profiles", async (_event, profiles) => {
  return facebookService.replaceProfiles(Array.isArray(profiles) ? profiles : []);
});

ipcMain.handle("facebook-remove-profiles", async (_event, ids) => {
  return facebookService.removeProfiles(Array.isArray(ids) ? ids : []);
});

ipcMain.handle("facebook-open-profile-import-dialog", async () => {
  const result = await dialog.showOpenDialog({
    title: "Import Facebook Profiles",
    filters: [
      { name: "Profile files", extensions: ["csv", "xlsx", "xls", "json"] },
      { name: "All files", extensions: ["*"] },
    ],
    properties: ["openFile", "multiSelections"],
  });

  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle("facebook-open-media-dialog", async () => {
  const result = await dialog.showOpenDialog({
    title: "Attach Facebook Media",
    filters: [
      { name: "Images & Videos", extensions: ["jpg", "jpeg", "png", "gif", "webp", "mp4", "mov", "m4v", "webm"] },
      { name: "All files", extensions: ["*"] },
    ],
    properties: ["openFile", "multiSelections"],
  });

  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle("facebook-import-profiles", async (_event, filePaths) => {
  try {
    return facebookService.importProfiles(filePaths);
  } catch (err) {
    log.error("Facebook import failed:", err.message);
    return {
      totalRows: 0,
      imported: 0,
      duplicates: 0,
      invalid: 0,
      profiles: [],
      error: err.message,
    };
  }
});

ipcMain.handle("facebook-export-profiles", async (_event, { profiles, format } = {}) => {
  try {
    const safeFormat = ["csv", "xlsx", "json"].includes(format) ? format : "csv";
    const defaultPath = path.join(app.getPath("documents"), `facebook-profiles.${safeFormat}`);
    const result = await dialog.showSaveDialog({
      title: "Export Facebook Profiles",
      defaultPath,
      filters: [
        { name: "CSV", extensions: ["csv"] },
        { name: "Excel", extensions: ["xlsx"] },
        { name: "JSON", extensions: ["json"] },
      ],
    });

    if (result.canceled || !result.filePath) return { success: false, canceled: true };

    facebookService.exportProfiles(result.filePath, Array.isArray(profiles) ? profiles : [], safeFormat);
    log.info("Facebook profiles exported:", { format: safeFormat, count: profiles?.length || 0 });
    return { success: true, filePath: result.filePath };
  } catch (err) {
    log.error("Facebook export failed:", err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("facebook-export-pages", async (_event, { pages, format } = {}) => {
  try {
    const safeFormat = ["csv", "xlsx", "json"].includes(format) ? format : "csv";
    const defaultPath = path.join(app.getPath("documents"), `facebook-pages.${safeFormat}`);
    const result = await dialog.showSaveDialog({
      title: "Export Facebook Pages",
      defaultPath,
      filters: [
        { name: "CSV", extensions: ["csv"] },
        { name: "Excel", extensions: ["xlsx"] },
        { name: "JSON", extensions: ["json"] },
      ],
    });

    if (result.canceled || !result.filePath) return { success: false, canceled: true };

    facebookService.exportPages(result.filePath, Array.isArray(pages) ? pages : [], safeFormat);
    log.info("Facebook pages exported:", { format: safeFormat, count: pages?.length || 0 });
    return { success: true, filePath: result.filePath };
  } catch (err) {
    log.error("Facebook pages export failed:", err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.on("facebook-start-collection", async (event, args = {}) => {
  try {
    const result = await facebookService.startCollection(args, (progress) => {
      event.sender.send("facebook-collection-progress", progress);
    });
    event.sender.send("facebook-collection-result", result);
  } catch (err) {
    log.error("Facebook start-collection IPC error:", err.message);
    event.sender.send("facebook-collection-result", {
      success: false,
      error: err.message,
      profiles: [],
    });
  }
});

ipcMain.handle("facebook-stop-collection", async () => {
  return facebookService.stopCollection();
});

ipcMain.on("facebook-start-page-search", async (event, args = {}) => {
  const sender = event.sender;
  try {
    const result = await facebookService.startPageSearch(args, (progress) => {
      sendIfAlive(sender, "facebook-page-search-progress", progress);
    });
    sendIfAlive(sender, "facebook-page-search-result", result);
  } catch (err) {
    log.error("Facebook start-page-search IPC error:", err.message);
    sendIfAlive(sender, "facebook-page-search-result", {
      success: false,
      error: err.message,
      pages: Array.isArray(args.existingPages) ? args.existingPages : [],
    });
  }
});

ipcMain.handle("facebook-stop-page-search", async () => {
  return facebookService.stopPageSearch();
});

async function runFacebookMessaging(event, args = {}) {
  try {
    const result = await facebookService.startMessaging(args, (progress) => {
      event.sender.send("facebook-message-progress", progress);
    });
    event.sender.send("facebook-message-result", result);
  } catch (err) {
    log.error("Facebook send-messages IPC error:", err.message);
    event.sender.send("facebook-message-result", {
      success: false,
      error: err.message,
      profiles: Array.isArray(args.profiles) ? args.profiles : [],
    });
  }
}

ipcMain.on("facebook-send-messages", runFacebookMessaging);
ipcMain.on("facebook-send-message", runFacebookMessaging);

ipcMain.handle("facebook-stop-messaging", async () => {
  return facebookService.stopMessaging();
});

function currentWhatsAppWebhookLocalUrl() {
  return whatsappCrmServer?.localUrl || whatsappCrmService.sanitizedSettings()?.webhook?.localUrl || "";
}

async function startNgrokWebhookTunnel(args = {}) {
  const localUrl = currentWhatsAppWebhookLocalUrl();
  const tunnel = await ngrokTunnelService.start({
    ...args,
    localUrl,
  });
  let settings = null;
  let webhookHealth = null;

  if (tunnel.webhookUrl) {
    settings = whatsappCrmService.saveSettings({
      webhook: { publicUrl: tunnel.webhookUrl },
    });
    webhookHealth = whatsappCrmService.webhookHealth();
  }

  broadcastWhatsAppCrmUpdate({
    type: "ngrok-tunnel",
    tunnel,
    settings,
    webhookHealth,
  });

  return { success: true, tunnel, settings, webhookHealth };
}

async function autoStartNgrokWebhookTunnel(reason = "auto") {
  const localUrl = currentWhatsAppWebhookLocalUrl();
  const status = ngrokTunnelService.status();

  if (!localUrl) {
    log.warn("ngrok tunnel auto-start skipped: WhatsApp CRM local webhook is not running.");
    return status;
  }
  if (status.running || status.starting) return status;
  if (!status.authtokenConfigured) {
    log.info("ngrok tunnel auto-start skipped: no auth token configured.");
    return status;
  }

  try {
    log.info(`Starting ngrok tunnel automatically (${reason}).`);
    const result = await startNgrokWebhookTunnel();
    return result.tunnel;
  } catch (err) {
    const tunnel = ngrokTunnelService.status();
    broadcastWhatsAppCrmUpdate({ type: "ngrok-tunnel", tunnel });
    log.warn("ngrok tunnel auto-start failed:", err.message);
    return tunnel;
  }
}

ipcMain.handle("whatsapp-crm", async (_event, payload = {}) => {
  const action = String(payload.action || "");
  const args = payload.args || {};

  try {
    switch (action) {
      case "getSettings":
        return { success: true, settings: whatsappCrmService.sanitizedSettings() };
      case "saveSettings":
        return { success: true, settings: whatsappCrmService.saveSettings(args) };
      case "testConnection":
        return await whatsappCrmService.testConnection();
      case "sendMessage":
        return await whatsappCrmService.sendMessage(args);
      case "sendTemplate":
        return await whatsappCrmService.sendTemplate(args);
      case "getApiUsage":
        return { success: true, apiUsage: await whatsappCrmService.getApiUsage(args) };
      case "updateBusinessProfilePicture":
        return await whatsappCrmService.updateBusinessProfilePicture(args);
      case "getWebhookHealth":
        return { success: true, webhookHealth: whatsappCrmService.webhookHealth() };
      case "checkWebhookReachability":
        return await whatsappCrmService.checkWebhookReachability();
      case "sendWebhookTestMessage":
        return await whatsappCrmService.sendWebhookTestMessage(args);
      case "getNgrokTunnel":
        return { success: true, tunnel: ngrokTunnelService.status() };
      case "saveNgrokTunnel":
        return { success: true, tunnel: ngrokTunnelService.saveSettings(args) };
      case "startNgrokTunnel":
        return await startNgrokWebhookTunnel(args);
      case "stopNgrokTunnel": {
        const tunnel = await ngrokTunnelService.stop();
        broadcastWhatsAppCrmUpdate({ type: "ngrok-tunnel", tunnel });
        return { success: true, tunnel };
      }
      case "getConversations":
        return { success: true, conversations: whatsappCrmService.listConversations(args) };
      case "ensureConversation":
        return { success: true, ...whatsappCrmService.ensureConversation(args) };
      case "getMessages":
        return {
          success: true,
          messages: whatsappCrmService.getMessages(args.conversationId),
          notes: whatsappCrmService.getNotes(args.conversationId),
        };
      case "updateConversation":
        return { success: true, conversation: whatsappCrmService.updateConversation(args.conversationId, args.patch || {}) };
      case "removeConversations":
        return { success: true, ...whatsappCrmService.removeConversations(args.ids || args.id || []) };
      case "addNote":
        return { success: true, note: whatsappCrmService.addNote(args.conversationId, args) };
      case "getContacts":
        return { success: true, contacts: whatsappCrmService.listContacts(args) };
      case "saveContact":
        return { success: true, ...whatsappCrmService.saveContact(args) };
      case "removeContacts":
        return { success: true, ...whatsappCrmService.removeContacts(args.ids || args.id || []) };
      case "importContacts":
        return { success: true, ...whatsappCrmService.importContactsRows(args.rows || []) };
      case "exportContacts": {
        const safeFormat = ["csv", "xlsx", "json"].includes(args.format) ? args.format : "csv";
        const result = await dialog.showSaveDialog({
          title: "Export WhatsApp Contacts",
          defaultPath: path.join(app.getPath("documents"), `whatsapp-contacts.${safeFormat}`),
          filters: [
            { name: "CSV", extensions: ["csv"] },
            { name: "Excel", extensions: ["xlsx"] },
            { name: "JSON", extensions: ["json"] },
          ],
        });

        if (result.canceled || !result.filePath) return { success: true, canceled: true };
        const saved = whatsappCrmService.saveExportToFile(result.filePath, {
          ids: Array.isArray(args.ids) ? args.ids : [],
          format: safeFormat,
        });
        return { success: true, ...saved };
      }
      case "getTemplates":
        return { success: true, templates: whatsappCrmService.listTemplates() };
      case "saveTemplate":
        return { success: true, template: whatsappCrmService.saveTemplate(args) };
      case "getCampaigns":
        return { success: true, campaigns: whatsappCrmService.listCampaigns(args) };
      case "createCampaign":
        return { success: true, campaign: whatsappCrmService.createCampaign(args) };
      case "runCampaignNow":
        return await whatsappCrmService.runCampaignNow(args.id || args.campaignId);
      case "cancelCampaign":
        return { success: true, campaign: whatsappCrmService.cancelCampaign(args.id || args.campaignId) };
      case "removeCampaign":
        return { success: true, ...whatsappCrmService.removeCampaign(args.id || args.campaignId) };
      case "runDueCampaigns":
        return await whatsappCrmService.runDueCampaigns(args);
      case "getAutomationRules":
        return { success: true, rules: whatsappCrmService.listAutomationRules() };
      case "saveAutomationRules":
        return { success: true, rules: whatsappCrmService.saveAutomationRules(args.rules || args) };
      case "getAnalytics":
        return { success: true, analytics: whatsappCrmService.analytics(args) };
      case "manualChatLink":
        return { success: true, url: whatsappCrmService.manualChatLink(args) };
      case "openManualChat": {
        const url = whatsappCrmService.manualChatLink(args);
        await shell.openExternal(url);
        return { success: true, url };
      }
      default:
        return { success: false, error: `Unknown WhatsApp CRM action: ${action}` };
    }
  } catch (err) {
    log.error("WhatsApp CRM IPC error:", err.message);
    return {
      success: false,
      error: err.message,
      requiresTemplate: Boolean(err.requiresTemplate),
      reason: err.reason || null,
      help: err.help || null,
      status: err.status || null,
    };
  }
});

ipcMain.handle('test-log', () => {
    log.info('=== Manual log test triggered from renderer ===');
    log.info('userData path:', app.getPath('userData'));
    log.info('isPackaged:', app.isPackaged);
    log.info('resourcesPath:', process.resourcesPath);
    log.info('Chrome path:', getPackagedChromePath());
    log.info('Chrome exists:', (() => {
        const p = getPackagedChromePath();
        return p ? fs.existsSync(p) : false;
    })());
    return 'Log test written — check the log viewer';
});
