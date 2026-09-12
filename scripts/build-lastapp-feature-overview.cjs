const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { pathToFileURL } = require("url");
const puppeteer = require("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const MEDIA_DIR = "C:\\Users\\Office\\Desktop\\lastapp_media";
const OUT_DIR = path.join(ROOT, "output", "pdf");
const TMP_DIR = path.join(ROOT, "tmp", "pdfs", "lastapp-feature-overview");
const QA_DIR = path.join(TMP_DIR, "qa");
const HTML_PATH = path.join(TMP_DIR, "veilminer-feature-overview.html");
const PDF_PATH = path.join(OUT_DIR, "veilminer-feature-guide.pdf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function mediaPath(...parts) {
  return path.join(MEDIA_DIR, ...parts);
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const pages = [
  {
    number: "01",
    title: "Find Locations - Search",
    eyebrow: "Lead Discovery",
    description: "Start a Google Maps business search and choose the target country, states, and cities.",
    points: [
      "Search by keyword, country, state, and city.",
      "Choose English results if needed.",
      "Enable email and social link scraping.",
      "Track progress while the scraper is running.",
    ],
    images: [
      mediaPath("find-locations", "findlocation-1.png"),
      mediaPath("find-locations", "findlocation-2.png"),
    ],
  },
  {
    number: "02",
    title: "Find Locations - Results",
    eyebrow: "Lead Discovery",
    description: "Review the businesses found by the scraper and export the final list.",
    points: [
      "Search and filter collected businesses.",
      "View business details, emails, and social links.",
      "Export results to Excel or JSON.",
    ],
    images: [
      mediaPath("find-locations", "findlocation-3.png"),
      mediaPath("find-locations", "findlocation-4.png"),
    ],
  },
  {
    number: "03",
    title: "Facebook Page Search",
    eyebrow: "Facebook Leads",
    description: "Search Facebook pages and save useful business contact details.",
    points: [
      "Use a saved Facebook session.",
      "Search by keyword, country, and city.",
      "Filter pages by contact details or page signals.",
      "Export page results as CSV or JSON.",
    ],
    images: [
      mediaPath("fb-pages", "fb-p-1.png"),
      mediaPath("fb-pages", "fb-p-2.png"),
      mediaPath("fb-pages", "fb-p-3.png"),
    ],
  },
  {
    number: "04",
    title: "Email Bulk Sender",
    eyebrow: "Email Outreach",
    description: "Send bulk emails using SMTP, manual recipients, Excel lists, attachments, and HTML email templates.",
    points: [
      "Save SMTP email credentials for sending.",
      "Add recipients manually or upload an Excel file.",
      "Attach files when needed.",
      "Write the email body with HTML formatting and templates.",
    ],
    images: [
      mediaPath("emails", "5.png"),
      mediaPath("emails", "6.png"),
    ],
  },
  {
    number: "05",
    title: "Facebook Group Members",
    eyebrow: "Facebook Groups",
    description: "Collect group members and prepare a clean list before messaging.",
    points: [
      "Scrape members from a group URL.",
      "Control max members, scrolls, and pause time.",
      "Watch the member count while scraping.",
      "Export, review, and remove duplicates.",
    ],
    images: [
      mediaPath("fb-group", "fb-g-1.png"),
      mediaPath("fb-group", "fb-g-2.png"),
      mediaPath("fb-group", "fb-g-3.png"),
    ],
  },
  {
    number: "06",
    title: "Facebook Group List",
    eyebrow: "Facebook Groups",
    description: "Review the collected members and choose who will receive the message.",
    points: [
      "Export the member list to Excel.",
      "Select a start and end range.",
      "Review names and profile links.",
      "Remove duplicate profiles before sending.",
    ],
    images: [
      mediaPath("fb-group", "fb-g-4.png"),
      mediaPath("fb-group", "fb-g-8.png"),
    ],
  },
  {
    number: "07",
    title: "Facebook Group Messaging",
    eyebrow: "Facebook Outreach",
    description: "Send personalized Facebook messages with media, delays, and campaign tracking.",
    points: [
      "Write a simple message and use name fields.",
      "Attach images or videos when needed.",
      "Set random delay between messages.",
      "Track sent, failed, skipped, and final results.",
    ],
    images: [
      mediaPath("fb-group", "fb-g-5.png"),
      mediaPath("fb-group", "fb-g-6.png"),
      mediaPath("fb-group", "fb-g-7.png"),
      mediaPath("fb-group", "fb-g-9.png"),
    ],
  },
  {
    number: "08",
    title: "WhatsApp Bulk Sender - Setup",
    eyebrow: "WhatsApp Outreach",
    description: "Load WhatsApp chats, select contacts, and prepare the message content.",
    points: [
      "Load previous WhatsApp chats and contact lists.",
      "Upload Excel files or enter numbers manually.",
      "Attach images, videos, PDFs, or documents.",
      "Write and verify the message before sending.",
    ],
    images: [
      mediaPath("ws-send", "ws-send-1.png"),
      mediaPath("ws-send", "ws-send-2.png"),
      mediaPath("ws-send", "ws-send-3.png"),
    ],
  },
  {
    number: "09",
    title: "WhatsApp Bulk Sender - Results",
    eyebrow: "WhatsApp Outreach",
    description: "Check delivery logs and save the final campaign result.",
    points: [
      "See which numbers were sent successfully.",
      "Identify numbers not found on WhatsApp.",
      "Export final sent and failed results.",
    ],
    images: [
      mediaPath("ws-send", "ws-send-4.png"),
      mediaPath("ws-send", "ws-send-5.png"),
    ],
  },
  {
    number: "10",
    title: "WhatsApp CRM Inbox",
    eyebrow: "CRM",
    description: "Manage WhatsApp Cloud API conversations and contacts from one workspace.",
    points: [
      "Reply from the team inbox.",
      "Update stage, agent, tags, and follow-up date.",
      "Manage and export contacts.",
      "Open chats directly from the contact list.",
    ],
    images: [
      mediaPath("ws-crm", "ws-crm-1.png"),
      mediaPath("ws-crm", "ws-crm-2.png"),
      mediaPath("ws-crm", "ws-crm-3.png"),
    ],
  },
  {
    number: "11",
    title: "WhatsApp CRM Campaigns",
    eyebrow: "CRM",
    description: "Build direct message campaigns and choose the campaign audience.",
    points: [
      "Create direct message campaigns with pacing.",
      "Import numbers or use selected contacts.",
      "Preview the message before sending.",
      "Monitor the delivery queue.",
    ],
    images: [
      mediaPath("ws-crm", "ws-crm-4.png"),
      mediaPath("ws-crm", "ws-crm-5.png"),
    ],
  },
  {
    number: "12",
    title: "WhatsApp CRM Reports",
    eyebrow: "CRM",
    description: "Check message performance and WhatsApp Cloud API account health.",
    points: [
      "Review conversations, contacts, sent, received, and failed messages.",
      "Check messaging limit and remaining quota.",
      "Confirm quality rating, phone status, and account mode.",
    ],
    images: [
      mediaPath("ws-crm", "ws-crm-6.png"),
      mediaPath("ws-crm", "ws-crm-7.png"),
    ],
  },
];

function checkImages() {
  const missing = pages.flatMap((page) => page.images)
    .filter((file) => !fs.existsSync(file));
  if (missing.length) {
    throw new Error(`Missing image files:\n${missing.join("\n")}`);
  }
}

function renderBullets(points) {
  return points.map((point) => `<li>${escapeHtml(point)}</li>`).join("");
}

function renderImages(images) {
  const names = {
    2: "gallery two",
    3: "gallery three",
    4: "gallery four",
  };
  const className = names[images.length] || "gallery four";
  return `
    <div class="${className}">
      ${images.map((image, index) => `
        <figure class="shot shot-${index + 1}">
          <img src="${assetUrl(image)}" alt="Feature screenshot ${index + 1}" />
        </figure>
      `).join("")}
    </div>
  `;
}

function renderCover() {
  return `
    <section class="page cover">
      <h1>Business Finder App</h1>
    </section>
  `;
}

function renderFeature(page) {
  return `
    <section class="page feature-page">
      <header class="feature-head">
        <span>${page.number}</span>
        <div>
          <p>${escapeHtml(page.eyebrow || "Feature")}</p>
          <h1>${escapeHtml(page.title)}</h1>
        </div>
      </header>
      <main class="feature-body">
        <aside class="feature-text">
          <h2>${escapeHtml(page.description)}</h2>
          <ul>${renderBullets(page.points)}</ul>
        </aside>
        ${renderImages(page.images)}
      </main>
    </section>
  `;
}

function buildHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VeilMiner Feature Overview</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 9mm 10mm 12mm;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      color: #122033;
      background: #eef5f8;
      font-family: Arial, "Segoe UI", sans-serif;
      font-size: 10.5pt;
      line-height: 1.45;
    }
    .page {
      min-height: 186mm;
      break-after: page;
      page-break-after: always;
    }
    .page:last-child {
      break-after: auto;
      page-break-after: auto;
    }
    h1, h2, p { margin: 0; }
    .cover {
      display: grid;
      place-items: center;
      text-align: center;
    }
    .cover h1 {
      color: #0f172a;
      font-size: 42pt;
      line-height: 1;
      font-weight: 900;
      letter-spacing: 0;
    }
    .cover-copy {
      padding: 9mm 7mm;
      background: #ffffff;
      border: 1px solid #d4e2ec;
      border-left: 5px solid #0f8b55;
      border-radius: 8px;
      box-shadow: 0 14px 34px rgba(15, 23, 42, 0.1);
    }
    .cover-copy p {
      color: #0f8b55;
      font-size: 8.5pt;
      font-weight: 900;
      text-transform: uppercase;
    }
    .cover-copy h1 {
      margin-top: 5mm;
      color: #0f172a;
      font-size: 36pt;
      line-height: 0.98;
      font-weight: 900;
      letter-spacing: 0;
    }
    .cover-copy h2 {
      margin-top: 3mm;
      color: #334155;
      font-size: 18pt;
      line-height: 1.1;
      font-weight: 800;
      letter-spacing: 0;
    }
    .cover-image,
    .shot {
      margin: 0;
      padding: 2.4mm;
      background: #ffffff;
      border: 1px solid #d4e2ec;
      border-radius: 8px;
      overflow: hidden;
    }
    .cover-image img {
      display: block;
      width: 100%;
      max-height: 145mm;
      object-fit: contain;
      border: 1px solid #e5edf4;
      border-radius: 5px;
    }
    .feature-page {
      display: grid;
      grid-template-rows: auto 1fr;
      gap: 5mm;
    }
    .feature-head {
      display: flex;
      align-items: center;
      gap: 5mm;
      padding-bottom: 3mm;
      border-bottom: 2px solid #d5e3ee;
    }
    .feature-head span {
      width: 13mm;
      height: 13mm;
      display: grid;
      place-items: center;
      color: #ffffff;
      background: #0f8b55;
      border-radius: 8px;
      font-size: 13pt;
      font-weight: 900;
    }
    .feature-head p {
      color: #0f8b55;
      font-size: 8pt;
      font-weight: 900;
      text-transform: uppercase;
    }
    .feature-head h1 {
      margin-top: 1mm;
      color: #0f172a;
      font-size: 24pt;
      line-height: 1;
      font-weight: 900;
      letter-spacing: 0;
    }
    .feature-body {
      display: grid;
      grid-template-columns: 62mm minmax(0, 1fr);
      gap: 6mm;
      align-items: stretch;
    }
    .feature-text {
      padding: 5mm;
      background: #ffffff;
      border: 1px solid #d4e2ec;
      border-left: 5px solid #0f8b55;
      border-radius: 8px;
      align-self: start;
      box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
    }
    .feature-text h2 {
      color: #122033;
      font-size: 14pt;
      line-height: 1.22;
      font-weight: 900;
      letter-spacing: 0;
    }
    .feature-text ul {
      margin: 6mm 0 0;
      padding-left: 5mm;
    }
    .feature-text li {
      margin-bottom: 3mm;
      color: #4b5d72;
      font-size: 10.3pt;
      line-height: 1.35;
      font-weight: 700;
    }
    .gallery {
      display: grid;
      gap: 3mm;
      min-width: 0;
    }
    .gallery.two {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr 1fr;
    }
    .gallery.three {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1fr 1fr;
    }
    .gallery.three .shot-1 {
      grid-column: 1 / span 2;
    }
    .gallery.four {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1fr 1fr;
    }
    .gallery.five {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 48mm 48mm 48mm;
    }
    .gallery.five .shot-1 {
      grid-column: 1 / span 2;
    }
    .shot {
      min-height: 0;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.05);
    }
    .shot img {
      display: block;
      width: 100%;
      height: 100%;
      min-height: 64mm;
      max-height: 75mm;
      object-fit: contain;
      object-position: center center;
      border: 1px solid #e5edf4;
      border-radius: 5px;
      background: #f8fafc;
    }
    .gallery.three .shot-1 img {
      min-height: 64mm;
      max-height: 75mm;
    }
    .gallery.five .shot-1 img {
      min-height: 0;
      max-height: none;
    }
    .gallery.five .shot img {
      min-height: 0;
      max-height: none;
    }
    @media screen {
      body { padding: 24px; }
      .page {
        width: 297mm;
        min-height: 210mm;
        margin: 0 auto 22px;
        padding: 9mm 10mm 12mm;
        background: #eef5f8;
        box-shadow: 0 16px 48px rgba(15, 23, 42, 0.16);
      }
    }
  </style>
</head>
<body>
  ${renderCover()}
  ${pages.map(renderFeature).join("")}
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
  await fsp.mkdir(OUT_DIR, { recursive: true });
  await fsp.mkdir(TMP_DIR, { recursive: true });
  await fsp.mkdir(QA_DIR, { recursive: true });
  checkImages();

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
    displayHeaderFooter: false,
  });

  await page.emulateMediaType("screen");
  const previewPages = [
    ["preview-cover.png", 0],
    ["preview-find-locations.png", 1],
    ["preview-email.png", 4],
    ["preview-facebook-group.png", 5],
    ["preview-whatsapp-crm.png", 12],
  ];
  for (const [fileName, index] of previewPages) {
    await page.evaluate((pageIndex) => {
      const item = document.querySelectorAll(".page")[pageIndex];
      if (item) item.scrollIntoView({ block: "start" });
    }, index);
    await sleep(400);
    await page.screenshot({ path: path.join(QA_DIR, fileName), fullPage: false });
  }

  await browser.close();
  const stats = fs.statSync(PDF_PATH);
  const result = {
    pdfPath: PDF_PATH,
    htmlPath: HTML_PATH,
    pdfBytes: stats.size,
    expectedPages: pages.length + 1,
    featureCount: 6,
    imageCount: pages.flatMap((page) => page.images).length,
    qa: {
      cover: path.join(QA_DIR, "preview-cover.png"),
      findLocations: path.join(QA_DIR, "preview-find-locations.png"),
      email: path.join(QA_DIR, "preview-email.png"),
      facebookGroup: path.join(QA_DIR, "preview-facebook-group.png"),
      whatsAppCrm: path.join(QA_DIR, "preview-whatsapp-crm.png"),
    },
  };
  await fsp.writeFile(path.join(QA_DIR, "build-summary.json"), JSON.stringify(result, null, 2), "utf8");
  console.log(JSON.stringify(result, null, 2));
}

buildPdf().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
