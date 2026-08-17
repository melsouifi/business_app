const { app, BrowserWindow, ipcMain, shell} = require("electron");
const path = require("path");
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const { Client, LocalAuth } = require('whatsapp-web.js');
const { MessageMedia } = require('whatsapp-web.js');
const nodemailer = require('nodemailer');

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
const log = require("electron-log");
const createFacebookService = require("./scrapers/facebook");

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

// -------- Browser Launcher (Unified) -------- //

async function launchBrowser({ headless }) {
  try {
    if (chromePath) {
      log.info("Using system Chrome:", chromePath);
      return await puppeteer.launch({
        executablePath: chromePath,
        headless,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
    }

    log.warn("No Chrome detected — using bundled Chromium.");
    return await puppeteer.launch({
      headless,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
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

// Helper to gracefully stop long-running loops
function checkIfStopped() {
  if (!isScraping) throw new Error("⛔ Scraping stopped by user.");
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
  log.error(`Renderer console error: ${message} (${sourceId}:${line})`);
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

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  facebookService.close().catch((err) => log.warn("Facebook browser close failed:", err.message));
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
      browserInstances.push(browser);

      await page.goto("https://www.google.com/maps");
      await delay(4);

      if (lang_eng) await mapsLang(page);
      checkIfStopped();
      await delay(3)
      let data = await mainData(page, search);
    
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
      //await page.setViewport({ width: 1400, height: 900 });
      browserInstances.push(browser);

      await page.goto("https://www.google.com/maps");
      await delay(2);
      if (lang_eng) await mapsLang(page);

      for (const [countryName, states] of Object.entries(countries)) {
        checkIfStopped();
        for (const [stateName, cities] of Object.entries(states)) {
          checkIfStopped();
          if (cities && cities.length > 0) {
            console.log(`🌍 Scraping ${countryName} → ${stateName} → Cities:`, cities);
            for (let i = 0; i < cities.length; i++) {
              checkIfStopped();
              try {
                const searchQuery = `${search} in ${countryName} in ${stateName} in ${cities[i]}`;
                const mapUrl = await mapsUrl(page, searchQuery);
                allData.push({ country: countryName, state: stateName, city: cities[i], mapUrl });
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
            browserInstances.push(stateBrowser);

            await statePage.goto("https://www.google.com/maps");
            await delay(3);
            if (lang_eng) await mapsLang(statePage);

            const searchQuery = `${search} in ${countryName} in ${stateName}`;
            const mapUrl = await mapsUrl(statePage, searchQuery);

            allData.push({
              country: countryName,
              state: stateName,
              city: "",
              mapUrl: mapUrl,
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
          await scrapeManyCities(page, batch[j]);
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
            await scrapeManyCitiesData(page, uniqueBatch[j], scrapeEmailsCheck);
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
  console.log("🛑 Stop signal received. Attempting graceful shutdown...");
  isScraping = false; // this triggers checkIfStopped() to throw in the loop

  try {
    // Send partial results BEFORE clearing — don't reset allData here
    // The finally block in the scraping handler will clean up
    const snapshot = JSON.parse(JSON.stringify(currentData));
    if (snapshot.length > 0) {
      mainWindow.webContents.send("scraping-result", {
        success: true,
        stopped: true,
        partialResults: true,
        results: { allData: snapshot, emailDone: false },
        time: "Partial results (stopped by user)",
        message: "⛔ Scraping stopped by user.",
      });
    } else {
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

ipcMain.on('start-whatsapp', async (event, { numbers, message, mediaPath, delayMin = 10000, delayMax = 20000 }) => {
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

    // ── Step 3: Prepare attachment ───────────────────────────────────────────
    let attachment = null;
    if (mediaPath) {
        log.info('Media path received:', mediaPath);
        if (!fs.existsSync(mediaPath)) {
            log.error('Media file not found:', mediaPath);
            event.reply('whatsapp-error', { message: `Media file not found: ${mediaPath}` });
            return;
        }
        try {
            const b64Data = fs.readFileSync(mediaPath, { encoding: 'base64' });
            const ext = path.extname(mediaPath).toLowerCase();
            const mimeTypes = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.mp4': 'video/mp4',
                '.pdf': 'application/pdf',
            };
            const mime = mimeTypes[ext] || 'application/octet-stream';
            attachment = new WAMessageMedia(mime, b64Data, path.basename(mediaPath));
            log.info('Attachment ready:', path.basename(mediaPath), mime);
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
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--disable-web-security',
            '--allow-running-insecure-content',
        ],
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
            event.reply('whatsapp-progress', {
                count: i + 1,
                currentPhone: raw,
                status: statusText,
                success: false,
            });
            continue;
        }

        try {
            log.info(`  🔍 Looking up: ${cleanNumber}`);
            const numberId = await client.getNumberId(cleanNumber);
            log.info(`  📋 getNumberId result:`, JSON.stringify(numberId));

            if (numberId) {
                const chatId = numberId._serialized;
                log.info(`  📨 Sending to chatId: ${chatId}`);
                log.info(`  📝 Message: "${message}"`);
                log.info(`  📎 Has attachment: ${!!attachment}`);

                if (attachment) {
                    const opts = message?.trim() ? { caption: message.trim() } : {};
                    log.info(`  📎 Sending with attachment, opts:`, JSON.stringify(opts));
                    await client.sendMessage(chatId, attachment, opts);
                } else {
                    if (!message || !message.trim()) {
                        log.warn(`  ⚠️ Message is empty — skipping send`);
                        statusText = 'Empty Message';
                        event.reply('whatsapp-progress', {
                            count: i + 1,
                            currentPhone: raw,
                            status: statusText,
                            success: false,
                        });
                        continue;
                    }
                    await client.sendMessage(chatId, message.trim());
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

        event.reply('whatsapp-progress', {
            count: i + 1,
            currentPhone: raw,
            status: statusText,
            success: isSuccess,
        });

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
    event.reply('whatsapp-finished');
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
        title: 'Select Media File',
        filters: [
            { name: 'Images & Videos', extensions: ['jpg', 'jpeg', 'png', 'mp4'] }
        ],
        properties: ['openFile']
    });

    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0]; // absolute path, guaranteed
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
