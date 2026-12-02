const fs = require("fs");
const path = require("path");
const {
  cleanText,
  uniqueStrings,
} = require("./facebookPages");
const {
  dedupeMarketplaceListings,
  isFacebookResourceUrl,
  mergeMarketplaceListings,
  normalizeMarketplaceListing,
  normalizeMarketplaceListingUrl,
  parseMarketplacePrice,
} = require("./facebookMarketplace");
const {
  isLikelySessionExpiredText,
  normalizeProfileUrl,
  nowIso,
  sleep,
} = require("./facebookUtils");

const DEFAULT_MAX_LISTINGS = 100;
const DEFAULT_MAX_SCROLLS = 160;
const DEFAULT_STALE_SCROLLS = 12;
const DEFAULT_SEARCH_DELAY_MS = 850;
const SEARCH_NAV_TIMEOUT_MS = 30000;
const LISTING_NAV_TIMEOUT_MS = 25000;
const MAX_RETRIES = 2;
const PRICE_HINT_RE = /(?:[$€£]|us\$|e£|\b(?:usd|egp|eur|gbp|aed|sar|cad|aud|free)\b)/i;
const GENERIC_LINE_RE =
  /^(facebook|marketplace|home|search|filters?|categories|notifications|menu|messenger|sell|create new listing|buy and sell|see more|show more|share|save|saved|message|send|seller information|details|description|location|condition|category|availability|more from this seller)$/i;

function readLimit(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function emit(onProgress, status, payload = {}) {
  if (typeof onProgress !== "function") return;
  onProgress({
    status,
    ...payload,
  });
}

function errorMessage(err) {
  return cleanText(err?.message || err || "Unknown error");
}

function normalizeLocationSlug(value) {
  const text = cleanText(value);
  if (!text) return "";

  try {
    const url = new URL(text);
    const parts = url.pathname.split("/").filter(Boolean);
    const marketplaceIndex = parts.findIndex((part) => part.toLowerCase() === "marketplace");
    const next = marketplaceIndex >= 0 ? parts[marketplaceIndex + 1] : "";
    if (next && !/^(search|item|category)$/i.test(next)) return next.toLowerCase();
  } catch (_) {}

  return text
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildMarketplaceSearchUrl({ query = "", location = "", minPrice = "", maxPrice = "" } = {}) {
  const locationSlug = normalizeLocationSlug(location);
  const base = locationSlug
    ? `https://www.facebook.com/marketplace/${encodeURIComponent(locationSlug)}/search/`
    : "https://www.facebook.com/marketplace/search/";
  const url = new URL(base);
  const searchQuery = cleanText(query);
  if (searchQuery) url.searchParams.set("query", searchQuery);
  if (Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0) url.searchParams.set("minPrice", String(Math.floor(Number(minPrice))));
  if (Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) url.searchParams.set("maxPrice", String(Math.floor(Number(maxPrice))));
  return url.toString();
}

function isProtectedFacebookText(text, currentUrl = "") {
  const haystack = `${currentUrl}\n${text}`.toLowerCase();
  return (
    isLikelySessionExpiredText(text) ||
    /\/login|\/checkpoint|checkpoint|captcha|security check|confirm your identity|unusual activity|not a robot/i.test(haystack)
  );
}

function isUnavailableText(text) {
  return /this content isn't available|this content is not available|this listing is no longer available|this item isn't available|sold|pending/i.test(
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

  const err = new Error("Facebook showed a login, verification, or CAPTCHA page. Complete it manually, then run the Marketplace scrape again.");
  err.code = "FACEBOOK_PROTECTION_WALL";
  throw err;
}

async function navigateWithRetry(page, url, { timeoutMs = LISTING_NAV_TIMEOUT_MS, retries = MAX_RETRIES } = {}) {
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

async function extractMarketplaceAnchors(page) {
  return page
    .evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 4 && rect.height > 4 && style.display !== "none" && style.visibility !== "hidden";
      };
      const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
      const usefulContainer = (anchor) => {
        const anchorText = clean(anchor.innerText || anchor.textContent || anchor.getAttribute("aria-label") || "");
        const candidates = [];
        let current = anchor;

        for (let depth = 0; current && depth < 7; depth += 1, current = current.parentElement) {
          const text = clean(current.innerText || current.textContent || "");
          if (!text || text === anchorText) continue;
          const role = current.getAttribute?.("role") || "";
          const bounded = text.length >= 2 && text.length <= 900;
          const images = Array.from(current.querySelectorAll?.("img") || [])
            .filter(visible)
            .map((image) => ({
              src: image.currentSrc || image.src || "",
              alt: clean(image.alt || ""),
              width: Math.round(image.naturalWidth || image.width || image.getBoundingClientRect().width || 0),
              height: Math.round(image.naturalHeight || image.height || image.getBoundingClientRect().height || 0),
            }))
            .slice(0, 8);
          if (!bounded && !images.length && !/^(article|listitem|row|gridcell)$/i.test(role)) continue;
          candidates.push({
            text,
            images,
            score: (/^(article|listitem|row|gridcell)$/i.test(role) ? 1000 : 0) + Math.min(text.length, 300) + images.length * 250 - depth * 35,
          });
        }

        candidates.sort((left, right) => right.score - left.score);
        return candidates[0] || { text: anchorText, images: [] };
      };

      return Array.from(document.querySelectorAll("a[href]"))
        .filter(visible)
        .filter((anchor) => /\/marketplace\/(?:[^/]+\/)?item\//i.test(anchor.href || anchor.getAttribute("href") || ""))
        .map((anchor) => {
          const container = usefulContainer(anchor);
          return {
            href: anchor.href || anchor.getAttribute("href") || "",
            text: clean(anchor.innerText || anchor.textContent || ""),
            label: clean(anchor.getAttribute("aria-label") || anchor.getAttribute("title") || ""),
            containerText: clean(container.text).slice(0, 900),
            images: container.images || [],
          };
        });
    })
    .catch(() => []);
}

function usefulTitleLine(value) {
  const text = cleanText(value);
  if (!text || text.length < 2 || text.length > 160) return "";
  if (GENERIC_LINE_RE.test(text)) return "";
  if (PRICE_HINT_RE.test(text) && parseMarketplacePrice(text).priceNumber !== null && text.length < 48) return "";
  if (/^listed\s+\d|\bago\b|^seller\b|^location\b/i.test(text)) return "";
  if (/^https?:\/\//i.test(text)) return "";
  return text;
}

function linesFromCard(anchor = {}) {
  return uniqueStrings([
    ...(anchor.label || "").split(/\r?\n/),
    ...(anchor.text || "").split(/\r?\n/),
    ...(anchor.containerText || "").split(/\r?\n/),
  ].map(cleanText).filter(Boolean));
}

function firstPriceFromLines(lines) {
  for (const line of lines || []) {
    const text = cleanText(line);
    if (!text || text.length > 80) continue;
    if (!PRICE_HINT_RE.test(text) && !/^\d[\d\s,.'`]*$/.test(text)) continue;
    const parsed = parseMarketplacePrice(text);
    if (parsed.price) return parsed;
  }
  return { price: "", priceNumber: null, currency: "" };
}

function locationFromLines(lines) {
  for (const line of lines || []) {
    const text = cleanText(line);
    if (!text || text.length > 140) continue;
    const listed = text.match(/\blisted\b.*?\bin\s+(.+)$/i);
    if (listed?.[1]) return cleanText(listed[1]);
    if (/^[A-Za-z][A-Za-z\s,.-]{2,80}$/.test(text) && /\b(city|town|governorate|county|state|egypt|cairo|giza|alexandria)\b/i.test(text)) {
      return text;
    }
  }
  return "";
}

function buildListingCandidate(anchor = {}, context = {}) {
  const listingUrl = normalizeMarketplaceListingUrl(anchor.href);
  if (!listingUrl) return null;

  const lines = linesFromCard(anchor);
  const price = firstPriceFromLines(lines);
  const title = lines.map(usefulTitleLine).find(Boolean) || "";
  const imageUrls = uniqueStrings((anchor.images || []).map((image) => image.src).filter(Boolean));

  return normalizeMarketplaceListing({
    title,
    listingUrl,
    price: price.price,
    priceNumber: price.priceNumber,
    currency: price.currency,
    location: locationFromLines(lines),
    mainImageUrl: imageUrls[0] || "",
    imageUrls,
    sourceSearchUrl: context.sourceSearchUrl || "",
    searchQuery: context.query || "",
    searchLocation: context.location || "",
    source: "facebook_marketplace_search",
    detailStatus: "queued",
  });
}

function collectMarketplaceCandidates(anchors, context = {}) {
  const rows = [];
  const seen = new Set();
  for (const anchor of anchors || []) {
    const candidate = buildListingCandidate(anchor, context);
    if (!candidate) continue;
    const key = candidate.listingId || candidate.listingUrl;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push(candidate);
  }
  return rows;
}

async function scrollMarketplaceSearchPage(page) {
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

      const canScrollMore = targetMetrics.some((item) => item.height > item.clientHeight + 32 && item.top + item.clientHeight < item.height - 32);
      return {
        moved,
        atBottom: !canScrollMore,
        targets: targetMetrics,
      };
    })
    .catch(() => ({ moved: false, atBottom: false, targets: [] }));
}

function staleScrollLimit(maxScrolls) {
  const limit = Number(maxScrolls) || DEFAULT_MAX_SCROLLS;
  return Math.min(40, Math.max(DEFAULT_STALE_SCROLLS, Math.ceil(limit * 0.08)));
}

async function collectSearchListingUrls(page, context, { maxListings, maxScrolls, delayMs, onProgress, shouldStop, isPaused } = {}) {
  const byUrl = new Map();
  let stalePasses = 0;
  const staleLimit = staleScrollLimit(maxScrolls);

  const ingestVisibleCandidates = async () => {
    const beforeCount = byUrl.size;
    const anchors = await extractMarketplaceAnchors(page);
    const candidates = collectMarketplaceCandidates(anchors, { ...context, sourceSearchUrl: page.url() });
    for (const candidate of candidates) {
      const key = candidate.listingUrl.toLowerCase();
      if (!key || byUrl.has(key)) continue;
      byUrl.set(key, candidate);
      if (byUrl.size >= maxListings) break;
    }
    return byUrl.size - beforeCount;
  };

  for (let scroll = 0; scroll < maxScrolls; scroll += 1) {
    if (!(await waitIfPaused(isPaused, shouldStop))) break;

    const added = await ingestVisibleCandidates();
    const scrollMetrics = byUrl.size < maxListings ? await scrollMarketplaceSearchPage(page) : {};

    if (added > 0 || scrollMetrics.moved) stalePasses = 0;
    else stalePasses += 1;

    emit(onProgress, "collecting_listing_urls", {
      message: `Collected ${byUrl.size} listing URLs`,
      candidates: byUrl.size,
      listingUrls: Array.from(byUrl.values()).map((item) => item.listingUrl),
      added,
      scrolls: scroll + 1,
      maxScrolls,
      stalePasses,
      staleLimit,
      atBottom: Boolean(scrollMetrics.atBottom),
    });

    if (byUrl.size >= maxListings) break;
    if (stalePasses >= staleLimit) break;

    if (!(await interruptibleDelay(delayMs, isPaused, shouldStop))) break;
  }

  if (byUrl.size < maxListings) {
    await ingestVisibleCandidates();
  }

  return Array.from(byUrl.values()).slice(0, maxListings);
}

async function clickVisibleMoreButtons(page) {
  return page
    .evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"], button'));
      let clicked = 0;
      for (const button of buttons) {
        const text = (button.innerText || button.textContent || button.getAttribute("aria-label") || "").trim();
        if (!/^(see more|show more|read more)$/i.test(text)) continue;
        const rect = button.getBoundingClientRect();
        const style = window.getComputedStyle(button);
        if (rect.width <= 5 || rect.height <= 5 || style.display === "none" || style.visibility === "hidden") continue;
        button.click();
        clicked += 1;
        if (clicked >= 4) break;
      }
      return clicked;
    })
    .catch(() => 0);
}

async function prepareListingPageForSnapshot(page, shouldStop, isPaused) {
  for (let pass = 0; pass < 3; pass += 1) {
    if (!(await waitIfPaused(isPaused, shouldStop))) return false;
    await clickVisibleMoreButtons(page);
    await page.evaluate(() => window.scrollBy(0, Math.max(500, Math.round((window.innerHeight || 700) * 0.8)))).catch(() => {});
    await sleep(350);
  }
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  return true;
}

async function snapshotListingPage(page) {
  return page
    .evaluate(() => {
      const visible = (element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 1 && rect.height > 1 && style.display !== "none" && style.visibility !== "hidden";
      };
      const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
      const meta = (selector) => document.querySelector(selector)?.getAttribute("content") || "";
      const text = document.body?.innerText || "";

      return {
        url: location.href,
        title: document.title || "",
        h1: Array.from(document.querySelectorAll("h1")).map((item) => clean(item.innerText || item.textContent || "")).find(Boolean) || "",
        metaTitle: meta('meta[property="og:title"], meta[name="twitter:title"]'),
        metaDescription: meta('meta[property="og:description"], meta[name="description"]'),
        metaImage: meta('meta[property="og:image"], meta[name="twitter:image"]'),
        visibleText: text.slice(0, 50000),
        lines: text
          .split(/\r?\n/)
          .map(clean)
          .filter(Boolean)
          .slice(0, 1200),
        anchors: Array.from(document.querySelectorAll("a[href]"))
          .filter(visible)
          .map((anchor) => ({
            href: anchor.href || anchor.getAttribute("href") || "",
            text: clean(anchor.innerText || anchor.textContent || ""),
            label: clean(anchor.getAttribute("aria-label") || anchor.getAttribute("title") || ""),
          }))
          .slice(0, 500),
        images: Array.from(document.querySelectorAll("img"))
          .filter(visible)
          .map((image) => ({
            src: image.currentSrc || image.src || "",
            alt: clean(image.alt || ""),
            width: Math.round(image.naturalWidth || image.width || image.getBoundingClientRect().width || 0),
            height: Math.round(image.naturalHeight || image.height || image.getBoundingClientRect().height || 0),
          }))
          .slice(0, 200),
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

function normalizeLines(linesOrText) {
  const lines = Array.isArray(linesOrText) ? linesOrText : String(linesOrText || "").split(/\r?\n/);
  return uniqueStrings(lines.map(cleanText).filter(Boolean));
}

function stripFacebookTitle(value) {
  return cleanText(value)
    .replace(/\s*\|\s*Facebook(?: Marketplace)?$/i, "")
    .replace(/\s*-\s*Facebook(?: Marketplace)?$/i, "")
    .replace(/^Marketplace\s*-\s*/i, "");
}

function bestListingTitle(snapshot = {}, candidate = {}) {
  const candidates = [
    candidate.title,
    snapshot.h1,
    stripFacebookTitle(snapshot.metaTitle),
    stripFacebookTitle(snapshot.title),
    ...(snapshot.lines || []).slice(0, 12),
  ];

  for (const value of candidates) {
    const title = usefulTitleLine(stripFacebookTitle(value));
    if (title) return title;
  }
  return "";
}

function firstLineAfter(lines, labelPattern) {
  for (let index = 0; index < (lines || []).length; index += 1) {
    const line = cleanText(lines[index]);
    if (!labelPattern.test(line)) continue;
    for (let offset = 1; offset <= 3; offset += 1) {
      const next = cleanText(lines[index + offset]);
      if (next && !GENERIC_LINE_RE.test(next)) return next;
    }
  }
  return "";
}

function descriptionFromLines(lines, snapshot = {}) {
  const afterDescription = firstLineAfter(lines, /^description$/i);
  if (afterDescription && afterDescription.length > 8) return afterDescription;

  const meta = cleanText(stripFacebookTitle(snapshot.metaDescription));
  if (meta && !isLikelySessionExpiredText(meta)) return meta;

  const longLine = (lines || []).find((line) => {
    const text = cleanText(line);
    return text.length >= 30 && text.length <= 900 && !PRICE_HINT_RE.test(text) && !GENERIC_LINE_RE.test(text);
  });
  return cleanText(longLine);
}

function locationFromSnapshot(lines, candidate = {}) {
  const explicit = firstLineAfter(lines, /^location$/i);
  if (explicit) return explicit;
  const fromListed = locationFromLines(lines);
  return fromListed || candidate.location || "";
}

function sellerFromSnapshot(snapshot = {}) {
  const anchors = Array.isArray(snapshot.anchors) ? snapshot.anchors : [];
  for (const anchor of anchors) {
    const sellerUrl = normalizeProfileUrl(anchor.href);
    const sellerName = cleanText(anchor.text || anchor.label);
    if (!sellerUrl || !sellerName) continue;
    if (GENERIC_LINE_RE.test(sellerName) || sellerName.length > 90) continue;
    return { sellerName, sellerUrl };
  }
  return { sellerName: "", sellerUrl: "" };
}

function imageScore(image, title) {
  const src = cleanText(image.src);
  if (!/^https?:\/\//i.test(src)) return -1;
  const area = Math.max(1, Number(image.width) || 0) * Math.max(1, Number(image.height) || 0);
  const alt = cleanText(image.alt).toLowerCase();
  let score = Math.min(area, 160000);
  if (title && alt.includes(title.toLowerCase())) score += 15000;
  if (isFacebookResourceUrl(src)) score += 2000;
  if ((Number(image.width) || 0) < 80 || (Number(image.height) || 0) < 80) score -= 60000;
  return score;
}

function bestImages(snapshot = {}, title = "") {
  const ranked = [];
  if (snapshot.metaImage) ranked.push({ src: cleanText(snapshot.metaImage), score: 180000 });
  for (const image of snapshot.images || []) {
    const score = imageScore(image, title);
    if (score <= 0) continue;
    ranked.push({ src: cleanText(image.src), score });
  }
  ranked.sort((left, right) => right.score - left.score);
  return uniqueStrings(ranked.map((item) => item.src));
}

function parseMarketplaceSnapshot(snapshot = {}, candidate = {}, context = {}) {
  const lines = normalizeLines(snapshot.lines || snapshot.visibleText);
  const title = bestListingTitle({ ...snapshot, lines }, candidate);
  const price = firstPriceFromLines([candidate.price, ...lines]);
  const seller = sellerFromSnapshot(snapshot);
  const images = uniqueStrings([...(candidate.imageUrls || []), ...bestImages(snapshot, title)]);

  return normalizeMarketplaceListing({
    ...candidate,
    title,
    listingUrl: normalizeMarketplaceListingUrl(snapshot.url) || candidate.listingUrl,
    price: price.price || candidate.price,
    priceNumber: price.priceNumber ?? candidate.priceNumber,
    currency: price.currency || candidate.currency,
    location: locationFromSnapshot(lines, candidate),
    sellerName: seller.sellerName || candidate.sellerName,
    sellerUrl: seller.sellerUrl || candidate.sellerUrl,
    condition: firstLineAfter(lines, /^condition$/i),
    category: firstLineAfter(lines, /^category$/i),
    availability: isUnavailableText(lines.join("\n")) ? "Unavailable" : candidate.availability,
    description: descriptionFromLines(lines, snapshot),
    mainImageUrl: images[0] || candidate.mainImageUrl || "",
    imageUrls: images,
    sourceSearchUrl: candidate.sourceSearchUrl || context.sourceSearchUrl || "",
    sourceUrl: snapshot.url || candidate.listingUrl,
    searchQuery: context.query || candidate.searchQuery || "",
    searchLocation: context.location || candidate.searchLocation || "",
    scrapedAt: nowIso(),
    source: "facebook_marketplace_search",
    detailStatus: "scraped",
  });
}

async function scrapeSingleMarketplaceListing(page, candidate, context, log, { shouldStop, isPaused } = {}) {
  try {
    await navigateWithRetry(page, candidate.listingUrl, { timeoutMs: LISTING_NAV_TIMEOUT_MS });
    const text = await bodyText(page);
    if (isProtectedFacebookText(text, page.url())) await assertNoProtectionWall(page);
    const unavailable = isUnavailableText(text);
    if (!(await prepareListingPageForSnapshot(page, shouldStop, isPaused))) return candidate;
    const snapshot = await snapshotListingPage(page);
    const parsed = parseMarketplaceSnapshot(snapshot, candidate, context);
    return normalizeMarketplaceListing({
      ...parsed,
      availability: unavailable ? "Unavailable" : parsed.availability,
      detailStatus: unavailable ? "unavailable" : parsed.detailStatus,
    });
  } catch (err) {
    if (err?.code === "FACEBOOK_PROTECTION_WALL") throw err;
    log?.warn?.("Facebook Marketplace listing read failed:", { url: candidate.listingUrl, error: errorMessage(err) });
    return normalizeMarketplaceListing({
      ...candidate,
      detailStatus: "error",
      detailError: errorMessage(err),
      scrapedAt: nowIso(),
    });
  }
}

function autoSavePathFor(session) {
  try {
    const baseDir = session?.sessionDir ? path.dirname(session.sessionDir) : "";
    if (!baseDir) return "";
    const dir = path.join(baseDir, "marketplace-search");
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, "latest-results.json");
  } catch (_) {
    return "";
  }
}

function saveResultsImmediately(filePath, listings) {
  if (!filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(dedupeMarketplaceListings(listings || []), null, 2), "utf8");
  return true;
}

async function collectFacebookMarketplaceListings({
  session,
  query = "",
  location = "",
  minPrice = "",
  maxPrice = "",
  maxListings = DEFAULT_MAX_LISTINGS,
  maxScrolls = DEFAULT_MAX_SCROLLS,
  searchDelayMs = DEFAULT_SEARCH_DELAY_MS,
  existingListings = [],
  onProgress,
  shouldStop,
  isPaused,
  log,
} = {}) {
  const context = {
    query: cleanText(query),
    location: normalizeLocationSlug(location),
  };
  if (!context.query) throw new Error("Enter a Marketplace search keyword.");

  const limit = readLimit(maxListings, DEFAULT_MAX_LISTINGS, 1, 1000);
  const scrollLimit = readLimit(maxScrolls, DEFAULT_MAX_SCROLLS, 1, 1000);
  const delayMs = readLimit(searchDelayMs, DEFAULT_SEARCH_DELAY_MS, 250, 8000);
  const searchUrl = buildMarketplaceSearchUrl({ query: context.query, location: context.location, minPrice, maxPrice });
  const autoSavePath = autoSavePathFor(session);
  const startedAt = Date.now();
  let page = null;
  let listings = dedupeMarketplaceListings(existingListings || []);
  let errors = 0;
  let stopped = false;
  let candidateCount = 0;

  try {
    await session.ensureLoggedIn();
    page = await session.newPage();
    page.setDefaultNavigationTimeout(LISTING_NAV_TIMEOUT_MS);
    page.setDefaultTimeout(12000);

    emit(onProgress, "searching_marketplace", {
      message: "Searching Marketplace",
      searchUrl,
      listings,
      collected: listings.length,
      errors,
    });

    await navigateWithRetry(page, searchUrl, { timeoutMs: SEARCH_NAV_TIMEOUT_MS });
    await assertNoProtectionWall(page);

    const candidates = await collectSearchListingUrls(page, { ...context, sourceSearchUrl: searchUrl }, {
      maxListings: limit,
      maxScrolls: scrollLimit,
      delayMs,
      onProgress,
      shouldStop,
      isPaused,
    });
    candidateCount = candidates.length;

    emit(onProgress, "collected_listing_urls", {
      message: `Collected ${candidates.length} listing URLs`,
      candidates: candidates.length,
      listingUrls: candidates.map((candidate) => candidate.listingUrl),
      collected: listings.length,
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
      emit(onProgress, "scraping_listing", {
        message: `Scraping listing ${index + 1}/${candidates.length}`,
        currentListing: candidate.listingUrl,
        currentIndex: index + 1,
        total: candidates.length,
        collected: listings.length,
        errors,
      });

      let scrapedListing;
      try {
        scrapedListing = await scrapeSingleMarketplaceListing(page, candidate, { ...context, sourceSearchUrl: searchUrl }, log, { shouldStop, isPaused });
      } catch (err) {
        if (err?.code === "FACEBOOK_PROTECTION_WALL") throw err;
        errors += 1;
        scrapedListing = normalizeMarketplaceListing({
          ...candidate,
          detailStatus: "error",
          detailError: errorMessage(err),
          scrapedAt: nowIso(),
        });
      }

      if (scrapedListing) {
        listings = dedupeMarketplaceListings([...listings, scrapedListing]);
        try {
          saveResultsImmediately(autoSavePath, listings);
        } catch (err) {
          errors += 1;
          log?.warn?.("Facebook Marketplace autosave failed:", errorMessage(err));
        }

        emit(onProgress, "result_saved", {
          message: "Saved listing",
          latestListing: scrapedListing,
          listings,
          autoSavePath,
          collected: listings.length,
          candidates: candidates.length,
          errors,
        });
      }
    }

    emit(onProgress, "done", {
      message: "Done",
      listings,
      collected: listings.length,
      candidates: candidates.length,
      errors,
      elapsedMs: Date.now() - startedAt,
    });

    return {
      success: true,
      stopped,
      listings,
      collectedListings: listings,
      listingUrls: candidates.map((candidate) => candidate.listingUrl),
      autoSavePath,
      stats: {
        collected: listings.length,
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
      listings,
      collected: listings.length,
      errors: errors + 1,
      elapsedMs: Date.now() - startedAt,
    });
    log?.error?.("Facebook Marketplace scrape failed:", message);
    return {
      success: false,
      error: message,
      listings,
      collectedListings: listings,
      autoSavePath,
      stats: {
        collected: listings.length,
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
  collectFacebookMarketplaceListings,
  __private: {
    buildMarketplaceSearchUrl,
    collectMarketplaceCandidates,
    collectSearchListingUrls,
    firstPriceFromLines,
    normalizeLocationSlug,
    parseMarketplaceSnapshot,
  },
};
