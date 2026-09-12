const INTERNAL_KEYS = new Set(["_dedupeKey", "_duplicateOf", "_duplicateReason", "_isDuplicate"]);
const EXCLUDED_KEYS = new Set(["city", "mapUrl", "allUrls", "query", "duplicatesSkipped"]);

const PRIORITY_HEADERS = [
  "country",
  "state",
  "cities",
  "Place Name",
  "Category",
  "Rating",
  "Number Of Reviews",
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
  "Map Url",
  "Google Place ID",
  "Main Image",
];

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

export function normalizeUnicodeDigits(value) {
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

export function normalizeText(value) {
  return normalizeUnicodeDigits(String(value || "").normalize("NFKC"))
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizePhone(value) {
  return normalizeUnicodeDigits(value).replace(/\D/g, "");
}

export function normalizeWebsite(value) {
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

export function extractGooglePlaceId(value) {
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

export function extractCoordinates(value) {
  const match = String(value || "").match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!match) return "";
  return `${Number(match[1]).toFixed(6)},${Number(match[2]).toFixed(6)}`;
}

export function makeResultKey(row) {
  const mapUrl = row?.["Map Url"] || row?.mapUrl || row?.url || "";
  const placeId = row?.["Google Place ID"] || extractGooglePlaceId(mapUrl);
  if (placeId) return `place:${String(placeId).toLowerCase()}`;

  const phone = normalizePhone(row?.["Phone Number"] || row?.phone);
  if (phone.length >= 7) return `phone:${phone}`;

  const website = normalizeWebsite(row?.Website || row?.website);
  if (website) return `site:${website}`;

  const name = normalizeText(row?.["Place Name"] || row?.name);
  const address = normalizeText(row?.Address || row?.address);
  if (name && address) return `name-address:${name}|${address}`;

  const coords = extractCoordinates(mapUrl);
  if (name && coords) return `name-coords:${name}|${coords}`;

  const cleanMapUrl = String(mapUrl || "").trim().toLowerCase();
  return cleanMapUrl ? `url:${cleanMapUrl}` : "";
}

export function isUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

export function deduplicateRowEmails(row) {
  const result = { ...row };
  const seen = new Set();
  const emails = [];

  for (const key of [...EMAIL_KEYS, ...COMPACT_EMAIL_KEYS]) {
    const email = String(row?.[key] || "").trim();
    const normalized = email.toLowerCase();
    if (email && email.includes("@") && !seen.has(normalized)) {
      seen.add(normalized);
      emails.push(email);
    }
  }

  for (const key of [...EMAIL_KEYS, ...COMPACT_EMAIL_KEYS]) delete result[key];
  EMAIL_KEYS.forEach((key) => {
    result[key] = "";
  });
  emails.slice(0, EMAIL_KEYS.length).forEach((email, index) => {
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

export function cleanLocationRow(row) {
  let result = deduplicateRowEmails({ ...(row || {}) });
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

  const placeId = result["Google Place ID"] || extractGooglePlaceId(result["Map Url"] || result.mapUrl);
  if (placeId) result["Google Place ID"] = placeId;

  for (const key of EXCLUDED_KEYS) delete result[key];
  return result;
}

export function hasUsefulResultData(row) {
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
  ].some((key) => isMeaningfulString(row?.[key]));
}

export function flattenLocationResults(raw) {
  const data = Array.isArray(raw) ? raw : [];
  const flat = [];

  for (const item of data) {
    if (item && Array.isArray(item.results)) {
      for (const row of item.results) {
        flat.push(
          cleanLocationRow({
            country: item.country || "",
            state: item.state || "",
            cities: item.city || (Array.isArray(item.cities) ? item.cities.join(", ") : ""),
            ...row,
          })
        );
      }
    } else if (item && typeof item === "object") {
      flat.push(cleanLocationRow(item));
    }
  }

  return flat.filter((row) => hasUsefulResultData(row));
}

export function prepareLocationRows(raw) {
  const rows = flattenLocationResults(raw);
  const firstSeen = new Map();

  const markedRows = rows.map((row, index) => {
    const key = makeResultKey(row);
    const duplicateOf = firstSeen.get(key);

    if (!duplicateOf) {
      firstSeen.set(key, row["Place Name"] || row["Map Url"] || `Result ${index + 1}`);
    }

    return {
      ...row,
      _dedupeKey: key,
      _isDuplicate: Boolean(duplicateOf),
      _duplicateOf: duplicateOf || "",
      _duplicateReason: duplicateOf ? "Matched by place, phone, website, address, or map URL" : "",
    };
  });

  return {
    rows: markedRows,
    uniqueRows: markedRows.filter((row) => !row._isDuplicate),
    duplicateRows: markedRows.filter((row) => row._isDuplicate),
    duplicateCount: markedRows.filter((row) => row._isDuplicate).length,
    rawCount: markedRows.length,
  };
}

export function buildHeaders(rows) {
  const keys = new Set();
  for (const row of rows) {
    Object.keys(row).forEach((key) => {
      if (!INTERNAL_KEYS.has(key)) keys.add(key);
    });
  }

  const withData = Array.from(keys).filter((key) =>
    rows.some((row) => String(row[key] || "").trim() !== "")
  );

  const priority = PRIORITY_HEADERS.filter((key) => withData.includes(key));
  const rest = withData.filter((key) => !priority.includes(key)).sort((a, b) => a.localeCompare(b));
  return [...priority, ...rest];
}

export function exportRows(rows, headers) {
  return rows.map((row) => {
    const output = {};
    headers.forEach((header) => {
      output[header] = row[header] || "";
    });
    return output;
  });
}

export function hasEmail(row) {
  return ["email 1", "email 2", "email 3"].some((key) => String(row?.[key] || "").trim());
}

export function numericRating(row) {
  const value = parseFloat(String(row?.Rating || "").replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}

export function numericReviews(row) {
  const value = parseInt(String(row?.["Number Of Reviews"] || "").replace(/\D/g, ""), 10);
  return Number.isFinite(value) ? value : 0;
}
