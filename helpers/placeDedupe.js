const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "entry",
  "g_ep",
  "hl",
]);

const EMAIL_KEYS = ["email 1", "email 2", "email 3"];
const COMPACT_EMAIL_KEYS = ["email1", "email2", "email3"];
const SOCIAL_KEY_MAP = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  twitter: "Twitter",
};
const GENERIC_VALUES = new Set([
  "call",
  "copy",
  "directions",
  "menu",
  "nearby",
  "not available",
  "n/a",
  "order",
  "photos",
  "review",
  "reviews",
  "save",
  "send to phone",
  "share",
  "undefined",
  "website",
]);

function normalizeUnicodeDigits(value) {
  const easternArabic = "٠١٢٣٤٥٦٧٨٩";
  const persianArabic = "۰۱۲۳۴۵۶۷۸۹";

  return String(value || "")
    .replace(/[٠-٩]/g, (digit) => String(easternArabic.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(persianArabic.indexOf(digit)));
}

function cleanString(value) {
  return normalizeUnicodeDigits(value).replace(/\s+/g, " ").trim();
}

function isMeaningfulString(value) {
  const cleaned = cleanString(value);
  if (!cleaned) return false;
  return !GENERIC_VALUES.has(cleaned.toLowerCase());
}

function normalizeText(value) {
  return normalizeUnicodeDigits(String(value || "").normalize("NFKC"))
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizePhone(value) {
  return normalizeUnicodeDigits(value).replace(/\D/g, "");
}

function normalizeWebsite(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    parsed.hash = "";
    parsed.search = "";
    parsed.hostname = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.hostname}${parsed.pathname}`.toLowerCase();
  } catch {
    return raw.toLowerCase().replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
  }
}

function extractGooglePlaceId(value) {
  const raw = String(value || "");
  if (!raw) return "";

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }

  const patterns = [
    /[?&]cid=([^&#]+)/i,
    /!1s([^!/?&#]+)/i,
    /!16s([^!/?&#]+)/i,
    /(0x[0-9a-f]+:0x[0-9a-f]+)/i,
  ];

  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match?.[1]) return match[1].trim();
  }

  return "";
}

function extractCoordinates(value) {
  const match = String(value || "").match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!match) return "";
  return `${Number(match[1]).toFixed(6)},${Number(match[2]).toFixed(6)}`;
}

function normalizeMapUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const parsed = new URL(raw);
    parsed.hash = "";
    for (const param of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(param) || param.startsWith("utm_")) {
        parsed.searchParams.delete(param);
      }
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return raw.replace(/[#?].*$/, "").replace(/\/+$/, "");
  }
}

function makeUrlKey(value) {
  const placeId = extractGooglePlaceId(value);
  if (placeId) return `place:${placeId.toLowerCase()}`;

  const coords = extractCoordinates(value);
  if (coords) return `coords:${coords}`;

  const normalized = normalizeMapUrl(value).toLowerCase();
  return normalized ? `url:${normalized}` : "";
}

function uniqueMapUrls(urls, seenKeys = new Set()) {
  const unique = [];
  const duplicates = [];

  for (const url of Array.isArray(urls) ? urls : []) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl) continue;

    const key = makeUrlKey(cleanUrl);
    if (!key || seenKeys.has(key)) {
      duplicates.push(cleanUrl);
      continue;
    }

    seenKeys.add(key);
    unique.push(cleanUrl);
  }

  return { unique, duplicates, seenKeys };
}

function dedupeRowEmails(row) {
  const result = { ...row };
  const seen = new Set();
  const unique = [];

  for (const key of [...EMAIL_KEYS, ...COMPACT_EMAIL_KEYS]) {
    const email = String(row?.[key] || "").trim();
    const normalized = email.toLowerCase();
    if (email && email.includes("@") && !seen.has(normalized)) {
      seen.add(normalized);
      unique.push(email);
    }
  }

  for (const key of [...EMAIL_KEYS, ...COMPACT_EMAIL_KEYS]) delete result[key];
  EMAIL_KEYS.forEach((key) => {
    result[key] = "";
  });
  unique.slice(0, EMAIL_KEYS.length).forEach((email, index) => {
    result[EMAIL_KEYS[index]] = email;
  });

  return result;
}

function normalizeSocialFields(row) {
  const result = { ...row };

  for (const [lowerKey, canonicalKey] of Object.entries(SOCIAL_KEY_MAP)) {
    const aliases = [lowerKey, canonicalKey, lowerKey.toUpperCase()];
    const value = aliases.map((key) => result[key]).find((item) => isMeaningfulString(item));

    aliases.forEach((key) => {
      if (key !== canonicalKey) delete result[key];
    });

    if (value) result[canonicalKey] = cleanString(value);
  }

  return result;
}

function enrichPlaceRow(row) {
  let result = dedupeRowEmails({ ...(row || {}) });
  result = normalizeSocialFields(result);

  for (const [key, value] of Object.entries(result)) {
    if (typeof value === "string") result[key] = cleanString(value);
  }

  if (result.rating && !result.Rating) {
    result.Rating = result.rating;
    delete result.rating;
  }

  if (result.Rating) {
    const match = cleanString(result.Rating).replace(/[٫،]/g, ".").match(/\d+(?:[.,]\d+)?/);
    result.Rating = match ? match[0].replace(",", ".") : "";
  }

  if (result["Number Of Reviews"]) {
    result["Number Of Reviews"] = cleanString(result["Number Of Reviews"]).replace(/[^\d]/g, "");
  }

  const mapUrl = result["Map Url"] || result.mapUrl || result.url || "";
  const placeId = result["Google Place ID"] || extractGooglePlaceId(mapUrl);
  if (placeId) result["Google Place ID"] = placeId;
  if (mapUrl) result["Map Url"] = cleanString(mapUrl);

  return result;
}

function hasUsefulPlaceData(row) {
  const result = row || {};
  return [
    "Place Name",
    "Category",
    "Website",
    "Phone Number",
    "Address",
    "email 1",
    "email 2",
    "email 3",
    "Facebook",
    "Instagram",
    "YouTube",
    "LinkedIn",
    "Twitter",
  ].some((key) => isMeaningfulString(result[key]));
}

function placeRowScore(row) {
  const result = enrichPlaceRow(row);
  let score = 0;
  const weightedFields = [
    ["Place Name", 4],
    ["Address", 3],
    ["Phone Number", 3],
    ["Website", 3],
    ["Category", 2],
    ["Rating", 1],
    ["Number Of Reviews", 1],
    ["Main Image", 1],
    ["Google Place ID", 2],
    ["email 1", 2],
    ["email 2", 1],
    ["email 3", 1],
    ["Facebook", 1],
    ["Instagram", 1],
    ["YouTube", 1],
    ["LinkedIn", 1],
    ["Twitter", 1],
  ];

  for (const [key, weight] of weightedFields) {
    if (isMeaningfulString(result[key])) score += weight;
  }

  return score;
}

function mergeListValues(a, b) {
  const values = [];
  const seen = new Set();

  for (const value of [a, b]) {
    for (const part of String(value || "").split(",")) {
      const cleaned = cleanString(part);
      const key = cleaned.toLowerCase();
      if (cleaned && !seen.has(key)) {
        seen.add(key);
        values.push(cleaned);
      }
    }
  }

  return values.join(", ");
}

function mergePlaceRows(existing, incoming) {
  const first = enrichPlaceRow(existing);
  const second = enrichPlaceRow(incoming);
  const preferred = placeRowScore(second) > placeRowScore(first) ? second : first;
  const fallback = preferred === second ? first : second;
  const merged = { ...preferred };

  for (const [key, value] of Object.entries(fallback)) {
    if (!isMeaningfulString(merged[key]) && isMeaningfulString(value)) {
      merged[key] = value;
    }
  }

  for (const key of ["country", "state", "cities"]) {
    if (first[key] || second[key]) merged[key] = mergeListValues(first[key], second[key]);
  }

  return enrichPlaceRow(merged);
}

function makePlaceKey(row) {
  const result = row || {};
  const mapUrl = result["Map Url"] || result.mapUrl || result.url || "";
  const placeId = result["Google Place ID"] || extractGooglePlaceId(mapUrl);
  if (placeId) return `place:${String(placeId).toLowerCase()}`;

  const phone = normalizePhone(result["Phone Number"] || result.phone);
  if (phone.length >= 7) return `phone:${phone}`;

  const website = normalizeWebsite(result.Website || result.website);
  if (website) return `site:${website}`;

  const name = normalizeText(result["Place Name"] || result.name);
  const address = normalizeText(result.Address || result.address);
  if (name && address) return `name-address:${name}|${address}`;

  const coords = extractCoordinates(mapUrl);
  if (name && coords) return `name-coords:${name}|${coords}`;

  return makeUrlKey(mapUrl);
}

function dedupePlaceRows(rows, seenKeys = new Set()) {
  const unique = [];
  const duplicates = [];
  const indexByKey = new Map();

  for (const row of Array.isArray(rows) ? rows : []) {
    const cleanRow = enrichPlaceRow(row);
    if (!hasUsefulPlaceData(cleanRow)) {
      duplicates.push(cleanRow);
      continue;
    }

    const key = makePlaceKey(cleanRow);

    if (!key) {
      duplicates.push(cleanRow);
      continue;
    }

    if (indexByKey.has(key)) {
      const existingIndex = indexByKey.get(key);
      unique[existingIndex] = mergePlaceRows(unique[existingIndex], cleanRow);
      duplicates.push(cleanRow);
      continue;
    }

    if (seenKeys.has(key)) {
      duplicates.push(cleanRow);
      continue;
    }

    seenKeys.add(key);
    indexByKey.set(key, unique.length);
    unique.push(cleanRow);
  }

  return { unique, duplicates, seenKeys };
}

module.exports = {
  dedupePlaceRows,
  enrichPlaceRow,
  extractCoordinates,
  extractGooglePlaceId,
  hasUsefulPlaceData,
  makePlaceKey,
  makeUrlKey,
  mergePlaceRows,
  normalizeMapUrl,
  normalizePhone,
  normalizeText,
  normalizeUnicodeDigits,
  normalizeWebsite,
  placeRowScore,
  uniqueMapUrls,
};
