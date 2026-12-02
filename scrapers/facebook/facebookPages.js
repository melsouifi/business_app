const fs = require("fs");
const XLSX = require("xlsx");
const { nowIso, stableHash } = require("./facebookUtils");

const FACEBOOK_HOST_RE = /(^|\.)facebook\.com$/i;
const FACEBOOK_RESOURCE_HOST_RE = /(^|\.)(facebook\.net|fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/i;
const BLOCKED_PAGE_SEGMENTS = new Set([
  "about",
  "ads",
  "ajax",
  "api",
  "bookmarks",
  "checkpoint",
  "events",
  "friends",
  "gaming",
  "groups",
  "help",
  "home",
  "login",
  "marketplace",
  "messages",
  "notifications",
  "people",
  "photo",
  "photos",
  "plugins",
  "policies",
  "privacy",
  "profile",
  "public",
  "recover",
  "reel",
  "search",
  "settings",
  "share",
  "stories",
  "story.php",
  "watch",
]);
const PAGE_CHILD_SEGMENTS = new Set([
  "about",
  "about_contact_and_basic_info",
  "community",
  "followers",
  "likes",
  "mentions",
  "photos",
  "posts",
  "reviews",
  "services",
  "videos",
]);
const NON_PRIMARY_WEBSITE_HOST_RE =
  /(^|\.)((facebook|messenger|instagram|linkedin|youtube|tiktok|twitter|x|pinterest|snapchat|telegram|threads|whatsapp)\.com|m\.me|fb\.me|fbcdn\.net|facebook\.net|fbsbx\.com|cdninstagram\.com|youtu\.be|t\.me|wa\.me|maps\.app\.goo\.gl|goo\.gl)$/i;

function cleanText(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function normalizeMetricText(value) {
  return normalizeDigits(value)
    .replace(/\u066b/g, ".")
    .replace(/[\u066c\u060c]/g, ",");
}

function parseFlexibleNumber(value, hasSuffix) {
  let text = String(value || "").replace(/[\s'`]/g, "");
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
    const decimalLikely = hasSuffix || lastPart.length <= 2;
    if (parts.length === 2 && decimalLikely && lastPart.length > 0 && lastPart.length <= 2) {
      text = `${parts[0]}.${lastPart}`;
    } else {
      text = parts.join("");
    }
  }

  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function metricMultiplier(value) {
  const suffix = String(value || "").toLowerCase();
  if (!suffix) return 1;
  if (/^(k|thousand|\u0623\u0644\u0641|\u0627\u0644\u0641|\u0622\u0644\u0627\u0641|\u0627\u0644\u0627\u0641)$/.test(suffix)) return 1000;
  if (/^(m|million|\u0645\u0644\u064a\u0648\u0646|\u0645\u0644\u0627\u064a\u064a\u0646)$/.test(suffix)) return 1000000;
  if (/^(b|billion|\u0645\u0644\u064a\u0627\u0631|\u0645\u0644\u064a\u0627\u0631\u0627\u062a)$/.test(suffix)) return 1000000000;
  return 1;
}

function parseMetricCount(value) {
  const text = normalizeMetricText(value).toLowerCase();
  if (!text) return null;

  const match = text.match(
    /(\d[\d\s,.'`]*)(?:\s*(k|m|b|thousand|million|billion|\u0623\u0644\u0641|\u0627\u0644\u0641|\u0622\u0644\u0627\u0641|\u0627\u0644\u0627\u0641|\u0645\u0644\u064a\u0648\u0646|\u0645\u0644\u0627\u064a\u064a\u0646|\u0645\u0644\u064a\u0627\u0631|\u0645\u0644\u064a\u0627\u0631\u0627\u062a))?/i
  );
  if (!match) return null;

  const multiplier = metricMultiplier(match[2]);
  const number = parseFlexibleNumber(match[1], multiplier > 1);
  return number === null ? null : Math.round(number * multiplier);
}

function metricNumberValue(...values) {
  for (const value of values || []) {
    const number = parseMetricCount(value);
    if (number !== null) return number;
  }
  return null;
}

function valuesFrom(value) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.flatMap(valuesFrom);
  if (typeof value === "object") return Object.values(value).flatMap(valuesFrom);
  return String(value)
    .split(/\r?\n|\s*\|\s*/)
    .map(cleanText)
    .filter(Boolean);
}

function uniqueStrings(values) {
  const seen = new Set();
  const rows = [];
  for (const value of values || []) {
    const text = cleanText(value);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(text);
  }
  return rows;
}

function firstNonEmpty(values) {
  for (const value of values || []) {
    const text = cleanText(value);
    if (text) return text;
  }
  return "";
}

function normalizeEmail(value) {
  const match = String(value || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0].toLowerCase() : "";
}

function normalizePhoneKey(value) {
  const digits = normalizeDigits(value).replace(/[^\d]/g, "");
  return digits.length >= 7 && digits.length <= 16 ? digits : "";
}

function normalizePhoneDisplay(value) {
  const text = cleanText(normalizeDigits(value));
  if (!text) return "";
  const match = text.match(/(?:\+?\d[\d\s().-]{6,}\d)/);
  const display = cleanText(match ? match[0] : text);
  return normalizePhoneKey(display) ? display : "";
}

function unwrapFacebookRedirectUrl(value) {
  const text = decodeLooseText(value);
  if (!text) return "";

  try {
    const url = new URL(text, "https://www.facebook.com");
    if (FACEBOOK_HOST_RE.test(url.hostname) && /\/l\.php$/i.test(url.pathname) && url.searchParams.get("u")) {
      return decodeURIComponent(url.searchParams.get("u"));
    }
  } catch (_) {}

  return text;
}

function normalizeExternalUrl(value) {
  let text = unwrapFacebookRedirectUrl(value);
  if (!text) return "";

  const hrefMatch = text.match(/href\s*=\s*["']([^"']+)["']/i);
  if (hrefMatch) text = hrefMatch[1];

  text = decodeLooseText(text)
    .replace(/^[\s"'`<([{]+/g, "")
    .replace(/[\s"'`>)}\],;]+$/g, "")
    .trim();

  if (/^(mailto|tel):/i.test(text)) return "";
  if (text.startsWith("//")) text = `https:${text}`;
  if (/^www\./i.test(text)) text = `https://${text}`;
  if (!/^https?:\/\//i.test(text)) {
    if (!/^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(text)) return "";
    text = `https://${text}`;
  }

  try {
    const url = new URL(text);
    if (FACEBOOK_HOST_RE.test(url.hostname) && /\/l\.php$/i.test(url.pathname) && url.searchParams.get("u")) {
      return normalizeExternalUrl(url.searchParams.get("u"));
    }

    url.hash = "";
    ["fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((param) =>
      url.searchParams.delete(param)
    );

    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return "";
  }
}

function normalizeContactLink(value) {
  const text = decodeLooseText(value);
  if (!text) return "";

  if (/^mailto:/i.test(text)) {
    const email = normalizeEmail(text);
    return email ? `mailto:${email}` : "";
  }

  if (/^tel:/i.test(text)) {
    const phone = normalizePhoneDisplay(text);
    return phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "";
  }

  const normalized = normalizeExternalUrl(text);
  if (!normalized) return "";

  try {
    const url = new URL(normalized);
    if (FACEBOOK_RESOURCE_HOST_RE.test(url.hostname)) return "";
  } catch (_) {}

  return normalized;
}

function websiteDomain(value) {
  const normalized = normalizeExternalUrl(value);
  if (!normalized) return "";
  try {
    return new URL(normalized).hostname.replace(/^www\./i, "").toLowerCase();
  } catch (_) {
    return "";
  }
}

function isPrimaryWebsiteUrl(value) {
  const normalized = normalizeExternalUrl(value);
  if (!normalized) return false;
  try {
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    return Boolean(host && !FACEBOOK_HOST_RE.test(host) && !NON_PRIMARY_WEBSITE_HOST_RE.test(host));
  } catch (_) {
    return false;
  }
}

function normalizeFacebookPageUrl(value) {
  let text = decodeLooseText(value);
  if (!text) return "";

  const hrefMatch = text.match(/href\s*=\s*["']([^"']+)["']/i);
  if (hrefMatch) text = hrefMatch[1];

  if (/^(?:www\.|m\.|mobile\.)?facebook\.com\//i.test(text)) text = `https://${text}`;
  if (text.startsWith("/")) text = `https://www.facebook.com${text}`;
  if (!/^https?:\/\//i.test(text)) return "";

  try {
    const url = new URL(text);
    if (!FACEBOOK_HOST_RE.test(url.hostname)) return "";

    if (/\/l\.php$/i.test(url.pathname)) {
      return url.searchParams.get("u") ? normalizeFacebookPageUrl(url.searchParams.get("u")) : "";
    }

    url.hostname = "www.facebook.com";
    url.hash = "";

    const parts = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
    if (!parts.length) return "";

    if (parts[0] === "profile.php") {
      const id = url.searchParams.get("id");
      if (!id || !/^\d{5,}$/.test(id)) return "";
      const pageUrl = new URL("https://www.facebook.com/profile.php");
      pageUrl.searchParams.set("id", id);
      return pageUrl.toString();
    }

    if (parts[0] === "pages") {
      if (parts[1] === "category") return "";
      const numericIndex = parts.findIndex((part, index) => index > 0 && /^\d{5,}$/.test(part));
      if (numericIndex < 0) return "";
      url.search = "";
      url.pathname = `/${parts.slice(0, numericIndex + 1).map(encodeURIComponent).join("/")}`;
      return url.toString().replace(/\/$/, "");
    }

    if (BLOCKED_PAGE_SEGMENTS.has(parts[0])) return "";
    if (parts.some((part) => /^(groups|permalink|story\.php)$/i.test(part))) return "";

    const childIndex = parts.findIndex((part, index) => index > 0 && PAGE_CHILD_SEGMENTS.has(part.toLowerCase()));
    const keepParts = childIndex > 0 ? parts.slice(0, childIndex) : parts.slice(0, 1);
    const vanity = keepParts[0] || "";
    if (!/^[a-z0-9._-]{2,}$/i.test(vanity)) return "";

    url.search = "";
    url.pathname = `/${keepParts.map(encodeURIComponent).join("/")}`;
    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return "";
  }
}

function extractFacebookPageId(input = {}, text = "") {
  const direct = cleanText(input.pageId || input.page_id || input.facebookPageId || input.facebook_page_id);
  if (/^\d{5,}$/.test(direct)) return direct;

  const pageUrl = normalizeFacebookPageUrl(input.pageUrl || input.facebookPageUrl || input.url || "");
  if (pageUrl) {
    try {
      const url = new URL(pageUrl);
      const idParam = url.searchParams.get("id");
      if (idParam && /^\d{5,}$/.test(idParam)) return idParam;
      const numeric = url.pathname.split("/").filter(Boolean).reverse().find((part) => /^\d{5,}$/.test(part));
      if (numeric) return numeric;
    } catch (_) {}
  }

  const match = String(text || JSON.stringify(input || "")).match(/\b(?:pageID|page_id|profile_id|entity_id)\b\D{0,32}(\d{5,})/i);
  return match ? match[1] : "";
}

function normalizeImageUrl(value) {
  const text = decodeLooseText(value);
  if (!/^https?:\/\//i.test(text)) return "";
  try {
    const url = new URL(text);
    url.hash = "";
    return url.toString();
  } catch (_) {
    return "";
  }
}

function normalizeDetailRows(value) {
  const rows = [];
  const seen = new Set();
  for (const item of Array.isArray(value) ? value : valuesFrom(value)) {
    const label = cleanText(item?.label || item?.key || item?.name || "");
    const rawValue = cleanText(item?.value || item?.text || item?.href || item);
    if (!rawValue) continue;
    const key = cleanText(item?.key || label || "detail").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    const dedupeKey = `${key}:${rawValue}`.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    rows.push({ key: key || "detail", label: label || "Detail", value: rawValue });
  }
  return rows;
}

function normalizeDetails(details, detailRows) {
  const output = {};
  if (details && typeof details === "object" && !Array.isArray(details)) {
    for (const [key, value] of Object.entries(details)) {
      const cleanKey = cleanText(key).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      const values = uniqueStrings(valuesFrom(value));
      if (cleanKey && values.length) output[cleanKey] = values;
    }
  }

  for (const row of normalizeDetailRows(detailRows)) {
    if (!output[row.key]) output[row.key] = [];
    output[row.key] = uniqueStrings([...output[row.key], row.value]);
  }

  return output;
}

function firstDetail(details, keys) {
  for (const key of keys) {
    const value = firstNonEmpty(details?.[key] || []);
    if (value) return value;
  }
  return "";
}

function normalizePage(input = {}) {
  if (!input || typeof input !== "object") return null;

  const detailRows = normalizeDetailRows(input.detailRows || input.detailsRows || input.detail_rows);
  const details = normalizeDetails(input.details, detailRows);
  const emailAddresses = uniqueStrings([
    input.email,
    input.emailAddress,
    input.email_address,
    firstDetail(details, ["email"]),
    ...valuesFrom(input.emailAddresses || input.emails || input.allEmails),
  ])
    .map(normalizeEmail)
    .filter(Boolean);
  const contactNumbers = uniqueStrings([
    input.phoneNumber,
    input.phone,
    input.telephone,
    input.mobile,
    firstDetail(details, ["phone"]),
    ...valuesFrom(input.contactNumbers || input.phoneNumbers || input.allPhoneNumbers),
  ])
    .map(normalizePhoneDisplay)
    .filter(Boolean);
  const pageUrl = normalizeFacebookPageUrl(input.pageUrl || input.facebookPageUrl || input.url || input["Facebook Page URL"]);
  const pageId = extractFacebookPageId(input);
  const rawLinks = uniqueStrings([
    input.website,
    input.websiteUrl,
    input.web,
    input.whatsapp,
    input.messengerLink,
    input.mapLocationLink,
    firstDetail(details, ["website"]),
    ...valuesFrom(input.contactLinks || input.contact_links || input.links || input.allLinks),
  ]);
  const contactLinks = uniqueStrings(rawLinks.map(normalizeContactLink).filter(Boolean));
  const website = firstNonEmpty([
    input.website,
    input.websiteUrl,
    firstDetail(details, ["website"]),
    ...contactLinks,
  ].map(normalizeExternalUrl).filter(isPrimaryWebsiteUrl));
  const allLinks = uniqueStrings([
    pageUrl,
    website,
    ...contactLinks,
    ...valuesFrom(input.allLinks || input.links),
  ].map((value) => normalizeContactLink(value) || normalizeFacebookPageUrl(value)).filter(Boolean));
  const imageUrls = uniqueStrings([
    input.profileImageUrl,
    input.mainImageUrl,
    input.imageUrl,
    input.coverImageUrl,
    ...valuesFrom(input.imageUrls || input.images),
  ].map(normalizeImageUrl).filter(Boolean));
  const scrapedAt = cleanText(input.scrapedAt || input.scraped_at) || nowIso();
  const followersCount = firstNonEmpty([
    input.followersCount,
    input.followers,
    input.followers_count,
    input.followerLikeCount,
    firstDetail(details, ["followers"]),
  ]);
  const likesCount = firstNonEmpty([
    input.likesCount,
    input.likes,
    input.likes_count,
    firstDetail(details, ["likes"]),
  ]);
  const reviewsCount = firstNonEmpty([
    input.reviewsCount,
    input.reviews,
    input.reviews_count,
    firstDetail(details, ["reviews"]),
  ]);

  const page = {
    id: cleanText(input.id),
    pageName: cleanText(input.pageName || input.name || input.title || input["Page Name"]),
    pageUrl,
    pageId,
    email: emailAddresses[0] || "",
    emailAddresses,
    phoneNumber: contactNumbers[0] || "",
    contactNumbers,
    website,
    websiteDomain: websiteDomain(website),
    contactLinks,
    allLinks,
    whatsapp: cleanText(input.whatsapp || firstDetail(details, ["whatsapp"])),
    messengerLink: cleanText(input.messengerLink || input.messenger || firstDetail(details, ["messenger"])),
    mapLocationLink: cleanText(input.mapLocationLink || input.mapLink || firstDetail(details, ["map_location", "directions"])),
    category: cleanText(input.category || input.businessType || firstDetail(details, ["category"])),
    description: cleanText(input.description || input.aboutText || firstDetail(details, ["about", "description"])),
    address: cleanText(input.address || input.fullAddress || input.location || firstDetail(details, ["address", "location"])),
    fullAddress: cleanText(input.fullAddress || input.address || input.location || firstDetail(details, ["address", "location"])),
    location: cleanText(input.location || input.fullAddress || input.address || firstDetail(details, ["location", "address"])),
    city: cleanText(input.city || input.searchCity),
    country: cleanText(input.country || input.searchCountry),
    likesCount: cleanText(likesCount),
    likesNumber: metricNumberValue(input.likesNumber, input.likes_number, likesCount),
    followersCount: cleanText(followersCount),
    followersNumber: metricNumberValue(input.followersNumber, input.followers_number, followersCount),
    reviewsCount: cleanText(reviewsCount),
    reviewsNumber: metricNumberValue(input.reviewsNumber, input.reviews_number, reviewsCount),
    rating: cleanText(input.rating || firstDetail(details, ["rating"])),
    openingHours: cleanText(input.openingHours || input.hours || firstDetail(details, ["hours"])),
    priceRange: cleanText(input.priceRange || firstDetail(details, ["price_range"])),
    servicesText: cleanText(input.servicesText || input.services || firstDetail(details, ["services"])),
    productsText: cleanText(input.productsText || input.products || firstDetail(details, ["products"])),
    profileImageUrl: cleanText(input.profileImageUrl || input.mainImageUrl || input.imageUrl || imageUrls[0]),
    mainImageUrl: cleanText(input.mainImageUrl || input.profileImageUrl || input.imageUrl || imageUrls[0]),
    coverImageUrl: cleanText(input.coverImageUrl || ""),
    imageUrls,
    details,
    detailRows,
    sourceSearchUrl: cleanText(input.sourceSearchUrl || input.searchUrl),
    sourceUrl: cleanText(input.sourceUrl || pageUrl),
    searchKeyword: cleanText(input.searchKeyword || input.keyword),
    searchCountry: cleanText(input.searchCountry || input.country),
    searchCity: cleanText(input.searchCity || input.city),
    scrapedAt,
    source: cleanText(input.source || "facebook_page_search"),
    detailStatus: cleanText(input.detailStatus || input.status),
    detailError: cleanText(input.detailError || input.error),
  };

  if (!page.id) {
    if (page.pageId) page.id = `fb_page_${page.pageId}`;
    else if (page.pageUrl) page.id = `fb_page_url_${stableHash(page.pageUrl)}`;
    else if (page.websiteDomain) page.id = `fb_page_domain_${stableHash(page.websiteDomain)}`;
    else if (page.email) page.id = `fb_page_email_${stableHash(page.email)}`;
    else if (page.phoneNumber) page.id = `fb_page_phone_${stableHash(normalizePhoneKey(page.phoneNumber))}`;
    else page.id = `fb_page_${stableHash(`${page.pageName}:${page.city}:${page.country}`)}`;
  }

  page.extractedFields = facebookPageExtractionFields(page);

  if (!page.pageName && !page.pageUrl && !page.email && !page.phoneNumber && !page.website) return null;
  return page;
}

function pageDedupeKeys(page = {}) {
  const normalized = normalizePage(page);
  if (!normalized) return [];

  const keys = [];
  if (normalized.pageId) keys.push(`id:${normalized.pageId}`);
  if (normalized.pageUrl) keys.push(`url:${normalized.pageUrl.toLowerCase().replace(/\/$/, "")}`);
  if (keys.length) return uniqueStrings(keys);

  if (normalized.email) keys.push(`email:${normalized.email.toLowerCase()}`);
  if (normalized.phoneNumber) keys.push(`phone:${normalizePhoneKey(normalized.phoneNumber)}`);
  if (normalized.websiteDomain) keys.push(`domain:${normalized.websiteDomain}`);
  if (normalized.pageName) keys.push(`name:${normalized.pageName.toLowerCase()}:${normalized.city.toLowerCase()}:${normalized.country.toLowerCase()}`);
  return uniqueStrings(keys.filter(Boolean));
}

function longerText(left, right) {
  const a = cleanText(left);
  const b = cleanText(right);
  return b.length > a.length ? b : a;
}

function mergeDetails(left = {}, right = {}) {
  const output = {};
  for (const source of [left, right]) {
    for (const [key, values] of Object.entries(source || {})) {
      output[key] = uniqueStrings([...(output[key] || []), ...valuesFrom(values)]);
    }
  }
  return output;
}

function mergePages(existing = {}, incoming = {}) {
  const left = normalizePage(existing) || {};
  const right = normalizePage(incoming) || {};
  const details = mergeDetails(left.details, right.details);
  const detailRows = normalizeDetailRows([...(left.detailRows || []), ...(right.detailRows || [])]);
  const emailAddresses = uniqueStrings([...(left.emailAddresses || []), ...(right.emailAddresses || [])]).map(normalizeEmail).filter(Boolean);
  const contactNumbers = uniqueStrings([...(left.contactNumbers || []), ...(right.contactNumbers || [])]).map(normalizePhoneDisplay).filter(Boolean);
  const contactLinks = uniqueStrings([...(left.contactLinks || []), ...(right.contactLinks || [])]);
  const allLinks = uniqueStrings([...(left.allLinks || []), ...(right.allLinks || []), ...contactLinks]);
  const imageUrls = uniqueStrings([...(left.imageUrls || []), ...(right.imageUrls || [])]);

  return normalizePage({
    ...left,
    ...right,
    id: left.id || right.id,
    pageName: right.pageName || left.pageName,
    pageUrl: left.pageUrl || right.pageUrl,
    pageId: left.pageId || right.pageId,
    email: right.email || left.email || emailAddresses[0],
    emailAddresses,
    phoneNumber: right.phoneNumber || left.phoneNumber || contactNumbers[0],
    contactNumbers,
    website: right.website || left.website,
    contactLinks,
    allLinks,
    whatsapp: right.whatsapp || left.whatsapp,
    messengerLink: right.messengerLink || left.messengerLink,
    mapLocationLink: right.mapLocationLink || left.mapLocationLink,
    category: right.category || left.category,
    description: longerText(left.description, right.description),
    address: longerText(left.address, right.address),
    fullAddress: longerText(left.fullAddress, right.fullAddress),
    location: longerText(left.location, right.location),
    city: right.city || left.city,
    country: right.country || left.country,
    likesCount: right.likesCount || left.likesCount,
    likesNumber: right.likesNumber ?? left.likesNumber,
    followersCount: right.followersCount || left.followersCount,
    followersNumber: right.followersNumber ?? left.followersNumber,
    reviewsCount: right.reviewsCount || left.reviewsCount,
    reviewsNumber: right.reviewsNumber ?? left.reviewsNumber,
    rating: right.rating || left.rating,
    openingHours: right.openingHours || left.openingHours,
    priceRange: right.priceRange || left.priceRange,
    servicesText: longerText(left.servicesText, right.servicesText),
    productsText: longerText(left.productsText, right.productsText),
    profileImageUrl: right.profileImageUrl || left.profileImageUrl,
    mainImageUrl: right.mainImageUrl || left.mainImageUrl,
    coverImageUrl: right.coverImageUrl || left.coverImageUrl,
    imageUrls,
    details,
    detailRows,
    sourceSearchUrl: right.sourceSearchUrl || left.sourceSearchUrl,
    sourceUrl: right.sourceUrl || left.sourceUrl,
    searchKeyword: right.searchKeyword || left.searchKeyword,
    searchCountry: right.searchCountry || left.searchCountry,
    searchCity: right.searchCity || left.searchCity,
    scrapedAt: right.scrapedAt || left.scrapedAt,
    source: right.source || left.source,
    detailStatus: right.detailStatus || left.detailStatus,
    detailError: right.detailError || left.detailError,
  });
}

function dedupePages(pages) {
  const rows = [];
  const keyToIndex = new Map();

  for (const raw of pages || []) {
    const page = normalizePage(raw);
    if (!page) continue;

    const keys = pageDedupeKeys(page);
    const matchIndex = keys.map((key) => keyToIndex.get(key)).find((index) => index !== undefined);

    if (matchIndex === undefined) {
      rows.push(page);
      pageDedupeKeys(page).forEach((key) => keyToIndex.set(key, rows.length - 1));
      continue;
    }

    rows[matchIndex] = mergePages(rows[matchIndex], page);
    pageDedupeKeys(rows[matchIndex]).forEach((key) => keyToIndex.set(key, matchIndex));
  }

  return rows;
}

function facebookPageExtractionFields(page = {}) {
  const value = (item) => {
    const text = cleanText(item);
    return text || null;
  };

  return {
    pageName: value(page.pageName || page.name),
    category: value(page.category),
    aboutText: value(page.description || page.aboutText),
    websiteUrl: value(page.website || page.websiteUrl),
    emailAddress: value(page.email || page.emailAddress),
    phoneNumber: value(page.phoneNumber || page.phone),
    physicalAddress: value(page.fullAddress || page.address || page.location),
    followersCount: value(page.followersCount || page.followers),
    likesCount: value(page.likesCount || page.likes),
    followerLikeCount: value([page.followersCount || page.followers, page.likesCount || page.likes].filter(Boolean).join(" | ")),
  };
}

function pageExportRow(page = {}) {
  const normalized = normalizePage(page) || {};
  return {
    page_name: normalized.pageName || "",
    facebook_page_url: normalized.pageUrl || "",
    page_id: normalized.pageId || "",
    email: normalized.email || "",
    all_emails: (normalized.emailAddresses || []).join(" | "),
    website: normalized.website || "",
    contact_links: (normalized.contactLinks || []).join(" | "),
    phone_number: normalized.phoneNumber || "",
    all_phone_numbers: (normalized.contactNumbers || []).join(" | "),
    address: normalized.fullAddress || normalized.address || normalized.location || "",
    city: normalized.city || "",
    country: normalized.country || "",
    category: normalized.category || "",
    followers_count: normalized.followersCount || "",
    followers_number: normalized.followersNumber ?? "",
    likes_count: normalized.likesCount || "",
    likes_number: normalized.likesNumber ?? "",
    profile_image_url: normalized.profileImageUrl || normalized.mainImageUrl || "",
    main_image_url: normalized.mainImageUrl || normalized.profileImageUrl || "",
    image_urls: (normalized.imageUrls || []).join(" | "),
    description: normalized.description || "",
    whatsapp: normalized.whatsapp || "",
    messenger_link: normalized.messengerLink || "",
    map_location_link: normalized.mapLocationLink || "",
    rating: normalized.rating || "",
    reviews_count: normalized.reviewsCount || "",
    reviews_number: normalized.reviewsNumber ?? "",
    opening_hours: normalized.openingHours || "",
    price_range: normalized.priceRange || "",
    services: normalized.servicesText || "",
    products: normalized.productsText || "",
    source_search_url: normalized.sourceSearchUrl || "",
    source_url: normalized.sourceUrl || "",
    detail_status: normalized.detailStatus || "",
    detail_error: normalized.detailError || "",
    scraped_at: normalized.scrapedAt || "",
  };
}

function exportPages(filePath, pages, format) {
  const records = dedupePages(pages || []);
  const safeFormat = ["csv", "json", "xlsx"].includes(format) ? format : "csv";

  if (safeFormat === "json") {
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), "utf8");
    return;
  }

  const rows = records.map(pageExportRow);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  if (safeFormat === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Facebook Pages");
    XLSX.writeFile(workbook, filePath);
    return;
  }

  fs.writeFileSync(filePath, XLSX.utils.sheet_to_csv(worksheet), "utf8");
}

module.exports = {
  cleanText,
  dedupePages,
  exportPages,
  extractFacebookPageId,
  facebookPageExtractionFields,
  isPrimaryWebsiteUrl,
  mergePages,
  normalizeContactLink,
  normalizeDetailRows,
  normalizeEmail,
  normalizeExternalUrl,
  normalizeFacebookPageUrl,
  normalizePage,
  normalizePhoneDisplay,
  normalizePhoneKey,
  pageDedupeKeys,
  pageExportRow,
  parseMetricCount,
  uniqueStrings,
  websiteDomain,
};
