const fs = require("fs");
const XLSX = require("xlsx");
const {
  cleanText,
  normalizeExternalUrl,
  parseMetricCount,
  uniqueStrings,
} = require("./facebookPages");
const { nowIso, stableHash } = require("./facebookUtils");

const FACEBOOK_HOST_RE = /(^|\.)facebook\.com$/i;
const FACEBOOK_RESOURCE_HOST_RE = /(^|\.)(facebook\.net|fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/i;
const CURRENCY_SYMBOLS = {
  "$": "USD",
  "US$": "USD",
  "E£": "EGP",
  "LE": "EGP",
  "£": "GBP",
  "€": "EUR",
};
const CURRENCY_CODES = new Set(["USD", "EGP", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"]);

function decodeLooseText(value) {
  let text = String(value || "");
  if (!text) return "";

  for (let pass = 0; pass < 2; pass += 1) {
    const next = text
      .replace(/\\\//g, "/")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_match, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\x([0-9a-fA-F]{2})/g, (_match, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");

    if (next === text) break;
    text = next;
  }

  return cleanText(text);
}

function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, ".")
    .replace(/[\u066c\u060c]/g, ",");
}

function cleanUrlText(value) {
  let text = decodeLooseText(value);
  if (!text) return "";

  const hrefMatch = text.match(/href\s*=\s*["']([^"']+)["']/i);
  if (hrefMatch) text = hrefMatch[1];

  const urlMatch = text.match(/https?:\/\/(?:[a-z0-9-]+\.)?facebook\.com\/[^\s"'<>]+/i);
  if (urlMatch) text = urlMatch[0];

  return text
    .replace(/^[\s"'`<([{]+/g, "")
    .replace(/[\s"'`>)}\],;]+$/g, "")
    .trim();
}

function normalizeMarketplaceListingUrl(value) {
  let text = cleanUrlText(value);
  if (!text) return "";

  if (/^(?:www\.|m\.|mobile\.)?facebook\.com\//i.test(text)) text = `https://${text}`;
  if (text.startsWith("/")) text = `https://www.facebook.com${text}`;
  if (!/^https?:\/\//i.test(text)) return "";

  try {
    const url = new URL(text);
    if (!FACEBOOK_HOST_RE.test(url.hostname)) return "";

    if (/\/l\.php$/i.test(url.pathname) && url.searchParams.get("u")) {
      return normalizeMarketplaceListingUrl(url.searchParams.get("u"));
    }

    const parts = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
    const marketplaceIndex = parts.findIndex((part) => part.toLowerCase() === "marketplace");
    const itemIndex = parts.findIndex((part, index) => index > marketplaceIndex && part.toLowerCase() === "item");
    const listingId =
      (itemIndex >= 0 && parts[itemIndex + 1]) ||
      url.searchParams.get("listing_id") ||
      url.searchParams.get("item_id") ||
      "";

    if (!/^\d{5,}$/.test(String(listingId))) return "";

    return `https://www.facebook.com/marketplace/item/${listingId}`;
  } catch (_) {
    return "";
  }
}

function extractMarketplaceListingId(input = {}, text = "") {
  const direct = cleanText(input.listingId || input.listing_id || input.itemId || input.item_id);
  if (/^\d{5,}$/.test(direct)) return direct;

  const listingUrl = normalizeMarketplaceListingUrl(input.listingUrl || input.url || input.facebookMarketplaceUrl || "");
  if (listingUrl) {
    const match = listingUrl.match(/\/marketplace\/item\/(\d{5,})/i);
    if (match) return match[1];
  }

  const source = String(text || JSON.stringify(input || ""));
  const match = source.match(/\b(?:listing_id|listingId|marketplace_listing_id|item_id|itemId)\b\D{0,32}(\d{5,})/i);
  return match ? match[1] : "";
}

function parseFlexiblePriceNumber(value) {
  let text = normalizeDigits(value).replace(/[^\d,.'`\s]/g, "").replace(/[\s'`]/g, "");
  if (!text || !/\d/.test(text)) return null;

  const commaIndex = text.lastIndexOf(",");
  const dotIndex = text.lastIndexOf(".");
  if (commaIndex >= 0 && dotIndex >= 0) {
    const decimalSeparator = commaIndex > dotIndex ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? "." : ",";
    text = text.split(thousandsSeparator).join("").replace(decimalSeparator, ".");
  } else if (commaIndex >= 0 || dotIndex >= 0) {
    const separator = commaIndex >= 0 ? "," : ".";
    const parts = text.split(separator);
    const lastPart = parts[parts.length - 1] || "";
    if (parts.length === 2 && lastPart.length > 0 && lastPart.length <= 2) {
      text = `${parts[0]}.${lastPart}`;
    } else {
      text = parts.join("");
    }
  }

  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function normalizeCurrency(value) {
  const text = cleanText(value).toUpperCase();
  if (!text) return "";
  if (CURRENCY_SYMBOLS[text]) return CURRENCY_SYMBOLS[text];
  return CURRENCY_CODES.has(text) ? text : "";
}

function parseMarketplacePrice(value) {
  const text = cleanText(normalizeDigits(value));
  if (!text) return { price: "", priceNumber: null, currency: "" };
  if (/^(free|0)$/i.test(text)) return { price: "Free", priceNumber: 0, currency: "" };

  const codePattern = "(?:USD|EGP|EUR|GBP|AED|SAR|CAD|AUD|US\\$|E£|LE|[$€£])";
  const regex = new RegExp(`(${codePattern})?\\s*(\\d[\\d\\s,.'\`]*)(?:\\s*(${codePattern}))?`, "i");
  const match = text.match(regex);
  if (!match) return { price: "", priceNumber: null, currency: "" };

  const currency = normalizeCurrency(match[1] || match[3] || "");
  const priceNumber = parseFlexiblePriceNumber(match[2]);
  const price = cleanText(match[0]);
  return { price, priceNumber, currency };
}

function normalizeImageUrl(value) {
  const text = decodeLooseText(value);
  if (!/^https?:\/\//i.test(text)) return "";
  try {
    const url = new URL(text);
    url.hash = "";
    if (!url.hostname) return "";
    return url.toString();
  } catch (_) {
    return "";
  }
}

function normalizeSellerUrl(value) {
  const normalized = normalizeExternalUrl(value);
  if (!normalized) return "";
  try {
    const url = new URL(normalized);
    if (!FACEBOOK_HOST_RE.test(url.hostname)) return "";
    if (/\/marketplace\b/i.test(url.pathname)) return "";
    url.hostname = "www.facebook.com";
    url.hash = "";
    ["__cft__", "__tn__", "mibextid", "ref", "refid", "paipv", "eav"].forEach((param) => url.searchParams.delete(param));
    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return "";
  }
}

function normalizeMarketplaceListing(input = {}) {
  if (!input || typeof input !== "object") return null;

  const listingUrl = normalizeMarketplaceListingUrl(input.listingUrl || input.url || input.facebookMarketplaceUrl || input["Listing URL"]);
  const listingId = extractMarketplaceListingId(input, listingUrl);
  const parsedPrice = parseMarketplacePrice(input.price || input.priceText || input["Price"] || "");
  const imageUrls = uniqueStrings([
    input.mainImageUrl,
    input.imageUrl,
    input.photoUrl,
    ...(Array.isArray(input.imageUrls) ? input.imageUrls : []),
    ...(Array.isArray(input.images) ? input.images : []),
  ].map(normalizeImageUrl).filter(Boolean));
  const sellerUrl = normalizeSellerUrl(input.sellerUrl || input.sellerProfileUrl || input.profileUrl || input["Seller URL"]);
  const scrapedAt = cleanText(input.scrapedAt || input.scraped_at) || nowIso();

  const listing = {
    id: cleanText(input.id),
    title: cleanText(input.title || input.name || input.marketplaceTitle || input["Title"]),
    listingUrl,
    listingId,
    price: cleanText(input.price || input.priceText || input["Price"] || parsedPrice.price),
    priceNumber: input.priceNumber ?? input.price_number ?? parsedPrice.priceNumber,
    currency: cleanText(input.currency || parsedPrice.currency),
    location: cleanText(input.location || input.city || input["Location"]),
    sellerName: cleanText(input.sellerName || input.seller || input.profileName || input["Seller"]),
    sellerUrl,
    condition: cleanText(input.condition || input["Condition"]),
    category: cleanText(input.category || input["Category"]),
    availability: cleanText(input.availability || input.status || input["Availability"]),
    description: cleanText(input.description || input.details || input.about || input["Description"]),
    mainImageUrl: cleanText(input.mainImageUrl || input.imageUrl || imageUrls[0]),
    imageUrls,
    sourceSearchUrl: cleanText(input.sourceSearchUrl || input.searchUrl),
    sourceUrl: cleanText(input.sourceUrl || listingUrl),
    searchQuery: cleanText(input.searchQuery || input.query || input.keyword),
    searchLocation: cleanText(input.searchLocation || input.locationSlug),
    scrapedAt,
    source: cleanText(input.source || "facebook_marketplace"),
    detailStatus: cleanText(input.detailStatus || input.status),
    detailError: cleanText(input.detailError || input.error),
  };

  if (!listing.id) {
    if (listing.listingId) listing.id = `fb_marketplace_${listing.listingId}`;
    else if (listing.listingUrl) listing.id = `fb_marketplace_url_${stableHash(listing.listingUrl)}`;
    else listing.id = `fb_marketplace_${stableHash(`${listing.title}:${listing.price}:${listing.location}`)}`;
  }

  if (!listing.title && !listing.listingUrl && !listing.price) return null;
  return listing;
}

function listingDedupeKeys(listing = {}) {
  const normalized = normalizeMarketplaceListing(listing);
  if (!normalized) return [];

  const keys = [];
  if (normalized.listingId) keys.push(`id:${normalized.listingId}`);
  if (normalized.listingUrl) keys.push(`url:${normalized.listingUrl.toLowerCase().replace(/\/$/, "")}`);
  if (keys.length) return uniqueStrings(keys);

  if (normalized.title) {
    keys.push(`title:${normalized.title.toLowerCase()}:${String(normalized.priceNumber ?? normalized.price).toLowerCase()}:${normalized.location.toLowerCase()}`);
  }
  return uniqueStrings(keys.filter(Boolean));
}

function longerText(left, right) {
  const a = cleanText(left);
  const b = cleanText(right);
  return b.length > a.length ? b : a;
}

function mergeMarketplaceListings(existing = {}, incoming = {}) {
  const left = normalizeMarketplaceListing(existing) || {};
  const right = normalizeMarketplaceListing(incoming) || {};
  const imageUrls = uniqueStrings([...(left.imageUrls || []), ...(right.imageUrls || [])]);

  return normalizeMarketplaceListing({
    ...left,
    ...right,
    id: left.id || right.id,
    title: right.title || left.title,
    listingUrl: left.listingUrl || right.listingUrl,
    listingId: left.listingId || right.listingId,
    price: right.price || left.price,
    priceNumber: right.priceNumber ?? left.priceNumber,
    currency: right.currency || left.currency,
    location: right.location || left.location,
    sellerName: right.sellerName || left.sellerName,
    sellerUrl: right.sellerUrl || left.sellerUrl,
    condition: right.condition || left.condition,
    category: right.category || left.category,
    availability: right.availability || left.availability,
    description: longerText(left.description, right.description),
    mainImageUrl: right.mainImageUrl || left.mainImageUrl || imageUrls[0],
    imageUrls,
    sourceSearchUrl: right.sourceSearchUrl || left.sourceSearchUrl,
    sourceUrl: right.sourceUrl || left.sourceUrl,
    searchQuery: right.searchQuery || left.searchQuery,
    searchLocation: right.searchLocation || left.searchLocation,
    scrapedAt: right.scrapedAt || left.scrapedAt,
    source: right.source || left.source,
    detailStatus: right.detailStatus || left.detailStatus,
    detailError: right.detailError || left.detailError,
  });
}

function dedupeMarketplaceListings(listings) {
  const rows = [];
  const keyToIndex = new Map();

  for (const raw of listings || []) {
    const listing = normalizeMarketplaceListing(raw);
    if (!listing) continue;

    const keys = listingDedupeKeys(listing);
    const matchIndex = keys.map((key) => keyToIndex.get(key)).find((index) => index !== undefined);

    if (matchIndex === undefined) {
      rows.push(listing);
      listingDedupeKeys(listing).forEach((key) => keyToIndex.set(key, rows.length - 1));
      continue;
    }

    rows[matchIndex] = mergeMarketplaceListings(rows[matchIndex], listing);
    listingDedupeKeys(rows[matchIndex]).forEach((key) => keyToIndex.set(key, matchIndex));
  }

  return rows;
}

function marketplaceListingExportRow(listing = {}) {
  const normalized = normalizeMarketplaceListing(listing) || {};
  return {
    title: normalized.title || "",
    facebook_marketplace_url: normalized.listingUrl || "",
    listing_id: normalized.listingId || "",
    price: normalized.price || "",
    price_number: normalized.priceNumber ?? "",
    currency: normalized.currency || "",
    location: normalized.location || "",
    seller_name: normalized.sellerName || "",
    seller_url: normalized.sellerUrl || "",
    condition: normalized.condition || "",
    category: normalized.category || "",
    availability: normalized.availability || "",
    description: normalized.description || "",
    main_image_url: normalized.mainImageUrl || "",
    image_urls: (normalized.imageUrls || []).join(" | "),
    source_search_url: normalized.sourceSearchUrl || "",
    source_url: normalized.sourceUrl || "",
    search_query: normalized.searchQuery || "",
    search_location: normalized.searchLocation || "",
    detail_status: normalized.detailStatus || "",
    detail_error: normalized.detailError || "",
    scraped_at: normalized.scrapedAt || "",
  };
}

function exportMarketplaceListings(filePath, listings, format) {
  const records = dedupeMarketplaceListings(listings || []);
  const safeFormat = ["csv", "json", "xlsx"].includes(format) ? format : "csv";

  if (safeFormat === "json") {
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), "utf8");
    return;
  }

  const rows = records.map(marketplaceListingExportRow);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  if (safeFormat === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Marketplace Listings");
    XLSX.writeFile(workbook, filePath);
    return;
  }

  fs.writeFileSync(filePath, XLSX.utils.sheet_to_csv(worksheet), "utf8");
}

function isFacebookResourceUrl(value) {
  try {
    return FACEBOOK_RESOURCE_HOST_RE.test(new URL(value).hostname);
  } catch (_) {
    return false;
  }
}

module.exports = {
  dedupeMarketplaceListings,
  exportMarketplaceListings,
  extractMarketplaceListingId,
  isFacebookResourceUrl,
  listingDedupeKeys,
  marketplaceListingExportRow,
  mergeMarketplaceListings,
  normalizeMarketplaceListing,
  normalizeMarketplaceListingUrl,
  parseMarketplacePrice,
};
