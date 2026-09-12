const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { pathToFileURL } = require("url");
const puppeteer = require("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const MEDIA_DIR = "C:\\Users\\Office\\Desktop\\lastapp_media";
const TMP_DIR = path.join(ROOT, "tmp", "pdfs", "lastapp-media-guide");
const QA_DIR = path.join(TMP_DIR, "qa");
const OUT_DIR = path.join(ROOT, "output", "pdf");
const HTML_PATH = path.join(TMP_DIR, "veilminer-feature-guide.html");
const PDF_PATH = path.join(OUT_DIR, "veilminer-feature-guide.pdf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function assetUrl(filePath) {
  return pathToFileURL(path.resolve(filePath)).href;
}

function mediaPath(...parts) {
  return path.join(MEDIA_DIR, ...parts);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureFiles(items) {
  const missing = items
    .flatMap((item) => item.screens || [])
    .map((screen) => screen.file)
    .filter((file) => !fs.existsSync(file));

  const topLevel = [mediaPath("main.png")].filter((file) => !fs.existsSync(file));
  const allMissing = [...topLevel, ...missing];
  if (allMissing.length) {
    throw new Error(`Missing media files:\n${allMissing.join("\n")}`);
  }
}

const guideFeatures = [
  {
    id: "find-locations",
    label: "01",
    title: "Find Locations And Enriched Results",
    folder: "find-locations",
    purpose: "Find local businesses from Google Maps, monitor scraper progress, and export enriched lead data.",
    workflow: [
      "Enter a business keyword and target location.",
      "Choose language, browser visibility, and email/social enrichment options.",
      "Optionally build a country, state, and city based scrape.",
      "Track progress while the scraper collects places and details.",
      "Review, filter, and export the finished results.",
    ],
    highlights: [
      "Google Maps lead discovery across countries, states, and cities.",
      "Optional email and social link enrichment during the same run.",
      "Live progress with expected time, elapsed time, collected results, and stop controls.",
      "Excel and JSON exports for sales, marketing, or backup workflows.",
    ],
    screens: [
      {
        file: mediaPath("find-locations", "findlocation-1.png"),
        title: "Search setup with location targeting",
        details: [
          "The user enters the search phrase and chooses whether the app should use English output.",
          "The Display scraping window option lets the user watch browser automation.",
          "Scrape with emails and socials adds website, email, and social link extraction.",
          "Country, state, and city selectors make large regional searches easier to prepare.",
        ],
      },
      {
        file: mediaPath("find-locations", "findlocation-2.png"),
        title: "Live scrape progress and controls",
        details: [
          "The progress modal shows expected time, elapsed time, search pages, lists, details, and current result count.",
          "Current Data opens partial results while the job is still running.",
          "Stop Scraping lets the user cancel long jobs without closing the app.",
        ],
      },
      {
        file: mediaPath("find-locations", "findlocation-3.png"),
        title: "Google Maps results table",
        details: [
          "The results screen summarizes total execution time and number of discovered businesses.",
          "Search and filter controls help narrow thousands of records quickly.",
          "Save as Excel and Save as JSON export the data for follow-up or analysis.",
          "Rows include country, state, city, place name, category, rating, website, and other business fields.",
        ],
      },
      {
        file: mediaPath("find-locations", "findlocation-4.png"),
        title: "Enriched contact and social columns",
        details: [
          "The wide results table includes address, image links, email fields, and social links.",
          "Facebook, Instagram, YouTube, LinkedIn, and Twitter columns help qualify leads for outreach.",
          "Horizontal scrolling supports large records without hiding important enrichment data.",
        ],
      },
    ],
  },
  {
    id: "facebook-page-search",
    label: "02",
    title: "Facebook Page Search",
    folder: "fb-pages",
    purpose: "Search Facebook pages by keyword and location, then collect public business contact fields.",
    workflow: [
      "Confirm the saved Facebook session or open Facebook to log in.",
      "Enter a keyword, country, city, max results, and max scroll depth.",
      "Use follower, like, category, and contact filters to qualify pages.",
      "Run the search, inspect the table, sort results, and export CSV or JSON.",
    ],
    highlights: [
      "Saved Facebook session support avoids logging in every time.",
      "Search filters help focus on pages with useful business and contact signals.",
      "Results can include page name, page URL, email, phone, website, and location.",
      "Log output provides visibility into scrape progress and troubleshooting.",
    ],
    screens: [
      {
        file: mediaPath("fb-pages", "fb-p-1.png"),
        title: "Facebook session and search workspace",
        details: [
          "The screen starts by showing whether a saved Facebook browser session is available.",
          "Open Facebook and Check Session help the user refresh or confirm login state.",
          "The search area sits below the session panel so login and scraping are managed in one place.",
        ],
      },
      {
        file: mediaPath("fb-pages", "fb-p-2.png"),
        title: "Search fields, limits, and page filters",
        details: [
          "Keyword, country, and city define the target market.",
          "Max results and max scrolls control how deep the scraper should search.",
          "Follower, like, category, and contact filters help keep results relevant.",
          "The Start Search button launches the scrape and the Clear button resets inputs.",
        ],
      },
      {
        file: mediaPath("fb-pages", "fb-p-3.png"),
        title: "Qualified Facebook page results",
        details: [
          "The results table displays pages with profile links, emails, phones, websites, and location data.",
          "Sorting can prioritize followers or other useful fields.",
          "CSV and JSON exports make the collected pages easy to move into another workflow.",
          "The logs section records progress, such as the currently scraped page count.",
        ],
      },
    ],
  },
  {
    id: "facebook-group-sender",
    label: "03",
    title: "Facebook Group Sender",
    folder: "fb-group",
    purpose: "Collect Facebook group members, choose a safe sending range, and send personalized direct messages.",
    workflow: [
      "Confirm Facebook session access.",
      "Scrape members from a group URL or import profiles from Excel.",
      "Export or de-duplicate the member list if needed.",
      "Select a recipient range and compose a message with optional media.",
      "Set a random delay, send messages, and review campaign results.",
    ],
    highlights: [
      "Scrape from group or import from Excel gives two member-source options.",
      "Max members, max scrolls, and scroll pause let the user control collection pace.",
      "Start and end fields limit the number of people messaged in a batch.",
      "Personalization tokens and media attachments support more tailored outreach.",
      "Progress and campaign result panels separate sent, failed, skipped, and waiting outcomes.",
    ],
    screens: [
      {
        file: mediaPath("fb-group", "fb-g-1.png"),
        title: "Group sender overview and login state",
        details: [
          "The saved Facebook session panel confirms whether the browser is already logged in.",
          "Group Members offers two tabs: scrape from a group or import profiles from Excel.",
          "The group URL, max members, max scrolls, and scroll pause fields define collection size and pace.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-2.png"),
        title: "Group scrape configuration",
        details: [
          "The user provides the Facebook group URL and selects a larger member target.",
          "The message and media section begins below, keeping collection and outreach in one guided workflow.",
          "Scroll pause controls how quickly browser automation moves through the group member list.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-3.png"),
        title: "Live member collection progress",
        details: [
          "The progress panel shows how many members have been found while the scrape is running.",
          "It also reports scroll progress, page candidates, and network candidates.",
          "Stop Scraping gives the user a clean exit while preserving collected progress.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-4.png"),
        title: "Completed member list and sending range",
        details: [
          "After completion, the app shows the number of collected members and enables export to Excel.",
          "Start and End fields control which slice of the list will receive messages.",
          "Pagination and Remove Duplicates help clean large member lists before outreach.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-5.png"),
        title: "Message, media, delay, and skip settings",
        details: [
          "Message text can use personalization tokens such as name and first name.",
          "Images and videos can be attached when the campaign needs media.",
          "Minimum and maximum delay values randomize pacing between messages.",
          "Skip profiles already marked as sent reduces duplicate outreach.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-6.png"),
        title: "Sending monitor",
        details: [
          "During sending, the app shows total batch progress and a waiting countdown.",
          "Counters separate sent, failed, skipped, and waiting results.",
          "Stop Sending lets the user pause a campaign without closing the whole feature.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-7.png"),
        title: "Manual message example",
        details: [
          "The message area supports longer text and visible personalization guidance.",
          "A smaller delay window can be used for controlled testing before a large batch.",
          "Send Messages launches the campaign once recipients and message content are ready.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-8.png"),
        title: "Imported or scraped profile range",
        details: [
          "The range selector calculates how many profiles will be messaged before sending.",
          "The table displays member names and profile URLs for review.",
          "This helps the user run outreach in batches instead of sending to the full list at once.",
        ],
      },
      {
        file: mediaPath("fb-group", "fb-g-9.png"),
        title: "Campaign results",
        details: [
          "The final result panel summarizes total, sent, and failed messages.",
          "A row-level table shows each profile and its delivery status.",
          "The user can use this result view to decide whether to retry failures or export the outcome.",
        ],
      },
    ],
  },
  {
    id: "whatsapp-bulk-sender",
    label: "04",
    title: "WhatsApp Bulk Sender",
    folder: "ws-send",
    purpose: "Send WhatsApp messages to manually entered numbers, uploaded spreadsheets, or selected previous chats.",
    workflow: [
      "Connect to WhatsApp and load previous chats when needed.",
      "Select existing chats or enter phone numbers manually.",
      "Optionally upload an Excel file and attach media.",
      "Write the message, verify recipients, send, and inspect transmission logs.",
      "Export campaign results to Excel.",
    ],
    highlights: [
      "Previous chats, groups, and lists can be loaded from WhatsApp.",
      "Manual phone entry and Excel upload support external lead lists.",
      "Media attachments support images, videos, PDFs, and document files.",
      "Transmission logs clearly separate successful sends from numbers not on WhatsApp.",
      "Campaign result cards show total, sent, failed, and export actions.",
    ],
    screens: [
      {
        file: mediaPath("ws-send", "ws-send-1.png"),
        title: "Connect and load WhatsApp chats",
        details: [
          "The top panel connects to WhatsApp and loads previous chats, groups, and lists.",
          "The user can search loaded chats or select visible contacts.",
          "Manual phone number entry is available when the user already has a list.",
        ],
      },
      {
        file: mediaPath("ws-send", "ws-send-2.png"),
        title: "Loaded chats and segmented lists",
        details: [
          "Loaded contacts can be filtered by chats, groups, customers, leads, and follow-up tags.",
          "Select All controls make it easier to choose a full segment.",
          "Refresh Chats, Disconnect, and Export Contacts manage the WhatsApp source data.",
        ],
      },
      {
        file: mediaPath("ws-send", "ws-send-3.png"),
        title: "Upload spreadsheet, attach files, and write the message",
        details: [
          "The app supports Excel upload by drag and drop or click to upload.",
          "Attach Files and Media can add images, videos, PDFs, and documents.",
          "The message box is where the campaign text is prepared before verification.",
          "Verify and Send Messages checks the audience before transmission starts.",
        ],
      },
      {
        file: mediaPath("ws-send", "ws-send-4.png"),
        title: "Transmission logs",
        details: [
          "The log view reports each phone number and its delivery result.",
          "Green rows show successfully sent messages.",
          "Red rows mark numbers that were not found on WhatsApp or failed validation.",
        ],
      },
      {
        file: mediaPath("ws-send", "ws-send-5.png"),
        title: "Campaign results and Excel export",
        details: [
          "The results panel summarizes total recipients, successful sends, and failures.",
          "Save Results as Excel exports the final outcome for records or retry planning.",
          "The input area remains visible after results so another batch can be prepared.",
        ],
      },
    ],
  },
  {
    id: "whatsapp-crm",
    label: "05",
    title: "WhatsApp CRM",
    folder: "ws-crm",
    purpose: "Manage WhatsApp Cloud API conversations, contacts, campaigns, analytics, and API health from one CRM workspace.",
    workflow: [
      "Connect the Cloud API and monitor live status.",
      "Use the inbox for conversation triage, notes, replies, stages, tags, and follow-up dates.",
      "Maintain contacts with import, export, edit, chat, and delete actions.",
      "Build campaigns with pacing, media, recipient selection, and delivery queue visibility.",
      "Review analytics and API limits to understand performance and account health.",
    ],
    highlights: [
      "Team inbox shows open, unread, received, and sent activity.",
      "Contacts can be imported from CSV/XLSX and exported as CSV, JSON, or XLSX.",
      "Campaigns support direct message delivery, schedule time, pacing, normal message text, and media attachments.",
      "Analytics summarize conversations, new contacts, sent, received, and failed messages.",
      "API limits show Meta usage, messaging tier, remaining quota, quality rating, phone state, and throughput.",
    ],
    screens: [
      {
        file: mediaPath("ws-crm", "ws-crm-1.png"),
        title: "Team inbox overview",
        details: [
          "The sidebar organizes setup, inbox, contacts, campaigns, templates, automation, analytics, and limits.",
          "Top metric cards show open, unread, received, and sent activity.",
          "The connection card confirms Cloud API mode and live status.",
          "Conversation cards and the selected thread give the team a single place to triage inbound messages.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-2.png"),
        title: "Conversation triage and reply composer",
        details: [
          "The user can search conversations, filter chats, and select a thread.",
          "Stage, agent, follow-up date, and tag fields help organize leads.",
          "Quick reply chips speed up common responses.",
          "The reply composer supports attachments and emoji before sending.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-3.png"),
        title: "Contacts database",
        details: [
          "Contacts can be imported from CSV/XLSX and exported as CSV, JSON, or XLSX.",
          "Search and filter fields support name, phone, stage, tags, and follow-up dates.",
          "Each contact row includes edit, chat, and delete actions.",
          "Bulk selection enables delete selected and open selected chat actions.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-4.png"),
        title: "Campaign setup and delivery queue",
        details: [
          "The campaign builder starts with direct message delivery and campaign details.",
          "Campaign name, type, start time, pacing, message text, and attached media define the send.",
          "The delivery queue shows active campaigns, pending sends, waiting recipients, and next send state.",
          "This view helps prepare outreach while seeing whether anything is already scheduled.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-5.png"),
        title: "Message preview and audience builder",
        details: [
          "The preview panel validates whether message text or media is ready.",
          "Audience options include selected contacts, all numbers, spreadsheet import, and typed phone numbers.",
          "The delivery queue remains visible, so the user can see scheduled state while building a campaign.",
          "Lead stage selection lets imported recipients enter the CRM with the right classification.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-6.png"),
        title: "CRM analytics",
        details: [
          "Analytics cards summarize total conversations, open conversations, unread conversations, and new contacts.",
          "Message metrics show sent, received, and failed counts.",
          "Date fields let the user narrow reporting to a specific period.",
          "The same connection and activity counters stay visible for operational context.",
        ],
      },
      {
        file: mediaPath("ws-crm", "ws-crm-7.png"),
        title: "API limits and account health",
        details: [
          "The limits screen checks Meta limits, account state, Graph headers, and local usage.",
          "Important health fields include messaging limit, 24 hour remaining quota, quality rating, phone status, throughput, account mode, and WABA state.",
          "Refresh Meta pulls an updated account and usage snapshot.",
          "This screen helps the user understand whether sending issues are caused by account limits or configuration.",
        ],
      },
    ],
  },
];

const allScreens = guideFeatures.flatMap((feature) => feature.screens);

const simpleScreens = {
  "findlocation-1.png": {
    note: "Set the search keyword and choose the country, states, and cities before starting.",
    key: "Search box, English option, email/social option, city selector.",
  },
  "findlocation-2.png": {
    note: "Follow the scrape while it is running and stop it if needed.",
    key: "Expected time, elapsed time, result count, Current Data, Stop Scraping.",
  },
  "findlocation-3.png": {
    note: "Review the businesses found from Google Maps.",
    key: "Search, filter, Save as Excel, Save as JSON.",
  },
  "findlocation-4.png": {
    note: "Check the enriched contact data after scraping emails and social links.",
    key: "Address, image, emails, Facebook, Instagram, LinkedIn, Twitter.",
  },
  "fb-p-1.png": {
    note: "Check that the Facebook account session is ready before searching pages.",
    key: "Saved session, Open Facebook, Check Session.",
  },
  "fb-p-2.png": {
    note: "Enter the page search details and choose simple filters.",
    key: "Keyword, country, city, max results, max scrolls, contact filter.",
  },
  "fb-p-3.png": {
    note: "View the Facebook pages found and export the list.",
    key: "Page name, email, phone, website, location, CSV, JSON.",
  },
  "fb-g-1.png": {
    note: "Start the Facebook group messaging workflow from the saved session.",
    key: "Facebook login, scrape from group, import from Excel.",
  },
  "fb-g-2.png": {
    note: "Paste the group URL and set how many members to collect.",
    key: "Group URL, max members, max scrolls, scroll pause.",
  },
  "fb-g-3.png": {
    note: "Watch member collection while the group scrape is running.",
    key: "Members found, scroll count, page candidates, Stop Scraping.",
  },
  "fb-g-4.png": {
    note: "Choose which collected members will receive the message.",
    key: "Export Excel, start range, end range, member table, Remove Duplicates.",
  },
  "fb-g-5.png": {
    note: "Write the message, add media, and set the delay between messages.",
    key: "Message text, add files, min delay, max delay, skip already sent.",
  },
  "fb-g-6.png": {
    note: "Track the message campaign while it is sending.",
    key: "Sent, failed, skipped, waiting, Stop Sending.",
  },
  "fb-g-7.png": {
    note: "Example of a simple message prepared for a group campaign.",
    key: "Message body, optional media, delay, Send Messages.",
  },
  "fb-g-8.png": {
    note: "Review imported or scraped profiles before sending.",
    key: "Start, end, will message count, names, profile URLs.",
  },
  "fb-g-9.png": {
    note: "Check the final result after a Facebook group message campaign.",
    key: "Total, sent, failed, profile status table.",
  },
  "ws-send-1.png": {
    note: "Connect WhatsApp and prepare contacts for a bulk send.",
    key: "Connect and Load, search chats, phone number box.",
  },
  "ws-send-2.png": {
    note: "Select chats or segments from the loaded WhatsApp contacts.",
    key: "All chats, customers, leads, follow-up, Export Contacts.",
  },
  "ws-send-3.png": {
    note: "Upload a spreadsheet, attach files, and write the WhatsApp message.",
    key: "Excel upload, Add Files, message box, Verify and Send Messages.",
  },
  "ws-send-4.png": {
    note: "Read the sending log to see which numbers worked.",
    key: "Sent successfully, not on WhatsApp, transmission logs.",
  },
  "ws-send-5.png": {
    note: "Review the final WhatsApp campaign result and export it.",
    key: "Total, sent, failed, Save Results as Excel.",
  },
  "ws-crm-1.png": {
    note: "Use the inbox to see conversations and the main CRM status.",
    key: "Contacts, campaigns, open, unread, received, sent, connected.",
  },
  "ws-crm-2.png": {
    note: "Reply to a WhatsApp conversation and update its lead details.",
    key: "Stage, agent, follow-up, tags, quick replies, Send Reply.",
  },
  "ws-crm-3.png": {
    note: "Manage the saved WhatsApp CRM contacts.",
    key: "Import, export, search, add contact, edit, chat, delete.",
  },
  "ws-crm-4.png": {
    note: "Create a campaign and check the delivery queue.",
    key: "Campaign name, start time, pacing, normal message, media, queue.",
  },
  "ws-crm-5.png": {
    note: "Preview the message and choose the campaign audience.",
    key: "Message preview, spreadsheet import, typed numbers, lead stage.",
  },
  "ws-crm-6.png": {
    note: "Check basic CRM numbers for conversations, contacts, and messages.",
    key: "Total conversations, new contacts, sent, received, failed.",
  },
  "ws-crm-7.png": {
    note: "Check WhatsApp Cloud API limits and account health.",
    key: "Messaging limit, remaining quota, quality rating, phone status.",
  },
};

function renderList(items) {
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function renderCover() {
  const mainImage = mediaPath("main.png");
  return `
    <section class="page cover-page">
      <div class="cover-text">
        <p class="eyebrow">Business Finder App</p>
        <h1>VeilMiner Feature Guide</h1>
        <p class="lede">Simple screenshot guide for the main app features.</p>
        <div class="cover-stats">
          <div><strong>${guideFeatures.length}</strong><span>feature sections</span></div>
          <div><strong>${allScreens.length + 1}</strong><span>screenshots</span></div>
          <div><strong>Sep 12, 2026</strong><span>generated</span></div>
        </div>
      </div>
      <figure class="cover-shot">
        <img src="${assetUrl(mainImage)}" alt="VeilMiner home screen" />
      </figure>
    </section>
  `;
}

function renderGuideMap() {
  return `
    <section class="page guide-map">
      <p class="eyebrow">Contents</p>
      <h1>Features Covered</h1>
      <p class="intro">Each section shows the real app screens with a short note below each image.</p>
      <div class="map-grid">
        ${guideFeatures.map((feature) => `
          <a class="map-card" href="#${feature.id}">
            <span>${feature.label}</span>
            <strong>${escapeHtml(feature.title)}</strong>
            <small>${feature.screens.length} screenshots</small>
          </a>
        `).join("")}
      </div>
    </section>
  `;
}

function renderFeatureIntro(feature) {
  return `
    <section id="${feature.id}" class="page feature-intro">
      <div class="section-label">${feature.label}</div>
      <div class="intro-layout">
        <div>
          <p class="eyebrow">Feature</p>
          <h1>${escapeHtml(feature.title)}</h1>
          <p class="intro">${escapeHtml(feature.purpose)}</p>
        </div>
        <div class="screen-count">
          <strong>${feature.screens.length}</strong>
          <span>screens included</span>
        </div>
      </div>
      <div class="two-columns">
        <div class="panel">
          <h2>Core Workflow</h2>
          ${renderList(feature.workflow)}
        </div>
        <div class="panel">
          <h2>Feature Highlights</h2>
          ${renderList(feature.highlights)}
        </div>
      </div>
    </section>
  `;
}

function renderScreenPage(feature, screen, index) {
  const caption = `${feature.title} - ${screen.title}`;
  const simple = simpleScreens[path.basename(screen.file)] || {
    note: screen.details[0] || feature.purpose,
    key: screen.title,
  };
  return `
    <section class="page screenshot-page">
      <div class="shot-header">
        <div>
          <p class="eyebrow">${escapeHtml(feature.title)}</p>
          <h1>${escapeHtml(screen.title)}</h1>
        </div>
        <div class="shot-number">${feature.label}.${String(index + 1).padStart(2, "0")}</div>
      </div>
      <figure class="screenshot">
        <img src="${assetUrl(screen.file)}" alt="${escapeHtml(caption)}" />
        <figcaption>${escapeHtml(caption)}</figcaption>
      </figure>
      <div class="simple-note">
        <p>${escapeHtml(simple.note)}</p>
        <small>${escapeHtml(simple.key)}</small>
      </div>
    </section>
  `;
}

function renderBestPractices() {
  return `
    <section class="page best-practices">
      <p class="eyebrow">Operating Notes</p>
      <h1>Best Practices For Reliable Outreach</h1>
      <div class="two-columns">
        <div class="panel">
          <h2>Data Quality</h2>
          ${renderList([
            "Start with a small test scrape before launching a large country or multi-city run.",
            "Export raw lead data before heavy filtering or manual cleanup.",
            "Review emails, phone numbers, page links, and social links before sending campaigns.",
            "Use the app logs and progress panels to understand failed or interrupted tasks.",
          ])}
        </div>
        <div class="panel">
          <h2>Sending Discipline</h2>
          ${renderList([
            "Send small batches first to verify message text, media, and account status.",
            "Use random delays, range selection, and skip already sent controls to reduce duplicate outreach.",
            "Keep platform rules, opt-in expectations, unsubscribe requests, and local messaging regulations in mind.",
            "Use CRM analytics and API limits to monitor delivery health before scaling campaigns.",
          ])}
        </div>
      </div>
      <div class="closing-card">
        <h2>Recommended daily flow</h2>
        <p>Use Find Locations to build a qualified business list, export and enrich the records, run focused Facebook or WhatsApp outreach, and move active replies into the WhatsApp CRM for follow-up, tagging, assignment, campaigns, analytics, and API health monitoring.</p>
      </div>
    </section>
  `;
}

function buildHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VeilMiner Feature Guide</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm 11mm 13mm;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      color: #172033;
      background: #eef5f8;
      font-family: Arial, "Segoe UI", sans-serif;
      font-size: 10.3pt;
      line-height: 1.45;
    }
    a { color: inherit; text-decoration: none; }
    .page {
      min-height: 184mm;
      break-after: page;
      page-break-after: always;
      position: relative;
    }
    .page:last-child {
      break-after: auto;
      page-break-after: auto;
    }
    h1, h2, p, li { overflow-wrap: anywhere; }
    h1 {
      margin: 0;
      color: #101828;
      font-size: 24pt;
      line-height: 1.08;
      font-weight: 900;
      letter-spacing: 0;
    }
    h2 {
      margin: 0 0 3mm;
      color: #12243a;
      font-size: 12pt;
      line-height: 1.2;
      font-weight: 900;
      letter-spacing: 0;
    }
    p { margin: 0; }
    ul {
      margin: 0;
      padding-left: 5mm;
    }
    li { margin-bottom: 2.2mm; }
    .eyebrow {
      margin: 0 0 3mm;
      color: #117a45;
      font-size: 8pt;
      font-weight: 900;
      letter-spacing: 0;
      text-transform: uppercase;
    }
    .intro {
      margin-top: 4mm;
      max-width: 230mm;
      color: #526174;
      font-size: 12pt;
      font-weight: 700;
    }
    .cover-page {
      display: grid;
      grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr);
      gap: 10mm;
      align-items: center;
      padding-top: 2mm;
    }
    .cover-text {
      padding: 10mm 7mm;
      border-left: 5px solid #0f8b55;
      background: #ffffff;
      border-radius: 8px;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.1);
    }
    .cover-text h1 {
      font-size: 32pt;
      line-height: 1.02;
    }
    .lede {
      margin-top: 5mm;
      color: #405169;
      font-size: 14pt;
      font-weight: 700;
    }
    .cover-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 3mm;
      margin-top: 9mm;
    }
    .cover-stats div {
      min-height: 18mm;
      padding: 3mm;
      border: 1px solid #d7e3ec;
      border-radius: 8px;
      background: #f8fbfd;
    }
    .cover-stats strong {
      display: block;
      color: #0c6f48;
      font-size: 15pt;
      font-weight: 900;
    }
    .cover-stats span {
      display: block;
      margin-top: 1mm;
      color: #627386;
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
    }
    .cover-shot {
      margin: 0;
      padding: 3mm;
      border: 1px solid #d7e3ec;
      border-radius: 8px;
      background: #ffffff;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.12);
    }
    .cover-shot img {
      display: block;
      width: 100%;
      max-height: 150mm;
      object-fit: contain;
      border: 1px solid #e3ebf2;
      border-radius: 6px;
    }
    .guide-map {
      display: grid;
      align-content: center;
      padding-top: 0;
    }
    .map-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 3mm;
      margin-top: 8mm;
    }
    .map-card {
      min-height: 36mm;
      padding: 4mm;
      border: 1px solid #d7e3ec;
      border-radius: 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .map-card span {
      display: grid;
      width: 10mm;
      height: 10mm;
      place-items: center;
      margin-bottom: 4mm;
      color: #ffffff;
      background: #0c6f48;
      border-radius: 6px;
      font-size: 8pt;
      font-weight: 900;
    }
    .map-card strong {
      display: block;
      color: #12243a;
      font-size: 12pt;
      line-height: 1.17;
      font-weight: 900;
    }
    .map-card small {
      display: block;
      margin-top: 3mm;
      color: #617287;
      font-size: 9pt;
      line-height: 1.35;
      font-weight: 700;
    }
    .overview-note,
    .closing-card,
    .panel {
      border: 1px solid #d7e3ec;
      border-radius: 8px;
      background: #ffffff;
    }
    .overview-note {
      margin-top: 6mm;
      padding: 5mm;
    }
    .overview-note p,
    .closing-card p {
      color: #516174;
      font-weight: 700;
    }
    .feature-intro {
      display: grid;
      align-content: center;
      gap: 8mm;
    }
    .section-label {
      position: absolute;
      right: 0;
      top: 0;
      width: 18mm;
      height: 18mm;
      display: grid;
      place-items: center;
      color: #ffffff;
      background: #142238;
      border-radius: 8px;
      font-size: 15pt;
      font-weight: 900;
    }
    .intro-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 38mm;
      gap: 8mm;
      align-items: start;
    }
    .screen-count {
      padding: 5mm 4mm;
      border: 1px solid #bce3ce;
      border-radius: 8px;
      background: #effaf3;
      text-align: center;
    }
    .screen-count strong {
      display: block;
      color: #0f8b55;
      font-size: 25pt;
      line-height: 1;
      font-weight: 900;
    }
    .screen-count span {
      display: block;
      margin-top: 2mm;
      color: #476255;
      font-size: 8.6pt;
      font-weight: 900;
      text-transform: uppercase;
    }
    .two-columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6mm;
    }
    .panel {
      padding: 5mm;
      min-height: 58mm;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .panel li {
      color: #4d5f73;
      font-weight: 700;
    }
    .screenshot-page {
      display: grid;
      grid-template-rows: auto auto auto;
      gap: 4mm;
      padding-top: 1mm;
    }
    .shot-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 22mm;
      gap: 5mm;
      align-items: start;
      padding-bottom: 3mm;
      border-bottom: 2px solid #d9e5ee;
    }
    .shot-header h1 {
      font-size: 20pt;
    }
    .shot-number {
      display: grid;
      min-height: 12mm;
      place-items: center;
      color: #ffffff;
      background: #2563eb;
      border-radius: 8px;
      font-weight: 900;
    }
    .screenshot {
      margin: 0;
      padding: 3mm;
      border: 1px solid #d7e3ec;
      border-radius: 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .screenshot img {
      display: block;
      width: 100%;
      height: 128mm;
      object-fit: contain;
      object-position: center center;
      border: 1px solid #e2ebf2;
      border-radius: 6px;
      background: #f8fafc;
    }
    .screenshot figcaption {
      margin-top: 2mm;
      color: #66778b;
      font-size: 8.4pt;
      font-weight: 800;
      text-align: center;
    }
    .simple-note {
      min-height: 18mm;
      padding: 4mm 5mm;
      border: 1px solid #d7e3ec;
      border-left: 5px solid #0f8b55;
      border-radius: 8px;
      background: #ffffff;
    }
    .simple-note p {
      color: #4d6074;
      font-size: 11pt;
      line-height: 1.35;
      font-weight: 700;
    }
    .simple-note small {
      display: block;
      margin-top: 1.5mm;
      color: #728196;
      font-size: 8.6pt;
      line-height: 1.25;
      font-weight: 800;
    }
    .best-practices {
      display: grid;
      align-content: center;
      gap: 7mm;
    }
    .closing-card {
      padding: 6mm;
      border-left: 5px solid #2563eb;
    }
    @media screen {
      body { padding: 24px; }
      .page {
        width: 297mm;
        min-height: 210mm;
        margin: 0 auto 22px;
        padding: 10mm 11mm 13mm;
        background: #eef5f8;
        box-shadow: 0 16px 50px rgba(15, 23, 42, 0.18);
      }
    }
  </style>
</head>
<body>
  ${renderCover()}
  ${renderGuideMap()}
  ${guideFeatures.map((feature) => `
    ${feature.screens.map((screen, index) => renderScreenPage(feature, screen, index)).join("")}
  `).join("")}
</body>
</html>`;
}

async function launchBrowser(viewport = { width: 1600, height: 1132 }) {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome was not found at ${CHROME_PATH}`);
  }
  return puppeteer.launch({
    headless: "new",
    executablePath: CHROME_PATH,
    defaultViewport: { ...viewport, deviceScaleFactor: 1 },
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--allow-file-access-from-files",
      "--font-render-hinting=medium",
    ],
  });
}

async function buildPdf() {
  await fsp.mkdir(TMP_DIR, { recursive: true });
  await fsp.mkdir(QA_DIR, { recursive: true });
  await fsp.mkdir(OUT_DIR, { recursive: true });

  ensureFiles(guideFeatures);
  await fsp.writeFile(HTML_PATH, buildHtml(), "utf8");

  const browser = await launchBrowser();
  const page = await browser.newPage();
  page.setDefaultTimeout(45000);
  await page.goto(assetUrl(HTML_PATH), { waitUntil: "networkidle0" });
  await page.emulateMediaType("print");
  await page.pdf({
    path: PDF_PATH,
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: `<div></div>`,
    footerTemplate: `
      <div style="width:100%;font-family:Arial,sans-serif;font-size:8px;color:#68778a;padding:0 11mm;display:flex;justify-content:space-between;">
        <span>VeilMiner Feature Guide</span>
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `,
  });

  await page.emulateMediaType("screen");
  await page.screenshot({
    path: path.join(QA_DIR, "html-preview-cover.png"),
    fullPage: false,
  });
  const lastPageIndex = 2 + allScreens.length - 1;
  const htmlPreviews = [
    ["html-preview-page-18.png", 17],
    ["html-preview-page-end.png", lastPageIndex],
  ];
  for (const [fileName, pageIndex] of htmlPreviews) {
    await page.evaluate((index) => {
      const pageNode = document.querySelectorAll(".page")[index];
      if (pageNode) pageNode.scrollIntoView({ block: "start" });
    }, pageIndex);
    await sleep(500);
    await page.screenshot({
      path: path.join(QA_DIR, fileName),
      fullPage: false,
    });
  }
  await browser.close();
}

async function renderPdfPreviews() {
  const browser = await launchBrowser({ width: 1400, height: 990 });
  const page = await browser.newPage();
  page.setDefaultTimeout(45000);
  const pdfUrl = assetUrl(PDF_PATH);
  const lastPageNumber = 2 + allScreens.length;
  const previews = [
    ["pdf-preview-cover.png", 1],
    ["pdf-preview-middle.png", 18],
    ["pdf-preview-end.png", lastPageNumber],
  ];
  for (const [fileName, pageNumber] of previews) {
    await page.goto(`${pdfUrl}#page=${pageNumber}&zoom=page-fit`, { waitUntil: "networkidle2" });
    await sleep(1800);
    await page.screenshot({ path: path.join(QA_DIR, fileName), fullPage: false });
  }
  await browser.close();
}

async function main() {
  await buildPdf();
  await renderPdfPreviews();
  const stats = fs.statSync(PDF_PATH);
  const result = {
    pdfPath: PDF_PATH,
    htmlPath: HTML_PATH,
    pdfBytes: stats.size,
    expectedPages: 2 + allScreens.length,
    featureCount: guideFeatures.length,
    screenshotCount: allScreens.length + 1,
    qa: {
      htmlCover: path.join(QA_DIR, "html-preview-cover.png"),
      htmlMiddle: path.join(QA_DIR, "html-preview-page-18.png"),
      htmlEnd: path.join(QA_DIR, "html-preview-page-end.png"),
      pdfCover: path.join(QA_DIR, "pdf-preview-cover.png"),
      pdfMiddle: path.join(QA_DIR, "pdf-preview-middle.png"),
      pdfEnd: path.join(QA_DIR, "pdf-preview-end.png"),
    },
  };
  await fsp.writeFile(path.join(QA_DIR, "build-summary.json"), JSON.stringify(result, null, 2), "utf8");
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
