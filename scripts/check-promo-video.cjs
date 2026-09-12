const path = require("path");
const { pathToFileURL } = require("url");
const puppeteer = require("puppeteer");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const target = process.argv[2] || "outputs/promo/veilminer-facebook-promo-vertical.mp4";
const screenshotPath = process.argv[3] || "outputs/promo/video-check.png";

async function main() {
  const fileUrl = pathToFileURL(path.resolve(target)).href;
  console.log(`Checking ${fileUrl}`);
  const browser = await puppeteer.launch({
    headless: "new",
    executablePath: CHROME_PATH,
    defaultViewport: { width: 1080, height: 1920 },
    args: ["--no-sandbox", "--allow-file-access-from-files"],
  });
  const page = await browser.newPage();
  page.on("console", (message) => console.log(`[browser:${message.type()}] ${message.text()}`));
  page.on("pageerror", (error) => console.log(`[pageerror] ${error.stack || error.message}`));
  await page.goto(fileUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
  const meta = await Promise.race([
    page.$eval("video", (video) => new Promise((resolve, reject) => {
      const snapshot = () => ({
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
        readyState: video.readyState,
        networkState: video.networkState,
        error: video.error ? {
          code: video.error.code,
          message: video.error.message,
        } : null,
      });
      video.onloadedmetadata = () => resolve(snapshot());
      video.onerror = () => reject(Object.assign(new Error("video load failed"), snapshot()));
      if (video.readyState >= 1) resolve(snapshot());
      video.load();
    })),
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out waiting for video metadata")), 12000)),
  ]);
  console.log(JSON.stringify(meta, null, 2));
  await page.$eval("video", (video) => new Promise((resolve, reject) => {
    const targetTime = Math.min(18, Math.max(0, (Number.isFinite(video.duration) ? video.duration : 20) - 1));
    video.onseeked = () => resolve();
    video.onerror = () => reject(new Error("video seek failed"));
    video.currentTime = targetTime;
  }));
  await page.screenshot({ path: screenshotPath, fullPage: false });
  await browser.close();
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
