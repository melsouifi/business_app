const selectors = require("./selectors");
const { enrichPlaceRow } = require("../helpers/placeDedupe");

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const BLOCKED_WEBSITES = [
  "business.google.com",
  "facebook.com",
  "fb.com",
  "instagram",
  "google.com/maps",
  "maps.google",
  "whatsapp",
];

const BLOCKED_URL_PARTS = [
  "doubleclick.net",
  "google-analytics.com",
  "googletagmanager.com",
  "/gen_204",
  "/log?",
  "/stats?",
];

async function configureLeanPage(page, options = {}) {
  if (page.__gmLeanConfigured) return;
  page.__gmLeanConfigured = true;

  await page.setUserAgent(USER_AGENT).catch(() => {});
  await page.setViewport({ width: 1280, height: 900 }).catch(() => {});

  try {
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const type = request.resourceType();
      const requestUrl = request.url().toLowerCase();
      const blockImages = options.blockImages !== false;
      const blockStylesheets = Boolean(options.blockStylesheets);

      if (
        ["font", "media", "manifest"].includes(type) ||
        (blockImages && type === "image") ||
        (blockStylesheets && type === "stylesheet") ||
        BLOCKED_URL_PARTS.some((part) => requestUrl.includes(part))
      ) {
        request.abort().catch(() => {});
        return;
      }
      request.continue().catch(() => {});
    });
  } catch {
    // Request interception can fail on already-closed pages; scraping can proceed without it.
  }
}

async function scrapePlaceDetails(page, url, options = {}) {
  const timeout = options.timeout || 20000;
  const selectorTimeout = options.selectorTimeout || 5000;

  await page.goto(url, { waitUntil: "domcontentloaded", timeout });
  await page
    .waitForFunction(
      (placeNameSelector) => {
        const placeName = document.querySelector(placeNameSelector);
        const mainPane =
          placeName?.closest('div[role="main"]') ||
          document.querySelector('div[role="main"][aria-label]') ||
          document.querySelector('div[role="main"]');

        return Boolean(
          mainPane?.querySelector?.("button[data-item-id], a[data-item-id], button.CsEnBe, a.CsEnBe") ||
            (placeName && mainPane?.querySelector?.(".DkEaL, .F7nice"))
        );
      },
      { timeout: selectorTimeout },
      selectors.placeName
    )
    .catch(() => {});

  if (options.settleMs) {
    await new Promise((resolve) => setTimeout(resolve, options.settleMs));
  }

  const loadedUrl = page.url() || url;
  const row = await page.evaluate(
    (sel, currentUrl, blockedWebsites) => {
      const normalizeDigits = (value) => {
        const easternArabic = "٠١٢٣٤٥٦٧٨٩";
        const persianArabic = "۰۱۲۳۴۵۶۷۸۹";
        return String(value || "")
          .replace(/[٠-٩]/g, (digit) => String(easternArabic.indexOf(digit)))
          .replace(/[۰-۹]/g, (digit) => String(persianArabic.indexOf(digit)));
      };
      const normalizeSpaces = (value) => normalizeDigits(value).replace(/\s+/g, " ").trim();
      const text = (node) => normalizeSpaces(node?.textContent || "");
      const cleanText = (value) => normalizeSpaces(value).replace(/^[^\p{L}\p{N}+]+/u, "").trim();
      const attrText = (node, attr) => (node?.getAttribute(attr) || "").trim();
      const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const findDetailsPane = () => {
        const name = document.querySelector(sel.placeName);
        const candidates = [
          name?.closest('div[role="main"]'),
          document.querySelector('div[role="main"][aria-label]'),
          document.querySelector('div[role="main"]'),
          document.querySelector('div[aria-label][role="region"]'),
        ].filter(Boolean);

        return (
          candidates.find((candidate) =>
            candidate.querySelector(sel.placeName) ||
            candidate.querySelector("button[data-item-id], a[data-item-id], button.CsEnBe, a.CsEnBe")
          ) ||
          candidates[0] ||
          document.body
        );
      };

      const pane = findDetailsPane();
      const query = (selector) => pane.querySelector(selector);
      const queryAll = (selector) => Array.from(pane.querySelectorAll(selector));
      const detailControls = queryAll(
        "button.CsEnBe, a.CsEnBe, button[data-item-id], a[data-item-id], a[href^='tel:']"
      );

      const isGenericControlText = (value) =>
        /^(directions|save|nearby|send to phone|share|call|phone|address|website|menu|order|book|reviews?|photos?|copy)$/i.test(
          normalizeSpaces(value)
        );

      const stripControlPrefix = (value, prefixes = []) => {
        let result = cleanText(value);
        const expandedPrefixes = prefixes.flatMap((prefix) => [
          prefix,
          `copy ${prefix}`,
          `open ${prefix}`,
          `call ${prefix}`,
        ]);

        for (const prefix of expandedPrefixes) {
          result = result
            .replace(new RegExp(`^${escapeRegExp(prefix)}\\s*[:\\-]?\\s*`, "i"), "")
            .trim();
        }

        return result;
      };

      const valueFromControl = (node, prefixes = []) => {
        const sources = [text(node), attrText(node, "aria-label"), attrText(node, "data-tooltip")]
          .map((source) => stripControlPrefix(source, prefixes))
          .filter(Boolean);

        for (const source of sources) {
          let value = source;
          for (const prefix of prefixes) {
            value = value.replace(new RegExp(`^${prefix}\\s*[:\\-]\\s*`, "i"), "").trim();
          }
          if (value && !isGenericControlText(value)) return value;
        }

        return "";
      };

      const controlByItemId = (needle) =>
        detailControls.find((node) => attrText(node, "data-item-id").toLowerCase().includes(needle));

      const controlByLabel = (pattern) =>
        detailControls.find((node) =>
          pattern.test(
            [text(node), attrText(node, "aria-label"), attrText(node, "data-tooltip")]
              .filter(Boolean)
              .join(" ")
          )
        );

      const ratingEl =
        query('span[role="img"][aria-label*="stars"]') ||
        query('span[aria-label*="stars"]') ||
        query(".F7nice span[aria-hidden='true']");
      const ratingSource = attrText(ratingEl, "aria-label") || text(ratingEl) || text(query(".F7nice"));
      const ratingMatch = normalizeSpaces(ratingSource).replace(/[٫،]/g, ".").match(/\d+(?:[.,]\d+)?/);

      const reviewEl =
        query('button[aria-label*="reviews"]') ||
        query('span[aria-label*="reviews"]') ||
        query(".F7nice button");
      const reviewSource = attrText(reviewEl, "aria-label") || text(reviewEl) || text(query(".F7nice"));
      const reviewNumberText = normalizeSpaces(reviewSource)
        .replace(/[٬,]/g, "")
        .replace(/[^\d]+/g, " ")
        .trim();
      const reviewMatches = reviewNumberText.match(/\d+/g);
      let reviewCount = reviewMatches ? reviewMatches[reviewMatches.length - 1] : "";
      if (
        reviewCount &&
        ratingMatch &&
        reviewMatches.length <= 2 &&
        Number(reviewCount) <= 5 &&
        /\d+[.,]\d+/.test(normalizeSpaces(reviewSource).replace(/[٫،]/g, "."))
      ) {
        reviewCount = "";
      }

      const imageEl =
        query('button[jsaction*="pane.heroHeaderImage"] img') ||
        query(sel.mainImage) ||
        query('img[decoding="async"][src^="https://lh5.googleusercontent.com"]') ||
        query('img[src*="googleusercontent"], img[data-src*="googleusercontent"]');
      const imageFromNode = (node) => {
        if (!node) return "";
        const srcset = attrText(node, "srcset")
          .split(",")
          .map((entry) => entry.trim().split(/\s+/)[0])
          .find(Boolean);
        return attrText(node, "src") || attrText(node, "data-src") || attrText(node, "data-lazy-src") || srcset;
      };
      const imageFromStyle = () => {
        const styled = queryAll("[style*='background-image']").find((node) =>
          /googleusercontent/i.test(attrText(node, "style"))
        );
        const match = attrText(styled, "style").match(/url\(["']?([^"')]+)["']?\)/i);
        return match?.[1] || "";
      };
      const imageFromMeta = () =>
        attrText(document.querySelector('meta[property="og:image"], meta[name="twitter:image"]'), "content");
      const normalizeImage = (value) => {
        const imageUrl = String(value || "").trim();
        if (!imageUrl || /^data:/i.test(imageUrl)) return "";
        return imageUrl.replace(/=(?:w|s)\d+[^?#]*/i, "=w1000-h1000");
      };
      const mainImage = normalizeImage(imageFromNode(imageEl) || imageFromStyle() || imageFromMeta());

      const decodeWebsite = (href) => {
        const value = String(href || "").trim();
        if (!value) return "";

        try {
          const parsed = new URL(value);
          if (/google\./i.test(parsed.hostname)) {
            const nested = parsed.searchParams.get("q") || parsed.searchParams.get("url");
            if (nested && /^https?:\/\//i.test(nested)) return nested;
          }
        } catch (_) {}

        return value;
      };

      const websiteEl =
        controlByItemId("authority") ||
        query('a[aria-label*="Website"]') ||
        query(sel.website);
      let website = decodeWebsite(websiteEl?.href || attrText(websiteEl, "href"));
      if (blockedWebsites.some((host) => website.toLowerCase().includes(host))) {
        website = "";
      }

      const phoneEl = controlByItemId("phone") || query('a[href^="tel:"]') || controlByLabel(/\b(phone|call)\b/i);
      const phoneHref = attrText(phoneEl, "href").replace(/^tel:/i, "");
      const phone = cleanText(phoneHref || valueFromControl(phoneEl, ["phone", "phone number", "call"]));

      const addressEl = controlByItemId("address") || controlByLabel(/\baddress\b/i);
      const categoryEl =
        query(".DkEaL") ||
        query('button[jsaction*="category"]') ||
        query('button[aria-label*="Category"]');

      let category = valueFromControl(categoryEl, ["category"]);
      if (!category && categoryEl) category = text(categoryEl);

      let address = valueFromControl(addressEl, ["address"]);
      if (addressEl && attrText(addressEl, "data-item-id").toLowerCase().includes("address")) {
        address = address || cleanText(text(addressEl));
      }

      return {
        "Map Url": currentUrl,
        "Place Name": text(query(sel.placeName)) || cleanText(attrText(pane, "aria-label")),
        Category: category,
        Rating: ratingMatch ? ratingMatch[0].replace(",", ".") : "",
        "Number Of Reviews": reviewCount,
        Website: website,
        "Phone Number": phone,
        Address: address,
        "Main Image": mainImage,
      };
    },
    selectors,
    loadedUrl,
    BLOCKED_WEBSITES
  );

  return enrichPlaceRow(row);
}

module.exports = {
  configureLeanPage,
  scrapePlaceDetails,
};
