const fs = require("fs");
const path = require("path");
const {
  cleanText,
  dedupePages,
  isPrimaryWebsiteUrl,
  mergePages,
  normalizeContactLink,
  normalizeEmail,
  normalizeExternalUrl,
  normalizeFacebookPageUrl,
  normalizePage,
  normalizePhoneDisplay,
  parseMetricCount,
  uniqueStrings,
  websiteDomain,
} = require("./facebookPages");
const { isLikelySessionExpiredText, nowIso, sleep } = require("./facebookUtils");

const DEFAULT_MAX_RESULTS = 100;
const DEFAULT_MAX_SCROLLS = 160;
const DEFAULT_STALE_SCROLLS = 12;
const DEFAULT_SEARCH_DELAY_MS = 850;
const SEARCH_NAV_TIMEOUT_MS = 30000;
const PAGE_NAV_TIMEOUT_MS = 25000;
const MAX_RETRIES = 2;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{6,}\d)/g;
const TEXT_URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const METRIC_VALUE_RE =
  /[\d\u0660-\u0669\u06f0-\u06f9][\d\u0660-\u0669\u06f0-\u06f9\s,.'`\u066b\u066c\u060c]*(?:\s*(?:[KMBkmb]|thousand|million|billion|\u0623\u0644\u0641|\u0627\u0644\u0641|\u0622\u0644\u0627\u0641|\u0627\u0644\u0627\u0641|\u0645\u0644\u064a\u0648\u0646|\u0645\u0644\u0627\u064a\u064a\u0646|\u0645\u0644\u064a\u0627\u0631|\u0645\u0644\u064a\u0627\u0631\u0627\u062a))?/gi;
const RESOURCE_HOST_RE = /(^|\.)(fbcdn\.net|facebook\.net|fbsbx\.com|cdninstagram\.com)$/i;
const SOCIAL_HOST_RE = /(^|\.)((instagram|linkedin|youtube|tiktok|twitter|x|pinterest|snapchat|telegram|threads)\.com|youtu\.be|t\.me)$/i;
const WHATSAPP_HOST_RE = /(^|\.)((wa\.me)|(whatsapp\.com))$/i;
const MAP_HOST_RE = /(^|\.)((google\.[a-z.]+)|(maps\.app\.goo\.gl)|(goo\.gl))$/i;
const MESSENGER_HOST_RE = /(^|\.)((messenger\.com)|(m\.me))$/i;
const FOLLOWER_WORD_RE = /followers?|people\s+follow|\u0645\u062a\u0627\u0628\u0639|\u064a\u062a\u0627\u0628\u0639/i;
const LIKE_WORD_RE = /likes?|people\s+like|[\u0625\u0627]?\u0639\u062c\u0627\u0628|\u0645\u0639\u062c\u0628/i;
const REVIEW_WORD_RE = /reviews?|recommendations?|\u0645\u0631\u0627\u062c\u0639|\u062a\u0642\u064a\u064a\u0645|\u062a\u0648\u0635\u064a/i;

const DETAIL_LABELS = [
  { key: "website", label: "Website", patterns: [/^web\s*sites?$/i, /^official\s+web\s*sites?$/i, /^sites?$/i, /^\u0645\u0648\u0642\u0639(?:\s+\u0627\u0644\u0648\u064a\u0628)?$/i] },
  { key: "email", label: "Email", patterns: [/^e-?mail(?:\s+address)?$/i, /^mail$/i, /^\u0627\u0644?\u0628\u0631\u064a\u062f\s+\u0627\u0644?[\u0625\u0627]\u0644\u0643\u062a\u0631\u0648\u0646\u064a$/i] },
  { key: "phone", label: "Phone", patterns: [/^phone(?:\s+number)?$/i, /^mobile$/i, /^telephone$/i, /^call$/i, /^contact\s+number$/i, /^\u0647\u0627\u062a\u0641$/i, /^\u0627\u0644?\u062c\u0648\u0627\u0644$/i] },
  { key: "address", label: "Address", patterns: [/^address$/i, /^location$/i, /^located\s+(?:at|in)$/i, /^based\s+in$/i, /^\u0627\u0644?\u0639\u0646\u0648\u0627\u0646$/i, /^\u0627\u0644?\u0645\u0648\u0642\u0639$/i] },
  { key: "category", label: "Category", patterns: [/^categor(?:y|ies)$/i, /^page\s+type$/i, /^business\s+type$/i, /^\u0627\u0644?\u0641\u0626\u0629$/i, /^\u0646\u0648\u0639\s+\u0627\u0644?\u0635\u0641\u062d\u0629$/i] },
  { key: "about", label: "About", patterns: [/^about(?:\s+us)?$/i, /^intro$/i, /^overview$/i, /^description$/i, /^\u062d\u0648\u0644$/i, /^\u0646\u0628\u0630\u0629$/i] },
  { key: "followers", label: "Followers", patterns: [/^followers?$/i, /^people\s+follow(?:\s+this)?$/i, /^\u0627\u0644?\u0645\u062a\u0627\u0628\u0639/i] },
  { key: "likes", label: "Likes", patterns: [/^likes?$/i, /^people\s+like(?:\s+this)?$/i, /^[\u0625\u0627]?\u0639\u062c\u0627\u0628/i, /^\u0627\u0644?\u0645\u0639\u062c\u0628/i] },
  { key: "reviews", label: "Reviews", patterns: [/^reviews?$/i, /^recommendations?$/i, /^\u0645\u0631\u0627\u062c\u0639/i, /^\u062a\u0642\u064a\u064a\u0645/i, /^\u062a\u0648\u0635\u064a/i] },
  { key: "rating", label: "Rating", patterns: [/^rating$/i, /^rated$/i, /^\u0627\u0644?\u062a\u0642\u064a\u064a\u0645$/i] },
  { key: "hours", label: "Opening hours", patterns: [/^hours$/i, /^opening\s+hours$/i, /^business\s+hours$/i, /^working\s+hours$/i, /^\u0633\u0627\u0639\u0627\u062a\s+\u0627\u0644?\u0639\u0645\u0644$/i] },
  { key: "price_range", label: "Price range", patterns: [/^price$/i, /^price\s+range$/i] },
  { key: "services", label: "Services", patterns: [/^services?$/i, /^service\s+options$/i] },
  { key: "products", label: "Products", patterns: [/^products?$/i] },
  { key: "whatsapp", label: "WhatsApp", patterns: [/^whats\s*app$/i, /^whatsapp$/i] },
  { key: "messenger", label: "Messenger", patterns: [/^messenger$/i, /^message$/i, /^send\s+message$/i] },
  { key: "map_location", label: "Map location", patterns: [/^map$/i, /^maps$/i, /^directions$/i, /^get\s+directions$/i] },
];

function readLimit(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function staleScrollLimit(maxScrolls) {
  const limit = Number(maxScrolls) || DEFAULT_MAX_SCROLLS;
  return Math.min(40, Math.max(DEFAULT_STALE_SCROLLS, Math.ceil(limit * 0.08)));
}

function emit(onProgress, status, payload = {}) {
  if (typeof onProgress !== "function") return;
  onProgress({
    status,
    ...payload,
  });
}

function buildSearchQuery({ keyword = "", country = "", city = "" } = {}) {
  return uniqueStrings([keyword, country, city]).join(" ");
}

function buildSearchUrl(context = {}) {
  const query = buildSearchQuery(context);
  const url = new URL("https://www.facebook.com/search/pages/");
  url.searchParams.set("q", query);
  return url.toString();
}

function pageUrlKey(value) {
  const normalized = normalizeFacebookPageUrl(value);
  return normalized ? normalized.toLowerCase().replace(/\/$/, "") : "";
}

function errorMessage(err) {
  return cleanText(err?.message || err || "Unknown error");
}

function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function isProtectedFacebookText(text, currentUrl = "") {
  const haystack = `${currentUrl}\n${text}`.toLowerCase();
  return (
    isLikelySessionExpiredText(text) ||
    /\/login|\/checkpoint|checkpoint|captcha|security check|confirm your identity|unusual activity|not a robot/i.test(haystack)
  );
}

function isUnavailableText(text) {
  return /this content isn't available|this content is not available|this page isn't available|this page is not available|page may have been removed|\u0647\u0630\u0627 \u0627\u0644\u0645\u062d\u062a\u0648\u0649 \u063a\u064a\u0631 \u0645\u062a\u0627\u062d|\u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062d\u0629 \u063a\u064a\u0631 \u0645\u062a\u0627\u062d\u0629/i.test(
    String(text || "")
  );
}

async function bodyText(page, maxLength = 3500) {
  return page
    .evaluate((limit) => (document.body?.innerText || "").slice(0, limit), maxLength)
    .catch(() => "");
}

async function assertNoProtectionWall(page) {
  const text = await bodyText(page);
  if (!isProtectedFacebookText(text, page.url())) return;

  const err = new Error("Facebook showed a login, verification, or CAPTCHA page. Complete it manually, then run the search again.");
  err.code = "FACEBOOK_PROTECTION_WALL";
  throw err;
}

async function navigateWithRetry(page, url, { timeoutMs = PAGE_NAV_TIMEOUT_MS, retries = MAX_RETRIES } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      await sleep(900);
      return page.url();
    } catch (err) {
      lastError = err;
      if (attempt < retries) await sleep(900 * attempt);
    }
  }
  throw lastError;
}

async function waitIfPaused(isPaused, shouldStop) {
  while (typeof isPaused === "function" && isPaused()) {
    if (typeof shouldStop === "function" && shouldStop()) return false;
    await sleep(500);
  }
  return !(typeof shouldStop === "function" && shouldStop());
}

async function interruptibleDelay(ms, isPaused, shouldStop) {
  const deadline = Date.now() + Math.max(0, Number(ms) || 0);
  while (Date.now() < deadline) {
    if (!(await waitIfPaused(isPaused, shouldStop))) return false;
    await sleep(Math.min(250, Math.max(0, deadline - Date.now())));
  }
  return !(typeof shouldStop === "function" && shouldStop());
}

async function extractSearchAnchors(page) {
  return page
    .evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 4 && rect.height > 4 && style.display !== "none" && style.visibility !== "hidden";
      };
      const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
      const usefulContainerText = (anchor) => {
        const anchorText = clean(anchor.innerText || anchor.textContent || anchor.getAttribute("aria-label") || "");
        const candidates = [];
        let current = anchor;

        for (let depth = 0; current && depth < 7; depth += 1, current = current.parentElement) {
          const text = clean(current.innerText || current.textContent || "");
          if (!text || text === anchorText) continue;
          const role = current.getAttribute?.("role") || "";
          const pagelet = current.getAttribute?.("data-pagelet") || "";
          const preferredRole = /^(article|listitem|row|gridcell)$/i.test(role);
          const bounded = text.length >= 2 && text.length <= 900;
          if (!bounded && !preferredRole && !pagelet) continue;
          candidates.push({
            text,
            score: (preferredRole ? 1000 : 0) + (pagelet ? 500 : 0) + Math.min(text.length, 300) - depth * 35,
          });
        }

        candidates.sort((left, right) => right.score - left.score);
        return candidates[0]?.text || anchorText;
      };

      return Array.from(document.querySelectorAll("a[href]"))
        .filter(visible)
        .map((anchor) => {
          return {
            href: anchor.href || anchor.getAttribute("href") || "",
            text: clean(anchor.innerText || anchor.textContent || ""),
            label: anchor.getAttribute("aria-label") || anchor.getAttribute("title") || "",
            containerText: usefulContainerText(anchor).slice(0, 900),
          };
        });
    })
    .catch(() => []);
}

function usefulCandidateName(value) {
  const text = cleanPageName(value);
  if (!text || text.length < 2 || text.length > 140) return "";
  if (/^(facebook|home|search|pages|page|menu|more|see more|photos|videos|posts|about|reviews|message|like|follow)$/i.test(text)) return "";
  if (/\b(likes?|followers?|reviews?)\b/i.test(text) && /\d/.test(text)) return "";
  if (/^https?:\/\//i.test(text)) return "";
  return text;
}

function nameFromSearchAnchor(anchor = {}) {
  const candidates = [
    anchor.label,
    anchor.text,
    ...(anchor.containerText || "")
      .split(/\r?\n/)
      .map(cleanText)
      .filter(Boolean)
      .slice(0, 4),
  ];

  for (const candidate of candidates) {
    const name = usefulCandidateName(candidate);
    if (name) return name;
  }
  return "";
}

function collectPageUrlCandidates(anchors, context = {}) {
  const rows = [];
  const seen = new Set();
  for (const anchor of anchors || []) {
    const pageUrl = normalizeFacebookPageUrl(anchor.href);
    if (!pageUrl) continue;

    const key = pageUrlKey(pageUrl);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push({
      pageUrl,
      pageName: nameFromSearchAnchor(anchor),
      sourceSearchUrl: context.sourceSearchUrl || "",
      searchKeyword: context.keyword || "",
      searchCountry: context.country || "",
      searchCity: context.city || "",
    });
  }
  return rows;
}

async function clickVisibleMoreButton(page) {
  return page
    .evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"], button'));
      const match = buttons.find((button) => {
        const text = (button.innerText || button.textContent || button.getAttribute("aria-label") || "").trim();
        if (!/^(see more|show more|more results|see more results|show more results|\u0639\u0631\u0636 \u0627\u0644\u0645\u0632\u064a\u062f|\u0631\u0624\u064a\u0629 \u0627\u0644\u0645\u0632\u064a\u062f|\u0645\u0634\u0627\u0647\u062f\u0629 \u0627\u0644\u0645\u0632\u064a\u062f)$/i.test(text)) return false;
        const rect = button.getBoundingClientRect();
        const style = window.getComputedStyle(button);
        return rect.width > 5 && rect.height > 5 && style.display !== "none" && style.visibility !== "hidden";
      });
      if (!match) return false;
      match.click();
      return true;
    })
    .catch(() => false);
}

async function scrollSearchResultsPage(page) {
  return page
    .evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 8 && rect.height > 8 && style.display !== "none" && style.visibility !== "hidden";
      };
      const metricFor = (target, label) => ({
        label,
        top: Math.round(target.scrollTop || 0),
        height: Math.round(target.scrollHeight || 0),
        clientHeight: Math.round(target.clientHeight || window.innerHeight || 0),
      });
      const scrollAmount = Math.max(Math.round((window.innerHeight || 700) * 2.4), 1200);
      const doc = document.scrollingElement || document.documentElement || document.body;
      const containers = Array.from(document.querySelectorAll('[role="feed"], [role="main"], [data-pagelet], div, section'))
        .filter((element) => {
          if (!element || element === document.body || element === document.documentElement) return false;
          const style = window.getComputedStyle(element);
          const canScroll = element.scrollHeight > element.clientHeight + 120;
          const overflowScroll = /(auto|scroll)/i.test(`${style.overflowY} ${style.overflow}`);
          return canScroll && (overflowScroll || visible(element));
        })
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const role = element.getAttribute("role") || "";
          const pagelet = element.getAttribute("data-pagelet") || "";
          const score = element.scrollHeight + rect.height + (/^(feed|main)$/i.test(role) ? 20000 : 0) + (pagelet ? 5000 : 0);
          return { element, score };
        })
        .sort((left, right) => right.score - left.score)
        .slice(0, 5)
        .map((item) => item.element);

      const targets = [];
      for (const target of [doc, ...containers]) {
        if (!target || targets.includes(target)) continue;
        targets.push(target);
      }

      let moved = false;
      const targetMetrics = [];
      for (const target of targets) {
        const beforeTop = target.scrollTop || 0;
        const beforeHeight = target.scrollHeight || 0;
        target.scrollTop = Math.min(beforeHeight, beforeTop + scrollAmount);
        if (target === doc) window.scrollTo(0, beforeTop + scrollAmount);
        const afterTop = target.scrollTop || 0;
        const afterHeight = target.scrollHeight || 0;
        if (afterTop > beforeTop + 4 || afterHeight > beforeHeight + 4) moved = true;
        targetMetrics.push(metricFor(target, target === doc ? "document" : "container"));
      }

      const primary = targetMetrics.find((item) => item.label === "document") || targetMetrics[0] || { top: 0, height: 0, clientHeight: 0 };
      const canScrollMore = targetMetrics.some((item) => item.height > item.clientHeight + 32 && item.top + item.clientHeight < item.height - 32);

      return {
        top: primary.top,
        height: primary.height,
        viewport: primary.clientHeight,
        moved,
        atBottom: !canScrollMore,
        targets: targetMetrics,
      };
    })
    .catch(() => ({ top: 0, height: 0, viewport: 0, moved: false, atBottom: false, targets: [] }));
}

async function collectSearchPageUrls(page, context, { maxResults, maxScrolls, delayMs, onProgress, shouldStop, isPaused } = {}) {
  const byUrl = new Map();
  let stalePasses = 0;
  const staleLimit = staleScrollLimit(maxScrolls);

  const ingestVisibleCandidates = async () => {
    const beforeCount = byUrl.size;
    const anchors = await extractSearchAnchors(page);
    const candidates = collectPageUrlCandidates(anchors, { ...context, sourceSearchUrl: page.url() });
    for (const candidate of candidates) {
      const key = pageUrlKey(candidate.pageUrl);
      if (!key || byUrl.has(key)) continue;
      byUrl.set(key, candidate);
      if (byUrl.size >= maxResults) break;
    }

    return byUrl.size - beforeCount;
  };

  for (let scroll = 0; scroll < maxScrolls; scroll += 1) {
    if (!(await waitIfPaused(isPaused, shouldStop))) break;

    const added = await ingestVisibleCandidates();
    const clickedMore = byUrl.size < maxResults ? await clickVisibleMoreButton(page) : false;
    const scrollMetrics = byUrl.size < maxResults ? await scrollSearchResultsPage(page) : {};

    if (added > 0 || clickedMore || scrollMetrics.moved) stalePasses = 0;
    else stalePasses += 1;

    emit(onProgress, "collecting_page_urls", {
      message: `Collected ${byUrl.size} page URLs`,
      candidates: byUrl.size,
      pageUrls: Array.from(byUrl.values()).map((item) => item.pageUrl),
      added,
      scrolls: scroll + 1,
      maxScrolls,
      stalePasses,
      staleLimit,
      atBottom: Boolean(scrollMetrics.atBottom),
    });

    if (byUrl.size >= maxResults) break;
    if (stalePasses >= staleLimit) break;

    if (!(await interruptibleDelay(delayMs, isPaused, shouldStop))) break;
  }

  if (byUrl.size < maxResults) {
    await ingestVisibleCandidates();
  }

  return Array.from(byUrl.values()).slice(0, maxResults);
}

function detailUrlsFor(pageUrl) {
  const normalized = normalizeFacebookPageUrl(pageUrl);
  if (!normalized) return [];

  try {
    const url = new URL(normalized);
    if (url.pathname === "/profile.php") {
      const about = new URL(normalized);
      about.searchParams.set("sk", "about");
      return uniqueStrings([normalized, about.toString()]);
    }

    return uniqueStrings([
      normalized,
      `${normalized}/about_contact_and_basic_info`,
      `${normalized}/about`,
    ]);
  } catch (_) {
    return [normalized];
  }
}

async function snapshotPage(page) {
  return page
    .evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 1 && rect.height > 1 && style.display !== "none" && style.visibility !== "hidden";
      };
      const meta = (selector) => document.querySelector(selector)?.getAttribute("content") || "";
      const text = document.body?.innerText || "";

      return {
        url: location.href,
        title: document.title || "",
        h1: Array.from(document.querySelectorAll("h1")).map((item) => item.innerText || item.textContent || "").find(Boolean) || "",
        metaTitle: meta('meta[property="og:title"], meta[name="twitter:title"]'),
        metaDescription: meta('meta[property="og:description"], meta[name="description"]'),
        metaImage: meta('meta[property="og:image"], meta[name="twitter:image"]'),
        visibleText: text.slice(0, 50000),
        lines: text
          .split(/\r?\n/)
          .map((line) => line.replace(/\s+/g, " ").trim())
          .filter(Boolean)
          .slice(0, 1200),
        anchors: Array.from(document.querySelectorAll("a[href]"))
          .filter(visible)
          .map((anchor) => ({
            href: anchor.href || anchor.getAttribute("href") || "",
            text: (anchor.innerText || anchor.textContent || "").trim(),
            label: anchor.getAttribute("aria-label") || anchor.getAttribute("title") || "",
            role: anchor.getAttribute("role") || "",
          }))
          .slice(0, 500),
        images: Array.from(document.querySelectorAll("img[src]"))
          .filter(visible)
          .map((image) => {
            const rect = image.getBoundingClientRect();
            return {
              src: image.currentSrc || image.src || "",
              alt: image.getAttribute("alt") || "",
              width: Math.round(rect.width || image.naturalWidth || 0),
              height: Math.round(rect.height || image.naturalHeight || 0),
            };
          })
          .slice(0, 250),
      };
    })
    .catch(() => ({
      url: page.url(),
      title: "",
      h1: "",
      metaTitle: "",
      metaDescription: "",
      metaImage: "",
      visibleText: "",
      lines: [],
      anchors: [],
      images: [],
    }));
}

async function prepareDetailPageForSnapshot(page, shouldStop, isPaused) {
  for (let pass = 0; pass < 3; pass += 1) {
    if (!(await waitIfPaused(isPaused, shouldStop))) return false;

    await page
      .evaluate(() => {
        const shouldClick = (text) =>
          /^(see more|show more|view more|\u0639\u0631\u0636 \u0627\u0644\u0645\u0632\u064a\u062f|\u0631\u0624\u064a\u0629 \u0627\u0644\u0645\u0632\u064a\u062f|\u0645\u0634\u0627\u0647\u062f\u0629 \u0627\u0644\u0645\u0632\u064a\u062f)$/i.test(
            String(text || "").trim()
          );
        const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"], button'));
        buttons
          .filter((button) => shouldClick(button.innerText || button.textContent || button.getAttribute("aria-label") || ""))
          .slice(0, 5)
          .forEach((button) => button.click());
        window.scrollBy(0, Math.max(650, Math.round((window.innerHeight || 700) * 0.85)));
      })
      .catch(() => {});

    if (!(await interruptibleDelay(450, isPaused, shouldStop))) return false;
  }

  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  return true;
}

function normalizeLines(linesOrText) {
  const source = Array.isArray(linesOrText) ? linesOrText : String(linesOrText || "").split(/\r?\n/);
  return uniqueStrings(source.map((line) => cleanText(line)).filter(Boolean)).slice(0, 1200);
}

function cleanPageName(value) {
  return cleanText(value)
    .replace(/\s+\|\s*Facebook.*$/i, "")
    .replace(/\s+-\s*Facebook.*$/i, "")
    .replace(/^Facebook\s*[-|]\s*/i, "")
    .replace(/^Profile picture of\s+/i, "")
    .trim();
}

function isUsefulPageName(value) {
  const text = cleanPageName(value);
  if (!text || text.length < 2 || text.length > 140) return false;
  if (/^(facebook|log in|sign up|search|pages|home|notifications|watch|groups|marketplace)$/i.test(text)) return false;
  if (/\b(likes?|followers?|reviews?|photos?|videos?|posts?)\b/i.test(text) && /\d/.test(text)) return false;
  return true;
}

function bestPageName(snapshot, candidate = {}) {
  const candidates = [
    snapshot.h1,
    snapshot.metaTitle,
    snapshot.title,
    candidate.pageName,
    ...normalizeLines(snapshot.lines).slice(0, 8),
  ];
  for (const value of candidates) {
    const name = cleanPageName(value);
    if (isUsefulPageName(name)) return name;
  }
  return "";
}

function labelKeyFor(line) {
  const normalized = cleanText(line).replace(/:$/, "").trim();
  if (!normalized || normalized.length > 64) return null;
  return DETAIL_LABELS.find((entry) => entry.patterns.some((pattern) => pattern.test(normalized))) || null;
}

function pushDetail(rows, seen, key, label, value) {
  const text = cleanText(value);
  if (!key || !text || text.length > 500) return;
  const rowKey = `${key}:${text}`.toLowerCase();
  if (seen.has(rowKey)) return;
  seen.add(rowKey);
  rows.push({ key, label, value: text });
}

function detailRowsFromLines(lines) {
  const rows = [];
  const seen = new Set();
  const normalized = normalizeLines(lines);

  for (let index = 0; index < normalized.length; index += 1) {
    const line = normalized[index];
    const labelValueMatch = line.match(/^([^:：|]{2,64}?)(?:\s*[:：]\s*|\s+[-\u2013\u2014]\s+)(.+)$/);
    if (labelValueMatch) {
      const labelInfo = labelKeyFor(labelValueMatch[1]);
      if (labelInfo) pushDetail(rows, seen, labelInfo.key, labelInfo.label, labelValueMatch[2]);
    }

    const labelInfo = labelKeyFor(line);
    if (!labelInfo) continue;

    for (let offset = 1; offset <= 5; offset += 1) {
      const candidate = normalized[index + offset];
      if (!candidate || labelKeyFor(candidate)) continue;
      if (/^(see all|see less|edit|public|page transparency|create new account|log in|sign up|not now|\u0639\u0631\u0636 \u0627\u0644\u0643\u0644|\u062a\u0639\u062f\u064a\u0644)$/i.test(candidate)) continue;
      pushDetail(rows, seen, labelInfo.key, labelInfo.label, candidate);
      break;
    }
  }

  return rows;
}

function detailRowsFromAnchors(anchors = []) {
  const rows = [];
  const seen = new Set();

  for (const anchor of anchors) {
    const href = cleanText(anchor.href);
    const label = cleanText(anchor.text || anchor.label);
    if (/^mailto:/i.test(href)) pushDetail(rows, seen, "email", "Email", normalizeEmail(href));
    if (/^tel:/i.test(href)) pushDetail(rows, seen, "phone", "Phone", normalizePhoneDisplay(href));

    const external = normalizeExternalUrl(href);
    if (!external) continue;

    let host = "";
    try {
      host = new URL(external).hostname.replace(/^www\./i, "").toLowerCase();
    } catch (_) {}

    if (isPrimaryWebsiteUrl(external)) pushDetail(rows, seen, "website", "Website", external);
    else if (WHATSAPP_HOST_RE.test(host) || /whats\s*app/i.test(label)) pushDetail(rows, seen, "whatsapp", "WhatsApp", external);
    else if (MESSENGER_HOST_RE.test(host) || /messenger|message/i.test(label)) pushDetail(rows, seen, "messenger", "Messenger", external);
    else if (MAP_HOST_RE.test(host) || /map|direction/i.test(label)) pushDetail(rows, seen, "map_location", "Map location", external);
    else if (SOCIAL_HOST_RE.test(host)) pushDetail(rows, seen, "social_links", "Social links", external);
  }

  return rows;
}

function textUrlsFromSnapshot(snapshot = {}) {
  const values = [snapshot.visibleText, ...(snapshot.lines || [])];
  return uniqueStrings(
    values
      .flatMap((value) => String(value || "").match(TEXT_URL_RE) || [])
      .map((value) => normalizeContactLink(value))
      .filter(Boolean)
      .filter(isUsefulContactLink)
  );
}

function isUsefulContactLink(value) {
  const text = cleanText(value);
  if (!text) return false;
  if (/^(mailto|tel):/i.test(text)) return true;

  try {
    const host = new URL(text).hostname.replace(/^www\./i, "").toLowerCase();
    if (!host || RESOURCE_HOST_RE.test(host)) return false;
    if (/(^|\.)facebook\.com$/i.test(host)) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function detailsMap(rows) {
  const details = {};
  for (const row of rows || []) {
    if (!row.key || !row.value) continue;
    details[row.key] = uniqueStrings([...(details[row.key] || []), row.value]);
  }
  return details;
}

function firstDetail(rows, key) {
  const row = (rows || []).find((item) => item.key === key && item.value);
  return row?.value || "";
}

function allDetailValues(rows, key) {
  return uniqueStrings((rows || []).filter((row) => row.key === key).map((row) => row.value));
}

function extractEmailsFromSnapshot(snapshot, detailRows) {
  const values = [
    ...allDetailValues(detailRows, "email"),
    ...(snapshot.anchors || []).flatMap((anchor) => [anchor.href, anchor.text, anchor.label]),
    snapshot.visibleText || "",
  ];

  return uniqueStrings(
    values
      .flatMap((value) => String(value || "").match(EMAIL_RE) || [])
      .map(normalizeEmail)
      .filter(Boolean)
  );
}

function extractPhonesFromSnapshot(snapshot, detailRows) {
  const values = [
    ...allDetailValues(detailRows, "phone"),
    ...(snapshot.anchors || []).filter((anchor) => /^tel:/i.test(anchor.href || "")).flatMap((anchor) => [anchor.href, anchor.text, anchor.label]),
    ...(snapshot.lines || []).filter((line) => /phone|mobile|tel|call|contact|whats\s*app/i.test(line) || /(?:\+?\d[\d\s().-]{6,}\d)/.test(line)),
  ];

  return uniqueStrings(
    values
      .flatMap((value) => String(value || "").match(PHONE_RE) || [value])
      .map(normalizePhoneDisplay)
      .filter(Boolean)
  );
}

function metricFromRowsOrLines(detailRows, lines, key, label, wordPattern) {
  const detail = firstDetail(detailRows, key);
  const detailMetric = metricDisplayFromText(detail, label, wordPattern, false);
  if (detailMetric) return detailMetric;

  for (const line of lines || []) {
    const metric = metricDisplayFromText(line, label, wordPattern, true);
    if (metric) return metric;
  }

  return "";
}

function metricDisplayFromText(value, label, wordPattern, requireLabel) {
  const text = normalizeMetricDisplayText(value);
  if (!text || !hasMetricDigit(text)) return "";
  if (requireLabel && !wordPattern.test(text)) return "";

  const metricValue = closestMetricValue(text, wordPattern) || firstMetricValue(text);
  if (!metricValue) return "";

  const parsed = parseMetricCount(metricValue);
  if (parsed !== null) return `${parsed.toLocaleString("en-US")} ${label}`;
  return `${cleanText(metricValue)} ${label}`;
}

function normalizeMetricDisplayText(value) {
  return cleanText(
    normalizeDigits(value)
      .replace(/\u066b/g, ".")
      .replace(/[\u066c\u060c]/g, ",")
  );
}

function hasMetricDigit(value) {
  return /[\d\u0660-\u0669\u06f0-\u06f9]/.test(String(value || ""));
}

function closestMetricValue(text, wordPattern) {
  if (!wordPattern.test(text)) return "";

  const values = Array.from(String(text || "").matchAll(METRIC_VALUE_RE));
  if (!values.length) return "";

  const words = Array.from(String(text || "").matchAll(globalRegex(wordPattern)));
  if (!words.length) return values[0][0] || "";

  let best = values[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const value of values) {
    const valueStart = value.index || 0;
    const valueEnd = valueStart + String(value[0] || "").length;
    for (const word of words) {
      const wordStart = word.index || 0;
      const wordEnd = wordStart + String(word[0] || "").length;
      const distance = Math.min(Math.abs(wordStart - valueEnd), Math.abs(valueStart - wordEnd));
      if (distance < bestDistance) {
        best = value;
        bestDistance = distance;
      }
    }
  }

  return best?.[0] || "";
}

function firstMetricValue(text) {
  return String(text || "").match(METRIC_VALUE_RE)?.[0] || "";
}

function globalRegex(pattern) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return new RegExp(pattern.source, flags);
}

function extractCategory(lines, detailRows, pageName) {
  const detail = firstDetail(detailRows, "category");
  if (detail) return detail;

  for (const line of (lines || []).slice(0, 28)) {
    const text = cleanText(line);
    if (!text || text === pageName || text.length > 90) continue;
    if (/^(home|about|posts|reviews|photos|videos|more|message|send message|follow|like|search|facebook|see more|public)$/i.test(text)) continue;
    if (/\d|@|https?:\/\//.test(text)) continue;
    if (/\b(followers?|likes?|reviews?|people follow|people like)\b/i.test(text) || /[\u0625\u0627]?\u0639\u062c\u0627\u0628|\u0645\u062a\u0627\u0628\u0639|\u0645\u0631\u0627\u062c\u0639/i.test(text)) continue;
    if (/page\s*[\u00b7.]/i.test(text)) return cleanText(text.replace(/^page\s*[\u00b7.]\s*/i, ""));
    if (/^[^\d@:/\\]{3,70}$/.test(text) && /[A-Za-z\u0600-\u06FF]/.test(text)) return text;
  }

  return "";
}

function usefulDescription(value, pageName) {
  const text = cleanText(value);
  if (!text || text.length < 12 || text.length > 700) return "";
  if (text === pageName) return "";
  if (/facebook gives people the power|join facebook to connect|log into facebook/i.test(text)) return "";
  return text;
}

function extractDescription(snapshot, detailRows, pageName) {
  const detail = usefulDescription(firstDetail(detailRows, "about"), pageName);
  if (detail) return detail;
  const meta = usefulDescription(snapshot.metaDescription, pageName);
  if (meta) return meta;
  return "";
}

function extractAddress(lines, detailRows, context = {}) {
  const detail = firstDetail(detailRows, "address");
  if (detail) return detail;

  const city = cleanText(context.city).toLowerCase();
  const country = cleanText(context.country).toLowerCase();
  const addressHint = /\b(street|st\.|road|rd\.|avenue|ave\.|building|suite|floor|mall|plaza|square|district|governorate|city|location)\b|\u0634\u0627\u0631\u0639|\u0637\u0631\u064a\u0642|\u0645\u064a\u062f\u0627\u0646|\u0645\u0648\u0644|\u0645\u062d\u0627\u0641\u0638\u0629|\u0645\u062f\u064a\u0646\u0629|\u062d\u064a|\u0627\u0644\u062f\u0648\u0631/i;

  for (const line of lines || []) {
    const text = cleanText(line);
    if (!text || text.length < 8 || text.length > 220) continue;
    const lower = text.toLowerCase();
    const locationMatch = (city && lower.includes(city)) || (country && lower.includes(country));
    if (locationMatch && !/@|https?:\/\/|\b(followers?|likes?|reviews?)\b/i.test(text)) return text;
    if (addressHint.test(text) && /[,0-9]/.test(text)) return text;
  }

  return "";
}

function extractRating(lines, detailRows) {
  const detail = firstDetail(detailRows, "rating");
  if (detail) return normalizeRatingText(detail);

  for (const line of lines || []) {
    const text = cleanText(line);
    if (!text || text.length > 120) continue;
    if (!/(rating|rated|stars?|out of 5|\/5|\u2605|\u2b50|\u0646\u062c\u0648\u0645|\u062a\u0642\u064a\u064a\u0645)/i.test(text)) continue;
    const match = text.match(/\b([0-5](?:[\.,]\d{1,2})?)\b/);
    if (match) return normalizeRatingText(match[1]);
  }

  return "";
}

function normalizeRatingText(value) {
  const text = cleanText(value).replace(",", ".");
  const match = text.match(/\b([0-5](?:\.\d{1,2})?)\b/);
  return match ? match[1] : text;
}

function extractContactLinks(snapshot, detailRows) {
  const raw = [
    ...allDetailValues(detailRows, "website"),
    ...allDetailValues(detailRows, "whatsapp"),
    ...allDetailValues(detailRows, "messenger"),
    ...allDetailValues(detailRows, "map_location"),
    ...allDetailValues(detailRows, "social_links"),
    ...textUrlsFromSnapshot(snapshot),
    ...(snapshot.anchors || []).map((anchor) => anchor.href),
  ];

  return uniqueStrings(
    raw
      .map(normalizeContactLink)
      .filter(Boolean)
      .filter(isUsefulContactLink)
  );
}

function bestWebsiteUrl(contactLinks, detailRows) {
  const candidates = uniqueStrings([...allDetailValues(detailRows, "website"), ...(contactLinks || [])]);
  for (const value of candidates) {
    const url = normalizeExternalUrl(value);
    if (url && isPrimaryWebsiteUrl(url)) return url;
  }
  return "";
}

function bestTypedLink(contactLinks, pattern) {
  for (const value of contactLinks || []) {
    try {
      const host = new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
      if (pattern.test(host)) return value;
    } catch (_) {}
  }
  return "";
}

function imageScore(image, pageName) {
  const src = cleanText(image.src);
  if (!/^https?:\/\//i.test(src)) return -1;
  const alt = cleanText(image.alt).toLowerCase();
  const area = Math.max(1, Number(image.width) || 0) * Math.max(1, Number(image.height) || 0);
  let score = Math.min(area, 90000);
  if (pageName && alt.includes(pageName.toLowerCase())) score += 20000;
  if (/profile|picture|photo/i.test(alt)) score += 10000;
  if (/cover/i.test(alt)) score += 3000;
  if (RESOURCE_HOST_RE.test(websiteDomain(src))) score += 2000;
  if ((Number(image.width) || 0) < 40 || (Number(image.height) || 0) < 40) score -= 50000;
  return score;
}

function bestImages(snapshots, pageName) {
  const ranked = [];
  for (const snapshot of snapshots || []) {
    if (snapshot.metaImage) ranked.push({ src: cleanText(snapshot.metaImage), score: 95000 });
    for (const image of snapshot.images || []) {
      const src = cleanText(image.src);
      const score = imageScore(image, pageName);
      if (score <= 0) continue;
      ranked.push({ src, score });
    }
  }
  ranked.sort((left, right) => right.score - left.score);
  return uniqueStrings(ranked.map((item) => item.src));
}

function parseSnapshot(snapshot, candidate = {}, context = {}) {
  const lines = normalizeLines(snapshot.lines || snapshot.visibleText);
  const detailRows = uniqueStrings([
    ...detailRowsFromLines(lines),
    ...detailRowsFromAnchors(snapshot.anchors || []),
  ].map((row) => JSON.stringify(row))).map((row) => JSON.parse(row));
  const pageName = bestPageName({ ...snapshot, lines }, candidate);
  const emails = extractEmailsFromSnapshot({ ...snapshot, lines }, detailRows);
  const phones = extractPhonesFromSnapshot({ ...snapshot, lines }, detailRows);
  const contactLinks = extractContactLinks(snapshot, detailRows);
  const website = bestWebsiteUrl(contactLinks, detailRows);
  const followersCount = metricFromRowsOrLines(detailRows, lines, "followers", "followers", FOLLOWER_WORD_RE);
  const likesCount = metricFromRowsOrLines(detailRows, lines, "likes", "likes", LIKE_WORD_RE);
  const pageUrl = normalizeFacebookPageUrl(snapshot.url) || normalizeFacebookPageUrl(candidate.pageUrl);

  return normalizePage({
    pageName,
    pageUrl,
    email: emails[0] || "",
    emailAddresses: emails,
    phoneNumber: phones[0] || "",
    contactNumbers: phones,
    website,
    contactLinks,
    whatsapp: firstDetail(detailRows, "whatsapp") || bestTypedLink(contactLinks, WHATSAPP_HOST_RE),
    messengerLink: firstDetail(detailRows, "messenger") || bestTypedLink(contactLinks, MESSENGER_HOST_RE),
    mapLocationLink: firstDetail(detailRows, "map_location") || bestTypedLink(contactLinks, MAP_HOST_RE),
    category: extractCategory(lines, detailRows, pageName),
    description: extractDescription(snapshot, detailRows, pageName),
    fullAddress: extractAddress(lines, detailRows, context),
    city: context.city || "",
    country: context.country || "",
    likesCount,
    followersCount,
    reviewsCount: metricFromRowsOrLines(detailRows, lines, "reviews", "reviews", REVIEW_WORD_RE),
    rating: extractRating(lines, detailRows),
    openingHours: firstDetail(detailRows, "hours"),
    priceRange: firstDetail(detailRows, "price_range"),
    servicesText: firstDetail(detailRows, "services"),
    productsText: firstDetail(detailRows, "products"),
    detailRows,
    details: detailsMap(detailRows),
    sourceUrl: snapshot.url || pageUrl,
    sourceSearchUrl: candidate.sourceSearchUrl || context.sourceSearchUrl || "",
    searchKeyword: context.keyword || "",
    searchCountry: context.country || "",
    searchCity: context.city || "",
    scrapedAt: nowIso(),
  });
}

function parseSnapshots(snapshots, candidate = {}, context = {}) {
  let merged = normalizePage({
    pageName: candidate.pageName || "",
    pageUrl: candidate.pageUrl || "",
    country: context.country || "",
    city: context.city || "",
    sourceSearchUrl: candidate.sourceSearchUrl || context.sourceSearchUrl || "",
    searchKeyword: context.keyword || "",
    searchCountry: context.country || "",
    searchCity: context.city || "",
    scrapedAt: nowIso(),
  });

  for (const snapshot of snapshots || []) {
    const parsed = parseSnapshot(snapshot, candidate, context);
    if (parsed) merged = merged ? mergePages(merged, parsed) : parsed;
  }

  const images = bestImages(snapshots, merged?.pageName || candidate.pageName || "");
  return normalizePage({
    ...merged,
    profileImageUrl: merged?.profileImageUrl || images[0] || "",
    mainImageUrl: merged?.mainImageUrl || images[0] || "",
    imageUrls: uniqueStrings([...(merged?.imageUrls || []), ...images]),
    detailStatus: "scraped",
  });
}

async function scrapeSinglePage(page, candidate, context, log, { shouldStop, isPaused } = {}) {
  const snapshots = [];
  const warnings = [];

  for (const detailUrl of detailUrlsFor(candidate.pageUrl)) {
    if (!(await waitIfPaused(isPaused, shouldStop))) break;

    try {
      await navigateWithRetry(page, detailUrl, { timeoutMs: PAGE_NAV_TIMEOUT_MS });
      const text = await bodyText(page);
      if (isProtectedFacebookText(text, page.url())) await assertNoProtectionWall(page);
      if (isUnavailableText(text)) {
        warnings.push("Page unavailable");
        break;
      }
      if (!(await prepareDetailPageForSnapshot(page, shouldStop, isPaused))) break;
      snapshots.push(await snapshotPage(page));
    } catch (err) {
      if (err?.code === "FACEBOOK_PROTECTION_WALL") throw err;
      warnings.push(errorMessage(err));
      log?.warn?.("Facebook Page detail read failed:", { url: detailUrl, error: errorMessage(err) });
    }
  }

  if (!snapshots.length) {
    return normalizePage({
      pageName: candidate.pageName || "",
      pageUrl: candidate.pageUrl,
      city: context.city || "",
      country: context.country || "",
      sourceSearchUrl: candidate.sourceSearchUrl || context.sourceSearchUrl || "",
      searchKeyword: context.keyword || "",
      searchCountry: context.country || "",
      searchCity: context.city || "",
      detailStatus: warnings.length ? "error" : "unavailable",
      detailError: warnings.join(" | "),
      scrapedAt: nowIso(),
    });
  }

  return normalizePage({
    ...parseSnapshots(snapshots, candidate, context),
    detailError: warnings.join(" | "),
  });
}

function autoSavePathFor(session) {
  try {
    const baseDir = session?.sessionDir ? path.dirname(session.sessionDir) : "";
    if (!baseDir) return "";
    const dir = path.join(baseDir, "page-search");
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, "latest-results.json");
  } catch (_) {
    return "";
  }
}

function saveResultsImmediately(filePath, pages) {
  if (!filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(dedupePages(pages || []), null, 2), "utf8");
  return true;
}

async function collectFacebookPages({
  session,
  keyword = "",
  country = "",
  city = "",
  maxResults = DEFAULT_MAX_RESULTS,
  maxScrolls = DEFAULT_MAX_SCROLLS,
  searchDelayMs = DEFAULT_SEARCH_DELAY_MS,
  existingPages = [],
  onProgress,
  shouldStop,
  isPaused,
  log,
} = {}) {
  const context = {
    keyword: cleanText(keyword),
    country: cleanText(country),
    city: cleanText(city),
  };
  const query = buildSearchQuery(context);
  if (!query) throw new Error("Enter a keyword, country, or city to search Facebook Pages.");

  const limit = readLimit(maxResults, DEFAULT_MAX_RESULTS, 1, 1000);
  const scrollLimit = readLimit(maxScrolls, DEFAULT_MAX_SCROLLS, 1, 1000);
  const delayMs = readLimit(searchDelayMs, DEFAULT_SEARCH_DELAY_MS, 250, 8000);
  const searchUrl = buildSearchUrl(context);
  const autoSavePath = autoSavePathFor(session);
  const startedAt = Date.now();
  let page = null;
  let pages = dedupePages(existingPages || []);
  let errors = 0;
  let stopped = false;
  let candidateCount = 0;

  try {
    await session.ensureLoggedIn();
    page = await session.newPage();
    page.setDefaultNavigationTimeout(PAGE_NAV_TIMEOUT_MS);
    page.setDefaultTimeout(12000);

    emit(onProgress, "searching_pages", {
      message: "Searching pages",
      searchUrl,
      pages,
      collected: pages.length,
      errors,
    });

    await navigateWithRetry(page, searchUrl, { timeoutMs: SEARCH_NAV_TIMEOUT_MS });
    await assertNoProtectionWall(page);

    const candidates = await collectSearchPageUrls(page, context, {
      maxResults: limit,
      maxScrolls: scrollLimit,
      delayMs,
      onProgress,
      shouldStop,
      isPaused,
    });
    candidateCount = candidates.length;

    emit(onProgress, "collected_page_urls", {
      message: `Collected ${candidates.length} page URLs`,
      candidates: candidates.length,
      pageUrls: candidates.map((candidate) => candidate.pageUrl),
      collected: pages.length,
      errors,
    });

    if (typeof shouldStop === "function" && shouldStop()) stopped = true;

    for (let index = 0; index < candidates.length; index += 1) {
      if (stopped) break;
      if (!(await waitIfPaused(isPaused, shouldStop))) {
        stopped = true;
        break;
      }

      const candidate = candidates[index];
      emit(onProgress, "scraping_page", {
        message: `Scraping page ${index + 1}/${candidates.length}`,
        currentPage: candidate.pageUrl,
        currentIndex: index + 1,
        total: candidates.length,
        collected: pages.length,
        errors,
      });

      let scrapedPage;
      try {
        scrapedPage = await scrapeSinglePage(page, candidate, { ...context, sourceSearchUrl: searchUrl }, log, { shouldStop, isPaused });
      } catch (err) {
        if (err?.code === "FACEBOOK_PROTECTION_WALL") throw err;
        errors += 1;
        scrapedPage = normalizePage({
          pageName: candidate.pageName || "",
          pageUrl: candidate.pageUrl,
          city: context.city,
          country: context.country,
          sourceSearchUrl: searchUrl,
          searchKeyword: context.keyword,
          searchCountry: context.country,
          searchCity: context.city,
          detailStatus: "error",
          detailError: errorMessage(err),
          scrapedAt: nowIso(),
        });
      }

      if (scrapedPage) {
        pages = dedupePages([...pages, scrapedPage]);
        try {
          saveResultsImmediately(autoSavePath, pages);
        } catch (err) {
          errors += 1;
          log?.warn?.("Facebook Page autosave failed:", errorMessage(err));
        }

        emit(onProgress, "result_saved", {
          message: "Saved result",
          latestPage: scrapedPage,
          pages,
          autoSavePath,
          collected: pages.length,
          candidates: candidates.length,
          errors,
        });
      }
    }

    emit(onProgress, "done", {
      message: "Done",
      pages,
      collected: pages.length,
      candidates: candidates.length,
      errors,
      elapsedMs: Date.now() - startedAt,
    });

    return {
      success: true,
      stopped,
      pages,
      collectedPages: pages,
      pageUrls: candidates.map((candidate) => candidate.pageUrl),
      autoSavePath,
      stats: {
        collected: pages.length,
        candidates: candidates.length,
        errors,
        elapsedMs: Date.now() - startedAt,
      },
    };
  } catch (err) {
    const message = errorMessage(err);
    emit(onProgress, "error", {
      message,
      error: message,
      pages,
      collected: pages.length,
      errors: errors + 1,
      elapsedMs: Date.now() - startedAt,
    });
    log?.error?.("Facebook Page search failed:", message);
    return {
      success: false,
      error: message,
      pages,
      collectedPages: pages,
      autoSavePath,
      stats: {
        collected: pages.length,
        candidates: candidateCount,
        errors: errors + 1,
        elapsedMs: Date.now() - startedAt,
      },
    };
  } finally {
    if (page && !page.isClosed?.()) {
      await page.close().catch(() => {});
    }
  }
}

module.exports = {
  collectFacebookPages,
  __private: {
    buildSearchQuery,
    buildSearchUrl,
    collectSearchPageUrls,
    collectPageUrlCandidates,
    detailRowsFromLines,
    detailUrlsFor,
    parseSnapshot,
    parseSnapshots,
  },
};
