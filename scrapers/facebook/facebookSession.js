const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require("puppeteer-core");
const { withQuietChromiumArgs } = require("../../helpers/chromiumFlags");
const { isLikelySessionExpiredText, sleep } = require("./facebookUtils");

const FACEBOOK_HOME_URL = "https://www.facebook.com/";
const MANUAL_LOGIN_MESSAGE =
  "A secure Chrome login window was opened. Complete Facebook/Google verification there, close that Chrome window, then click Login to Facebook again.";
const MANUAL_LOGIN_CLOSE_MESSAGE =
  "Secure Chrome login is still open. Finish Facebook/Google verification there, close that Chrome window, then click Login to Facebook again.";

function createFacebookSession({ userDataPath, chromePath, log }) {
  const sessionDir = path.join(userDataPath, "facebook", "session");
  let browser = null;
  let mainPage = null;

  function ensureSessionDir() {
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });
  }

  function hasSessionFiles() {
    if (!fs.existsSync(sessionDir)) return false;
    const cookiePaths = [
      path.join(sessionDir, "Default", "Network", "Cookies"),
      path.join(sessionDir, "Default", "Cookies"),
      path.join(sessionDir, "Cookies"),
    ];
    return cookiePaths.some((cookiePath) => {
      try {
        return fs.existsSync(cookiePath) && fs.statSync(cookiePath).size > 1024;
      } catch (_) {
        return false;
      }
    });
  }

  function markerPath() {
    return path.join(sessionDir, ".logged_out");
  }

  function isLoggedOutMarked() {
    return fs.existsSync(markerPath());
  }

  function clearLoggedOutMarker() {
    try {
      const marker = markerPath();
      if (fs.existsSync(marker)) fs.unlinkSync(marker);
    } catch (_) {}
  }

  function isGoogleSecurityBlock(state = {}) {
    const href = String(state.href || "");
    const text = String(state.text || "");
    return (
      /accounts\.google\.[^/]+\/.*\/signin\/rejected/i.test(href) ||
      /This browser or app may not be secure|Couldn't sign you in/i.test(text)
    );
  }

  function isFacebookGoogleVerification(state = {}) {
    const href = String(state.href || "");
    const text = String(state.text || "");
    return (
      /facebook\.com\/auth_platform\/login_with_third_party/i.test(href) ||
      (/Log into your Google Account/i.test(text) && /Verify with Google/i.test(text))
    );
  }

  function isProfileInUseError(err) {
    const raw = String(err?.message || err || "");
    return /ProcessSingleton|profile.*in use|user data directory is already in use|browser is already running/i.test(raw);
  }

  function normalizeManualLoginUrl(url) {
    const value = String(url || "").trim();
    if (!value) return FACEBOOK_HOME_URL;
    if (/^https:\/\/([^/]+\.)?(facebook|google)\.[^/]+/i.test(value)) return value;
    return FACEBOOK_HOME_URL;
  }

  async function openManualLoginWindow({ url = FACEBOOK_HOME_URL, onStatus } = {}) {
    if (!chromePath) {
      return {
        success: false,
        status: "login_error",
        loggedIn: false,
        error: "Google Chrome was not found. Install Chrome, then try secure Facebook login again.",
      };
    }

    ensureSessionDir();
    clearLoggedOutMarker();
    await close();

    const loginUrl = normalizeManualLoginUrl(url);
    const child = spawn(
      chromePath,
      [
        `--user-data-dir=${sessionDir}`,
        "--profile-directory=Default",
        "--no-first-run",
        "--no-default-browser-check",
        "--new-window",
        loginUrl,
      ],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
      }
    );
    child.on("error", (err) => {
      log.error("Facebook secure manual login window launch failed:", err.message);
    });
    child.unref();

    log.info("Facebook secure manual login window opened");
    onStatus?.({ status: "manual_browser_login", message: MANUAL_LOGIN_MESSAGE });
    return {
      success: false,
      status: "manual_browser_login",
      loggedIn: false,
      manualLoginOpened: true,
      message: MANUAL_LOGIN_MESSAGE,
    };
  }

  async function launch() {
    if (browser) return browser;
    ensureSessionDir();

    const options = {
      executablePath: chromePath || undefined,
      headless: false,
      userDataDir: sessionDir,
      defaultViewport: null,
      args: withQuietChromiumArgs([
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-notifications",
        "--start-maximized",
      ]),
    };

    log.info("Facebook browser launch requested");
    browser = await puppeteer.launch(options);
    browser.on("disconnected", () => {
      browser = null;
      mainPage = null;
      log.info("Facebook browser disconnected");
    });

    const pages = await browser.pages();
    mainPage = pages[0] || (await browser.newPage());
    return browser;
  }

  async function getMainPage() {
    await launch();
    if (!mainPage || mainPage.isClosed()) {
      mainPage = await browser.newPage();
    }
    return mainPage;
  }

  async function newPage() {
    await launch();
    const page = await browser.newPage();
    await page.setDefaultNavigationTimeout(45000);
    await page.setDefaultTimeout(15000);
    return page;
  }

  async function inspectLoginState(page) {
    const state = await page
      .evaluate(() => {
        const text = document.body?.innerText || "";
        const hasLoginInput = !!(
          document.querySelector("#email") ||
          document.querySelector('input[name="email"]') ||
          document.querySelector('input[type="email"]') ||
          document.querySelector('input[autocomplete="username"]')
        );
        const hasPasswordInput = !!(
          document.querySelector("#pass") ||
          document.querySelector('input[name="pass"]') ||
          document.querySelector('input[type="password"]')
        );
        const hasNavigation = !!(
          document.querySelector('[role="navigation"]') ||
          document.querySelector('[aria-label="Facebook"]') ||
          document.querySelector('[data-pagelet="LeftRail"]') ||
          document.querySelector('[aria-label="Account"]')
        );
        const checkpoint = /checkpoint|two-factor|security check|confirm your identity/i.test(
          `${location.href}\n${text.slice(0, 2000)}`
        );

        return {
          href: location.href,
          text: text.slice(0, 2500),
          hasLoginInput,
          hasPasswordInput,
          hasNavigation,
          checkpoint,
        };
      })
      .catch(() => ({
        href: page.url(),
        text: "",
        hasLoginInput: false,
        hasPasswordInput: false,
        hasNavigation: false,
        checkpoint: false,
      }));

    const expired = isLikelySessionExpiredText(state.text);
    const onLoginUrl = /\/login|\/recover|\/checkpoint/i.test(state.href);
    const loggedIn = !state.hasLoginInput && !state.hasPasswordInput && state.hasNavigation && !expired;

    if (loggedIn) return { status: "logged_in", loggedIn: true, state };
    if (state.checkpoint) return { status: "waiting_for_verification", loggedIn: false, state };
    if (expired || onLoginUrl || state.hasLoginInput || state.hasPasswordInput) {
      return { status: "waiting_for_login", loggedIn: false, state };
    }
    return { status: "unknown", loggedIn: false, state };
  }

  async function typeLoginCredentials(page, { email = "", password = "" } = {}, onStatus) {
    const hasCredentials = String(email || "").trim() || String(password || "");
    if (!hasCredentials) return false;

    const emailSelector =
      (await page
        .$eval(
          "#email, input[name='email'], input[type='email'], input[autocomplete='username']",
          (input) => input ? input.tagName : null
        )
        .then(() => "#email, input[name='email'], input[type='email'], input[autocomplete='username']")
        .catch(() => null)) || null;
    const passwordSelector =
      (await page
        .$eval("#pass, input[name='pass'], input[type='password']", (input) => input ? input.tagName : null)
        .then(() => "#pass, input[name='pass'], input[type='password']")
        .catch(() => null)) || null;

    if (!emailSelector && !passwordSelector) return false;

    onStatus?.({ status: "typing_login", message: "Typing Facebook login details" });

    if (emailSelector && String(email || "").trim()) {
      await page.click(emailSelector, { clickCount: 3 }).catch(() => {});
      await page.keyboard.press("Backspace").catch(() => {});
      await page.type(emailSelector, String(email).trim(), { delay: 28 }).catch(async () => {
        await page.keyboard.type(String(email).trim(), { delay: 28 });
      });
    }

    if (passwordSelector && String(password || "")) {
      await page.click(passwordSelector, { clickCount: 3 }).catch(() => {});
      await page.keyboard.press("Backspace").catch(() => {});
      await page.type(passwordSelector, String(password), { delay: 28 }).catch(async () => {
        await page.keyboard.type(String(password), { delay: 28 });
      });
    }

    if (emailSelector && passwordSelector && String(email || "").trim() && String(password || "")) {
      onStatus?.({ status: "submitted_login", message: "Facebook login submitted" });
      const clicked = await page
        .evaluate(() => {
          const candidates = Array.from(document.querySelectorAll("button, input[type='submit'], div[role='button']"));
          const button = candidates.find((candidate) => {
            const text = (candidate.innerText || candidate.textContent || candidate.value || "").trim();
            return /^(log in|login)$/i.test(text) || candidate.getAttribute("name") === "login";
          });
          if (!button) return false;
          button.click();
          return true;
        })
        .catch(() => false);

      if (!clicked) {
        await page.keyboard.press("Enter").catch(() => {});
      }
      await sleep(2500);
    }

    return true;
  }

  async function openFacebook() {
    const page = await getMainPage();
    await page.bringToFront().catch(() => {});
    await page.goto(FACEBOOK_HOME_URL, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    await sleep(1500);
    return inspectLoginState(page);
  }

  async function checkSession({ verify = false } = {}) {
    if (isLoggedOutMarked()) {
      return { status: "not_logged_in", loggedIn: false, hasSavedSession: false };
    }

    const hasSavedSession = hasSessionFiles();
    if (!verify) {
      return {
        status: hasSavedSession ? "saved_session" : "not_logged_in",
        loggedIn: hasSavedSession,
        hasSavedSession,
      };
    }

    try {
      const result = await openFacebook();
      return { ...result, hasSavedSession };
    } catch (err) {
      log.error("Facebook session check failed:", err.message);
      if (isProfileInUseError(err)) {
        return {
          status: "manual_browser_login",
          loggedIn: false,
          hasSavedSession,
          error: "Close the secure Chrome login window after finishing verification, then click Login to Facebook again.",
        };
      }
      return {
        status: "login_error",
        loggedIn: false,
        hasSavedSession,
        error: err.message,
      };
    }
  }

  async function login({ email = "", password = "", onStatus, timeoutMs = 10 * 60 * 1000 } = {}) {
    onStatus?.({ status: "opening_facebook", message: "Opening Facebook" });

    try {
      clearLoggedOutMarker();
      const hasCredentials = Boolean(String(email || "").trim() || String(password || ""));

      if (!hasCredentials && !hasSessionFiles()) {
        return await openManualLoginWindow({ url: FACEBOOK_HOME_URL, onStatus });
      }

      const page = await getMainPage();
      await page.bringToFront().catch(() => {});
      await page.goto(FACEBOOK_HOME_URL, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await sleep(1500);

      let initialState = await inspectLoginState(page);
      if (initialState.loggedIn) {
        clearLoggedOutMarker();
        log.info("Facebook login successful");
        onStatus?.({ status: "logged_in", message: "Logged in" });
        return { success: true, status: "logged_in", loggedIn: true };
      }

      if (!hasCredentials) {
        return await openManualLoginWindow({ url: initialState.state?.href || FACEBOOK_HOME_URL, onStatus });
      }

      await typeLoginCredentials(page, { email, password }, onStatus);

      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const state = await inspectLoginState(page);
        if (isGoogleSecurityBlock(state.state) || isFacebookGoogleVerification(state.state)) {
          return await openManualLoginWindow({ url: state.state?.href, onStatus });
        }

        if (state.loggedIn) {
          clearLoggedOutMarker();
          log.info("Facebook login successful");
          onStatus?.({ status: "logged_in", message: "Logged in" });
          return { success: true, status: "logged_in", loggedIn: true };
        }

        const waitingStatus =
          state.status === "waiting_for_verification" ? "waiting_for_verification" : "waiting_for_login";

        onStatus?.({
          status: waitingStatus,
          message:
            waitingStatus === "waiting_for_verification"
              ? "Waiting for Facebook verification"
              : "Waiting for manual Facebook login",
        });

        await sleep(2500);
      }

      log.warn("Facebook login timed out");
      return {
        success: false,
        status: "login_error",
        loggedIn: false,
        error: "Facebook login timed out. Complete verification in the browser, then click Login to Facebook again.",
      };
    } catch (err) {
      log.error("Facebook login failed:", err.message);
      if (isProfileInUseError(err)) {
        onStatus?.({ status: "manual_browser_login", message: MANUAL_LOGIN_CLOSE_MESSAGE });
        return {
          success: false,
          status: "manual_browser_login",
          loggedIn: false,
          manualLoginOpened: true,
          message: MANUAL_LOGIN_CLOSE_MESSAGE,
        };
      }
      onStatus?.({ status: "login_error", message: err.message });
      return { success: false, status: "login_error", loggedIn: false, error: err.message };
    }
  }

  async function ensureLoggedIn() {
    const result = await openFacebook();
    if (result.loggedIn) return result;
    const message =
      result.status === "waiting_for_verification"
        ? "Facebook requires manual verification. Complete it in the browser and try again."
        : "Facebook session expired. Please log in again.";
    const err = new Error(message);
    err.code = "FACEBOOK_SESSION_EXPIRED";
    throw err;
  }

  async function openUrl(url) {
    await ensureLoggedIn();
    const page = await getMainPage();
    await page.bringToFront().catch(() => {});
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    return page.url();
  }

  async function logout() {
    log.info("Facebook logout requested");
    try {
      if (browser) await browser.close();
    } catch (_) {}
    browser = null;
    mainPage = null;

    try {
      if (fs.existsSync(sessionDir)) fs.rmSync(sessionDir, { recursive: true, force: true });
      ensureSessionDir();
      fs.writeFileSync(markerPath(), "1", "utf8");
    } catch (err) {
      log.warn("Facebook session cleanup failed:", err.message);
    }

    return { success: true, status: "not_logged_in", loggedIn: false };
  }

  async function close() {
    try {
      if (browser) await browser.close();
    } catch (_) {}
    browser = null;
    mainPage = null;
  }

  return {
    checkSession,
    close,
    ensureLoggedIn,
    get sessionDir() {
      return sessionDir;
    },
    login,
    logout,
    openManualLoginWindow,
    newPage,
    openFacebook,
    openUrl,
  };
}

module.exports = createFacebookSession;
