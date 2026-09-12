const fs = require("fs");
const fsp = require("fs/promises");
const http = require("http");
const path = require("path");
const puppeteer = require("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "outputs", "promo");
const FRAME_DIR = path.join(OUT_DIR, "whatsapp-crm-frames");
const APP_URL = "http://127.0.0.1:5173";
const HARNESS_URL = `${APP_URL}/promo/harness.html?scene=crm`;
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const CAPTURE_VIEWPORT = { width: 1440, height: 900 };
const VIDEO_VIEWPORT = { width: 1080, height: 1920 };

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

async function launchBrowser(viewport) {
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

async function waitForText(page, text, timeout = 12000) {
  await page.waitForFunction((needle) => document.body.innerText.includes(needle), { timeout }, text);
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
  await sleep(500);
}

async function setVisibleValue(page, selector, value) {
  await page.waitForSelector(selector, { visible: true, timeout: 10000 });
  await page.$eval(selector, (element, nextValue) => {
    element.value = nextValue;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function scrollTo(page, y) {
  await page.evaluate((nextY) => window.scrollTo({ top: nextY, left: 0, behavior: "instant" }), y);
  await sleep(300);
}

async function fillQuickChat(page) {
  await clickButtonByText(page, "New Chat");
  await waitForText(page, "Create, assign, and reply from one place");
  await page.evaluate(() => {
    const setField = (labelText, value) => {
      const label = Array.from(document.querySelectorAll(".quick-chat-fields label"))
        .find((item) => item.querySelector("span")?.textContent.trim() === labelText);
      const field = label?.querySelector("input, select, textarea");
      if (!field) return;
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    setField("Phone", "201009998888");
    setField("Name", "New Clinic Lead");
    setField("Opt-in", "opted_in");
    setField("Stage", "Interested");
    setField("Agent", "Sales Team");
    setField("Tags", "pricing, demo");
    setField("Draft", "Hi, I can share the WhatsApp CRM demo and pricing.");
  });
}

const scenes = [
  {
    id: "01-setup",
    title: "WhatsApp CRM for serious follow-up",
    subtitle: "Connect the official WhatsApp Cloud API, manage settings, and keep every customer conversation inside VeilMiner.",
    chips: ["Cloud API", "Webhook", "Business profile"],
    bullets: ["Official API setup", "Connection status", "Secure backend secrets"],
    duration: 3.6,
    accent: "#11823b",
    action: async (page) => {
      await clickCrmTab(page, "Setup");
      await waitForText(page, "Official Cloud API");
    },
  },
  {
    id: "02-inbox",
    title: "One team inbox for WhatsApp leads",
    subtitle: "See open conversations, unread messages, live sync status, customer details, and full message history.",
    chips: ["Live inbox", "Unread tracking", "Message history"],
    bullets: ["Open conversations", "Customer timeline", "Read and delivery status"],
    duration: 3.8,
    accent: "#15803d",
    action: async (page) => {
      await waitForText(page, "Team Inbox");
      await waitForText(page, "Mona Ali");
    },
  },
  {
    id: "03-triage",
    title: "Assign, tag, and qualify each chat",
    subtitle: "Update lead stage, agent owner, follow-up date, and tags directly from the conversation.",
    chips: ["Lead stages", "Agents", "Tags"],
    bullets: ["Keep sales context visible", "Organize follow-ups", "Add private team notes"],
    duration: 3.6,
    accent: "#0f766e",
    action: async (page) => {
      await waitForText(page, "Mona Ali");
      await setVisibleValue(page, "textarea[placeholder='Add an internal note']", "Hot lead. Send pricing after demo.");
      await scrollTo(page, 180);
    },
  },
  {
    id: "04-new-chat",
    title: "Start a new customer chat fast",
    subtitle: "Create a contact, set opt-in status, assign an agent, add tags, and open the chat from one compact form.",
    chips: ["New chat", "Opt-in", "Draft message"],
    bullets: ["Start from phone number", "Prepare first message", "Use approved templates"],
    duration: 3.8,
    accent: "#16a34a",
    action: async (page) => {
      await fillQuickChat(page);
      await scrollTo(page, 120);
    },
  },
  {
    id: "05-contacts",
    title: "Import, filter, and export contacts",
    subtitle: "Manage WhatsApp IDs, tags, sources, opt-in state, lead stage, and last message date.",
    chips: ["CSV/XLSX import", "Export", "Filters"],
    bullets: ["Central contact table", "Opt-in visibility", "Open chat from any row"],
    duration: 3.8,
    accent: "#2563eb",
    action: async (page) => {
      await clickCrmTab(page, "Contacts");
      await waitForText(page, "Mona Ali");
      await setVisibleValue(page, "input[placeholder='Search contacts']", "pricing");
    },
  },
  {
    id: "06-campaigns",
    title: "Schedule WhatsApp campaigns",
    subtitle: "Choose recipients, approved templates, start time, send interval, and monitor campaign progress.",
    chips: ["Campaign builder", "Recipient picker", "Progress"],
    bullets: ["Scheduled sends", "Retry failed recipients", "Track sent and failed totals"],
    duration: 4.0,
    accent: "#1d4ed8",
    action: async (page) => {
      await clickCrmTab(page, "Campaigns");
      await waitForText(page, "September local leads promo");
      await scrollTo(page, 80);
    },
  },
  {
    id: "07-templates",
    title: "Use approved message templates",
    subtitle: "Keep Meta-approved templates and local drafts ready for campaigns and outside-window replies.",
    chips: ["Approved templates", "Variables", "Drafts"],
    bullets: ["Marketing and utility templates", "Variable placeholders", "Outside 24-hour support"],
    duration: 3.6,
    accent: "#7c3aed",
    action: async (page) => {
      await clickCrmTab(page, "Templates");
      await waitForText(page, "lead_intro");
    },
  },
  {
    id: "08-automation",
    title: "Automate common replies",
    subtitle: "Reply to pricing keywords, away-hours messages, and common customer questions from rule-based automations.",
    chips: ["Keyword rules", "Away hours", "Reply control"],
    bullets: ["Respond faster", "Reduce manual work", "Control repeat frequency"],
    duration: 3.6,
    accent: "#ca8a04",
    action: async (page) => {
      await clickCrmTab(page, "Automation");
      await waitForText(page, "Automation Rules");
    },
  },
  {
    id: "09-analytics",
    title: "Measure WhatsApp performance",
    subtitle: "Track total conversations, open leads, unread messages, new contacts, and sent or received messages.",
    chips: ["Analytics", "Message volume", "Lead status"],
    bullets: ["Know what is moving", "Spot unread demand", "Review campaign activity"],
    duration: 3.6,
    accent: "#334155",
    action: async (page) => {
      await clickCrmTab(page, "Analytics");
      await waitForText(page, "Messages sent");
    },
  },
  {
    id: "10-limits",
    title: "Monitor API usage and limits",
    subtitle: "See local usage, Meta messaging analytics, Graph usage, account mode, WABA status, and delivery health.",
    chips: ["Meta usage", "Delivery", "Limits"],
    bullets: ["Watch outbound volume", "Check delivered and read totals", "Avoid surprises"],
    duration: 3.8,
    accent: "#0f172a",
    action: async (page) => {
      await clickCrmTab(page, "Limits");
      await waitForText(page, "API Limits & Usage");
      await scrollTo(page, 520);
    },
  },
  {
    id: "11-close",
    title: "Turn WhatsApp chats into customers",
    subtitle: "VeilMiner brings inbox, contacts, templates, campaigns, automation, and reporting into one CRM workspace.",
    chips: ["Inbox", "Campaigns", "Automation", "Reporting"],
    bullets: ["Follow up faster", "Stay organized", "Close more local leads"],
    duration: 3.8,
    accent: "#11823b",
    action: async (page) => {
      await clickCrmTab(page, "Inbox");
      await waitForText(page, "Team Inbox");
    },
  },
];

async function captureFrames() {
  await fsp.mkdir(FRAME_DIR, { recursive: true });
  const browser = await launchBrowser(CAPTURE_VIEWPORT);
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);

  for (const scene of scenes) {
    console.log(`Capturing ${scene.id}`);
    await page.goto(HARNESS_URL, { waitUntil: "networkidle2", timeout: 30000 });
    await page.waitForFunction(() => window.__PROMO_READY === true, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(900);
    await scene.action(page);
    await sleep(600);
    await page.screenshot({
      path: path.join(FRAME_DIR, `${scene.id}.png`),
      type: "png",
      fullPage: false,
    });
  }

  await browser.close();
}

async function recordVideo() {
  const browser = await launchBrowser(VIDEO_VIEWPORT);
  const page = await browser.newPage();
  page.setDefaultTimeout(120000);
  await page.goto("about:blank");

  const slides = scenes.map((scene, index) => ({
    ...scene,
    index,
    count: scenes.length,
    src: `data:image/png;base64,${fs.readFileSync(path.join(FRAME_DIR, `${scene.id}.png`)).toString("base64")}`,
  }));

  console.log("Recording WhatsApp CRM MP4");
  const result = await page.evaluate(async ({ slides: inputSlides }) => {
    const width = 1080;
    const height = 1920;
    const fps = 30;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    document.body.style.margin = "0";
    document.body.style.background = "#f8fafc";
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
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5400000 });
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

    function wrappedText(text, x, y, maxWidth, lineHeight, font, color, maxLines = 3) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textBaseline = "top";
      const words = String(text || "").split(/\s+/);
      const lines = [];
      let current = "";
      for (const word of words) {
        const next = current ? `${current} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = next;
        }
      }
      if (current) lines.push(current);
      lines.slice(0, maxLines).forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
      return Math.min(lines.length, maxLines) * lineHeight;
    }

    function chip(text, x, y, accent) {
      ctx.font = "800 23px Segoe UI, Arial";
      const padding = 20;
      const w = Math.min(410, ctx.measureText(text).width + padding * 2);
      roundedRect(x, y, w, 48, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `${accent}66`;
      ctx.stroke();
      ctx.fillStyle = "#172033";
      ctx.fillText(text, x + padding, y + 12);
      return w;
    }

    function drawSlide(slide, image, localT, progress) {
      const accent = slide.accent || "#11823b";
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#eef6f1";
      ctx.fillRect(0, 0, width, 208);
      ctx.fillStyle = "#f1f5f9";
      for (let y = 208; y < height; y += 116) ctx.fillRect(0, y, width, 1);

      ctx.fillStyle = accent;
      roundedRect(72, 78, 64, 64, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 35px Segoe UI, Arial";
      ctx.textBaseline = "middle";
      ctx.fillText("W", 88, 111);

      ctx.textBaseline = "top";
      ctx.fillStyle = "#172033";
      ctx.font = "900 29px Segoe UI, Arial";
      ctx.fillText("VeilMiner WhatsApp CRM", 154, 78);
      ctx.fillStyle = "#64748b";
      ctx.font = "700 19px Segoe UI, Arial";
      ctx.fillText("Inbox, campaigns, automation, and reporting", 154, 119);
      ctx.fillStyle = "#64748b";
      ctx.font = "800 19px Segoe UI, Arial";
      ctx.fillText(`${slide.index + 1}/${slide.count}`, 930, 92);

      roundedRect(72, 166, 936, 12, 8);
      ctx.fillStyle = "#dbe5ef";
      ctx.fill();
      roundedRect(72, 166, 936 * progress, 12, 8);
      ctx.fillStyle = accent;
      ctx.fill();

      let textY = 252;
      textY += wrappedText(slide.title, 72, textY, 936, 67, "900 54px Segoe UI, Arial", "#0f172a", 3) + 18;
      wrappedText(slide.subtitle, 72, textY, 936, 38, "650 29px Segoe UI, Arial", "#475569", 3);

      const shotX = 72;
      const shotY = 600;
      const shotW = 936;
      const shotH = 600;
      ctx.save();
      ctx.shadowColor = "rgba(15,23,42,0.24)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 18;
      roundedRect(shotX, shotY, shotW, shotH, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundedRect(shotX, shotY, shotW, shotH, 8);
      ctx.clip();
      const zoom = 1.01 + localT * 0.022;
      const drawW = shotW * zoom;
      const drawH = shotH * zoom;
      ctx.drawImage(image, shotX - (drawW - shotW) / 2, shotY - (drawH - shotH) / 2, drawW, drawH);
      ctx.restore();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#d9e3ec";
      roundedRect(shotX, shotY, shotW, shotH, 8);
      ctx.stroke();

      let chipX = 72;
      let chipY = 1270;
      for (const item of slide.chips || []) {
        const w = chip(item, chipX, chipY, accent);
        chipX += w + 12;
        if (chipX > 830) {
          chipX = 72;
          chipY += 60;
        }
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "900 34px Segoe UI, Arial";
      ctx.fillText("Why clients care", 72, 1438);
      (slide.bullets || []).forEach((item, index) => {
        const y = 1510 + index * 58;
        ctx.fillStyle = accent;
        roundedRect(78, y + 6, 18, 18, 5);
        ctx.fill();
        ctx.fillStyle = "#334155";
        ctx.font = "750 28px Segoe UI, Arial";
        ctx.fillText(item, 116, y);
      });

      roundedRect(72, 1762, 936, 78, 8);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "850 28px Segoe UI, Arial";
      ctx.fillText("Promote, support, and follow up from one WhatsApp workspace.", 104, 1787);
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
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return { mimeType, base64: btoa(binary), size: bytes.length };
  }, { slides });

  const extension = result.mimeType.includes("mp4") ? "mp4" : "webm";
  const outputPath = path.join(OUT_DIR, `veilminer-whatsapp-crm-promo-vertical.${extension}`);
  await fsp.writeFile(outputPath, Buffer.from(result.base64, "base64"));
  await browser.close();
  return { outputPath, mimeType: result.mimeType, size: result.size };
}

async function main() {
  if (!fs.existsSync(CHROME_PATH)) throw new Error(`Chrome was not found at ${CHROME_PATH}`);
  await waitForServer();
  await fsp.mkdir(OUT_DIR, { recursive: true });
  await captureFrames();
  const output = await recordVideo();
  console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
