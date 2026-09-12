const fs = require("fs");
const fsp = require("fs/promises");
const http = require("http");
const path = require("path");
const { pathToFileURL } = require("url");
const puppeteer = require("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const APP_URL = "http://127.0.0.1:5173";
const HARNESS_URL = `${APP_URL}/promo/harness.html`;
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const TMP_DIR = path.join(ROOT, "tmp", "pdfs", "veilminer-guide");
const SHOT_DIR = path.join(TMP_DIR, "screenshots");
const QA_DIR = path.join(TMP_DIR, "qa");
const OUT_DIR = path.join(ROOT, "output", "pdf");
const HTML_PATH = path.join(TMP_DIR, "veilminer-app-user-guide.html");
const PDF_PATH = path.join(OUT_DIR, "veilminer-app-user-guide.pdf");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assetUrl(filePath) {
  return pathToFileURL(path.resolve(filePath)).href;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function requestUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer() {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30000) {
    if (await requestUrl(APP_URL)) return;
    await sleep(500);
  }
  throw new Error(`Vite server did not respond at ${APP_URL}`);
}

async function launchBrowser(viewport = { width: 1440, height: 900 }) {
  if (!fs.existsSync(CHROME_PATH)) throw new Error(`Chrome was not found at ${CHROME_PATH}`);
  return puppeteer.launch({
    headless: "new",
    executablePath: CHROME_PATH,
    defaultViewport: { ...viewport, deviceScaleFactor: 1 },
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--allow-file-access-from-files",
      "--font-render-hinting=medium",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
}

async function waitForReady(page) {
  await page.waitForFunction(() => window.__PROMO_READY === true, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await sleep(400);
}

async function waitForText(page, text, timeout = 15000) {
  await page.waitForFunction((needle) => document.body.innerText.includes(needle), { timeout }, text);
}

async function setValue(page, selector, value) {
  await page.waitForSelector(selector, { visible: true, timeout: 12000 });
  await page.$eval(selector, (element, nextValue) => {
    element.value = nextValue;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function setChecked(page, selector, checked) {
  await page.waitForSelector(selector, { visible: true, timeout: 12000 });
  await page.$eval(selector, (element, nextChecked) => {
    if (element.checked !== nextChecked) {
      element.checked = nextChecked;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, checked);
}

async function clickButtonByText(page, text) {
  await page.evaluate((buttonText) => {
    const button = Array.from(document.querySelectorAll("button"))
      .find((item) => item.textContent.replace(/\s+/g, " ").trim().includes(buttonText));
    if (!button) throw new Error(`Button not found: ${buttonText}`);
    button.click();
  }, text);
}

async function clickCrmTab(page, label) {
  await page.evaluate((tabLabel) => {
    const button = Array.from(document.querySelectorAll(".tabs button, .sidebar-nav button"))
      .find((item) => item.textContent.replace(/\s+/g, " ").trim().startsWith(tabLabel));
    if (!button) throw new Error(`CRM tab not found: ${tabLabel}`);
    button.click();
  }, label);
  await sleep(550);
}

async function setLabeledField(page, rootSelector, labelText, value) {
  await page.evaluate(({ rootSelector, labelText, value }) => {
    const roots = rootSelector ? Array.from(document.querySelectorAll(rootSelector)) : [document];
    for (const root of roots) {
      const label = Array.from(root.querySelectorAll("label"))
        .find((item) => item.querySelector("span")?.textContent.trim() === labelText);
      const field = label?.querySelector("input, select, textarea");
      if (!field) continue;
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
  }, { rootSelector, labelText, value });
}

async function scrollTo(page, y) {
  await page.evaluate((nextY) => window.scrollTo({ top: nextY, left: 0, behavior: "instant" }), y);
  await sleep(300);
}

async function fillQuickChat(page) {
  await clickButtonByText(page, "New Chat");
  await waitForText(page, "Create, assign, and reply from one place");
  await setLabeledField(page, ".quick-chat-fields", "Phone", "201009998888");
  await setLabeledField(page, ".quick-chat-fields", "Name", "New Clinic Lead");
  await setLabeledField(page, ".quick-chat-fields", "Opt-in", "opted_in");
  await setLabeledField(page, ".quick-chat-fields", "Stage", "Interested");
  await setLabeledField(page, ".quick-chat-fields", "Agent", "Sales Team");
  await setLabeledField(page, ".quick-chat-fields", "Tags", "pricing, demo");
  await setLabeledField(page, ".quick-chat-fields", "Draft", "Hi, I can share the WhatsApp CRM demo and pricing.");
}

const screenshots = [
  {
    id: "01-login",
    title: "Login",
    url: `${APP_URL}/#/login`,
    waitText: "Login",
  },
  {
    id: "02-overview",
    title: "Home Overview",
    scene: "home",
    waitText: "VeilMiner",
  },
  {
    id: "03-find-locations",
    title: "Find Locations",
    scene: "find",
    waitSelector: "#search",
    action: async (page) => {
      await setValue(page, "#search", "dental clinics in Cairo");
      await setChecked(page, "#lang-eng", true);
      await setChecked(page, "#scrape-emails-check", true);
      await setChecked(page, "#scraping-window-check", true);
    },
  },
  {
    id: "04-map-results",
    title: "Google Maps Results",
    scene: "mapsResults",
    waitText: "Nile Dental Clinic",
    action: async (page) => setValue(page, "input[type='search']", "Cairo"),
  },
  {
    id: "05-current-data",
    title: "Current Data",
    scene: "mapsResults",
    waitText: "Nile Dental Clinic",
    action: async (page) => scrollTo(page, 500),
  },
  {
    id: "06-scrape-websites",
    title: "Scrape Websites",
    scene: "websites",
    waitSelector: "textarea",
    action: async (page) => setValue(page, "textarea", [
      "https://niledental.example",
      "https://cairofitness.example",
      "https://lotuscoffee.example",
    ].join("\n")),
  },
  {
    id: "07-website-results",
    title: "Website Results",
    scene: "websiteResults",
    waitText: "partners@lotuscoffee.example",
  },
  {
    id: "08-scrape-reviews",
    title: "Scrape Reviews",
    scene: "reviews",
    waitText: "Google Maps",
    action: async (page) => setValue(page, "textarea", [
      "https://maps.google.com/?cid=10001",
      "https://maps.google.com/?cid=10002",
    ].join("\n")),
  },
  {
    id: "09-review-results",
    title: "Review Results",
    scene: "reviewResults",
    waitText: "Professional team",
  },
  {
    id: "10-facebook-page-search",
    title: "Facebook Page Search",
    scene: "pageSearch",
    waitText: "Facebook Page Search",
    action: async (page) => {
      await setValue(page, "#page-keyword", "dental clinic");
      await setLabeledField(page, ".settings-grid", "Country", "Egypt");
      await setLabeledField(page, ".settings-grid", "City", "Cairo");
      await setLabeledField(page, ".settings-grid", "Max results", "120");
      await page.evaluate(() => {
        const select = Array.from(document.querySelectorAll(".filters-card label"))
          .find((item) => item.querySelector("span")?.textContent.trim() === "Contact")
          ?.querySelector("select");
        if (select) {
          select.value = "contact";
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      await clickButtonByText(page, "Start Search");
      await waitForText(page, "Nile Dental Clinic");
      await scrollTo(page, 850);
    },
  },
  {
    id: "11-facebook-groups",
    title: "Facebook Group Sender",
    scene: "groups",
    waitText: "Facebook Group Sender",
    action: async (page) => {
      await setValue(page, "#group-url", "https://www.facebook.com/groups/cairo.business");
      await clickButtonByText(page, "Scrape Members");
      await waitForText(page, "Ahmed Hassan");
      await setValue(page, "#message-template", "Hi {first_name}, we help local businesses find more qualified leads.");
      await clickButtonByText(page, "Preview");
      await scrollTo(page, 760);
    },
  },
  {
    id: "12-email-sender",
    title: "Email Bulk Sender",
    scene: "email",
    waitText: "sales@yourbusiness.com",
    action: async (page) => {
      await setValue(page, "textarea[placeholder^='e.g. john']", "mona@example.com\nkarim@example.com\nsara@example.com");
      await scrollTo(page, 420);
      await setValue(page, "input[placeholder='Your email subject...']", "Grow your local lead pipeline");
      await setValue(page, "textarea[placeholder^='Type your email']", "Hi {{name}}, we found your business and can help you reach more local customers.");
    },
  },
  {
    id: "13-whatsapp-bulk",
    title: "WhatsApp Bulk Sender",
    scene: "whatsapp",
    waitText: "WhatsApp Bulk Sender",
    action: async (page) => {
      await setValue(page, "textarea[placeholder^='e.g. 201']", "201001112222\n201113334444\n201225550199");
      await scrollTo(page, 360);
      await setValue(page, "textarea[placeholder='Type your message here...']", "Hello, we can help your business collect leads and follow up faster.");
      await clickButtonByText(page, "Verify & Send Messages");
      await waitForText(page, "Campaign Results");
    },
  },
  {
    id: "14-crm-setup",
    title: "WhatsApp CRM Setup",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Setup");
      await waitForText(page, "Official Cloud API");
    },
  },
  {
    id: "15-crm-inbox",
    title: "WhatsApp CRM Inbox",
    scene: "crm",
    waitText: "Mona Ali",
  },
  {
    id: "16-crm-triage",
    title: "WhatsApp CRM Triage",
    scene: "crm",
    waitText: "Mona Ali",
    action: async (page) => {
      await setValue(page, "textarea[placeholder='Add an internal note']", "Hot lead. Send pricing after demo.");
      await scrollTo(page, 180);
    },
  },
  {
    id: "17-crm-new-chat",
    title: "WhatsApp CRM New Chat",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await fillQuickChat(page);
      await scrollTo(page, 120);
    },
  },
  {
    id: "18-crm-contacts",
    title: "WhatsApp CRM Contacts",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Contacts");
      await waitForText(page, "Mona Ali");
      await setValue(page, "input[placeholder='Search contacts']", "pricing");
    },
  },
  {
    id: "19-crm-campaigns",
    title: "WhatsApp CRM Campaigns",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Campaigns");
      await waitForText(page, "September local leads promo");
      await scrollTo(page, 80);
    },
  },
  {
    id: "20-crm-templates",
    title: "WhatsApp CRM Templates",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Templates");
      await waitForText(page, "lead_intro");
    },
  },
  {
    id: "21-crm-automation",
    title: "WhatsApp CRM Automation",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Automation");
      await waitForText(page, "Automation Rules");
    },
  },
  {
    id: "22-crm-analytics",
    title: "WhatsApp CRM Analytics",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Analytics");
      await waitForText(page, "Messages sent");
    },
  },
  {
    id: "23-crm-limits",
    title: "WhatsApp CRM API Limits",
    scene: "crm",
    waitText: "Team Inbox",
    action: async (page) => {
      await clickCrmTab(page, "Limits");
      await waitForText(page, "API Limits & Usage");
      await scrollTo(page, 520);
    },
  },
  {
    id: "24-logs",
    title: "Log Viewer",
    scene: "logs",
    waitText: "Website scraper found",
    action: async (page) => setValue(page, "input[placeholder^='Filter logs']", "whatsapp"),
  },
];

const shotById = new Map(screenshots.map((shot) => [shot.id, path.join(SHOT_DIR, `${shot.id}.png`)]));

async function captureScreenshots() {
  await fsp.mkdir(SHOT_DIR, { recursive: true });
  const browser = await launchBrowser();
  const page = await browser.newPage();
  page.setDefaultTimeout(18000);
  const failures = [];

  for (const shot of screenshots) {
    const url = shot.url || `${HARNESS_URL}?scene=${encodeURIComponent(shot.scene)}`;
    const outputPath = shotById.get(shot.id);
    console.log(`Capturing ${shot.id} - ${shot.title}`);
    try {
      await page.goto(url, { waitUntil: "networkidle2", timeout: 35000 });
      if (!shot.url) await waitForReady(page);
      if (shot.waitSelector) await page.waitForSelector(shot.waitSelector, { visible: true, timeout: 15000 });
      if (shot.waitText) await waitForText(page, shot.waitText);
      if (shot.action) await shot.action(page);
      await sleep(500);
      await page.screenshot({ path: outputPath, type: "png", fullPage: false });
    } catch (error) {
      failures.push({ id: shot.id, title: shot.title, error: error.message });
      console.warn(`Skipped ${shot.id}: ${error.message}`);
    }
  }

  await browser.close();
  return failures;
}

const chapters = [
  {
    id: "quick-start",
    title: "Quick Start",
    image: "02-overview",
    purpose: "Start here when opening VeilMiner for the first time.",
    intro: "VeilMiner is a desktop workflow for finding businesses, enriching lead data, exporting clean lists, and following up through email, WhatsApp, and Facebook tools.",
    steps: [
      "Log in with the email and password for your account.",
      "Open the home workspace and choose the task you want to run.",
      "Use Find Locations first when you need new Google Maps leads.",
      "Export or enrich the results, then move qualified contacts into email, WhatsApp, Facebook, or WhatsApp CRM follow-up.",
      "Use Logs when a browser, scraper, sender, or API task needs troubleshooting.",
    ],
    features: [
      ["Home workspace", "Shows the main modules: Google Maps discovery, website enrichment, reviews, Facebook tools, email, WhatsApp, WhatsApp CRM, and logs."],
      ["Help button", "Opens a support request modal from most screens. A logged-in user can submit a message to the support collection."],
      ["Recommended workflow", "Find leads, enrich details, export rows, run outreach, then track follow-up activity."],
    ],
  },
  {
    id: "login-access",
    title: "Login And Access",
    image: "01-login",
    purpose: "Use this screen to enter the app and control access to protected features.",
    intro: "Most operational pages are protected. The normal flow is to sign in, land on the home page, and continue while the account has an active trial or paid access.",
    steps: [
      "Enter the account email.",
      "Enter the account password.",
      "Choose Login. After a successful login, the app routes to Home.",
      "If the trial has expired, follow the payment screen to unlock full access.",
    ],
    features: [
      ["Email/password fields", "Authenticate the user through Firebase auth."],
      ["Trial check", "The home screen checks the user record and can show trial days remaining or full-access status."],
      ["Payment routing", "Expired trial users are sent to the payment screen before protected tools can be used."],
    ],
  },
  {
    id: "find-locations",
    title: "Find Locations",
    image: "03-find-locations",
    purpose: "Find businesses from Google Maps by keyword and location.",
    intro: "This is the lead-discovery starting point. The app sends the search plan to the Electron scraper, listens for progress, and opens the results table when the run finishes.",
    steps: [
      "Type a search phrase such as 'dental clinics in Cairo'.",
      "Choose English language output if you want translated/English Google Maps pages.",
      "Enable Display Scraping Window when you want to watch the browser automation.",
      "Enable Scrape Emails & Social Links when you want website enrichment during the same run.",
      "Use country, state, and city selectors when you want the app to build searches across multiple locations.",
      "Choose Start Scraping. Use Stop when you need to cancel a long run.",
    ],
    features: [
      ["Search", "Main keyword or service query sent to Google Maps."],
      ["Language option", "Controls English-language scraping behavior."],
      ["Display scraping window", "Shows the browser while the scraper is running."],
      ["Scrape Emails & Social Links", "Adds website email/social extraction after place discovery."],
      ["Search by country", "Lets the user choose a country, states, and cities instead of typing one location manually."],
      ["View Current Data", "Appears during long scrapes once partial results exist, so progress can be reviewed before the run completes."],
    ],
  },
  {
    id: "maps-results",
    title: "Google Maps Results",
    image: "04-map-results",
    purpose: "Review, filter, enrich, and export discovered businesses.",
    intro: "Results are flattened into a searchable table. Rows can include place name, category, rating, review count, website, phone number, address, map URL, Google Place ID, email fields, and social links.",
    steps: [
      "Use the search box to narrow results by place, city, email, website, phone, or address.",
      "Use the filter dropdown to focus on all rows, rows with useful contact data, or rows missing useful contact data.",
      "Export to Excel for spreadsheet work or JSON for automation handoff.",
      "When email enrichment was not already completed, use Scrape Emails & Socials from the results page.",
    ],
    features: [
      ["Search and filter", "Keeps large tables manageable when many cities were scraped."],
      ["Excel export", "Creates an XLSX spreadsheet from visible rows."],
      ["JSON export", "Creates structured JSON for backups or developer workflows."],
      ["Scrape Emails", "Runs the website scraper on result rows that have websites."],
      ["Pagination", "Keeps the results table usable when the scrape returns many businesses."],
    ],
  },
  {
    id: "current-data",
    title: "Current Data During A Scrape",
    image: "05-current-data",
    purpose: "Inspect partial scraping data before the full job finishes.",
    intro: "The Current Data view listens for partial scraper updates from the Electron process. It is useful during long country/state/city runs.",
    steps: [
      "Start a Google Maps scrape from Find Locations.",
      "When partial results exist, choose View Current Data.",
      "Search, filter, and paginate the live dataset.",
      "Export partial Excel or JSON if you need to save progress before stopping.",
    ],
    features: [
      ["Live update listener", "Receives current data from the Electron bridge."],
      ["Filtered exports", "Exports the rows currently visible after search/filtering."],
      ["Progress protection", "Useful if a long scrape must be stopped but collected rows should be preserved."],
    ],
  },
  {
    id: "scrape-websites",
    title: "Scrape Emails And Social Links",
    image: "06-scrape-websites",
    purpose: "Extract contact details from known websites.",
    intro: "Use this when you already have website URLs or when you want a dedicated enrichment run separate from Google Maps discovery.",
    steps: [
      "Paste one website URL per line or upload an Excel file.",
      "Review the detected websites list.",
      "Choose Start Scraping.",
      "After completion, review extracted emails and social links in the results page.",
    ],
    features: [
      ["Manual URL input", "Fast path for small batches."],
      ["Excel upload", "Reads URLs from spreadsheet cells."],
      ["Detected Websites", "Shows what the app found before the run starts."],
      ["Output fields", "Website, place name where available, emails, Facebook, Instagram, YouTube, LinkedIn, and other social links."],
    ],
  },
  {
    id: "website-results",
    title: "Website Results",
    image: "07-website-results",
    purpose: "Validate and export website enrichment results.",
    intro: "This table is focused on contacts found on websites. It is usually the final check before sending rows to email or CRM workflows.",
    steps: [
      "Use the filter dropdown to focus on rows with emails or social links.",
      "Scan each row for important contact channels.",
      "Export Excel for sales work or JSON for a structured backup.",
    ],
    features: [
      ["Email columns", "Stores one or more emails found on a site."],
      ["Social columns", "Stores Facebook, Instagram, YouTube, LinkedIn, X/Twitter, and other discovered profile links."],
      ["Clickable links", "URL values are shown as links when the table can identify them."],
    ],
  },
  {
    id: "scrape-reviews",
    title: "Scrape Reviews",
    image: "08-scrape-reviews",
    purpose: "Collect Google review text and reviewer metadata from map URLs.",
    intro: "The reviews tool is for market research, reputation checks, and understanding customer language for a business or category.",
    steps: [
      "Paste Google Maps URLs or upload an Excel file that contains map links.",
      "Review the detected URL list.",
      "Start scraping reviews.",
      "Export the collected review dataset as JSON from the results screen.",
    ],
    features: [
      ["Manual URL input", "Accepts one URL per line."],
      ["Excel upload", "Extracts URLs from spreadsheet cells."],
      ["Detected URLs", "Confirms the list before the scraper starts."],
      ["Review output", "Includes reviewer name, rating, review date, review content, and profile link where available."],
    ],
  },
  {
    id: "review-results",
    title: "Review Results",
    image: "09-review-results",
    purpose: "Read and export collected Google reviews.",
    intro: "Review results are grouped by the source map URL and paginated for scanning.",
    steps: [
      "Review the rating, date, text, and profile link for each collected review.",
      "Move through pages when the dataset is large.",
      "Export JSON for storage, analysis, or sharing with another tool.",
    ],
    features: [
      ["Grouped URL heading", "Keeps each business or map target separate."],
      ["JSON export", "Preserves review structure for later analysis."],
      ["Pagination", "Keeps longer review sets readable."],
    ],
  },
  {
    id: "facebook-page-search",
    title: "Facebook Page Search",
    image: "10-facebook-page-search",
    purpose: "Find Facebook business pages and collect contact-ready page details.",
    intro: "This tool opens a controlled Facebook browser session, searches pages by keyword and location, filters results, and exports structured page data.",
    steps: [
      "Connect or check the saved Facebook session.",
      "Enter a keyword, country, city, and max result settings.",
      "Apply filters such as followers, likes, category, and contact availability.",
      "Start the search and watch progress messages.",
      "Sort or filter the results table, then export CSV or JSON.",
    ],
    features: [
      ["Facebook Login", "Uses a saved browser session so the user does not need to log in every run."],
      ["Search settings", "Keyword, country, city, max results, and scroll behavior control the collection scope."],
      ["Contact filters", "Can focus on pages with email, phone, website, or any contact method."],
      ["Results table", "Shows page name, category, followers, likes, rating/reviews, contact fields, website, address, city, country, and source URLs."],
      ["CSV/JSON export", "Exports visible page rows for outreach or CRM use."],
    ],
  },
  {
    id: "facebook-groups",
    title: "Facebook Group Sender",
    image: "11-facebook-groups",
    purpose: "Collect group members or import profiles, then send personalized Facebook messages.",
    intro: "Use this for Facebook group outreach workflows where you need a profile list, a selected range, optional media, and controlled send delays.",
    steps: [
      "Connect the Facebook session.",
      "Paste a Facebook group URL and choose max profiles, max scrolls, and scroll delay.",
      "Scrape members or import a profile file.",
      "Choose the row range to message and optionally export the member list.",
      "Write a message using variables like {name} or {first_name}.",
      "Add media if needed, set min/max delay, preview the message, then send.",
    ],
    features: [
      ["Scrape/import modes", "Collect members from a group or load an existing CSV, XLSX, XLS, or JSON profile file."],
      ["Range selector", "Controls which rows will receive the message."],
      ["Personalization variables", "{name} inserts the full profile name; {first_name} inserts the first name."],
      ["Media attachments", "Adds images, videos, or other supported files through the Electron file picker."],
      ["Skip already sent", "Avoids sending to profiles already marked as sent."],
      ["Progress panel", "Shows current profile, sent count, failed count, skipped count, and waiting time."],
    ],
  },
  {
    id: "email-sender",
    title: "Email Bulk Sender",
    image: "12-email-sender",
    purpose: "Send bulk email campaigns from manual addresses or spreadsheet rows.",
    intro: "The email sender stores SMTP settings through the Electron backend, supports manual and Excel recipients, and records per-recipient campaign status.",
    steps: [
      "Configure SMTP host, port, email address, password/app password, and SSL mode.",
      "Paste recipients or upload an Excel file.",
      "For Excel input, choose start and end rows to send.",
      "Optionally add one attachment.",
      "Enter a subject and message body. HTML is supported.",
      "Start the campaign and watch transmission logs.",
      "Export campaign results after completion.",
    ],
    features: [
      ["SMTP account", "Supports common SMTP servers such as Gmail with an app password."],
      ["Manual recipients", "Accepts one email per line."],
      ["Excel range", "Lets the user send only part of a spreadsheet."],
      ["Attachment picker", "Adds a file to every outgoing email."],
      ["Transmission logs", "Shows connection, send progress, finished status, and errors."],
    ],
  },
  {
    id: "whatsapp-bulk",
    title: "WhatsApp Bulk Sender",
    image: "13-whatsapp-bulk",
    purpose: "Send direct WhatsApp outreach from a phone list with optional media.",
    intro: "This sender is separate from the official WhatsApp CRM. It uses WhatsApp Web login and is best for direct manual-style outreach batches.",
    steps: [
      "Scan the QR code if the WhatsApp Web session is not already connected.",
      "Paste phone numbers with country code or upload an Excel file.",
      "For Excel input, choose start and end rows.",
      "Attach media if needed.",
      "Write the message body.",
      "Choose Verify & Send Messages and monitor the logs/results.",
      "Export campaign results to Excel after the run.",
    ],
    features: [
      ["QR login", "Connects a WhatsApp Web session."],
      ["Manual phone input", "Accepts one phone number per line."],
      ["Excel upload and row range", "Controls which spreadsheet rows will be messaged."],
      ["Media picker", "Adds files to messages."],
      ["Campaign Results", "Shows sent, failed, and total delivery result rows."],
    ],
  },
  {
    id: "crm-setup",
    title: "WhatsApp CRM - Setup",
    image: "14-crm-setup",
    purpose: "Connect the official WhatsApp Business Platform / Cloud API.",
    intro: "The CRM is built for official Cloud API operation. Manual Link Mode exists for wa.me drafts, but Cloud API is required for inbox sync, statuses, and automation.",
    steps: [
      "Choose Official Cloud API when you want in-app sending, inbox sync, status updates, and automation.",
      "Enter WhatsApp Business Account ID, Phone Number ID, API version, optional Meta App ID, permanent access token, app secret, webhook verify token, and public webhook URL.",
      "Save settings and test the connection.",
      "Check backend status for token, app secret, verify token, local webhook, and business phone.",
      "Optionally upload a business profile photo and send a test message.",
    ],
    features: [
      ["Cloud API settings", "Connects the desktop backend to the WhatsApp Business Platform."],
      ["Manual Link Mode", "Generates wa.me links only. It does not sync inbound messages, delivery statuses, read receipts, or automated replies."],
      ["Webhook URLs", "Local default is http://127.0.0.1:28783/webhooks/whatsapp; Meta needs a public HTTPS URL pointed to that endpoint or equivalent backend routing."],
      ["Backend secret handling", "Secrets are stored by the Electron backend; the renderer only receives redacted configuration flags."],
    ],
  },
  {
    id: "crm-inbox",
    title: "WhatsApp CRM - Team Inbox",
    image: "15-crm-inbox",
    purpose: "Manage live customer conversations from one workspace.",
    intro: "The inbox brings conversations, unread counts, assignment, lead stage, tags, messages, templates, quick replies, and internal notes into one screen.",
    steps: [
      "Select a conversation from the inbox list.",
      "Review message history, lead stage, assignment, tags, and contact details.",
      "Use quick replies or templates for common responses.",
      "Add internal notes for the team.",
      "Refresh the inbox when needed or rely on live updates when the bridge is active.",
    ],
    features: [
      ["Conversation list", "Shows open conversations, unread markers, status, preview, and last activity."],
      ["Thread pane", "Shows inbound and outbound messages with status context."],
      ["Lead triage", "Keeps stage, assigned agent, follow-up date, and tags next to the conversation."],
      ["Internal notes", "Stores team-only context without sending it to the customer."],
    ],
  },
  {
    id: "crm-new-chat",
    title: "WhatsApp CRM - New Chat",
    image: "17-crm-new-chat",
    purpose: "Create or open a CRM conversation from a phone number.",
    intro: "New Chat is a fast way to add a lead, set the correct CRM metadata, and prepare the first message.",
    steps: [
      "Choose New Chat from the Team Inbox.",
      "Enter phone number and optional contact name.",
      "Set lead stage, agent, follow-up date, opt-in status, and tags.",
      "Write a draft message or prepare an approved template depending on Cloud API availability.",
      "Start the chat to create or open the conversation.",
    ],
    features: [
      ["Opt-in field", "Keeps compliance status visible before messaging."],
      ["Draft field", "Prepares a first response without losing context."],
      ["Template readiness", "Shows when the account can send approved templates."],
    ],
  },
  {
    id: "crm-contacts",
    title: "WhatsApp CRM - Contacts",
    image: "18-crm-contacts",
    purpose: "Maintain the central WhatsApp contact database.",
    intro: "Contacts are where imported leads, CRM conversations, opt-in status, stages, sources, and tags meet.",
    steps: [
      "Import contacts from CSV, XLSX, or XLS.",
      "Search contacts or filter by lead stage and tag.",
      "Select contacts for export, removal, or campaign audience use.",
      "Export contacts as CSV, JSON, or XLSX.",
      "Open a chat from any contact row when follow-up is needed.",
    ],
    features: [
      ["Search and filters", "Find contacts by name, phone, tag, source, stage, or related fields."],
      ["Bulk selection", "Feeds campaign audience selection and removal workflows."],
      ["Export formats", "CSV, JSON, and XLSX exports are available."],
      ["Contact fields", "Name, phone, WhatsApp ID, tags, source, opt-in status, lead stage, and last message date."],
    ],
  },
  {
    id: "crm-campaigns",
    title: "WhatsApp CRM - Campaign Manager",
    image: "19-crm-campaigns",
    purpose: "Create, schedule, run, and monitor WhatsApp campaigns.",
    intro: "Campaign Manager can use saved CRM contacts, typed phone numbers, or imported spreadsheet audiences. It supports approved templates and direct message mode.",
    steps: [
      "Choose campaign name, type, template/message, language, and variables.",
      "Add media if using direct message delivery and the media fits WhatsApp limits.",
      "Choose recipients from saved contacts, manual numbers, or imported files.",
      "Set the start time and send interval.",
      "Launch or schedule the campaign.",
      "Use the Delivery Queue to refresh, run now, cancel, remove, or review scheduled and archived campaigns.",
    ],
    features: [
      ["Readiness panel", "Shows whether content, audience, template variables, Cloud API mode, and media limits are ready."],
      ["Audience sources", "Saved contacts, pasted numbers, and CSV/XLSX/XLS imports can be combined and deduplicated."],
      ["Template delivery", "Uses Meta-approved templates for compliant campaign sends."],
      ["Direct message delivery", "Uses normal text/media content when allowed by account and conversation rules."],
      ["Queue metrics", "Shows active campaigns, running count, pending recipients, and next scheduled send."],
    ],
  },
  {
    id: "crm-templates",
    title: "WhatsApp CRM - Template Library",
    image: "20-crm-templates",
    purpose: "Maintain template records used for campaigns and outside-window replies.",
    intro: "Template Library keeps local records for approved Meta templates and drafts. These records make campaign setup faster and reduce variable mistakes.",
    steps: [
      "Review approved templates and drafts.",
      "Create a new template record or edit an existing one.",
      "Set template name, language, category, status, variables, and body.",
      "Use a template directly in Campaign Manager when it is approved.",
    ],
    features: [
      ["Approved status", "Only approved templates can be used for compliant template campaign delivery."],
      ["Variables", "Keeps expected placeholders visible so campaign values match the template body."],
      ["Presets", "Provide quick starting points for common template types."],
    ],
  },
  {
    id: "crm-automation",
    title: "WhatsApp CRM - Automation Rules",
    image: "21-crm-automation",
    purpose: "Automate common inbound-message responses.",
    intro: "Automation rules run for inbound webhook messages in Cloud API mode. They are useful for common keywords, away-hours replies, and controlled repeat responses.",
    steps: [
      "Open Automation in the CRM sidebar.",
      "Enable or disable each rule.",
      "Edit the reply text.",
      "For keyword rules, define comma-separated keywords.",
      "For away-hours rules, set start and end hours.",
      "Set minutes between replies to prevent repeated automatic responses.",
      "Save Rules.",
    ],
    features: [
      ["Keyword rules", "Trigger when inbound messages match configured words such as pricing, cost, or demo."],
      ["Away-hours rules", "Respond automatically outside normal team availability."],
      ["Cooldown", "Controls the minimum time between repeated automation replies."],
    ],
  },
  {
    id: "crm-analytics-limits",
    title: "WhatsApp CRM - Analytics And API Limits",
    image: "22-crm-analytics",
    secondaryImage: "23-crm-limits",
    purpose: "Measure CRM activity and monitor WhatsApp/Meta account health.",
    intro: "The CRM includes local analytics for sales operations and API-limit views for Cloud API account visibility.",
    steps: [
      "Use Analytics to review conversations, open leads, unread conversations, new contacts, sent messages, received messages, and campaign activity.",
      "Use date filters when you need a specific reporting window.",
      "Use Limits to check local usage, Meta messaging analytics, Graph usage headers, phone/account state, quality rating, throughput, and request errors.",
      "Refresh Meta usage when you need the latest account snapshot.",
    ],
    features: [
      ["Analytics cards", "Summarize conversation and message activity from saved CRM data."],
      ["API health strip", "Shows status indicators such as messaging tier, quality, phone status, throughput, and account mode."],
      ["Usage panels", "Separate local usage, Meta analytics, Graph usage, and request-error diagnostics."],
      ["Limit parameters", "Lists individual values checked across account, phone, WABA, local usage, and request categories."],
    ],
  },
  {
    id: "logs",
    title: "Logs And Troubleshooting",
    image: "24-logs",
    purpose: "Inspect app activity when a scraper, sender, browser, or API workflow needs diagnosis.",
    intro: "The log viewer reads the Electron app log and gives basic filtering controls so errors and progress messages can be found quickly.",
    steps: [
      "Choose Refresh to reload the current log.",
      "Use Test Log to confirm logging is working.",
      "Open Folder when you need the raw log file.",
      "Filter by text such as whatsapp, error, chrome, facebook, or scraper.",
      "Filter by level when you need only info, warning, or error messages.",
      "Enable auto refresh during long tasks.",
    ],
    features: [
      ["Status bar", "Shows log path and line counts."],
      ["Text filter", "Narrows noisy logs to the task you are debugging."],
      ["Level filter", "Focuses on errors or warnings."],
      ["Auto refresh", "Keeps the viewer updated while jobs are running."],
    ],
  },
  {
    id: "best-practices",
    title: "Operating Best Practices",
    purpose: "Use the app reliably and keep outreach workflows clean.",
    intro: "These practices are not separate screens, but they affect day-to-day success with VeilMiner.",
    steps: [
      "Start with a narrow keyword and a small city test before launching large country/state jobs.",
      "Export raw results before heavy filtering or manual cleanup.",
      "Keep Chrome installed and available because the scrapers and Facebook tools depend on browser automation.",
      "Use app passwords or provider-approved SMTP credentials for email sending.",
      "Respect platform rules, opt-in requirements, unsubscribe requests, and local messaging laws.",
      "Use Cloud API mode for WhatsApp CRM when you need reliable status tracking and automation.",
      "Keep webhook URLs stable and public HTTPS when using Meta webhooks.",
      "Use Logs after every failed run before retrying, so you know whether the issue is login, network, selector, rate limit, credentials, or input data.",
    ],
    features: [
      ["Data quality", "Clean phone numbers, websites, and emails before sending campaigns."],
      ["Credential safety", "Avoid sharing SMTP, Facebook, Meta, or WhatsApp credentials in screenshots or exports."],
      ["Small-batch testing", "Send to a small audience first to verify formatting, links, media, and account status."],
      ["Backups", "Keep Excel/JSON exports for important lead lists and campaign results."],
    ],
  },
];

function renderToc() {
  return `
    <section class="page toc">
      <p class="kicker">Contents</p>
      <h1>Guide Map</h1>
      <div class="toc-grid">
        ${chapters.map((chapter, index) => `
          <a href="#${chapter.id}">
            <span>${String(index + 1).padStart(2, "0")}</span>
            <strong>${escapeHtml(chapter.title)}</strong>
            <small>${escapeHtml(chapter.purpose)}</small>
          </a>
        `).join("")}
      </div>
    </section>
  `;
}

function renderImage(id, caption) {
  const filePath = shotById.get(id);
  if (!filePath || !fs.existsSync(filePath)) return "";
  return `
    <figure class="screenshot">
      <img src="${assetUrl(filePath)}" alt="${escapeHtml(caption)}" />
      <figcaption>${escapeHtml(caption)}</figcaption>
    </figure>
  `;
}

function renderFeatureRows(features) {
  return `
    <div class="feature-table">
      ${features.map(([name, detail]) => `
        <div class="feature-row">
          <strong>${escapeHtml(name)}</strong>
          <span>${escapeHtml(detail)}</span>
        </div>
      `).join("")}
    </div>
  `;
}

function renderChapter(chapter, index) {
  const image = chapter.image ? renderImage(chapter.image, `${chapter.title} screen`) : "";
  const secondaryImage = chapter.secondaryImage ? renderImage(chapter.secondaryImage, `${chapter.title} secondary screen`) : "";
  return `
    <section id="${chapter.id}" class="page chapter">
      <div class="chapter-head">
        <p class="kicker">Chapter ${String(index + 1).padStart(2, "0")}</p>
        <h1>${escapeHtml(chapter.title)}</h1>
        <p class="purpose">${escapeHtml(chapter.purpose)}</p>
      </div>
      ${image}
      <div class="two-col">
        <div>
          <h2>What It Does</h2>
          <p>${escapeHtml(chapter.intro)}</p>
          <h2>How To Use It</h2>
          <ol>
            ${chapter.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}
          </ol>
        </div>
        <div>
          <h2>Feature Reference</h2>
          ${renderFeatureRows(chapter.features)}
        </div>
      </div>
      ${secondaryImage}
    </section>
  `;
}

function buildHtml() {
  const logoPath = path.join(ROOT, "src", "assets", "images", "veilminer.jpg");
  const generatedDate = "September 9, 2026";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VeilMiner Business Finder App User Guide</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 13mm 17mm;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      color: #172033;
      background: #f4f7fb;
      font-family: Arial, "Segoe UI", sans-serif;
      font-size: 10.5pt;
      line-height: 1.5;
    }
    a { color: inherit; text-decoration: none; }
    .page {
      min-height: 260mm;
      padding: 0;
      break-after: page;
      page-break-after: always;
    }
    .page:last-child { break-after: auto; page-break-after: auto; }
    .cover {
      display: grid;
      grid-template-rows: 1fr auto;
      min-height: 268mm;
      color: #ffffff;
      background:
        linear-gradient(135deg, rgba(10, 34, 52, 0.86), rgba(17, 130, 59, 0.72)),
        url("${assetUrl(logoPath)}") center / cover no-repeat;
      padding: 23mm 20mm 19mm;
      margin: -14mm -13mm -17mm;
    }
    .cover h1 {
      max-width: 138mm;
      margin: 0;
      color: #ffffff;
      font-size: 34pt;
      line-height: 1.04;
      font-weight: 900;
      letter-spacing: 0;
    }
    .cover p {
      max-width: 128mm;
      margin: 8mm 0 0;
      color: rgba(255, 255, 255, 0.88);
      font-size: 13pt;
      font-weight: 700;
    }
    .cover .brand {
      display: inline-flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 13mm;
      padding: 8px 12px;
      border: 1px solid rgba(255,255,255,0.34);
      background: rgba(255,255,255,0.14);
      border-radius: 8px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0;
    }
    .cover .meta {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      max-width: 155mm;
    }
    .cover .meta div {
      min-height: 22mm;
      padding: 10px 12px;
      border-radius: 8px;
      background: rgba(255,255,255,0.14);
      border: 1px solid rgba(255,255,255,0.24);
    }
    .cover .meta span {
      display: block;
      color: rgba(255,255,255,0.72);
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
    }
    .cover .meta strong {
      display: block;
      margin-top: 3px;
      color: #ffffff;
      font-size: 10.5pt;
    }
    .kicker {
      margin: 0 0 4mm;
      color: #11823b;
      font-size: 8pt;
      font-weight: 900;
      letter-spacing: 0;
      text-transform: uppercase;
    }
    h1, h2, h3, p { overflow-wrap: anywhere; }
    h1 {
      margin: 0;
      color: #102033;
      font-size: 25pt;
      line-height: 1.08;
      font-weight: 900;
      letter-spacing: 0;
    }
    h2 {
      margin: 0 0 3mm;
      color: #132235;
      font-size: 12pt;
      line-height: 1.2;
      font-weight: 900;
    }
    p { margin: 0 0 4mm; }
    ol {
      margin: 0;
      padding-left: 5.5mm;
    }
    li { margin-bottom: 2.2mm; }
    .toc {
      padding-top: 2mm;
    }
    .toc-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm;
      margin-top: 8mm;
    }
    .toc-grid a {
      display: grid;
      grid-template-columns: 11mm 1fr;
      gap: 3mm;
      min-height: 21mm;
      padding: 4mm;
      border: 1px solid #dbe5ef;
      border-radius: 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .toc-grid span {
      width: 9mm;
      height: 9mm;
      display: grid;
      place-items: center;
      color: #ffffff;
      background: #11823b;
      border-radius: 6px;
      font-size: 7pt;
      font-weight: 900;
    }
    .toc-grid strong {
      display: block;
      grid-column: 2;
      color: #132235;
      font-size: 10pt;
      font-weight: 900;
    }
    .toc-grid small {
      display: block;
      grid-column: 2;
      margin-top: 1mm;
      color: #64748b;
      font-size: 8.1pt;
      line-height: 1.32;
    }
    .chapter {
      padding-top: 1mm;
    }
    .chapter-head {
      display: grid;
      gap: 2mm;
      padding-bottom: 5mm;
      border-bottom: 2px solid #dbe5ef;
    }
    .purpose {
      margin: 0;
      max-width: 165mm;
      color: #516173;
      font-size: 11.2pt;
      font-weight: 700;
    }
    .screenshot {
      margin: 6mm 0;
      padding: 3mm;
      background: #ffffff;
      border: 1px solid #dbe5ef;
      border-radius: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .screenshot img {
      display: block;
      width: 100%;
      max-height: 96mm;
      object-fit: contain;
      border-radius: 5px;
      border: 1px solid #e5edf5;
      background: #f8fafc;
    }
    .screenshot figcaption {
      margin-top: 2.4mm;
      color: #64748b;
      font-size: 8.3pt;
      font-weight: 700;
      text-align: center;
    }
    .two-col {
      display: grid;
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
      gap: 7mm;
      align-items: start;
    }
    .two-col > div {
      min-width: 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .feature-table {
      display: grid;
      gap: 2.2mm;
    }
    .feature-row {
      padding: 3mm;
      border: 1px solid #dce7f0;
      border-left: 3px solid #11823b;
      border-radius: 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .feature-row strong {
      display: block;
      color: #102033;
      font-size: 9.7pt;
      font-weight: 900;
    }
    .feature-row span {
      display: block;
      margin-top: 1mm;
      color: #526174;
      font-size: 8.8pt;
      line-height: 1.38;
    }
    .appendix {
      padding-top: 2mm;
    }
    .matrix {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6mm;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
    }
    .matrix th, .matrix td {
      border: 1px solid #dbe5ef;
      padding: 3mm;
      vertical-align: top;
      font-size: 8.6pt;
    }
    .matrix th {
      color: #ffffff;
      background: #172033;
      text-align: left;
      font-weight: 900;
    }
    .matrix td:first-child {
      font-weight: 900;
      color: #132235;
    }
    .note {
      margin-top: 6mm;
      padding: 4mm;
      border: 1px solid #c9ead6;
      border-radius: 8px;
      background: #effaf3;
      color: #1f5132;
      font-weight: 700;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .footer-gap { height: 1mm; }
    @media screen {
      body { padding: 24px; }
      .page {
        width: 210mm;
        min-height: 297mm;
        margin: 0 auto 20px;
        padding: 14mm 13mm 17mm;
        background: #f8fafc;
        box-shadow: 0 16px 48px rgba(15,23,42,0.16);
      }
      .cover { margin: -14mm -13mm -17mm; }
    }
  </style>
</head>
<body>
  <section class="page cover">
    <div>
      <div class="brand">VeilMiner</div>
      <h1>Business Finder App User Guide</h1>
      <p>Step-by-step feature reference for finding local leads, enriching business data, exporting results, and managing outreach through email, WhatsApp, Facebook, and the WhatsApp CRM.</p>
    </div>
    <div class="meta">
      <div><span>Edition</span><strong>App guideline PDF</strong></div>
      <div><span>Generated</span><strong>${generatedDate}</strong></div>
      <div><span>Scope</span><strong>All main screens and workflows</strong></div>
    </div>
  </section>
  ${renderToc()}
  ${chapters.map(renderChapter).join("")}
  <section class="page appendix">
    <p class="kicker">Appendix</p>
    <h1>Files, Exports, And Setup Notes</h1>
    <p class="purpose">Use this reference when preparing input files, choosing export formats, or setting up backend services.</p>
    <table class="matrix">
      <thead><tr><th>Area</th><th>Inputs</th><th>Outputs</th><th>Notes</th></tr></thead>
      <tbody>
        <tr><td>Find Locations</td><td>Search keyword, country/state/city selectors</td><td>Excel, JSON, current data, maps result rows</td><td>Enable email/social scraping when you want enrichment during the same run.</td></tr>
        <tr><td>Website Scraper</td><td>Manual URLs, XLSX, XLS</td><td>Emails, social links, Excel, JSON</td><td>Best used after collecting websites from Maps or another list.</td></tr>
        <tr><td>Review Scraper</td><td>Google Maps URLs, XLSX, XLS</td><td>Google review JSON</td><td>Useful for research and reputation analysis.</td></tr>
        <tr><td>Facebook Tools</td><td>Saved Facebook session, page keywords, group URLs, imported profile files</td><td>Page CSV/JSON, profile XLSX, message progress</td><td>Session, verification, CAPTCHA, or platform limits can interrupt browser automation.</td></tr>
        <tr><td>Email Sender</td><td>SMTP settings, manual emails, spreadsheet rows, optional attachment</td><td>Transmission logs and campaign result export</td><td>Use provider-approved app passwords and send small tests before a large batch.</td></tr>
        <tr><td>WhatsApp Bulk Sender</td><td>WhatsApp Web session, phone numbers, spreadsheet rows, media, message body</td><td>Campaign result export</td><td>Separate from the official WhatsApp CRM Cloud API flow.</td></tr>
        <tr><td>WhatsApp CRM</td><td>Cloud API credentials, webhook URL, contacts, templates, campaign audiences</td><td>Inbox, contact exports, campaign queue, analytics, API usage</td><td>Cloud API mode is required for inbox sync, delivery/read/failed statuses, webhooks, and automation.</td></tr>
      </tbody>
    </table>
    <div class="note">
      Compliance reminder: only send messages to people and businesses you are allowed to contact. Keep opt-in status, unsubscribe requests, platform rules, and local regulations in mind before launching any outreach campaign.
    </div>
  </section>
</body>
</html>`;
}

async function makeContactSheet() {
  await fsp.mkdir(QA_DIR, { recursive: true });
  const items = screenshots
    .map((shot) => ({ ...shot, filePath: shotById.get(shot.id) }))
    .filter((shot) => shot.filePath && fs.existsSync(shot.filePath));
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#eef3f8;font-family:Arial,sans-serif;color:#172033}
    h1{margin:0 0 18px;font-size:28px}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
    figure{margin:0;background:#fff;border:1px solid #dbe5ef;border-radius:8px;padding:10px;box-shadow:0 6px 22px rgba(15,23,42,.08)}
    img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:5px;border:1px solid #e6edf5}
    figcaption{font-weight:800;font-size:13px;margin-top:8px}
  </style></head><body><h1>VeilMiner guide screenshot QA sheet</h1><div class="grid">
    ${items.map((item) => `<figure><img src="${assetUrl(item.filePath)}"><figcaption>${escapeHtml(item.id)} - ${escapeHtml(item.title)}</figcaption></figure>`).join("")}
  </div></body></html>`;
  const sheetHtmlPath = path.join(QA_DIR, "screenshot-contact-sheet.html");
  const sheetPngPath = path.join(QA_DIR, "screenshot-contact-sheet.png");
  await fsp.writeFile(sheetHtmlPath, html, "utf8");
  const browser = await launchBrowser({ width: 1600, height: 2200 });
  const page = await browser.newPage();
  await page.goto(assetUrl(sheetHtmlPath), { waitUntil: "networkidle0" });
  await page.screenshot({ path: sheetPngPath, fullPage: true });
  await browser.close();
  return sheetPngPath;
}

async function buildPdf() {
  await fsp.mkdir(TMP_DIR, { recursive: true });
  await fsp.mkdir(OUT_DIR, { recursive: true });
  const html = buildHtml();
  await fsp.writeFile(HTML_PATH, html, "utf8");

  const browser = await launchBrowser({ width: 1240, height: 1754 });
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(assetUrl(HTML_PATH), { waitUntil: "networkidle0" });
  await page.emulateMediaType("print");
  await page.pdf({
    path: PDF_PATH,
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `
      <div style="width:100%;font-family:Arial,sans-serif;font-size:8px;color:#6b7788;padding:0 13mm;display:flex;justify-content:space-between;">
        <span>VeilMiner Business Finder App User Guide</span>
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `,
  });

  const previewPath = path.join(QA_DIR, "html-preview-first-page.png");
  await fsp.mkdir(QA_DIR, { recursive: true });
  await page.emulateMediaType("screen");
  await page.screenshot({ path: previewPath, fullPage: false });
  await browser.close();
  return { htmlPath: HTML_PATH, pdfPath: PDF_PATH, htmlPreviewPath: previewPath };
}

async function renderPdfPreview() {
  const previewPath = path.join(QA_DIR, "pdf-preview.png");
  const browser = await launchBrowser({ width: 1240, height: 1754 });
  const page = await browser.newPage();
  try {
    await page.goto(assetUrl(PDF_PATH), { waitUntil: "networkidle2", timeout: 30000 });
    await sleep(2000);
    await page.screenshot({ path: previewPath, fullPage: false });
    await browser.close();
    return previewPath;
  } catch (error) {
    await browser.close();
    console.warn(`PDF preview screenshot failed: ${error.message}`);
    return null;
  }
}

async function main() {
  await waitForServer();
  const failures = await captureScreenshots();
  const contactSheetPath = await makeContactSheet();
  const built = await buildPdf();
  const pdfPreviewPath = await renderPdfPreview();
  const stats = fs.statSync(PDF_PATH);
  const result = {
    pdfPath: PDF_PATH,
    htmlPath: HTML_PATH,
    pdfBytes: stats.size,
    screenshotCount: screenshots.length - failures.length,
    screenshotFailures: failures,
    contactSheetPath,
    htmlPreviewPath: built.htmlPreviewPath,
    pdfPreviewPath,
  };
  await fsp.writeFile(path.join(QA_DIR, "build-summary.json"), JSON.stringify(result, null, 2), "utf8");
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
