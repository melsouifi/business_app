const { app, BrowserWindow, ipcMain, shell, safeStorage, Notification, nativeImage } = require("electron");
const path = require("path");
const dns = require("dns");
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
  buildWhatsAppDirectChatIdCandidates,
  buildWhatsAppRecipientTargets,
  firstWhatsAppPhoneCandidate,
  isSendableChatId,
  normalizePhone,
  preferWhatsAppDirectMediaSendChatIds,
  preferWhatsAppDirectSendChatIds,
  serializedId,
} = require("./scrapers/whatsapp/whatsappSenderUtils");
const { applyQuietElectronLogging, withQuietChromiumArgs } = require("./helpers/chromiumFlags");
const {
  createUsageQuota,
  isTrialLimitError,
  serializeLimitError,
} = require("./scrapers/trialUsageMain");

if (process.platform === "win32") {
  app.setAppUserModelId("com.business.finder");
}

applyQuietElectronLogging(app);
log.initialize({ preload: true });

try {
  dns.setDefaultResultOrder?.("ipv4first");
} catch (_) {
  // Older Electron/Node builds may not expose configurable DNS ordering.
}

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
  beforeOutboundMessage: async ({ input }) => {
    const context = rememberTrialContext(input?.trialContext || latestTrialContext);
    const quota = createTrialQuota(context, "whatsappMessagesToday", mainWindow?.webContents);
    return quota.take(1);
  },
  releaseOutboundMessage: async (reservation) => {
    const context = rememberTrialContext(reservation?.trialContext || latestTrialContext);
    const quota = createTrialQuota(context, "whatsappMessagesToday", mainWindow?.webContents);
    return quota.refund(reservation);
  },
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
let latestTrialContext = null;

function rememberTrialContext(context = {}) {
  if (context?.uid && context?.idToken) latestTrialContext = { ...context };
  return latestTrialContext;
}

function sendTrialLimitReached(sender, err) {
  const payload = serializeLimitError(err);
  if (!payload) return;
  try {
    const target = sender && !sender.isDestroyed?.() ? sender : mainWindow?.webContents;
    if (target && !target.isDestroyed?.()) target.send("trial-limit-reached", payload);
  } catch (sendErr) {
    log.warn("Could not send trial limit notice:", sendErr.message);
  }
}

function trialLimitResult(err, fallbackResults = {}) {
  return {
    success: false,
    error: err?.message || "Free trial limit reached.",
    trialLimit: serializeLimitError(err),
    ...fallbackResults,
  };
}

function createTrialQuota(context, feature, sender) {
  const safeContext = rememberTrialContext(context);
  return createUsageQuota(safeContext, feature, {
    onLimitReached: (err) => sendTrialLimitReached(sender, err),
  });
}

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

const MAPS_RESULT_SCROLL_OPTIONS = {
  maxScrolls: 160,
  stableLimit: 8,
  scrollDelayMinMs: 900,
  scrollDelayMaxMs: 1600,
  initialWaitMs: 1200,
  finalWaitMs: 1200,
};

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
    const googleLeadQuota = createTrialQuota(params.trialContext, "googleMapsLeads", event.sender);
    await googleLeadQuota.assertAvailable();
    const detailTrialOptions = {
      reserveItem: () => googleLeadQuota.take(1),
      releaseItem: (reservation) => googleLeadQuota.refund(reservation),
    };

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
          ...MAPS_RESULT_SCROLL_OPTIONS,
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
            ...detailTrialOptions,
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
                ...MAPS_RESULT_SCROLL_OPTIONS,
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
                ...detailTrialOptions,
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
      if (isTrialLimitError(err)) sendTrialLimitReached(event.sender, err);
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
        trialLimit: serializeLimitError(err),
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
        ...MAPS_RESULT_SCROLL_OPTIONS,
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
          await scrapeManyCities(page, batch[j], {
            ...MAPS_RESULT_SCROLL_OPTIONS,
            shouldStop: () => !isScraping,
          });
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
    const rows = Array.isArray(data) ? data : (Array.isArray(data?.rows) ? data.rows : []);
    const result = await scrapeWebsites(rows);

    return result; // already structured correctly
  } catch (err) {
    if (isTrialLimitError(err)) {
      sendTrialLimitReached(event.sender, err);
      return [trialLimitResult(err, { url: "" })];
    }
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
let activeClientInitRequiresSend = false;
let activeClientInitRequiresMedia = false;
let activeWhatsAppSenderRun = null;
let senderWhatsAppModule = null;

const WHATSAPP_SENDER_INIT_TIMEOUT_MS = 120000;
const WHATSAPP_SENDER_SCHEDULE_NOTICE_MS = 30000;
const WHATSAPP_WEB_HOST = "web.whatsapp.com";
const WHATSAPP_SENDER_DNS_CHECK_TTL_MS = 30000;
const WHATSAPP_SENDER_MEDIA_CHAT_WARMUP_DELAY_MS = 120;
const WHATSAPP_SENDER_IMAGE_OPTIMIZE_MIN_BYTES = 128 * 1024;
const WHATSAPP_SENDER_IMAGE_OPTIMIZE_MAX_DIMENSION = 1280;
const WHATSAPP_SENDER_IMAGE_OPTIMIZE_JPEG_QUALITY = 74;
const WHATSAPP_SENDER_IMAGE_OPTIMIZE_MIN_GAIN_RATIO = 0.98;
const WHATSAPP_UI_FALLBACK_CHAT_TIMEOUT_MS = 45000;
const WHATSAPP_UI_FALLBACK_SEND_SETTLE_MS = 3500;
let lastWhatsAppWebDnsCheck = { checkedAt: 0, ok: false, promise: null };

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
  let LoadUtils = null;
  try {
    const packageRoot = path.dirname(resolvedPath);
    const utilsPath = path.join(packageRoot, "src", "util", "Injected", "Utils.js");
    if (fs.existsSync(utilsPath)) {
      LoadUtils = require(utilsPath).LoadUtils;
    }
  } catch (err) {
    log.warn("Could not load whatsapp-web.js utility injector:", err.message);
  }
  senderWhatsAppModule = {
    Client: wwjs.Client,
    LocalAuth: wwjs.LocalAuth,
    MessageMedia: wwjs.MessageMedia,
    LoadUtils,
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

function getSenderWebCachePath() {
  const cachePath = path.join(app.getPath("userData"), "wwebjs_cache");
  if (!fs.existsSync(cachePath)) fs.mkdirSync(cachePath, { recursive: true });
  return cachePath;
}

function describeWhatsAppState(state) {
  const normalized = String(state || "").trim().toUpperCase();
  switch (normalized) {
    case "DEPRECATED_VERSION":
      return "WhatsApp Web rejected this browser version. Restart the app so it can load the latest WhatsApp Web.";
    case "CONFLICT":
      return "WhatsApp Web is open somewhere else. Please choose 'Use Here' in the browser window or close the other session.";
    case "PROXYBLOCK":
      return "WhatsApp Web is blocked by the current network or proxy.";
    case "TOS_BLOCK":
    case "SMB_TOS_BLOCK":
      return "WhatsApp blocked this account from WhatsApp Web.";
    case "TIMEOUT":
      return "WhatsApp Web timed out while connecting. Check the internet connection and try again.";
    default:
      return normalized ? `WhatsApp Web state: ${normalized}` : "";
  }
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

function isWhatsAppWebNetworkError(err) {
  if (!err) return false;
  const code = String(err.code || err.errno || "").toUpperCase();
  const message = String(err.message || err.originalMessage || err || "");
  return (
    code === "WHATSAPP_WEB_UNREACHABLE" ||
    code === "ENOTFOUND" ||
    code === "EAI_AGAIN" ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "ENETUNREACH" ||
    code === "EHOSTUNREACH" ||
    /web\.whatsapp\.com/i.test(message) && /net::ERR_|ENOTFOUND|getaddrinfo|EAI_AGAIN|timed out|timeout|proxy|firewall/i.test(message) ||
    /net::ERR_(NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|CONNECTION_TIMED_OUT|TIMED_OUT|CONNECTION_RESET|NETWORK_CHANGED|ADDRESS_UNREACHABLE)/i.test(message)
  );
}

function describeWhatsAppWebNetworkError(err) {
  if (!isWhatsAppWebNetworkError(err)) return "";

  const code = String(err?.code || err?.errno || "").toUpperCase();
  const message = String(err?.message || err?.originalMessage || err || "");
  if (code === "WHATSAPP_WEB_UNREACHABLE" && message) return message;

  let reason = "Network connection failed";
  if (code === "ENOTFOUND" || /ERR_NAME_NOT_RESOLVED|ENOTFOUND|getaddrinfo/i.test(message)) {
    reason = "DNS lookup failed";
  } else if (code === "EAI_AGAIN" || /EAI_AGAIN/i.test(message)) {
    reason = "DNS lookup timed out";
  } else if (/ERR_INTERNET_DISCONNECTED/i.test(message)) {
    reason = "Internet is disconnected";
  } else if (/ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|proxy/i.test(message)) {
    reason = "Proxy or VPN connection failed";
  } else if (code === "ETIMEDOUT" || /ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT|timed out|timeout/i.test(message)) {
    reason = "Connection timed out";
  } else if (code === "ECONNRESET" || /ERR_CONNECTION_RESET|socket hang up/i.test(message)) {
    reason = "Connection was interrupted";
  } else if (/ERR_NETWORK_CHANGED/i.test(message)) {
    reason = "Network changed while WhatsApp was loading";
  } else if (/ERR_ADDRESS_UNREACHABLE|ENETUNREACH|EHOSTUNREACH/i.test(message)) {
    reason = "Network route was unavailable";
  }

  return `Cannot reach WhatsApp Web (${WHATSAPP_WEB_HOST}). ${reason}. Check internet, DNS, VPN, proxy, or firewall, then retry.`;
}

function createWhatsAppWebConnectionError(sourceErr) {
  const err = new Error(describeWhatsAppWebNetworkError(sourceErr) ||
    `Cannot reach WhatsApp Web (${WHATSAPP_WEB_HOST}). Check internet, DNS, VPN, proxy, or firewall, then retry.`);
  err.code = "WHATSAPP_WEB_UNREACHABLE";
  err.cause = sourceErr;
  return err;
}

function lookupWhatsAppWebHost() {
  return new Promise((resolve, reject) => {
    dns.lookup(WHATSAPP_WEB_HOST, { family: 4 }, (lookupErr, address, family) => {
      if (!lookupErr && address) {
        resolve({ address, family });
        return;
      }

      dns.resolve4(WHATSAPP_WEB_HOST, (resolveErr, addresses = []) => {
        const address4 = Array.isArray(addresses) ? addresses.find(Boolean) : "";
        if (!resolveErr && address4) {
          resolve({ address: address4, family: 4 });
          return;
        }
        reject(lookupErr || resolveErr || new Error(`Could not resolve ${WHATSAPP_WEB_HOST}`));
      });
    });
  });
}

async function assertWhatsAppWebReachable() {
  const now = Date.now();
  if (lastWhatsAppWebDnsCheck.ok && now - lastWhatsAppWebDnsCheck.checkedAt < WHATSAPP_SENDER_DNS_CHECK_TTL_MS) {
    return;
  }

  if (!lastWhatsAppWebDnsCheck.promise) {
    lastWhatsAppWebDnsCheck.promise = lookupWhatsAppWebHost()
      .then((result) => {
        lastWhatsAppWebDnsCheck = { checkedAt: Date.now(), ok: true, promise: null };
        log.info(`WhatsApp Web DNS resolved ${WHATSAPP_WEB_HOST} -> ${result.address}`);
      })
      .catch((err) => {
        lastWhatsAppWebDnsCheck = { checkedAt: Date.now(), ok: false, promise: null };
        throw createWhatsAppWebConnectionError(err);
      });
  }

  return lastWhatsAppWebDnsCheck.promise;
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
    // Force whatsapp-web.js to load the live Web app instead of its stale default pin.
    webVersion: null,
    webVersionCache: {
      type: "local",
      path: getSenderWebCachePath(),
      strict: false,
    },
    userAgent: false,
    authTimeoutMs: 120000,
    takeoverOnConflict: true,
    takeoverTimeoutMs: 10000,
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

  client.on("change_state", (state) => {
    const message = describeWhatsAppState(state);
    log.info(`WhatsApp sender state: ${state}`);
    if (message) replyWhatsApp(sender, "whatsapp-loading", { state, message });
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
      activeClientInitRequiresSend = false;
      activeClientInitRequiresMedia = false;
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
  activeClientInitRequiresSend = false;
  activeClientInitRequiresMedia = false;

  if (!client) return;
  try {
    client.__senderClosing = true;
    await client.destroy();
  } catch (err) {
    log.warn("Could not destroy WhatsApp sender client:", err.message);
  }
}

async function exposeWhatsAppSenderStore(client) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    return { ready: false, reason: "browser page missing" };
  }

  try {
    const result = await page.evaluate(() => {
      const req = (name) => {
        try {
          return typeof window.require === "function" ? window.require(name) : null;
        } catch (_) {
          return null;
        }
      };
      const collections = req("WAWebCollections") || {};
      const store = window.Store && typeof window.Store === "object" ? window.Store : {};
      window.Store = store;
      const hadShim = Boolean(store.__gmSenderStoreShimVersion);

      const assign = (key, value) => {
        if (!store[key] && value) store[key] = value;
      };

      assign("Chat", collections.Chat);
      assign("Contact", collections.Contact);
      assign("Label", collections.Label);
      assign("Msg", collections.Msg);
      assign("GroupMetadata", collections.GroupMetadata || collections.WAWebGroupMetadataCollection);
      assign("WidFactory", req("WAWebWidFactory"));
      assign("FindOrCreateChat", req("WAWebFindChatAction"));
      assign("ChatGetters", req("WAWebChatGetters"));
      assign("SendMessage", req("WAWebSendMsgChatAction"));
      assign("LidUtils", req("WAWebApiContact") || req("WAWebLidMigrationUtils"));
      assign("OpaqueData", req("WAWebMediaOpaqueData"));
      assign("MediaPrep", req("WAWebPrepRawMedia"));
      assign("MediaObject", req("WAWebMediaStorage"));
      assign("MediaTypes", req("WAWebMmsMediaTypes"));
      assign("MediaDataUtils", req("WAWebMediaDataUtils"));
      assign("MediaUpload", req("WAWebMediaMmsV4Upload"));
      assign("BlobCache", req("WAWebMediaInMemoryBlobCache"));
      assign("WAWebNewsletterMetadataCollection", collections.WAWebNewsletterCollection);
      assign("ChannelUtils", req("WAWebLoadNewsletterPreviewChatAction"));

      if (!store.QueryExist) {
        const queryExists = req("WAWebQueryExistsJob");
        if (queryExists?.queryWidExists) {
          store.QueryExist = (wid) => queryExists.queryWidExists(wid);
        }
      }

      const ready = Boolean(store.Chat?.getModelsArray && store.WidFactory?.createWid);
      if (ready && !hadShim) store.__gmSenderStoreShimVersion = 1;
      return { ready, applied: ready && !hadShim };
    });

    if (result.applied) {
      log.info("WhatsApp sender Store compatibility shim applied");
    }
    return result;
  } catch (err) {
    return { ready: false, reason: err.message || "Store compatibility shim failed" };
  }
}

async function getWhatsAppSenderRuntimeHealth(client, { requireSend = true, requireMedia = false } = {}) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    return { ready: false, missing: ["browser page"] };
  }

  await exposeWhatsAppSenderStore(client);

  try {
    return await page.evaluate((requirements) => {
      const needsSendRuntime = Boolean(requirements?.requireSend || requirements?.requireMedia);
      const needsMediaRuntime = Boolean(requirements?.requireMedia);
      const missing = [];
      const state = window.AuthStore?.AppState?.state || window.Store?.AppState?.state || "";
      const version = window.Debug?.VERSION || "";
      const hasFunction = (value, path) => {
        if (typeof value !== "function") missing.push(path);
      };

      hasFunction(window.Store?.Chat?.getModelsArray, "Store.Chat.getModelsArray");

      if (needsSendRuntime) {
        hasFunction(window.Store?.Chat?.get, "Store.Chat.get");
        hasFunction(window.Store?.WidFactory?.createWid, "Store.WidFactory.createWid");
        hasFunction(window.Store?.QueryExist, "Store.QueryExist");
        hasFunction(window.Store?.FindOrCreateChat?.findOrCreateLatestChat, "Store.FindOrCreateChat.findOrCreateLatestChat");
        hasFunction(window.Store?.ChatGetters?.getIsNewsletter, "Store.ChatGetters.getIsNewsletter");
        hasFunction(window.Store?.ChatGetters?.getIsBroadcast, "Store.ChatGetters.getIsBroadcast");
        hasFunction(window.Store?.SendMessage?.addAndSendMsgToChat, "Store.SendMessage.addAndSendMsgToChat");
        hasFunction(window.WWebJS?.getChat, "WWebJS.getChat");
        hasFunction(window.WWebJS?.sendMessage, "WWebJS.sendMessage");
        hasFunction(window.WWebJS?.sendSeen, "WWebJS.sendSeen");
      }

      if (needsMediaRuntime) {
        hasFunction(window.WWebJS?.processMediaData, "WWebJS.processMediaData");
        hasFunction(window.WWebJS?.mediaInfoToFile, "WWebJS.mediaInfoToFile");
        hasFunction(window.Store?.OpaqueData?.createFromData, "Store.OpaqueData.createFromData");
        hasFunction(window.Store?.MediaPrep?.prepRawMedia, "Store.MediaPrep.prepRawMedia");
        hasFunction(window.Store?.MediaObject?.getOrCreateMediaObject, "Store.MediaObject.getOrCreateMediaObject");
        hasFunction(window.Store?.MediaTypes?.msgToMediaType, "Store.MediaTypes.msgToMediaType");
        hasFunction(window.Store?.MediaTypes?.castToV4, "Store.MediaTypes.castToV4");
        hasFunction(window.Store?.MediaDataUtils?.shouldUseMediaCache, "Store.MediaDataUtils.shouldUseMediaCache");
        hasFunction(window.Store?.MediaUpload?.uploadMedia, "Store.MediaUpload.uploadMedia");
        hasFunction(window.Store?.BlobCache?.InMemoryMediaBlobCache?.put, "Store.BlobCache.InMemoryMediaBlobCache.put");
      }

      const fatalStates = new Set(["DEPRECATED_VERSION", "PROXYBLOCK", "TOS_BLOCK", "SMB_TOS_BLOCK"]);
      const waitingStates = new Set(["OPENING", "UNLAUNCHED", "PAIRING", "UNPAIRED", "UNPAIRED_IDLE"]);
      const normalizedState = String(state || "").toUpperCase();
      return {
        ready: missing.length === 0 && !fatalStates.has(normalizedState) && !waitingStates.has(normalizedState),
        fatal: fatalStates.has(normalizedState),
        missing,
        state,
        version,
      };
    }, { requireSend: Boolean(requireSend), requireMedia: Boolean(requireMedia) });
  } catch (err) {
    return { ready: false, missing: [err.message || "runtime check failed"] };
  }
}

function isMissingWhatsAppSenderUtilities(health) {
  return (health?.missing || []).some((item) => String(item || "").startsWith("WWebJS."));
}

async function injectWhatsAppSenderUtilities(client) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    return { injected: false, reason: "browser page missing" };
  }

  const { LoadUtils } = loadSenderWhatsAppModule();
  if (typeof LoadUtils !== "function") {
    return { injected: false, reason: "whatsapp-web.js utility injector is unavailable" };
  }

  try {
    await exposeWhatsAppSenderStore(client);
    const storeReady = await page.evaluate(() => Boolean(
      window.Store?.Chat?.getModelsArray &&
      window.Store?.Chat?.get &&
      window.Store?.WidFactory?.createWid &&
      window.Store?.FindOrCreateChat?.findOrCreateLatestChat &&
      window.Store?.ChatGetters?.getIsNewsletter &&
      window.Store?.ChatGetters?.getIsBroadcast &&
      window.Store?.SendMessage?.addAndSendMsgToChat
    ));

    if (!storeReady) {
      return { injected: false, deferred: true, reason: "WhatsApp Store is not ready yet" };
    }

    await page.evaluate(LoadUtils);
    return { injected: true };
  } catch (err) {
    return { injected: false, reason: err.message || "utility injection failed" };
  }
}

async function restoreWhatsAppSenderUtilitiesIfMissing(client, health, { requireMedia = false } = {}) {
  if (!isMissingWhatsAppSenderUtilities(health)) {
    return { health, attempted: false };
  }

  const injection = await injectWhatsAppSenderUtilities(client);
  if (injection.injected) {
    log.info("WhatsApp sender utility runtime restored");
    return {
      health: await getWhatsAppSenderRuntimeHealth(client, { requireSend: true, requireMedia }),
      attempted: true,
    };
  }

  if (!injection.deferred) {
    log.warn("Could not restore WhatsApp sender utility runtime:", injection.reason);
  }

  return { health, attempted: !injection.deferred };
}

async function patchWhatsAppSenderRuntime(client) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    return { patched: false, reason: "browser page missing" };
  }

  await exposeWhatsAppSenderStore(client);

  try {
    return await page.evaluate(() => {
      if (!window.WWebJS || !window.Store?.WidFactory || !window.Store?.Chat) {
        return { patched: false, deferred: true, reason: "WhatsApp sender runtime is not ready" };
      }

      if (window.WWebJS.__gmSenderPatchVersion >= 9) {
        return { patched: true, alreadyPatched: true };
      }

      const originalGetChat = window.WWebJS.__gmSenderOriginalGetChat || window.WWebJS.getChat;
      window.WWebJS.__gmSenderOriginalGetChat = originalGetChat;
      const serializedId = (value) => {
        if (!value) return "";
        if (typeof value === "string") return value;
        if (typeof value._serialized === "string") return value._serialized;
        if (typeof value.id === "string") return value.id;
        if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
        if (value.user && value.server) return `${value.user}@${value.server}`;
        if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
        if (typeof value.toString === "function") {
          const text = value.toString();
          if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
        }
        return "";
      };
      const modelsArray = (collection) => {
        try {
          if (Array.isArray(collection)) return collection;
          if (collection instanceof Set) return Array.from(collection.values());
          if (collection instanceof Map) return Array.from(collection.values());
          if (typeof collection?.getModelsArray === "function") return collection.getModelsArray() || [];
          if (Array.isArray(collection?._models)) return collection._models;
          if (Array.isArray(collection?.models)) return collection.models;
          if (collection?._models && typeof collection._models === "object") return Object.values(collection._models).filter(Boolean);
          if (collection?.models && typeof collection.models === "object") return Object.values(collection.models).filter(Boolean);
        } catch (_) {}
        return [];
      };
      const hasChatId = (chat) => Boolean(serializedId(chat?.id));
      const normalizePhone = (value) => String(value || "").replace(/\D/g, "");
      const phoneFromDirectId = (value) => {
        const id = serializedId(value);
        return /@(c\.us|s\.whatsapp\.net)$/i.test(id) ? normalizePhone(id.split("@")[0]) : "";
      };
      const directAliasValues = (chat) => [
        chat?.id,
        chat?.contact?.id,
        chat?.contact?.phoneNumber,
        chat?.contact?.number,
        chat?.contact?.userid,
        chat?.contact?.phone,
        chat?.__x_contact?.id,
        chat?.__x_contact?.phoneNumber,
        chat?.__x_contact?.number,
        chat?.__x_contact?.userid,
        chat?.__x_contact?.phone,
      ];
      const directRuntimePreference = (value, preferredValue = "") => {
        const id = serializedId(value).toLowerCase();
        const preferred = serializedId(preferredValue).toLowerCase();
        if (id && preferred && id === preferred) return -1;
        if (/@c\.us$/.test(id)) return 0;
        if (/@s\.whatsapp\.net$/.test(id)) return 1;
        if (/@lid$/.test(id)) return 2;
        return 3;
      };
      const resolveDirectRuntimeIds = async (value) => {
        const baseId = serializedId(value);
        const ids = [];
        const seen = new Set();
        const add = (entry) => {
          const id = serializedId(entry);
          if (!id || !/@(c\.us|lid|s\.whatsapp\.net)$/i.test(id)) return;
          const key = id.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          ids.push(id);

          if (/@(c\.us|s\.whatsapp\.net)$/i.test(id)) {
            const phone = normalizePhone(id.split("@")[0]);
            if (phone.length >= 7) {
              add(`${phone}@c.us`);
              add(`${phone}@s.whatsapp.net`);
            }
          }
        };
        const addKnownDirectIds = (entry, depth = 0, seenObjects = new WeakSet()) => {
          const id = serializedId(entry);
          if (id) add(id);
          if (!entry || typeof entry !== "object" || depth > 3 || seenObjects.has(entry)) return;
          seenObjects.add(entry);

          if (Array.isArray(entry)) {
            entry.forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
          } else if (entry instanceof Set) {
            Array.from(entry.values()).forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
          } else if (entry instanceof Map) {
            Array.from(entry.values()).forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
          } else {
            let serialized = {};
            try {
              serialized = typeof entry.serialize === "function" ? (entry.serialize() || {}) : {};
            } catch (_) {
              serialized = {};
            }
            const keys = [
              "_serialized",
              "serialized",
              "wid",
              "id",
              "lid",
              "phone",
              "pn",
              "jid",
              "contact",
              "contactId",
              "phoneNumber",
              "number",
              "userid",
              "chat",
              "chatId",
              "userWid",
            ];
            for (const key of keys) {
              addKnownDirectIds(entry[key], depth + 1, seenObjects);
              addKnownDirectIds(serialized[key], depth + 1, seenObjects);
            }
          }

          seenObjects.delete(entry);
        };
        const addQueryExistAliases = async (wid) => {
          if (!wid || !window.Store?.QueryExist) return;
          try {
            const result = await window.Store.QueryExist(wid);
            addKnownDirectIds(result);
          } catch (_) {}
        };

        add(baseId);
        if (!baseId || !/@(c\.us|lid|s\.whatsapp\.net)$/i.test(baseId)) {
          return ids;
        }

        let wid = null;
        try {
          wid = window.Store.WidFactory.createWid(baseId);
        } catch (_) {}

        await addQueryExistAliases(wid);

        try {
          const pair = await window.WWebJS?.enforceLidAndPnRetrieval?.(baseId);
          add(pair?.lid);
          add(pair?.phone);
        } catch (_) {}

        if (wid && window.Store?.LidUtils) {
          try {
            if (/@lid$/i.test(baseId) || wid.server === "lid") {
              add(window.Store.LidUtils.getPhoneNumber?.(wid));
            } else {
              add(window.Store.LidUtils.getCurrentLid?.(wid));
            }
          } catch (_) {}
        }

        await addQueryExistAliases(wid);

        return ids.sort((a, b) => directRuntimePreference(a, baseId) - directRuntimePreference(b, baseId));
      };
      const matchesChatId = (chat, targetId) => {
        if (!hasChatId(chat)) return false;
        const target = String(targetId || "").toLowerCase();
        if (!target) return false;
        const ids = directAliasValues(chat).map(serializedId).filter(Boolean);
        if (ids.some((id) => id.toLowerCase() === target)) return true;

        const targetPhone = phoneFromDirectId(target);
        if (!targetPhone) return false;

        const phones = [
          chat?.contact?.number,
          chat?.contact?.userid,
          chat?.__x_contact?.number,
          chat?.__x_contact?.userid,
          ...ids.map(phoneFromDirectId),
        ].map(normalizePhone).filter(Boolean);
        return phones.includes(targetPhone);
      };
      const firstValidChat = (...values) => {
        for (const value of values.flat(Infinity)) {
          if (hasChatId(value)) return value;
          if (hasChatId(value?.chat)) return value.chat;
        }
        return null;
      };
      const findStoreChat = async (chatId, isChannel) => {
        const targetId = serializedId(chatId);
        if (!targetId) return null;

        if (isChannel) {
          try {
            const chatWid = window.Store.WidFactory.createWid(targetId);
            let channel = window.Store.WAWebNewsletterMetadataCollection?.get?.(targetId);
            if (!channel && window.Store.ChannelUtils?.loadNewsletterPreviewChat) {
              await window.Store.ChannelUtils.loadNewsletterPreviewChat(targetId);
              channel = await window.Store.WAWebNewsletterMetadataCollection?.find?.(chatWid);
            }
            return firstValidChat(channel);
          } catch (_) {
            return null;
          }
        }

        const lookupIds = /@(c\.us|lid|s\.whatsapp\.net)$/i.test(targetId)
          ? await resolveDirectRuntimeIds(targetId)
          : [targetId];
        const allLookupIds = lookupIds.length ? lookupIds : [targetId];
        let fallbackDirectChat = null;

        for (const lookupId of allLookupIds) {
          let wid = null;
          try {
            wid = window.Store.WidFactory.createWid(lookupId);
          } catch (_) {}

          const directCandidates = [];
          try { directCandidates.push(window.Store.Chat.get?.(wid)); } catch (_) {}
          try { directCandidates.push(window.Store.Chat.get?.(lookupId)); } catch (_) {}
          try { directCandidates.push(await window.Store.Chat.find?.(wid)); } catch (_) {}
          try { directCandidates.push(await window.Store.Chat.find?.(lookupId)); } catch (_) {}
          try { directCandidates.push(await window.Store.FindOrCreateChat?.findOrCreateLatestChat?.(wid)); } catch (_) {}

          const directChat = firstValidChat(directCandidates);
          if (directChat) {
            if (!fallbackDirectChat) fallbackDirectChat = directChat;
            if (matchesChatId(directChat, lookupId) || matchesChatId(directChat, targetId)) return directChat;
          }
        }

        for (const chat of modelsArray(window.Store.Chat)) {
          if (allLookupIds.some((lookupId) => matchesChatId(chat, lookupId)) || matchesChatId(chat, targetId)) {
            return chat;
          }
        }

        return fallbackDirectChat || null;
      };

      window.WWebJS.getChat = async (chatId, { getAsModel = true } = {}) => {
        const id = serializedId(chatId);
        const isChannel = /@\w*newsletter\b/i.test(id);
        const chat = await findStoreChat(id, isChannel);
        if (chat) {
          return getAsModel
            ? await window.WWebJS.getChatModel(chat, { isChannel })
            : chat;
        }

        if (typeof originalGetChat !== "function") return null;

        const fallbackChat = await originalGetChat(chatId, { getAsModel });
        if (!fallbackChat) return null;
        return getAsModel || hasChatId(fallbackChat) ? fallbackChat : null;
      };

      const directId = (value) => {
        const id = serializedId(value);
        return /@(c\.us|lid|s\.whatsapp\.net)$/i.test(id) ? id : "";
      };
      const phoneDirectId = (value) => {
        const id = directId(value);
        return /@(c\.us|s\.whatsapp\.net)$/i.test(id) ? id : "";
      };
      const cloneSendOptionsWithoutPreferredChatId = (options = {}) => {
        if (!options || typeof options !== "object") return options;
        const next = { ...options };
        const extraOptions = next.extraOptions && typeof next.extraOptions === "object"
          ? { ...next.extraOptions }
          : null;
        if (extraOptions && Object.prototype.hasOwnProperty.call(extraOptions, "__gmPreferredChatId")) {
          delete extraOptions.__gmPreferredChatId;
          if (Object.keys(extraOptions).length) next.extraOptions = extraOptions;
          else delete next.extraOptions;
        }
        return next;
      };
      const idsMatch = (first, second) => {
        const firstId = serializedId(first).toLowerCase();
        const secondId = serializedId(second).toLowerCase();
        return Boolean(firstId && secondId && firstId === secondId);
      };
      const phoneDigitsFromValue = (value) => {
        const directPhone = phoneFromDirectId(value);
        if (directPhone) return directPhone;
        const id = serializedId(value);
        if (!id || /@lid$/i.test(id)) return "";
        return normalizePhone(id);
      };
      const phoneIdsMatch = (first, second) => {
        const firstPhone = phoneDigitsFromValue(first);
        const secondPhone = phoneDigitsFromValue(second);
        return Boolean(firstPhone && secondPhone && firstPhone.length >= 7 && firstPhone === secondPhone);
      };
      const preferredDirectIdForChat = async (chat, preferredChatId) => {
        const preferredId = directId(preferredChatId);
        const currentId = directId(chat?.id);
        if (!preferredId || !currentId) return "";
        if (preferredId.toLowerCase() === currentId.toLowerCase()) return "";

        if (phoneIdsMatch(preferredId, currentId)) return preferredId;

        let preferredWid = null;
        try {
          preferredWid = window.Store.WidFactory.createWid(preferredId);
        } catch (_) {
          preferredWid = null;
        }
        if (!preferredWid) return "";

        try {
          const pair = await window.WWebJS?.enforceLidAndPnRetrieval?.(preferredId);
          if (idsMatch(pair?.lid, currentId) || idsMatch(pair?.phone, currentId) || idsMatch(pair?.pn, currentId)) {
            return preferredId;
          }
          if (idsMatch(pair?.lid, preferredId) && phoneIdsMatch(pair?.phone || pair?.pn, currentId)) {
            return preferredId;
          }
        } catch (_) {}

        try {
          const linkedLid = window.Store.LidUtils?.getCurrentLid?.(preferredWid);
          if (serializedId(linkedLid).toLowerCase() === currentId.toLowerCase()) return preferredId;
        } catch (_) {}

        try {
          const preferredPhone = window.Store.LidUtils?.getPhoneNumber?.(preferredWid);
          if (idsMatch(preferredPhone, currentId) || phoneIdsMatch(preferredPhone, currentId)) return preferredId;
        } catch (_) {}

        try {
          const linkedPhone = window.Store.LidUtils?.getPhoneNumber?.(chat.id);
          if (serializedId(linkedPhone).toLowerCase() === preferredId.toLowerCase()) return preferredId;
        } catch (_) {}

        try {
          const queryResult = await window.Store.QueryExist?.(preferredWid);
          const resolvedIds = [
            queryResult,
            queryResult?.wid,
            queryResult?.id,
            queryResult?.jid,
            queryResult?.lid,
            queryResult?.phone,
            queryResult?.pn,
          ].map(serializedId).filter(Boolean);
          if (resolvedIds.some((id) => idsMatch(id, currentId) || idsMatch(id, preferredId))) return preferredId;
          if (resolvedIds.some((id) => phoneIdsMatch(id, currentId) || phoneIdsMatch(id, preferredId))) return preferredId;
        } catch (_) {}

        return "";
      };
      const replaceChatIdDuringSend = async (chat, preferredChatId, send) => {
        const preferredId = await preferredDirectIdForChat(chat, preferredChatId);
        if (!preferredId) return await send();

        let preferredWid = null;
        try {
          preferredWid = window.Store.WidFactory.createWid(preferredId);
        } catch (_) {
          preferredWid = null;
        }
        if (!preferredWid) return await send();

        const originalId = chat.id;
        const originalXId = chat.__x_id;
        const originalDataId = chat._data?.id;
        let changed = false;
        try {
          chat.id = preferredWid;
          if (Object.prototype.hasOwnProperty.call(chat, "__x_id")) chat.__x_id = preferredWid;
          if (chat._data && Object.prototype.hasOwnProperty.call(chat._data, "id")) chat._data.id = preferredWid;
          changed = serializedId(chat.id).toLowerCase() === preferredId.toLowerCase();
        } catch (_) {
          changed = false;
        }

        if (!changed) return await send();

        try {
          return await send();
        } finally {
          try { chat.id = originalId; } catch (_) {}
          try {
            if (Object.prototype.hasOwnProperty.call(chat, "__x_id")) chat.__x_id = originalXId;
          } catch (_) {}
          try {
            if (chat._data && Object.prototype.hasOwnProperty.call(chat._data, "id")) chat._data.id = originalDataId;
          } catch (_) {}
        }
      };
      const originalSendMessage = window.WWebJS.__gmSenderOriginalSendMessage || window.WWebJS.sendMessage;
      window.WWebJS.__gmSenderOriginalSendMessage = originalSendMessage;
      if (typeof originalSendMessage === "function") {
        window.WWebJS.sendMessage = async function sendMessageWithPreferredPhoneId(chat, content, options = {}) {
          const preferredChatId = options?.extraOptions?.__gmPreferredChatId;
          const nextOptions = cloneSendOptionsWithoutPreferredChatId(options);
          return await replaceChatIdDuringSend(chat, preferredChatId, () =>
            originalSendMessage.call(this, chat, content, nextOptions)
          );
        };
      }

      const stripPrivateMediaModelId = (message) => {
        if (!message || typeof message !== "object") return false;
        if (!Object.prototype.hasOwnProperty.call(message, "__x_id")) return false;
        delete message.__x_id;
        return !Object.prototype.hasOwnProperty.call(message, "__x_id");
      };

      const senderModule = window.Store.SendMessage;
      if (typeof senderModule?.addAndSendMsgToChat === "function") {
        const originalAddAndSendMsgToChat = senderModule.__gmSenderOriginalAddAndSendMsgToChat ||
          senderModule.addAndSendMsgToChat;
        senderModule.__gmSenderOriginalAddAndSendMsgToChat = originalAddAndSendMsgToChat;
        senderModule.addAndSendMsgToChat = function addAndSendMsgToChatWithoutMediaModelId(chat, message, ...args) {
          stripPrivateMediaModelId(message);
          return originalAddAndSendMsgToChat.call(this, chat, message, ...args);
        };
      }

      window.WWebJS.__gmSenderPatchVersion = 9;
      return { patched: true };
    });
  } catch (err) {
    return { patched: false, reason: err.message || "runtime patch failed" };
  }
}

function isRecoverableWhatsAppSenderRuntimeError(err) {
  const message = String(err?.message || err || "");
  return (
    /Cannot read properties of undefined \(reading ['"]getChat['"]\)/i.test(message) ||
    /Cannot read properties of undefined \(reading ['"](createFromData|prepRawMedia|getOrCreateMediaObject|msgToMediaType|castToV4|shouldUseMediaCache|uploadMedia|InMemoryMediaBlobCache|put)['"]\)/i.test(message) ||
    /Data passed to getter must include an id property/i.test(message) ||
    /WWebJS\.(getChat|sendMessage|sendSeen|processMediaData|mediaInfoToFile)/i.test(message) ||
    /Store\.(FindOrCreateChat|ChatGetters|SendMessage|WidFactory|QueryExist|OpaqueData|MediaPrep|MediaObject|MediaTypes|MediaDataUtils|MediaUpload|BlobCache)/i.test(message)
  );
}

function isWhatsAppLidChatTableError(err) {
  const message = String(err?.message || err?.originalMessage || err || "");
  return /lid is missing in chat table|no lid for user|could not resolve .*chat.*lid|resolve this chat'?s lid/i.test(message);
}

function isWhatsAppMediaSendError(err) {
  if (err?.code === "WHATSAPP_MEDIA_NOT_CONFIRMED") return true;
  const message = String(err?.message || err || "");
  return /Data passed to getter must include an id property|media-fault|media upload|media message|upload failed|media entry|filehash|processMediaData|prepRawMedia|OpaqueData|MediaPrep|MediaObject|MediaTypes|MediaDataUtils|MediaUpload|mediaInfoToFile|Invalid media type|mime|mimetype|Blob|FileReader|ArrayBuffer|Failed to execute ['"]atob['"]|did not confirm/i
    .test(message);
}

function isWhatsAppInlineMediaConfirmationError(err) {
  if (err?.code === "WHATSAPP_MEDIA_NOT_CONFIRMED") return true;
  const message = String(err?.message || err || "");
  return /Data passed to getter must include an id property|did not confirm/i.test(message);
}

async function ensureWhatsAppSenderClient(sender, { mode = "session", requireMedia = false } = {}) {
  const needsSendRuntime = mode === "send";
  const needsMediaRuntime = needsSendRuntime && Boolean(requireMedia);

  if (activeClient && activeClientReady) {
    let health = await getWhatsAppSenderRuntimeHealth(activeClient, {
      requireSend: needsSendRuntime,
      requireMedia: needsMediaRuntime,
    });
    if (needsSendRuntime && !health.ready) {
      ({ health } = await restoreWhatsAppSenderUtilitiesIfMissing(activeClient, health, {
        requireMedia: needsMediaRuntime,
      }));
    }
    if (!health.ready) {
      log.warn("WhatsApp sender client was connected but sender runtime was incomplete:", health.missing.join(", "));
      await closeActiveWhatsAppSenderClient();
    } else {
      if (needsSendRuntime) {
        const patch = await patchWhatsAppSenderRuntime(activeClient);
        if (patch.patched && !patch.alreadyPatched) {
          log.info("WhatsApp sender chat resolver patched");
        } else if (!patch.patched && !patch.deferred) {
          log.warn("Could not patch WhatsApp sender chat resolver:", patch.reason);
        }
      }
      replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
      return activeClient;
    }
  }

  if (activeClientInitPromise) {
    const client = await activeClientInitPromise;
    if (!needsSendRuntime || (activeClientInitRequiresSend && (!needsMediaRuntime || activeClientInitRequiresMedia))) {
      replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
      return client;
    }

    let health = await getWhatsAppSenderRuntimeHealth(client, {
      requireSend: true,
      requireMedia: needsMediaRuntime,
    });
    if (!health.ready) {
      ({ health } = await restoreWhatsAppSenderUtilitiesIfMissing(client, health, {
        requireMedia: needsMediaRuntime,
      }));
    }
    if (health.ready) {
      if (needsSendRuntime) {
        const patch = await patchWhatsAppSenderRuntime(client);
        if (patch.patched && !patch.alreadyPatched) {
          log.info("WhatsApp sender chat resolver patched");
        } else if (!patch.patched && !patch.deferred) {
          log.warn("Could not patch WhatsApp sender chat resolver:", patch.reason);
        }
      }
      replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
      return client;
    }

    log.warn("WhatsApp sender client initialized for chats but sender runtime was incomplete:", health.missing.join(", "));
    await closeActiveWhatsAppSenderClient();
  }

  await assertWhatsAppWebReachable();

  log.info("Creating WhatsApp sender client");
  const client = createSenderWhatsAppClient(sender);
  activeClient = client;
  activeClientReady = false;
  activeClientInitRequiresSend = needsSendRuntime;
  activeClientInitRequiresMedia = needsMediaRuntime;

  const initPromise = new Promise((resolve, reject) => {
    let settled = false;
    let initTimeout = null;
    let readyPoll = null;
    let readyPollInFlight = false;
    let utilityInjectionAttempted = false;
    let lastRuntimeMissing = [];
    let lastRuntimeState = "";
    let lastRuntimeVersion = "";
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (initTimeout) clearTimeout(initTimeout);
      if (readyPoll) clearInterval(readyPoll);
      fn(value);
    };
    const markReady = (source) => {
      log.info(`WhatsApp sender client ready (${source})`);
      activeClientReady = true;
      replyWhatsApp(sender, "whatsapp-progress", { count: 0, currentPhone: "Connected", mode });
      finish(resolve, client);
    };
    const checkPageReadiness = async (source = "chat store fallback") => {
      if (settled || readyPollInFlight) return;
      readyPollInFlight = true;
      try {
        let health = await getWhatsAppSenderRuntimeHealth(client, {
          requireSend: needsSendRuntime,
          requireMedia: needsMediaRuntime,
        });
        if (needsSendRuntime && !health.ready && isMissingWhatsAppSenderUtilities(health) && !utilityInjectionAttempted) {
          const restored = await restoreWhatsAppSenderUtilitiesIfMissing(client, health, {
            requireMedia: needsMediaRuntime,
          });
          utilityInjectionAttempted = restored.attempted;
          health = restored.health;
        }
        lastRuntimeMissing = health.missing || [];
        lastRuntimeState = health.state || lastRuntimeState;
        lastRuntimeVersion = health.version || lastRuntimeVersion;
        if (health.fatal) {
          const message = describeWhatsAppState(health.state) || `WhatsApp Web state: ${health.state}`;
          finish(reject, new Error(message));
          return;
        }
        if (health.ready) {
          if (needsSendRuntime) {
            const patch = await patchWhatsAppSenderRuntime(client);
            if (patch.patched && !patch.alreadyPatched) {
              log.info("WhatsApp sender chat resolver patched");
            } else if (!patch.patched && !patch.deferred) {
              log.warn("Could not patch WhatsApp sender chat resolver:", patch.reason);
            }
          }
          markReady(source);
        }
      } finally {
        readyPollInFlight = false;
      }
    };

    initTimeout = setTimeout(() => {
      const detailParts = [];
      if (lastRuntimeState) detailParts.push(describeWhatsAppState(lastRuntimeState) || `State: ${lastRuntimeState}`);
      if (lastRuntimeVersion) detailParts.push(`Version: ${lastRuntimeVersion}`);
      if (lastRuntimeMissing.length) detailParts.push(`Missing: ${lastRuntimeMissing.join(", ")}`);
      const detail = detailParts.length ? ` ${detailParts.join(". ")}.` : "";
      finish(reject, new Error(`WhatsApp browser took too long to finish loading sender functions.${detail}`));
    }, WHATSAPP_SENDER_INIT_TIMEOUT_MS);
    initTimeout.unref?.();

    readyPoll = setInterval(checkPageReadiness, 1500);
    readyPoll.unref?.();

    client.once("ready", () => {
      checkPageReadiness("ready event");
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
    checkPageReadiness();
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
    if (activeClientInitPromise === initPromise) {
      activeClientInitPromise = null;
      activeClientInitRequiresSend = false;
      activeClientInitRequiresMedia = false;
    }
  }
}

function shouldSendWhatsAppAttachmentAsDocument(mime) {
  const normalizedMime = String(mime || "").toLowerCase();
  return !/^(image|video|audio)\//i.test(normalizedMime);
}

function isWhatsAppOptimizableImage(mime) {
  return /^image\/(jpe?g|png)$/i.test(String(mime || "").trim());
}

function jpgFilenameForWhatsAppImage(filename) {
  const parsed = path.parse(filename || "image");
  const base = parsed.name || "image";
  return `${base}.jpg`;
}

function optimizeWhatsAppSenderImage(filePath, { mime, filename, size } = {}) {
  const originalSize = Number(size || 0);
  if (!isWhatsAppOptimizableImage(mime)) return null;
  if (originalSize > 0 && originalSize < WHATSAPP_SENDER_IMAGE_OPTIMIZE_MIN_BYTES) return null;
  if (!nativeImage || typeof nativeImage.createFromPath !== "function") return null;

  try {
    const sourceImage = nativeImage.createFromPath(filePath);
    if (!sourceImage || sourceImage.isEmpty?.()) return null;

    const sourceSize = sourceImage.getSize?.() || {};
    const width = Number(sourceSize.width || 0);
    const height = Number(sourceSize.height || 0);
    if (!width || !height) return null;

    const maxDimension = Math.max(width, height);
    const shouldResize = maxDimension > WHATSAPP_SENDER_IMAGE_OPTIMIZE_MAX_DIMENSION;
    const outputImage = shouldResize
      ? sourceImage.resize({
          width: Math.max(1, Math.round(width * WHATSAPP_SENDER_IMAGE_OPTIMIZE_MAX_DIMENSION / maxDimension)),
          height: Math.max(1, Math.round(height * WHATSAPP_SENDER_IMAGE_OPTIMIZE_MAX_DIMENSION / maxDimension)),
          quality: "good",
        })
      : sourceImage;
    const optimizedBuffer = outputImage.toJPEG(WHATSAPP_SENDER_IMAGE_OPTIMIZE_JPEG_QUALITY);
    if (!Buffer.isBuffer(optimizedBuffer) || optimizedBuffer.length <= 0) return null;
    if (originalSize > 0 && optimizedBuffer.length >= originalSize * WHATSAPP_SENDER_IMAGE_OPTIMIZE_MIN_GAIN_RATIO) {
      return null;
    }

    const optimizedSize = outputImage.getSize?.() || {};
    return {
      buffer: optimizedBuffer,
      mime: "image/jpeg",
      filename: jpgFilenameForWhatsAppImage(filename),
      size: optimizedBuffer.length,
      originalSize,
      originalWidth: width,
      originalHeight: height,
      width: Number(optimizedSize.width || 0) || width,
      height: Number(optimizedSize.height || 0) || height,
    };
  } catch (err) {
    log.warn(`WhatsApp image optimization skipped for ${filename || filePath}:`, err.message || err);
    return null;
  }
}

function isWhatsAppInlineMediaAttachment(attachment) {
  return Boolean(attachment && !attachment.sendAsDocument && !shouldSendWhatsAppAttachmentAsDocument(attachment.mime));
}

function canUseFastWhatsAppInlineMediaPath(attachments = []) {
  return attachments.length > 0 && attachments.every(isWhatsAppInlineMediaAttachment);
}

function shouldPreflightWhatsAppChatBeforeSend(chatId, attachments = []) {
  if (!canUseFastWhatsAppInlineMediaPath(attachments)) return true;
  return /@lid$/i.test(serializedId(chatId));
}

function shouldWarmUpWhatsAppChatForMediaSend(chatId, attachments = []) {
  if (!canUseFastWhatsAppInlineMediaPath(attachments)) return true;
  return /@lid$/i.test(serializedId(chatId));
}

function orderWhatsAppMediaSendCandidateChatIds(chatIds = []) {
  const mediaDirectIds = preferWhatsAppDirectMediaSendChatIds(chatIds);
  const mediaDirectRank = new Map(
    mediaDirectIds.map((chatId, index) => [serializedId(chatId).toLowerCase(), index])
  );
  const fallbackRank = mediaDirectIds.length;
  const rank = (value) => {
    const key = serializedId(value).toLowerCase();
    return mediaDirectRank.has(key) ? mediaDirectRank.get(key) : fallbackRank;
  };

  return chatIds.slice().sort((a, b) => rank(a) - rank(b));
}

function chooseWhatsAppRuntimeChatId(requestedChatId, runtimeChatId, { preferMediaChatId = false } = {}) {
  const requested = serializedId(requestedChatId);
  const runtime = serializedId(runtimeChatId);
  if (!isSendableChatId(runtime)) return requested;
  if (!requested || !isSendableChatId(requested)) return runtime;

  if (isWhatsAppDirectChatId(requested) && isWhatsAppDirectChatId(runtime)) {
    if (/@lid$/i.test(requested) && /@(c\.us|s\.whatsapp\.net)$/i.test(runtime)) {
      return requested;
    }

    if (preferMediaChatId) {
      return requested;
    }

    const orderedChatIds = preferWhatsAppDirectSendChatIds([runtime, requested]);
    return orderedChatIds[0] || runtime;
  }

  return runtime;
}

function withWhatsAppPreferredChatId(options = {}, chatId = "") {
  const preferredChatId = serializedId(chatId);
  if (!isWhatsAppDirectChatId(preferredChatId)) return options;

  return {
    ...options,
    extra: {
      ...(options.extra || {}),
      __gmPreferredChatId: preferredChatId,
    },
  };
}

async function warmUpWhatsAppChatForMediaSend(client, chatId) {
  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    return { warmed: false, reason: "browser page missing" };
  }

  try {
    return await page.evaluate(async (targetChatId, settleDelayMs) => {
      const serializedId = (value) => {
        if (!value) return "";
        if (typeof value === "string") return value;
        if (typeof value._serialized === "string") return value._serialized;
        if (typeof value.id === "string") return value.id;
        if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
        if (value.user && value.server) return `${value.user}@${value.server}`;
        if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
        if (typeof value.toString === "function") {
          const text = value.toString();
          if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
        }
        return "";
      };
      const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const id = serializedId(targetChatId);
      if (!id) return { warmed: false, reason: "missing chat id" };

      let wid = null;
      try {
        wid = window.Store?.WidFactory?.createWid?.(id);
      } catch (_) {
        wid = null;
      }

      if (wid && window.Store?.QueryExist) {
        try {
          await window.Store.QueryExist(wid);
        } catch (_) {}
      }

      try {
        await window.WWebJS?.enforceLidAndPnRetrieval?.(id);
      } catch (_) {}

      const chat = await window.WWebJS?.getChat?.(id, { getAsModel: false });
      if (!chat) return { warmed: false, reason: "chat not found" };

      try {
        await window.Store?.Cmd?.openChatBottom?.({ chat });
        await delay(Math.max(0, Number(settleDelayMs) || 0));
      } catch (_) {}

      if (wid && window.Store?.QueryExist) {
        try {
          await window.Store.QueryExist(wid);
        } catch (_) {}
      }

      return {
        warmed: true,
        chatId: serializedId(chat.id),
        requestedChatId: id,
      };
    }, chatId, WHATSAPP_SENDER_MEDIA_CHAT_WARMUP_DELAY_MS);
  } catch (err) {
    return { warmed: false, reason: err.message || "chat warmup failed" };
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
    if (stat.size <= 0) throw new Error(`Media file is empty: ${filePath}`);

    const mime = mimeTypes.lookup(filePath) || "application/octet-stream";
    const filename = path.basename(filePath);
    const optimizedImage = optimizeWhatsAppSenderImage(filePath, { mime, filename, size: stat.size });
    const mediaMime = optimizedImage?.mime || mime;
    const mediaFilename = optimizedImage?.filename || filename;
    const mediaSize = optimizedImage?.size || stat.size;
    const b64Data = optimizedImage
      ? optimizedImage.buffer.toString("base64")
      : fs.readFileSync(filePath, { encoding: "base64" });
    const media = new WAMessageMedia(mediaMime, b64Data, mediaFilename, mediaSize);
    const sendAsDocument = shouldSendWhatsAppAttachmentAsDocument(mediaMime);
    attachments.push({
      media,
      filePath,
      filename: mediaFilename,
      originalFilename: filename,
      mime: mediaMime,
      originalMime: mime,
      size: mediaSize,
      originalSize: stat.size,
      optimized: Boolean(optimizedImage),
      sendAsDocument,
    });
    if (optimizedImage) {
      log.info(
        `WhatsApp sender optimized image ${filename}: ${stat.size} -> ${mediaSize} bytes ` +
        `(${optimizedImage.originalWidth}x${optimizedImage.originalHeight} -> ${optimizedImage.width}x${optimizedImage.height})`
      );
    }
    log.info("WhatsApp sender attachment ready:", mediaFilename, mediaMime, sendAsDocument ? "document" : "inline");
  }

  return attachments;
}

async function sendWhatsAppSenderAttachment(client, chatId, attachment, opts) {
  const sendOnce = async (sendOpts = {}) => {
    const { assumeSentWhenUnconfirmed, ...whatsAppSendOpts } = sendOpts;
    const sent = await client.sendMessage(chatId, attachment.media, whatsAppSendOpts);
    if (!sent) {
      if (assumeSentWhenUnconfirmed) {
        log.warn(`WhatsApp did not return a message model for ${attachment.filename}; treating inline media as sent to avoid duplicate retries.`);
        return sent;
      }
      const err = new Error("WhatsApp did not confirm the media message was sent.");
      err.code = "WHATSAPP_MEDIA_NOT_CONFIRMED";
      throw err;
    }
    return sent;
  };
  const retryAsDocument = async (sourceErr) => {
    if (attachment.sendAsDocument || opts?.sendMediaAsDocument) return null;
    if (isWhatsAppLidChatTableError(sourceErr)) return null;
    if (!isWhatsAppMediaSendError(sourceErr)) return null;

    log.warn(
      `WhatsApp inline media failed for ${attachment.filename}; retrying as a document:`,
      sourceErr.message || sourceErr
    );

    const warmup = await warmUpWhatsAppChatForMediaSend(client, chatId);
    if (!warmup.warmed) {
      log.warn(`WhatsApp chat warmup before document fallback did not complete for ${chatId}:`, warmup.reason);
    }

    const documentOpts = {
      ...opts,
      sendMediaAsDocument: true,
      waitUntilMsgSent: true,
    };
    delete documentOpts.assumeSentWhenUnconfirmed;

    try {
      await sendOnce(documentOpts);
      return { captionSent: Boolean(documentOpts.caption), sentAsDocumentFallback: true };
    } catch (documentErr) {
      if (isWhatsAppLidChatTableError(documentErr)) {
        if (documentErr && typeof documentErr === "object") {
          documentErr.originalMessage = documentErr.originalMessage || sourceErr.message || String(sourceErr || "");
        }
        throw documentErr;
      }

      if (documentOpts.caption && isWhatsAppMediaSendError(documentErr)) {
        log.warn(
          `WhatsApp document fallback failed with caption for ${attachment.filename}; retrying the file without caption:`,
          documentErr.message || documentErr
        );
        const noCaptionOpts = { ...documentOpts };
        delete noCaptionOpts.caption;
        await sendOnce(noCaptionOpts);
        return { captionSent: false, sentAsDocumentFallback: true };
      }

      if (documentErr && typeof documentErr === "object") {
        documentErr.originalMessage = documentErr.originalMessage || sourceErr.message || String(sourceErr || "");
      }
      throw documentErr;
    }
  };

  try {
    await sendOnce(opts);
    return { captionSent: Boolean(opts?.caption) };
  } catch (err) {
    if (opts?.assumeSentWhenUnconfirmed && isWhatsAppInlineMediaConfirmationError(err)) {
      log.warn(
        `WhatsApp did not return a final confirmation for ${attachment.filename}; treating inline media as sent to avoid duplicate retries:`,
        err.message || err
      );
      return { captionSent: Boolean(opts?.caption), assumedSent: true };
    }

    const documentFallback = await retryAsDocument(err);
    if (documentFallback) return documentFallback;

    if (opts?.caption && !opts?.assumeSentWhenUnconfirmed && isWhatsAppMediaSendError(err)) {
      log.warn(
        `WhatsApp media send failed for ${attachment.filename}; retrying without caption:`,
        err.message || err
      );
      const noCaptionOpts = { ...opts };
      delete noCaptionOpts.caption;
      await sendOnce(noCaptionOpts);
      return { captionSent: false };
    }
    throw err;
  }
}

async function sendPreparedWhatsAppMessage(client, chatId, messageText, attachments, { forceChatPrep = false } = {}) {
  if (!chatId) throw new Error("Missing WhatsApp chat id");

  if (!isSendableChatId(chatId)) {
    const err = new Error(`Invalid WhatsApp chat ID: ${chatId}`);
    err.code = "WHATSAPP_CHAT_NOT_FOUND";
    throw err;
  }

  let deliveryChatId = chatId;
  if (forceChatPrep || shouldPreflightWhatsAppChatBeforeSend(deliveryChatId, attachments)) {
    try {
      const chatLookup = await client.pupPage.evaluate(async (targetChatId) => {
        const serializedId = (value) => {
          if (!value) return "";
          if (typeof value === "string") return value;
          if (typeof value._serialized === "string") return value._serialized;
          if (typeof value.id === "string") return value.id;
          if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
          if (value.user && value.server) return `${value.user}@${value.server}`;
          if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
          if (typeof value.toString === "function") {
            const text = value.toString();
            if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
          }
          return "";
        };
        const chat = await window.WWebJS.getChat(targetChatId, { getAsModel: false });
        return { found: Boolean(chat), chatId: serializedId(chat?.id) };
      }, chatId);
      if (!chatLookup?.found) {
        const err = new Error(`WhatsApp could not open chat id: ${chatId}`);
        err.code = "WHATSAPP_CHAT_NOT_FOUND";
        throw err;
      }
      deliveryChatId = chooseWhatsAppRuntimeChatId(deliveryChatId, chatLookup.chatId, {
        preferMediaChatId: attachments.length > 0,
      });
      if (deliveryChatId !== chatId) {
        log.info(`WhatsApp resolved ${chatId} to runtime chat id ${deliveryChatId}`);
      }
    } catch (err) {
      if (isRecoverableWhatsAppSenderRuntimeError(err)) throw err;
      if (isWhatsAppLidChatTableError(err)) throw err;
      if (err?.code === "WHATSAPP_CHAT_NOT_FOUND") throw err;
      const wrapped = new Error(`WhatsApp could not open chat id: ${chatId}`);
      wrapped.code = "WHATSAPP_CHAT_NOT_FOUND";
      wrapped.originalMessage = err?.message || String(err || "");
      throw wrapped;
    }
  }

  if (attachments.length) {
    if (forceChatPrep || shouldWarmUpWhatsAppChatForMediaSend(deliveryChatId, attachments)) {
      const warmup = await warmUpWhatsAppChatForMediaSend(client, deliveryChatId);
      if (warmup.warmed) {
        const warmedChatId = chooseWhatsAppRuntimeChatId(deliveryChatId, warmup.chatId, {
          preferMediaChatId: true,
        });
        if (warmedChatId !== deliveryChatId) {
          log.info(`WhatsApp media send target switched from ${deliveryChatId} to warmed chat id ${warmedChatId}`);
          deliveryChatId = warmedChatId;
        }
        log.info(`WhatsApp media chat warmed for ${chatId}${warmup.chatId && warmup.chatId !== chatId ? ` via ${warmup.chatId}` : ""}`);
      } else {
        log.warn(`WhatsApp media chat warmup did not complete for ${deliveryChatId}:`, warmup.reason);
      }
    }

    let messageSentAsCaption = false;
    for (let mediaIndex = 0; mediaIndex < attachments.length; mediaIndex++) {
      const attachment = attachments[mediaIndex];
      const sendsInlineMedia = isWhatsAppInlineMediaAttachment(attachment);
      const opts = {
        waitUntilMsgSent: !sendsInlineMedia,
        linkPreview: false,
        sendSeen: false,
      };
      if (sendsInlineMedia) opts.assumeSentWhenUnconfirmed = true;
      if (mediaIndex === 0 && messageText) opts.caption = messageText;
      if (attachment.sendAsDocument) opts.sendMediaAsDocument = true;
      const result = await sendWhatsAppSenderAttachment(
        client,
        deliveryChatId,
        attachment,
        withWhatsAppPreferredChatId(opts, deliveryChatId)
      );
      if (mediaIndex === 0 && messageText && result?.captionSent) {
        messageSentAsCaption = true;
      }
      if (mediaIndex < attachments.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }
    if (messageText && !messageSentAsCaption) {
      await client.sendMessage(
        deliveryChatId,
        messageText,
        withWhatsAppPreferredChatId({ waitUntilMsgSent: true, linkPreview: false, sendSeen: false }, deliveryChatId)
      );
    }
    return deliveryChatId;
  }

  if (!messageText) throw new Error("Empty message");
  await client.sendMessage(
    deliveryChatId,
    messageText,
    withWhatsAppPreferredChatId({ waitUntilMsgSent: true, linkPreview: false, sendSeen: false }, deliveryChatId)
  );
  return deliveryChatId;
}

function whatsAppUiFallbackFilePaths(attachments = []) {
  return attachments
    .map((attachment) => String(attachment?.filePath || "").trim())
    .filter((filePath, index, values) => filePath && values.indexOf(filePath) === index && fs.existsSync(filePath));
}

async function focusWhatsAppUiComposer(page) {
  return await page.evaluate(() => {
    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 20 && rect.height > 10;
    };
    const isLikelyComposer = (element) => {
      const rect = element.getBoundingClientRect();
      const label = [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("data-testid"),
        element.getAttribute("data-tab"),
      ].join(" ");
      return rect.top > window.innerHeight * 0.45 || /message|caption|compose|type/i.test(label);
    };
    const editors = Array.from(document.querySelectorAll('[contenteditable="true"]'))
      .filter(isVisible)
      .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
    const editor = editors.find(isLikelyComposer) || null;
    if (!editor) return false;
    editor.focus();
    return true;
  });
}

async function insertWhatsAppUiComposerText(page, text) {
  const messageText = String(text || "");
  if (!messageText) return;

  const inserted = await page.evaluate((value) => {
    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 20 && rect.height > 10;
    };
    const isLikelyComposer = (element) => {
      const rect = element.getBoundingClientRect();
      const label = [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("data-testid"),
        element.getAttribute("data-tab"),
      ].join(" ");
      return rect.top > window.innerHeight * 0.45 || /message|caption|compose|type/i.test(label);
    };
    const editors = Array.from(document.querySelectorAll('[contenteditable="true"]'))
      .filter(isVisible)
      .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
    const editor = editors.find(isLikelyComposer) || null;
    if (!editor) return false;

    editor.focus();
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    document.execCommand("delete", false);
    const ok = document.execCommand("insertText", false, value);
    editor.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: value,
    }));
    return ok;
  }, messageText);

  if (!inserted) {
    const focused = await focusWhatsAppUiComposer(page);
    if (!focused) throw new Error("Could not focus WhatsApp message composer.");
    await page.keyboard.down("Control");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Control");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(messageText, { delay: 1 });
  }
}

function isWhatsAppUiFallbackNavigationInterruption(err) {
  const message = String(err?.message || err || "");
  return /net::ERR_ABORTED|Navigation timeout|Navigating frame was detached|Execution context was destroyed|Cannot find context|detached Frame/i
    .test(message);
}

async function openWhatsAppUiFallbackChat(page, targetUrl) {
  const url = String(targetUrl || "");
  if (!url) throw new Error("Missing WhatsApp chat URL.");

  try {
    await page.evaluate((nextUrl) => {
      if (window.location.href !== nextUrl) {
        window.location.assign(nextUrl);
      }
    }, url);
    return;
  } catch (err) {
    if (isWhatsAppUiFallbackNavigationInterruption(err)) {
      log.info("WhatsApp UI fallback navigation continued after SPA transition:", err.message || err);
      return;
    }
    log.warn("WhatsApp UI fallback location assignment failed; retrying with page navigation:", err.message || err);
  }

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
  } catch (err) {
    if (isWhatsAppUiFallbackNavigationInterruption(err)) {
      log.info("WhatsApp UI fallback page navigation continued after expected interruption:", err.message || err);
      return;
    }
    throw err;
  }
}

async function clickWhatsAppUiButtonByIcon(page, iconNames = []) {
  return await page.evaluate((names) => {
    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    const iconSelector = names
      .map((name) => `span[data-icon="${String(name).replace(/"/g, '\\"')}"]`)
      .join(",");
    const icons = iconSelector ? Array.from(document.querySelectorAll(iconSelector)) : [];
    for (const icon of icons) {
      const button = icon.closest('button,[role="button"],div[tabindex],span[tabindex]') || icon;
      if (isVisible(button)) {
        button.click();
        return true;
      }
    }
    return false;
  }, iconNames);
}

async function clickWhatsAppUiSendButton(page) {
  const clickedByIcon = await clickWhatsAppUiButtonByIcon(page, [
    "send",
    "wds-ic-send-filled",
    "send-light",
  ]);
  if (clickedByIcon) return true;

  return await page.evaluate(() => {
    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    const buttons = Array.from(document.querySelectorAll('button,[role="button"]')).filter(isVisible);
    const sendButton = buttons.find((button) => /send/i.test(button.getAttribute("aria-label") || button.title || ""));
    if (!sendButton) return false;
    sendButton.click();
    return true;
  });
}

async function waitForWhatsAppUiChat(page) {
  await page.waitForFunction(() => {
    const bodyText = document.body?.innerText || "";
    if (/phone number shared via url is invalid|invalid phone number/i.test(bodyText)) return true;

    const isVisible = (element) => {
      if (!element) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 20 && rect.height > 10;
    };
    const isLikelyComposer = (element) => {
      const rect = element.getBoundingClientRect();
      const label = [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("data-testid"),
        element.getAttribute("data-tab"),
      ].join(" ");
      return rect.top > window.innerHeight * 0.45 || /message|caption|compose|type/i.test(label);
    };
    return Array.from(document.querySelectorAll('[contenteditable="true"]')).some((element) =>
      isVisible(element) && isLikelyComposer(element)
    ) ||
      Boolean(document.querySelector('span[data-icon="send"],span[data-icon="wds-ic-send-filled"]'));
  }, { timeout: WHATSAPP_UI_FALLBACK_CHAT_TIMEOUT_MS });

  const invalid = await page.evaluate(() => /phone number shared via url is invalid|invalid phone number/i
    .test(document.body?.innerText || ""));
  if (invalid) {
    const err = new Error("WhatsApp Web says this phone number is invalid.");
    err.code = "WHATSAPP_UI_FALLBACK_INVALID_PHONE";
    throw err;
  }
}

async function uploadWhatsAppUiAttachments(page, filePaths = []) {
  if (!filePaths.length) return;

  let fileInput = await page.$('input[type="file"]');
  if (!fileInput) {
    const clickedAttach = await clickWhatsAppUiButtonByIcon(page, [
      "attach-menu-plus",
      "plus",
      "clip",
      "attach",
    ]);
    if (!clickedAttach) throw new Error("Could not open WhatsApp attachment picker.");
    fileInput = await page.waitForSelector('input[type="file"]', { timeout: 15000 });
  }

  await fileInput.uploadFile(...filePaths);
  await page.waitForFunction(() => {
    const hasSend = Boolean(document.querySelector('span[data-icon="send"],span[data-icon="wds-ic-send-filled"]'));
    const hasPreview = Boolean(document.querySelector('[data-animate-modal-popup="true"], [role="dialog"]'));
    return hasSend || hasPreview;
  }, { timeout: 30000 });
}

async function sendWhatsAppViaUiFallback(client, { phone, messageText, attachments = [] } = {}) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone || cleanPhone.length < 7) {
    throw new Error("UI fallback needs a valid phone number.");
  }

  const page = client?.pupPage;
  if (!page || page.isClosed?.()) {
    throw new Error("WhatsApp browser is not open.");
  }

  const filePaths = whatsAppUiFallbackFilePaths(attachments);
  if (attachments.length && !filePaths.length) {
    throw new Error("UI fallback could not access the selected media files.");
  }

  const openUrl = new URL("https://web.whatsapp.com/send");
  openUrl.searchParams.set("phone", cleanPhone);
  openUrl.searchParams.set("app_absent", "0");

  log.info(`WhatsApp UI fallback opening chat for ${cleanPhone}`);
  await openWhatsAppUiFallbackChat(page, openUrl.toString());
  await waitForWhatsAppUiChat(page);

  if (filePaths.length) {
    await uploadWhatsAppUiAttachments(page, filePaths);
  }

  if (messageText) {
    const focused = await focusWhatsAppUiComposer(page);
    if (!focused) throw new Error("Could not focus WhatsApp message composer.");
    await insertWhatsAppUiComposerText(page, messageText);
  }

  if (!await clickWhatsAppUiSendButton(page)) {
    throw new Error("Could not click WhatsApp Web send button.");
  }

  await delayMs(WHATSAPP_UI_FALLBACK_SEND_SETTLE_MS);
  log.info(`WhatsApp UI fallback sent to ${cleanPhone}`);
  return `${cleanPhone}@c.us`;
}

function isWhatsAppDirectChatId(chatId) {
  return /@(c\.us|lid|s\.whatsapp\.net)$/i.test(String(chatId || ""));
}

function uniqueWhatsAppChatIds(values = []) {
  const ids = [];
  const seen = new Set();
  const add = (value) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const id = serializedId(value);
    if (!id) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(id);
  };

  add(values);
  return ids;
}

function phoneFromWhatsAppPhoneChatId(chatId) {
  const id = serializedId(chatId);
  if (!/@(c\.us|s\.whatsapp\.net)$/i.test(id)) return "";
  return normalizePhone(id.split("@")[0]);
}

async function resolveWhatsAppDirectChatIdAliases(senderClient, chatIds = []) {
  const initialChatIds = uniqueWhatsAppChatIds(chatIds).filter(isWhatsAppDirectChatId);
  if (!initialChatIds.length) return [];

  const clientPairIds = [];
  if (typeof senderClient?.getContactLidAndPhone === "function") {
    try {
      const pairs = await senderClient.getContactLidAndPhone(initialChatIds);
      for (const pair of Array.isArray(pairs) ? pairs : []) {
        clientPairIds.push(serializedId(pair?.lid));
        clientPairIds.push(serializedId(pair?.pn));
      }
    } catch (err) {
      log.warn("Could not read WhatsApp LID/phone pairs:", err.message || err);
    }
  }

  const page = senderClient?.pupPage;
  if (!page || page.isClosed?.()) {
    return preferWhatsAppDirectSendChatIds(
      uniqueWhatsAppChatIds([clientPairIds, initialChatIds]).filter(isWhatsAppDirectChatId)
    );
  }

  try {
    const lookupChatIds = uniqueWhatsAppChatIds([initialChatIds, clientPairIds]).filter(isWhatsAppDirectChatId);
    const aliases = await page.evaluate(async (inputChatIds) => {
      const serializedId = (value) => {
        if (!value) return "";
        if (typeof value === "string") return value;
        if (typeof value._serialized === "string") return value._serialized;
        if (typeof value.id === "string") return value.id;
        if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
        if (value.user && value.server) return `${value.user}@${value.server}`;
        if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
        if (typeof value.toString === "function") {
          const text = value.toString();
          if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
        }
        return "";
      };

      const ids = [];
      const seen = new Set();
      const add = (value) => {
        const id = serializedId(value);
        if (!id || !/@(c\.us|lid|s\.whatsapp\.net)$/i.test(id)) return;
        const key = id.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        ids.push(id);

        if (/@(c\.us|s\.whatsapp\.net)$/i.test(id)) {
          const phone = id.split("@")[0].replace(/\D/g, "");
          if (phone.length >= 7) {
            add(`${phone}@c.us`);
            add(`${phone}@s.whatsapp.net`);
          }
        }
      };
      const addKnownDirectIds = (entry, depth = 0, seenObjects = new WeakSet()) => {
        const id = serializedId(entry);
        if (id) add(id);
        if (!entry || typeof entry !== "object" || depth > 3 || seenObjects.has(entry)) return;
        seenObjects.add(entry);

        if (Array.isArray(entry)) {
          entry.forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
        } else if (entry instanceof Set) {
          Array.from(entry.values()).forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
        } else if (entry instanceof Map) {
          Array.from(entry.values()).forEach((item) => addKnownDirectIds(item, depth + 1, seenObjects));
        } else {
          let serialized = {};
          try {
            serialized = typeof entry.serialize === "function" ? (entry.serialize() || {}) : {};
          } catch (_) {
            serialized = {};
          }
          const keys = [
            "_serialized",
            "serialized",
            "wid",
            "id",
            "lid",
            "phone",
            "pn",
            "jid",
            "contact",
            "contactId",
            "phoneNumber",
            "number",
            "userid",
            "chat",
            "chatId",
            "userWid",
          ];
          for (const key of keys) {
            addKnownDirectIds(entry[key], depth + 1, seenObjects);
            addKnownDirectIds(serialized[key], depth + 1, seenObjects);
          }
        }

        seenObjects.delete(entry);
      };

      const widFor = (value) => {
        const id = serializedId(value);
        if (!id) return null;
        try {
          return window.Store?.WidFactory?.createWid(id) || value;
        } catch (_) {
          return value && typeof value === "object" ? value : null;
        }
      };
      const addQueryExistAliases = async (wid) => {
        if (!wid || !window.Store?.QueryExist) return;
        try {
          const result = await window.Store.QueryExist(wid);
          addKnownDirectIds(result);
        } catch (_) {}
      };

      const addLidAndPhone = async (value) => {
        add(value);
        const wid = widFor(value);
        if (!wid) return;

        await addQueryExistAliases(wid);

        try {
          const pair = await window.WWebJS?.enforceLidAndPnRetrieval?.(serializedId(wid));
          add(pair?.lid);
          add(pair?.phone);
        } catch (_) {}

        try {
          const id = serializedId(wid).toLowerCase();
          if (id.endsWith("@lid")) {
            add(window.Store?.LidUtils?.getPhoneNumber?.(wid));
          } else {
            add(window.Store?.LidUtils?.getCurrentLid?.(wid));
          }
        } catch (_) {}

        await addQueryExistAliases(wid);
      };

      const modelsArray = (collection) => {
        try {
          if (Array.isArray(collection)) return collection;
          if (collection instanceof Set) return Array.from(collection.values());
          if (collection instanceof Map) return Array.from(collection.values());
          if (typeof collection?.getModelsArray === "function") return collection.getModelsArray() || [];
          if (Array.isArray(collection?._models)) return collection._models;
          if (Array.isArray(collection?.models)) return collection.models;
          if (collection?._models && typeof collection._models === "object") return Object.values(collection._models).filter(Boolean);
          if (collection?.models && typeof collection.models === "object") return Object.values(collection.models).filter(Boolean);
        } catch (_) {}
        return [];
      };

      const serializedObject = (value) => {
        if (!value || typeof value !== "object") return {};
        try {
          return typeof value.serialize === "function" ? (value.serialize() || {}) : {};
        } catch (_) {
          return {};
        }
      };

      for (const chatId of inputChatIds || []) {
        await addLidAndPhone(chatId);
      }

      try {
        for (const chat of modelsArray(window.Store?.Chat)) {
          const serialized = serializedObject(chat);
          const contact = chat?.contact || chat?.__x_contact || null;
          const candidateValues = [
            chat?.id,
            serialized.id,
            contact?.id,
            contact?.phoneNumber,
            contact?.number,
            contact?.userid,
            contact?.phone,
            serialized.contact?.id,
            serialized.contact?.phoneNumber,
            serialized.contact?.number,
            serialized.contact?.userid,
            serialized.contact?.phone,
          ];
          const matchesKnownId = candidateValues.some((value) => {
            const id = serializedId(value);
            return id && seen.has(id.toLowerCase());
          });
          if (!matchesKnownId) continue;

          for (const value of candidateValues) {
            await addLidAndPhone(value);
          }
        }
      } catch (_) {}

      return ids;
    }, lookupChatIds);

    return preferWhatsAppDirectSendChatIds(
      uniqueWhatsAppChatIds([aliases, clientPairIds, initialChatIds]).filter(isWhatsAppDirectChatId)
    );
  } catch (err) {
    log.warn("Could not resolve WhatsApp direct chat aliases:", err.message);
    return preferWhatsAppDirectSendChatIds(
      uniqueWhatsAppChatIds([clientPairIds, initialChatIds]).filter(isWhatsAppDirectChatId)
    );
  }
}

async function resolveWhatsAppNumberChatId(senderClient, phone, { fastMediaPath = false } = {}) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone || cleanPhone.length < 7) {
    return { deliverable: false, chatId: "", status: "Invalid Number" };
  }

  const numberId = await senderClient.getNumberId(cleanPhone);
  const resolvedChatId = serializedId(numberId);
  if (!numberId) {
    return { deliverable: false, chatId: "", status: "Not on WhatsApp" };
  }

  if (!resolvedChatId || !isWhatsAppDirectChatId(resolvedChatId) || !isSendableChatId(resolvedChatId)) {
    return { deliverable: false, chatId: "", status: "Invalid WhatsApp chat ID" };
  }

  const baseChatIds = buildWhatsAppDirectChatIdCandidates({
    phone: cleanPhone,
    resolvedChatId,
  });
  const chatIds = fastMediaPath
    ? baseChatIds
    : await resolveWhatsAppDirectChatIdAliases(senderClient, baseChatIds);

  return { deliverable: true, chatId: chatIds[0] || resolvedChatId, chatIds };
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
  const networkMessage = describeWhatsAppWebNetworkError(err);
  if (networkMessage) return networkMessage;

  const raw = String(err?.message || err || "").trim();
  if (!raw || raw === "[object Object]" || raw.length <= 2) return fallback;
  if (/browser is already running for .*wwebjs_auth|Use a different `?userDataDir`?/i.test(raw)) {
    return "WhatsApp sender is already open in another Chrome window. Close the WhatsApp sender browser window or restart the app, then try again.";
  }
  if (/detached Frame|Execution context was destroyed|Cannot find context/i.test(raw)) {
    return "WhatsApp Web refreshed while chats were loading. Please wait a few seconds and try again.";
  }
  return raw;
}

function friendlyTrialUsageError(err, fallback = "Could not verify app usage.") {
  if (isTrialLimitError(err)) return err.message || "WhatsApp free trial limit reached.";

  const raw = String(err?.message || err || "").trim();
  if (/missing or invalid authentication|unauthenticated|invalid authentication|auth token/i.test(raw)) {
    return "Your app login expired. Please sign out, sign in again, then retry WhatsApp sending.";
  }
  if (/fetch failed|network|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET/i.test(raw)) {
    return "Could not verify WhatsApp usage because the account service is unreachable. Check the internet connection and retry.";
  }
  return raw || fallback;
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

  await exposeWhatsAppSenderStore(client);

  await page.waitForFunction(() => {
    const hasStoreChats = Boolean(window.Store?.Chat && typeof window.Store.Chat.getModelsArray === "function");
    if (hasStoreChats) return true;
    try {
      return Boolean(
        typeof window.require === "function" &&
        window.require("WAWebCollections")?.Chat?.getModelsArray
      );
    } catch (_) {
      return false;
    }
  }, { timeout: 30000 });

  return await page.evaluate((rowLimit) => {
    if (!window.Store?.Chat?.getModelsArray && typeof window.require === "function") {
      try {
        const collections = window.require("WAWebCollections");
        window.Store = window.Store || {};
        window.Store.Chat = window.Store.Chat || collections?.Chat;
        window.Store.Contact = window.Store.Contact || collections?.Contact;
        window.Store.Label = window.Store.Label || collections?.Label;
        window.Store.WidFactory = window.Store.WidFactory || window.require("WAWebWidFactory");
        window.Store.LidUtils = window.Store.LidUtils || window.require("WAWebApiContact");
      } catch (_) {}
    }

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
      if (typeof value.id === "string") return value.id;
      if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
      if (value.user && value.server) return `${value.user}@${value.server}`;
      if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
      if (typeof value.toString === "function") {
        const text = value.toString();
        if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
      }
      return "";
    };

    const normalizePhone = (value) => String(value || "").replace(/\D/g, "");
    const phoneFromChatId = (chatId) => {
      const id = serializedId(chatId);
      return /@(c\.us|s\.whatsapp\.net)$/i.test(id) ? normalizePhone(id.split("@")[0]) : "";
    };
    const isDirectChatId = (chatId) => /@(c\.us|lid|s\.whatsapp\.net)$/i.test(serializedId(chatId));

    const directChatIdAliases = (...values) => {
      const ids = [];
      const seen = new Set();
      const add = (value) => {
        const id = serializedId(value);
        if (!id || !isDirectChatId(id)) return;
        const key = id.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        ids.push(id);

        if (/@(c\.us|s\.whatsapp\.net)$/i.test(id)) {
          const phone = normalizePhone(id.split("@")[0]);
          if (phone.length >= 7) {
            add(`${phone}@c.us`);
            add(`${phone}@s.whatsapp.net`);
          }
        }
      };

      const widFor = (value) => {
        const id = serializedId(value);
        if (!id) return null;
        try {
          return window.Store?.WidFactory?.createWid(id) || value;
        } catch (_) {
          return value && typeof value === "object" ? value : null;
        }
      };

      const addLidAndPhone = (value) => {
        add(value);
        const wid = widFor(value);
        if (!wid) return;
        try {
          const id = serializedId(wid).toLowerCase();
          if (id.endsWith("@lid")) {
            add(window.Store?.LidUtils?.getPhoneNumber?.(wid));
          } else {
            add(window.Store?.LidUtils?.getCurrentLid?.(wid));
          }
        } catch (_) {}
      };

      values.flat(Infinity).forEach(addLidAndPhone);
      return ids.sort((a, b) => {
        const rank = (chatId) => {
          const id = serializedId(chatId).toLowerCase();
          if (/@c\.us$/.test(id)) return 0;
          if (/@s\.whatsapp\.net$/.test(id)) return 1;
          if (/@lid$/.test(id)) return 2;
          return 3;
        };
        return rank(a) - rank(b);
      });
    };

    const phoneFromChatIds = (...values) => {
      for (const chatId of directChatIdAliases(...values)) {
        const phone = phoneFromChatId(chatId);
        if (phone) return phone;
      }
      return "";
    };

    const number = (value) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };

    const modelsArray = (collection) => {
      try {
        if (Array.isArray(collection)) return collection;
        if (collection instanceof Set) return Array.from(collection.values());
        if (collection instanceof Map) return Array.from(collection.values());
        if (typeof collection?.getModelsArray === "function") return collection.getModelsArray() || [];
        if (Array.isArray(collection?._models)) return collection._models;
        if (Array.isArray(collection?.models)) return collection.models;
        if (collection?._models && typeof collection._models === "object") return Object.values(collection._models).filter(Boolean);
        if (collection?.models && typeof collection.models === "object") return Object.values(collection.models).filter(Boolean);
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
      if (!contact) return phoneFromChatIds(id);
      return normalizePhone(
        contact.number ||
        contact.userid ||
        contact.phone ||
        phoneFromChatId(contact.phoneNumber) ||
        phoneFromChatIds(contact.id, contact.phoneNumber, contact.number, contact.userid, contact.phone, id)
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
      return Boolean(id && id !== "status@broadcast" && /@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net)$/.test(id));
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
            "id",
            "ids",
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
      model?.text,
      model?.caption,
      model?.attributes?.name,
      model?.attributes?.displayName,
      model?.attributes?.title,
      model?.attributes?.label,
      model?.attributes?.listName,
      model?.attributes?.filterName,
      model?.attributes?.text,
      serialized.name,
      serialized.displayName,
      serialized.title,
      serialized.label,
      serialized.listName,
      serialized.filterName,
      serialized.text,
      serialized.caption,
      serialized.attributes?.name,
      serialized.attributes?.displayName,
      serialized.attributes?.title,
      serialized.attributes?.label,
      serialized.attributes?.listName,
      serialized.attributes?.filterName,
      serialized.attributes?.text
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

        const ids = new Set();
        const addIds = (value) => {
          for (const chatId of chatIdsFromValue(value)) ids.add(chatId);
        };

        const sources = [model, serialized, model?.attributes, serialized.attributes].filter(Boolean);
        const idKeys = [
          "id",
          "ids",
          "chatId",
          "chatIds",
          "chatWid",
          "chatWidList",
          "chatWidSet",
          "chatWids",
          "chats",
          "chatList",
          "chatModels",
          "conversationId",
          "conversationIds",
          "conversations",
          "items",
          "labelItems",
          "labelItemCollection",
          "members",
          "participants",
          "selectedChats",
        ];

        for (const source of sources) {
          idKeys.forEach((key) => addIds(source?.[key]));
        }

        const itemCollections = [
          model?.itemCollection,
          model?.items,
          model?.labelItemCollection,
          model?.members,
          model?.participants,
          serialized.itemCollection,
          serialized.items,
          serialized.labelItemCollection,
          serialized.members,
          serialized.participants,
        ];

        for (const collection of itemCollections) {
          modelsArray(collection).forEach(addIds);
        }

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
            : /@(c\.us|lid|s\.whatsapp\.net)$/.test(lowerId)
              ? "direct"
              : "other";
      const chatIds = type === "direct"
        ? directChatIdAliases(
          id,
          chat.id,
          serialized.id,
          contact?.id,
          contact?.phoneNumber,
          contact?.number,
          contact?.userid,
          contact?.phone,
          serialized.contact?.id,
          serialized.contact?.phoneNumber,
          serialized.contact?.number,
          serialized.contact?.userid,
          serialized.contact?.phone
        )
        : [id];
      const phone = getContactPhone(contact, id) || phoneFromChatIds(chatIds);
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
        chatIds,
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
        sendable: Boolean(id && !isReadOnly && (type === "direct" || type === "group")),
      };
    };

    const rows = [];
    const chats = modelsArray(window.Store.Chat)
      .sort((a, b) => number(b?.t || b?.timestamp) - number(a?.t || a?.timestamp));

    const seenRowIds = new Set();

    for (const chat of chats) {
      if (rows.length >= rowLimit) break;
      try {
        const row = makeRow(chat);
        if (row?.id) {
          rows.push(row);
          seenRowIds.add(row.id);
        }
      } catch (_) {}
    }

    for (const [id, names] of listMemberships.entries()) {
      if (rows.length >= rowLimit || seenRowIds.has(id)) continue;
      const lowerId = id.toLowerCase();
      const contact = getStoreContact(null, id);
      const listNames = Array.from(names || []).filter(Boolean);
      const type = lowerId.endsWith("@g.us")
        ? "group"
        : lowerId.endsWith("@broadcast")
          ? "list"
          : /@(c\.us|lid|s\.whatsapp\.net)$/.test(lowerId)
            ? "direct"
            : "other";
      if (type === "other") continue;
      const chatIds = type === "direct"
        ? directChatIdAliases(id, contact?.id, contact?.phoneNumber, contact?.number, contact?.userid, contact?.phone)
        : [id];
      const phone = getContactPhone(contact, id) || phoneFromChatIds(chatIds);

      rows.push({
        id,
        chatIds,
        name: firstText(contact?.formattedName, contact?.name, contact?.pushname, contact?.shortName, phone, id),
        phone,
        type,
        isGroup: type === "group",
        isList: type === "list" || listNames.length > 0,
        isOther: false,
        listNames,
        isArchived: false,
        isPinned: false,
        isMuted: false,
        isReadOnly: false,
        unreadCount: 0,
        timestamp: 0,
        lastMessageBody: "",
        sendable: Boolean(id && (type === "direct" || type === "group")),
      });
      seenRowIds.add(id);
    }

    return rows;
  }, maxRows);
}

async function loadWhatsAppPreviousChats(client, { limit = 5000 } = {}) {
  const maxRows = Math.min(Math.max(Number(limit) || 5000, 1), 5000);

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

function parseWhatsAppSenderSendAt(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;

  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Please choose a valid WhatsApp sending time.");
  }

  return date;
}

function formatWhatsAppSenderRemaining(ms) {
  const totalSeconds = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function formatWhatsAppSenderScheduleTime(date) {
  try {
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_) {
    return date.toISOString();
  }
}

async function waitForWhatsAppSenderSchedule(sendAt, reply) {
  while (true) {
    const waitMs = sendAt.getTime() - Date.now();
    if (waitMs <= 0) return;

    reply("whatsapp-progress", {
      mode: "scheduled",
      count: 0,
      scheduledAt: sendAt.toISOString(),
      waitMs,
      currentPhone: "Scheduled",
      message: `Scheduled for ${formatWhatsAppSenderScheduleTime(sendAt)}. Starts in ${formatWhatsAppSenderRemaining(waitMs)}.`,
    });

    await delayMs(Math.min(waitMs, WHATSAPP_SENDER_SCHEDULE_NOTICE_MS));
  }
}

async function runWhatsAppSender(event, payload = {}) {
  const reply = (channel, data) => replyWhatsApp(event.sender, channel, data);
  const {
    numbers = [],
    chatTargets = [],
    message,
    mediaPath,
    mediaPaths,
    sendAt,
    keepSession = false,
  } = payload;

  const requestedDelayMin = Number(payload.delayMin);
  const requestedDelayMax = Number(payload.delayMax);
  const delayMin = Math.max(Number.isFinite(requestedDelayMin) ? requestedDelayMin : 10000, 0);
  const delayMax = Math.max(Number.isFinite(requestedDelayMax) ? requestedDelayMax : 20000, delayMin);
  let targets = buildWhatsAppRecipientTargets({ numbers, chatTargets });
  const messageText = String(message || "").trim();
  const hasMedia = Array.isArray(mediaPaths)
    ? mediaPaths.some((filePath) => String(filePath || "").trim())
    : Boolean(String(mediaPath || "").trim());
  let scheduledStartAt = null;

  try {
    scheduledStartAt = parseWhatsAppSenderSendAt(sendAt);
  } catch (err) {
    reply("whatsapp-error", { message: err.message });
    return;
  }

  log.info("=== start-whatsapp fired ===");
  log.info("WhatsApp sender targets:", targets.length);

  if (!targets.length) {
    reply("whatsapp-error", { message: "Please provide at least one phone number or previous chat." });
    return;
  }

  if (!messageText && !hasMedia) {
    reply("whatsapp-error", { message: "Type a message or attach at least one file before sending." });
    return;
  }

  if (scheduledStartAt && scheduledStartAt.getTime() <= Date.now() - 5000) {
    reply("whatsapp-error", { message: "The selected WhatsApp sending time has already passed." });
    return;
  }

  const whatsappQuota = createTrialQuota(payload.trialContext, "whatsappMessagesToday", event.sender);
  let quotaReservation = null;
  let quotaReservedCount = 0;
  const refundReservedQuota = async (amount, reason = "") => {
    const refundAmount = Math.min(
      Math.max(0, Math.floor(Number(amount || 0))),
      quotaReservedCount
    );
    if (!refundAmount || quotaReservation?.isLifetimeUser) return;

    try {
      await whatsappQuota.refund({ ...quotaReservation, amount: refundAmount });
      quotaReservedCount = Math.max(0, quotaReservedCount - refundAmount);
    } catch (err) {
      log.warn(
        `Could not refund WhatsApp quota${reason ? ` after ${reason}` : ""}:`,
        err.message || err
      );
    }
  };

  try {
    quotaReservation = await whatsappQuota.take(targets.length, { allowPartial: true });
    quotaReservedCount = Number(quotaReservation?.amount || 0);
    if (!quotaReservation?.isLifetimeUser && quotaReservedCount < targets.length) {
      log.warn(`WhatsApp trial quota reserved ${quotaReservedCount}/${targets.length} requested targets.`);
      targets = targets.slice(0, quotaReservedCount);
    }
  } catch (err) {
    reply("whatsapp-error", { message: friendlyTrialUsageError(err), trialLimit: serializeLimitError(err) });
    return;
  }

  if (!targets.length) {
    reply("whatsapp-error", { message: "WhatsApp free trial limit reached." });
    return;
  }

  if (scheduledStartAt && scheduledStartAt.getTime() > Date.now()) {
    await waitForWhatsAppSenderSchedule(scheduledStartAt, reply);
  }

  const hadReusableClient = Boolean(activeClient && activeClientReady);
  let attachments = [];

  try {
    attachments = await prepareWhatsAppSenderAttachments({ mediaPath, mediaPaths });
  } catch (err) {
    log.error("WhatsApp media prep error:", err.message);
    reply("whatsapp-error", { message: err.message });
    await refundReservedQuota(quotaReservedCount, "media preparation failure");
    return;
  }
  const shouldKeepSession = Boolean(
    keepSession ||
    hadReusableClient ||
    attachments.some(isWhatsAppInlineMediaAttachment) ||
    targets.some((target) => target.type === "chat")
  );
  const fastInlineMediaPath = canUseFastWhatsAppInlineMediaPath(attachments);

  let client;
  try {
    client = await ensureWhatsAppSenderClient(event.sender, {
      mode: "send",
      requireMedia: attachments.length > 0,
    });
  } catch (err) {
    log.error("WhatsApp failed to start:", err.message);
    reply("whatsapp-error", { message: friendlyWhatsAppError(err, "WhatsApp failed to start. Please try again.") });
    await refundReservedQuota(quotaReservedCount, "startup failure");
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
    reply("whatsapp-progress", {
      count,
      currentPhone: result.phone || result.chatId || result.name,
      currentName: result.name,
      chatId: result.chatId,
      targetType: result.targetType,
      status,
      success,
    });
  };
  const resolveTargetChatId = async (senderClient, target, { forceAliasRefresh = false } = {}) => {
    if (target.type !== "number") {
      if (target.invalid) {
        const fallbackPhone = normalizePhone(target.phone);
        if (fallbackPhone.length >= 7) {
          return await resolveWhatsAppNumberChatId(senderClient, fallbackPhone, {
            fastMediaPath: fastInlineMediaPath && !forceAliasRefresh,
          });
        }
        return {
          deliverable: false,
          chatId: target.chatId || "",
          status: target.invalidReason || "Invalid WhatsApp chat ID",
        };
      }

      const originalChatIds = uniqueWhatsAppChatIds([target.chatIds, target.chatId]);
      const originalChatId = originalChatIds[0] || "";
      let phone = normalizePhone(target.phone) || originalChatIds.map(phoneFromWhatsAppPhoneChatId).find(Boolean) || "";
      const chatType = String(target.chatType || "").toLowerCase();
      const directLikeChat = chatType === "direct" || originalChatIds.some(isWhatsAppDirectChatId);
      let directChatIds = originalChatIds.filter(isWhatsAppDirectChatId);

      if (directLikeChat && directChatIds.length && (!fastInlineMediaPath || forceAliasRefresh)) {
        directChatIds = await resolveWhatsAppDirectChatIdAliases(senderClient, directChatIds);
        phone = phone || directChatIds.map(phoneFromWhatsAppPhoneChatId).find(Boolean) || "";
      }

      if (directLikeChat && phone.length >= 7) {
        const phoneResolution = await resolveWhatsAppNumberChatId(senderClient, phone, {
          fastMediaPath: fastInlineMediaPath && !forceAliasRefresh,
        });
        if (phoneResolution.deliverable) {
          const phoneChatIds = Array.isArray(phoneResolution.chatIds) && phoneResolution.chatIds.length
            ? phoneResolution.chatIds
            : [phoneResolution.chatId].filter(Boolean);
          const chatIds = preferWhatsAppDirectSendChatIds(uniqueWhatsAppChatIds([
            phoneChatIds,
            buildWhatsAppDirectChatIdCandidates({ phone, resolvedChatId: phoneResolution.chatId, originalChatId }),
            directChatIds,
            originalChatIds,
          ]).filter(isWhatsAppDirectChatId));
          return {
            ...phoneResolution,
            chatId: chatIds[0] || phoneResolution.chatId,
            chatIds,
          };
        }

        if (!originalChatId) {
          return phoneResolution;
        }
      }

      if (!originalChatIds.length) {
        return { deliverable: false, chatId: "", status: "Missing Chat ID" };
      }

      const chatIds = directLikeChat
        ? preferWhatsAppDirectSendChatIds(uniqueWhatsAppChatIds([
          buildWhatsAppDirectChatIdCandidates({ phone, originalChatId }),
          directChatIds,
          originalChatIds,
        ]).filter(isWhatsAppDirectChatId))
        : originalChatIds.slice(0, 1);
      return { deliverable: true, chatId: chatIds[0] || originalChatId, chatIds };
    }

    return await resolveWhatsAppNumberChatId(senderClient, target.phone, {
      fastMediaPath: fastInlineMediaPath && !forceAliasRefresh,
    });
  };
  const isInvalidWhatsAppChatIdError = (err) => {
    if (err?.code === "WHATSAPP_CHAT_NOT_FOUND") return true;
    return /invalid whatsapp chat id|invalid chat id|invalid wid|invalid jid/i
      .test(String(err?.message || err?.originalMessage || err || ""));
  };
  const isWhatsAppChatAliasRetryError = (err) => {
    return isInvalidWhatsAppChatIdError(err) || isWhatsAppLidChatTableError(err);
  };
  const statusFromSendError = (err) => {
    if (isTrialLimitError(err)) return "Trial Limit Reached";
    if (isWhatsAppWebNetworkError(err)) return "Failed: Cannot reach WhatsApp Web";
    if (err.message === "Empty message") return "Empty Message";
    if (isWhatsAppLidChatTableError(err)) {
      return "Failed: WhatsApp could not resolve this chat's LID";
    }
    if (isInvalidWhatsAppChatIdError(err)) {
      return "Failed: Invalid WhatsApp chat ID";
    }
    if (isRecoverableWhatsAppSenderRuntimeError(err)) {
      return "Failed: WhatsApp Web did not finish loading. Try again.";
    }
    if (isWhatsAppMediaSendError(err)) {
      return "Failed: WhatsApp media upload failed";
    }
    return `Failed: ${String(err.message || err).substring(0, 50)}`;
  };
  const sendPreparedWithQuota = async (chatId, options = {}) => {
    return await sendPreparedWhatsAppMessage(client, chatId, messageText, attachments, options);
  };
  const sendPreparedToCandidateChatIds = async (candidateChatIds, options = {}) => {
    const candidates = [];
    const seen = new Set();
    for (const candidate of Array.isArray(candidateChatIds) ? candidateChatIds : [candidateChatIds]) {
      const id = serializedId(candidate);
      if (!id || seen.has(id.toLowerCase())) continue;
      if (!isSendableChatId(id)) {
        const err = new Error(`Invalid WhatsApp chat ID: ${id}`);
        err.code = "WHATSAPP_CHAT_NOT_FOUND";
        throw err;
      }
      seen.add(id.toLowerCase());
      candidates.push(id);
    }

    if (!candidates.length) {
      throw new Error("Missing WhatsApp chat id");
    }

    const sendCandidates = attachments.length
      ? orderWhatsAppMediaSendCandidateChatIds(candidates)
      : candidates;
    let lastError = null;
    for (let candidateIndex = 0; candidateIndex < sendCandidates.length; candidateIndex++) {
      const candidate = sendCandidates[candidateIndex];
      try {
        const sentChatId = await sendPreparedWithQuota(candidate, options);
        if (candidateIndex > 0) {
          log.info(`WhatsApp sender delivered using alternate chat id ${candidate}.`);
        }
        return sentChatId || candidate;
      } catch (err) {
        lastError = err;
        if (isTrialLimitError(err) || isRecoverableWhatsAppSenderRuntimeError(err)) throw err;
        if (!isWhatsAppChatAliasRetryError(err)) throw err;
        if (candidateIndex < sendCandidates.length - 1) {
          log.warn(
            `WhatsApp rejected chat id ${candidate}; trying alternate direct id:`,
            err.originalMessage || err.message || err
          );
          continue;
        }
      }
    }

    throw lastError || new Error("Missing WhatsApp chat id");
  };

  try {
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      let statusText = "Sent Successfully";
      let isSuccess = false;
      let chatId = target.chatId || "";
      let reachedTrialLimit = false;
      let attemptedCandidateChatIds = [];

      try {
        const sendToTarget = async () => {
          const resolution = await resolveTargetChatId(client, target);
          const candidateChatIds = Array.isArray(resolution.chatIds) && resolution.chatIds.length
            ? resolution.chatIds
            : [resolution.chatId].filter(Boolean);
          attemptedCandidateChatIds = candidateChatIds;
          chatId = candidateChatIds[0] || resolution.chatId || chatId;
          if (!resolution.deliverable) {
            statusText = resolution.status;
            return false;
          }

          chatId = await sendPreparedToCandidateChatIds(candidateChatIds);
          return true;
        };

        isSuccess = await sendToTarget();
        if (!isSuccess) {
          replyResult(i + 1, target, statusText, false, chatId);
          continue;
        }
        isSuccess = true;
      } catch (sendErr) {
        let finalSendError = sendErr;

        if (isRecoverableWhatsAppSenderRuntimeError(sendErr)) {
          log.warn(`WhatsApp sender runtime was incomplete for ${target.label || target.phone || target.chatId}; recreating client and retrying once.`);
          try {
            await closeActiveWhatsAppSenderClient();
            client = await ensureWhatsAppSenderClient(event.sender, {
              mode: "send",
              requireMedia: attachments.length > 0,
            });
            chatId = target.chatId || "";
            const resolution = await resolveTargetChatId(client, target);
            const candidateChatIds = Array.isArray(resolution.chatIds) && resolution.chatIds.length
              ? resolution.chatIds
              : [resolution.chatId].filter(Boolean);
            attemptedCandidateChatIds = candidateChatIds;
            chatId = candidateChatIds[0] || resolution.chatId || chatId;
            if (!resolution.deliverable) {
              statusText = resolution.status;
              finalSendError = null;
            } else {
              chatId = await sendPreparedToCandidateChatIds(candidateChatIds);
              isSuccess = true;
              finalSendError = null;
            }
          } catch (retryErr) {
            finalSendError = retryErr;
          }
        }

        if (finalSendError && isWhatsAppChatAliasRetryError(finalSendError)) {
          log.warn(`WhatsApp chat alias failed for ${target.label || target.phone || target.chatId}; refreshing LID/phone aliases and retrying once.`);
          try {
            const resolution = await resolveTargetChatId(client, target, { forceAliasRefresh: true });
            const candidateChatIds = Array.isArray(resolution.chatIds) && resolution.chatIds.length
              ? resolution.chatIds
              : [resolution.chatId].filter(Boolean);
            attemptedCandidateChatIds = candidateChatIds;
            chatId = candidateChatIds[0] || resolution.chatId || chatId;
            if (!resolution.deliverable) {
              statusText = resolution.status;
              finalSendError = null;
            } else {
              chatId = await sendPreparedToCandidateChatIds(candidateChatIds, { forceChatPrep: true });
              isSuccess = true;
              finalSendError = null;
            }
          } catch (aliasRetryErr) {
            finalSendError = aliasRetryErr;
          }
        }

        if (finalSendError && isWhatsAppChatAliasRetryError(finalSendError)) {
          const fallbackPhone = firstWhatsAppPhoneCandidate([
            target.phone,
            target.raw,
            attemptedCandidateChatIds,
            target.chatIds,
            target.chatId,
            chatId,
          ]);
          const canUseUiFallback = fallbackPhone.length >= 7 &&
            String(target.chatType || target.type || "").toLowerCase() !== "group";
          if (canUseUiFallback) {
            log.warn(`WhatsApp direct send failed for ${target.label || fallbackPhone}; trying browser UI fallback.`);
            try {
              chatId = await sendWhatsAppViaUiFallback(client, {
                phone: fallbackPhone,
                messageText,
                attachments,
              });
              isSuccess = true;
              statusText = "Sent Successfully";
              finalSendError = null;
            } catch (uiFallbackErr) {
              log.warn(
                `WhatsApp browser UI fallback failed for ${target.label || fallbackPhone}:`,
                uiFallbackErr.stack || uiFallbackErr.message || uiFallbackErr
              );
              finalSendError = uiFallbackErr;
            }
          }
        }

        if (finalSendError) {
          log.error(`WhatsApp send error for ${target.label || target.phone || target.chatId}:`, finalSendError.stack || finalSendError.message || finalSendError);
          reachedTrialLimit = isTrialLimitError(finalSendError);
          statusText = statusFromSendError(finalSendError);
        }
      }

      replyResult(i + 1, target, statusText, isSuccess, chatId);
      if (reachedTrialLimit) break;

      if (i < targets.length - 1) {
        const waitMs = delayMin + Math.random() * (delayMax - delayMin);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    const sent = campaignResults.filter((result) => result.success).length;
    const failed = campaignResults.filter((result) => !result.success).length;
    await refundReservedQuota(Math.max(0, quotaReservedCount - sent), "campaign completion");

    if (!shouldKeepSession) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await closeActiveWhatsAppSenderClient();
    }

    reply("whatsapp-finished", {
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
    const sent = campaignResults.filter((result) => result.success).length;
    await refundReservedQuota(Math.max(0, quotaReservedCount - sent), "campaign failure");
    reply("whatsapp-error", { message: friendlyWhatsAppError(err, err.message || "WhatsApp sender failed.") });
  }
}

ipcMain.on('start-whatsapp', async (event, payload = {}) => {
    if (activeWhatsAppSenderRun) {
        replyWhatsApp(event.sender, "whatsapp-error", { message: "A WhatsApp send is already running. Please wait for it to finish." });
        return;
    }

    activeWhatsAppSenderRun = runWhatsAppSender(event, payload)
        .catch((err) => {
            log.error("WhatsApp sender IPC failed:", err.stack || err.message || err);
            replyWhatsApp(event.sender, "whatsapp-error", { message: err.message || "WhatsApp sender failed." });
        })
        .finally(() => {
            activeWhatsAppSenderRun = null;
        });
    return activeWhatsAppSenderRun;
});

/*
Legacy WhatsApp sender kept for reference only. The active sender flow above uses
runWhatsAppSender, which handles saved chats, media, quotas, session reuse, and
runtime recovery in one path.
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
    webVersion: null,
    webVersionCache: {
        type: 'local',
        path: getSenderWebCachePath(),
        strict: false,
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
*/

ipcMain.handle('open-media-dialog', async () => {
    const result = await dialog.showOpenDialog({
        title: 'Select Files & Media',
        filters: [
            {
                name: 'Files & Media',
                extensions: [
                    'jpg', 'jpeg', 'png', 'webp', 'gif',
                    'mp4', '3gp', 'mov', 'm4v', 'webm', 'avi', 'mkv',
                    'mp3', 'm4a', 'aac', 'ogg', 'opus', 'wav',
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
ipcMain.on('start-email-campaign', async (event, payload = {}) => {
    const {
        emails = [],
        subject = "",
        body = "",
        attachmentPath,
        credentials = {},
        trialContext,
    } = payload || {};
    const uniqueEmails = [...new Set((Array.isArray(emails) ? emails : [])
        .map((email) => String(email || "").trim())
        .filter((email) => email.includes("@")))];

    if (!uniqueEmails.length) {
        event.reply('email-error', { message: 'Please provide at least one valid email address.' });
        return;
    }

    console.log(`Starting email campaign: ${uniqueEmails.length} recipients`);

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

    try {
        const emailQuota = createTrialQuota(trialContext, "emailsSent", event.sender);
        await emailQuota.take(uniqueEmails.length);
    } catch (err) {
        if (isTrialLimitError(err)) {
            sendTrialLimitReached(event.sender, err);
            event.reply('email-error', {
                message: err.message || 'Email sending limit reached.',
                trialLimit: serializeLimitError(err),
            });
        } else {
            event.reply('email-error', { message: err.message || 'Could not update email usage limit.' });
        }
        return;
    }

    // Build attachment if provided
    let attachments = [];
    if (attachmentPath && fs.existsSync(attachmentPath)) {
        attachments = [{ path: attachmentPath, filename: path.basename(attachmentPath) }];
        console.log(`📎 Attachment: ${path.basename(attachmentPath)}`);
    }

    // Send to each recipient
    for (let i = 0; i < uniqueEmails.length; i++) {
        const email = uniqueEmails[i];
        let statusText = 'Sent Successfully';
        let isSuccess = false;

        console.log(`\n[${i + 1}/${uniqueEmails.length}] -> ${email}`);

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
        if (i < uniqueEmails.length - 1) {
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

ipcMain.handle("facebook-open-manual-login", async (event, args = {}) => {
  try {
    const sendStatus = (payload) => event.sender.send("facebook-login-status", payload);
    return await facebookService.openManualLoginWindow({
      url: String(args?.url || ""),
      onStatus: sendStatus,
    });
  } catch (err) {
    log.error("Facebook secure login window failed:", err.message);
    return { success: false, status: "login_error", loggedIn: false, error: err.message };
  }
});

ipcMain.handle("facebook-open", async (_event, url) => {
  try {
    const result = await facebookService.openFacebook(url);
    if (result && typeof result === "object") return { success: true, ...result };
    return { success: true, url: result };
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

ipcMain.handle("facebook-export-marketplace-listings", async (_event, { listings, format } = {}) => {
  try {
    const safeFormat = ["csv", "xlsx", "json"].includes(format) ? format : "csv";
    const defaultPath = path.join(app.getPath("documents"), `facebook-marketplace-listings.${safeFormat}`);
    const result = await dialog.showSaveDialog({
      title: "Export Facebook Marketplace Listings",
      defaultPath,
      filters: [
        { name: "CSV", extensions: ["csv"] },
        { name: "Excel", extensions: ["xlsx"] },
        { name: "JSON", extensions: ["json"] },
      ],
    });

    if (result.canceled || !result.filePath) return { success: false, canceled: true };

    facebookService.exportMarketplaceListings(result.filePath, Array.isArray(listings) ? listings : [], safeFormat);
    log.info("Facebook Marketplace listings exported:", { format: safeFormat, count: listings?.length || 0 });
    return { success: true, filePath: result.filePath };
  } catch (err) {
    log.error("Facebook Marketplace export failed:", err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.on("facebook-start-collection", async (event, args = {}) => {
  try {
    const profileQuota = createTrialQuota(args.trialContext, "facebookProfiles", event.sender);
    await profileQuota.assertAvailable();
    const allowedProfiles = await profileQuota.remainingCount(Number(args.maxProfiles || 500));
    const collectionArgs = {
      ...args,
      maxProfiles: Math.max(1, Math.floor(allowedProfiles)),
    };
    const result = await facebookService.startCollection(collectionArgs, (progress) => {
      event.sender.send("facebook-collection-progress", progress);
    });
    const collectedCount = Array.isArray(result?.collectedProfiles)
      ? result.collectedProfiles.length
      : Array.isArray(result?.profiles)
        ? result.profiles.length
        : 0;
    if (collectedCount > 0) await profileQuota.take(collectedCount);
    event.sender.send("facebook-collection-result", result);
  } catch (err) {
    log.error("Facebook start-collection IPC error:", err.message);
    if (isTrialLimitError(err)) sendTrialLimitReached(event.sender, err);
    event.sender.send("facebook-collection-result", {
      success: false,
      error: err.message,
      trialLimit: serializeLimitError(err),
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

ipcMain.on("facebook-start-marketplace-search", async (event, args = {}) => {
  const sender = event.sender;
  try {
    const result = await facebookService.startMarketplaceSearch(args, (progress) => {
      sendIfAlive(sender, "facebook-marketplace-progress", progress);
    });
    sendIfAlive(sender, "facebook-marketplace-result", result);
  } catch (err) {
    log.error("Facebook start-marketplace-search IPC error:", err.message);
    sendIfAlive(sender, "facebook-marketplace-result", {
      success: false,
      error: err.message,
      listings: Array.isArray(args.existingListings) ? args.existingListings : [],
    });
  }
});

ipcMain.handle("facebook-stop-marketplace-search", async () => {
  return facebookService.stopMarketplaceSearch();
});

async function runFacebookMessaging(event, args = {}) {
  try {
    const messageQuota = createTrialQuota(args.trialContext, "facebookMessagesToday", event.sender);
    await messageQuota.assertAvailable();
    const profiles = Array.isArray(args.profiles) ? args.profiles : [];
    const allowedMessages = await messageQuota.remainingCount(profiles.length || 1);
    const messagingArgs = {
      ...args,
      profiles: profiles.slice(0, Math.max(0, Math.floor(allowedMessages))),
      messageLimiter: messageQuota,
    };
    const result = await facebookService.startMessaging(messagingArgs, (progress) => {
      event.sender.send("facebook-message-progress", progress);
    });
    event.sender.send("facebook-message-result", result);
  } catch (err) {
    log.error("Facebook send-messages IPC error:", err.message);
    if (isTrialLimitError(err)) sendTrialLimitReached(event.sender, err);
    event.sender.send("facebook-message-result", {
      success: false,
      error: err.message,
      trialLimit: serializeLimitError(err),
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
  rememberTrialContext(args.trialContext);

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
      case "getDeliveryDiagnostics":
        return { success: true, deliveryDiagnostics: whatsappCrmService.getDeliveryDiagnostics(args) };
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
      case "syncTemplatesFromMeta":
        return await whatsappCrmService.syncTemplatesFromMeta();
      case "submitTemplateToMeta":
        return await whatsappCrmService.submitTemplateToMeta(args);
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
    if (isTrialLimitError(err)) sendTrialLimitReached(_event.sender, err);
    return {
      success: false,
      error: err.message,
      trialLimit: serializeLimitError(err),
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
