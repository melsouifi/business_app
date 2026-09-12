const fs = require("fs");
const fsp = require("fs/promises");
const http = require("http");
const path = require("path");
const puppeteer = require("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "outputs", "promo");
const FRAME_DIR = path.join(OUT_DIR, "frames");
const APP_URL = "http://127.0.0.1:5173";
const HARNESS_URL = `${APP_URL}/promo/harness.html`;
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WIDTH = 1440;
const HEIGHT = 900;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function setValue(page, selector, value) {
  await page.waitForSelector(selector, { visible: true, timeout: 10000 });
  await page.$eval(selector, (element, nextValue) => {
    element.value = nextValue;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function setChecked(page, selector, checked) {
  await page.waitForSelector(selector, { visible: true, timeout: 10000 });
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
}

async function waitForText(page, text, timeout = 10000) {
  await page.waitForFunction((needle) => document.body.innerText.includes(needle), { timeout }, text);
}

async function scrollTo(page, y) {
  await page.evaluate((nextY) => window.scrollTo({ top: nextY, left: 0, behavior: "instant" }), y);
  await sleep(250);
}

const scenes = [
  {
    id: "01-home",
    scene: "home",
    title: "VeilMiner Business Finder",
    subtitle: "A desktop app for finding local leads, collecting contact data, and starting outreach.",
    chips: ["Google Maps", "Websites", "Reviews", "Outreach"],
    duration: 3.4,
    accent: "#11823b",
  },
  {
    id: "02-find-locations",
    scene: "find",
    title: "Find local businesses from Google Maps",
    subtitle: "Search by keyword and location, then choose language, country, city, and email enrichment options.",
    chips: ["Keyword search", "Country and city", "Email enrichment"],
    duration: 4.1,
    accent: "#2563eb",
    action: async (page) => {
      await setValue(page, "#search", "dental clinics in Cairo");
      await setChecked(page, "#lang-eng", true);
      await setChecked(page, "#scrape-emails-check", true);
      await setChecked(page, "#scraping-window-check", true);
    },
  },
  {
    id: "03-maps-results",
    scene: "mapsResults",
    title: "Export-ready business results",
    subtitle: "Keep names, ratings, phone numbers, websites, emails, socials, addresses, and map links in one table.",
    chips: ["Excel export", "JSON export", "Filters", "Deduping"],
    duration: 4.2,
    accent: "#0f766e",
    action: async (page) => {
      await waitForText(page, "Nile Dental Clinic");
      await setValue(page, "input[type='search']", "Cairo");
    },
  },
  {
    id: "04-websites",
    scene: "websites",
    title: "Scrape emails and social links",
    subtitle: "Paste websites or upload Excel, then extract contacts from each website into structured rows.",
    chips: ["Manual URLs", "Excel upload", "Social links"],
    duration: 3.8,
    accent: "#7c3aed",
    action: async (page) => {
      await setValue(page, "textarea", [
        "https://niledental.example",
        "https://cairofitness.example",
        "https://lotuscoffee.example",
      ].join("\n"));
    },
  },
  {
    id: "05-website-results",
    scene: "websiteResults",
    title: "Contacts from every website",
    subtitle: "Review extracted emails, Facebook, Instagram, YouTube, LinkedIn, and website fields before export.",
    chips: ["Emails", "Socials", "CSV/XLSX"],
    duration: 3.8,
    accent: "#9333ea",
    action: async (page) => {
      await waitForText(page, "partners@lotuscoffee.example");
    },
  },
  {
    id: "06-reviews",
    scene: "reviewResults",
    title: "Google reviews for research",
    subtitle: "Collect review text, ratings, dates, and reviewer links to understand customer signals.",
    chips: ["Review text", "Ratings", "JSON export"],
    duration: 3.8,
    accent: "#ca8a04",
    action: async (page) => {
      await waitForText(page, "Professional team");
    },
  },
  {
    id: "07-facebook-pages",
    scene: "pageSearch",
    title: "Find Facebook pages with contact details",
    subtitle: "Search pages by keyword, city, followers, likes, category, and contact availability.",
    chips: ["Page search", "Follower filters", "Contact filters"],
    duration: 4.6,
    accent: "#1d4ed8",
    action: async (page) => {
      await setValue(page, "#page-keyword", "dental clinic");
      await page.evaluate(() => {
        const setLabeledInput = (labelText, value) => {
          const label = Array.from(document.querySelectorAll(".settings-grid label"))
            .find((item) => item.querySelector("span")?.textContent.trim() === labelText);
          const input = label?.querySelector("input");
          if (input) {
            input.value = value;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
          }
        };
        setLabeledInput("Country", "Egypt");
        setLabeledInput("City", "Cairo");
        setLabeledInput("Max results", "120");
        const contactSelect = Array.from(document.querySelectorAll(".filters-card label"))
          .find((item) => item.querySelector("span")?.textContent.trim() === "Contact")
          ?.querySelector("select");
        if (contactSelect) {
          contactSelect.value = "contact";
          contactSelect.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      await clickButtonByText(page, "Start Search");
      await waitForText(page, "Nile Dental Clinic");
      await scrollTo(page, 980);
    },
  },
  {
    id: "08-facebook-groups",
    scene: "groups",
    title: "Collect group members and prepare DMs",
    subtitle: "Scrape members or import profiles, choose a range, personalize text, attach media, and monitor status.",
    chips: ["Group members", "Personalized DMs", "Media"],
    duration: 4.6,
    accent: "#3157b7",
    action: async (page) => {
      await setValue(page, "#group-url", "https://www.facebook.com/groups/cairo.business");
      await clickButtonByText(page, "Scrape Members");
      await waitForText(page, "Ahmed Hassan");
      await setValue(page, "#message-template", "Hi {first_name}, we help local businesses find more qualified leads.");
      await clickButtonByText(page, "Preview");
      await scrollTo(page, 780);
    },
  },
  {
    id: "09-email",
    scene: "email",
    title: "Launch email campaigns",
    subtitle: "Use saved SMTP credentials, manual recipients, Excel lists, attachments, message body, and result logs.",
    chips: ["SMTP", "Excel lists", "Attachments"],
    duration: 4.1,
    accent: "#2563eb",
    action: async (page) => {
      await waitForText(page, "sales@yourbusiness.com");
      await setValue(page, "textarea[placeholder^='e.g. john']", "mona@example.com\nkarim@example.com\nsara@example.com");
      await scrollTo(page, 430);
      await setValue(page, "input[placeholder='Your email subject...']", "Grow your local lead pipeline");
      await setValue(page, "textarea[placeholder^='Type your email']", "Hi {{name}}, we found your business and can help you reach more local customers.");
    },
  },
  {
    id: "10-whatsapp",
    scene: "whatsapp",
    title: "Send WhatsApp outreach",
    subtitle: "Prepare numbers, upload Excel, attach media, and record delivery results with a campaign export.",
    chips: ["Phone lists", "Media", "Results"],
    duration: 4.1,
    accent: "#16a34a",
    action: async (page) => {
      await setValue(page, "textarea[placeholder^='e.g. 201']", "201001112222\n201113334444\n201225550199");
      await scrollTo(page, 360);
      await setValue(page, "textarea[placeholder='Type your message here...']", "Hello, we can help your business collect leads and follow up faster.");
      await clickButtonByText(page, "Verify & Send Messages");
      await waitForText(page, "Campaign Results");
    },
  },
  {
    id: "11-crm-inbox",
    scene: "crm",
    title: "Manage WhatsApp conversations",
    subtitle: "Team inbox, lead stage, tags, assignments, quick replies, templates, and internal notes.",
    chips: ["Inbox", "Triage", "Quick replies"],
    duration: 4.6,
    accent: "#15803d",
    action: async (page) => {
      await waitForText(page, "Team Inbox");
      await waitForText(page, "Mona Ali");
    },
  },
  {
    id: "12-crm-campaigns",
    scene: "crm",
    title: "Contacts, templates, automation, campaigns",
    subtitle: "Import contacts, build approved templates, schedule campaigns, and automate common replies.",
    chips: ["Contacts", "Templates", "Campaigns", "Automation"],
    duration: 4.4,
    accent: "#0f766e",
    action: async (page) => {
      await waitForText(page, "Team Inbox");
      await clickCrmTab(page, "Campaigns");
      await waitForText(page, "September local leads promo");
    },
  },
  {
    id: "13-crm-analytics",
    scene: "crm",
    title: "Track messaging performance",
    subtitle: "Monitor conversations, sent and received messages, campaign progress, and Meta usage limits.",
    chips: ["Analytics", "API usage", "Delivery status"],
    duration: 4.2,
    accent: "#334155",
    action: async (page) => {
      await waitForText(page, "Team Inbox");
      await clickCrmTab(page, "Limits");
      await waitForText(page, "API Limits");
    },
  },
  {
    id: "14-logs",
    scene: "logs",
    title: "Operational logs built in",
    subtitle: "Refresh, filter, and inspect scraper, sender, browser, and CRM events from inside the app.",
    chips: ["Logs", "Filters", "Diagnostics"],
    duration: 3.6,
    accent: "#111827",
    action: async (page) => {
      await waitForText(page, "Website scraper found");
      await setValue(page, "input[placeholder^='Filter logs']", "whatsapp");
    },
  },
  {
    id: "15-outro",
    scene: "outro",
    title: "One workflow for leads and follow-up",
    subtitle: "VeilMiner brings discovery, enrichment, exporting, and outreach into one practical desktop app.",
    chips: ["Find", "Enrich", "Export", "Follow up"],
    duration: 3.6,
    accent: "#11823b",
  },
];

async function launchBrowser(viewport = { width: WIDTH, height: HEIGHT }) {
  return puppeteer.launch({
    headless: "new",
    executablePath: CHROME_PATH,
    defaultViewport: { ...viewport, deviceScaleFactor: 1 },
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--autoplay-policy=no-user-gesture-required",
      "--font-render-hinting=medium",
    ],
  });
}

async function captureFrames() {
  await fsp.mkdir(FRAME_DIR, { recursive: true });
  const browser = await launchBrowser();
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);

  for (const item of scenes) {
    const url = `${HARNESS_URL}?scene=${encodeURIComponent(item.scene)}`;
    console.log(`Capturing ${item.id}`);
    await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
    await page.waitForFunction(() => window.__PROMO_READY === true, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(350);
    if (item.action) await item.action(page);
    await sleep(500);
    await page.screenshot({
      path: path.join(FRAME_DIR, `${item.id}.png`),
      type: "png",
      fullPage: false,
    });
  }

  await browser.close();
}

async function recordMp4() {
  const browser = await launchBrowser({ width: 1080, height: 1920 });
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  await page.goto("about:blank");

  const slides = scenes.map((item, index) => {
    const imagePath = path.join(FRAME_DIR, `${item.id}.png`);
    const imageBase64 = fs.readFileSync(imagePath).toString("base64");
    return {
      index,
      count: scenes.length,
      src: `data:image/png;base64,${imageBase64}`,
      title: item.title,
      subtitle: item.subtitle,
      chips: item.chips,
      duration: item.duration,
      accent: item.accent,
    };
  });

  console.log("Recording edited MP4");
  const result = await page.evaluate(async ({ slides: inputSlides }) => {
    const width = 1080;
    const height = 1920;
    const fps = 30;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    document.body.style.margin = "0";
    document.body.style.background = "#0f172a";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const loadImage = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

    const images = await Promise.all(inputSlides.map((slide) => loadImage(slide.src)));
    const mimeType = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E")
      ? "video/mp4;codecs=avc1.42E01E"
      : "video/webm;codecs=vp9";
    const stream = canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 5200000,
    });
    const chunks = [];

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    function roundedRect(x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    function drawText(text, x, y, maxWidth, lineHeight, font, color, maxLines = 3) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textBaseline = "top";
      const words = String(text || "").split(/\s+/);
      const lines = [];
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const visible = lines.slice(0, maxLines);
      visible.forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight));
      return visible.length * lineHeight;
    }

    function drawChip(text, x, y, accent) {
      ctx.font = "700 24px Segoe UI, Arial";
      const paddingX = 22;
      const w = Math.min(430, ctx.measureText(text).width + paddingX * 2);
      roundedRect(x, y, w, 48, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `${accent}66`;
      ctx.stroke();
      ctx.fillStyle = "#1f2937";
      ctx.fillText(text, x + paddingX, y + 12);
      return w;
    }

    function drawSlide(slide, image, localT, globalProgress) {
      const accent = slide.accent || "#11823b";
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#eef2f7";
      for (let y = 0; y < height; y += 96) {
        ctx.fillRect(0, y, width, 1);
      }
      ctx.fillStyle = `${accent}10`;
      ctx.fillRect(0, 0, width, 190);
      ctx.fillStyle = "#edf4fb";
      ctx.fillRect(0, 480, width, 1);
      ctx.fillRect(0, 1250, width, 1);

      ctx.fillStyle = accent;
      roundedRect(72, 84, 62, 62, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 34px Segoe UI, Arial";
      ctx.textBaseline = "middle";
      ctx.fillText("V", 93, 116);

      ctx.textBaseline = "top";
      ctx.fillStyle = "#334155";
      ctx.font = "800 26px Segoe UI, Arial";
      ctx.fillText("VeilMiner", 154, 82);
      ctx.fillStyle = "#64748b";
      ctx.font = "700 18px Segoe UI, Arial";
      ctx.fillText("Business Finder App", 154, 119);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 18px Segoe UI, Arial";
      ctx.fillText(`${slide.index + 1}/${slide.count}`, 930, 94);

      roundedRect(72, 168, 936, 12, 8);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();
      roundedRect(72, 168, 936 * globalProgress, 12, 8);
      ctx.fillStyle = accent;
      ctx.fill();

      let textY = 240;
      textY += drawText(slide.title, 72, textY, 936, 68, "900 56px Segoe UI, Arial", "#0f172a", 3) + 22;
      drawText(slide.subtitle, 72, textY, 936, 38, "650 30px Segoe UI, Arial", "#475569", 3);

      const boxX = 72;
      const boxY = 595;
      const boxW = 936;
      const boxH = 585;
      ctx.save();
      ctx.shadowColor = "rgba(15,23,42,0.22)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 20;
      roundedRect(boxX, boxY, boxW, boxH, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundedRect(boxX, boxY, boxW, boxH, 8);
      ctx.clip();
      const zoom = 1.015 + localT * 0.025;
      const drawW = boxW * zoom;
      const drawH = boxH * zoom;
      const drawX = boxX - (drawW - boxW) / 2;
      const drawY = boxY - (drawH - boxH) / 2;
      ctx.drawImage(image, drawX, drawY, drawW, drawH);
      ctx.restore();

      ctx.lineWidth = 2;
      ctx.strokeStyle = "#dbe5ef";
      roundedRect(boxX, boxY, boxW, boxH, 8);
      ctx.stroke();

      const chipStartY = 1252;
      let x = 72;
      let y = chipStartY;
      for (const chip of slide.chips || []) {
        const chipW = drawChip(chip, x, y, accent);
        x += chipW + 12;
        if (x > 820) {
          x = 72;
          y += 62;
        }
      }

      const bulletY = 1440;
      ctx.fillStyle = "#0f172a";
      ctx.font = "900 34px Segoe UI, Arial";
      ctx.fillText("Built for client prospecting", 72, bulletY);
      const bullets = ["Find qualified businesses", "Enrich contact data", "Export and follow up"];
      bullets.forEach((item, index) => {
        const by = bulletY + 70 + index * 58;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(88, by + 12, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#334155";
        ctx.font = "700 28px Segoe UI, Arial";
        ctx.fillText(item, 116, by);
      });

      roundedRect(72, 1760, 936, 76, 8);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 28px Segoe UI, Arial";
      ctx.fillText("Use it for lead generation, exports, and campaign follow-up.", 104, 1785);
    }

    recorder.start(1000);
    const totalDuration = inputSlides.reduce((sum, slide) => sum + slide.duration, 0);
    let elapsed = 0;
    for (let index = 0; index < inputSlides.length; index += 1) {
      const slide = inputSlides[index];
      const image = images[index];
      const started = performance.now();
      const durationMs = slide.duration * 1000;
      while (performance.now() - started < durationMs) {
        const localT = Math.min(1, (performance.now() - started) / durationMs);
        drawSlide(slide, image, localT, (elapsed + localT * slide.duration) / totalDuration);
        await new Promise((resolve) => setTimeout(resolve, 1000 / fps));
      }
      elapsed += slide.duration;
    }

    drawSlide(inputSlides[inputSlides.length - 1], images[images.length - 1], 1, 1);
    await new Promise((resolve) => setTimeout(resolve, 250));
    recorder.stop();
    await stopped;

    const blob = new Blob(chunks, { type: mimeType });
    const buffer = await blob.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return {
      mimeType,
      base64: btoa(binary),
      size: bytes.length,
    };
  }, { slides });

  const extension = result.mimeType.includes("mp4") ? "mp4" : "webm";
  const outputPath = path.join(OUT_DIR, `veilminer-facebook-promo-vertical.${extension}`);
  await fsp.writeFile(outputPath, Buffer.from(result.base64, "base64"));
  await browser.close();
  return { outputPath, mimeType: result.mimeType, size: result.size };
}

async function main() {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome was not found at ${CHROME_PATH}`);
  }

  await waitForServer();
  await fsp.mkdir(OUT_DIR, { recursive: true });
  await captureFrames();
  const output = await recordMp4();
  console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
