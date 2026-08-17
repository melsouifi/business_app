const crypto = require("crypto");

const FACEBOOK_HOST_RE = /(^|\.)facebook\.com$/i;
const BLOCKED_PROFILE_SEGMENTS = new Set([
  "about",
  "ads",
  "bookmarks",
  "business",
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
  "pages",
  "photo",
  "photos",
  "plugins",
  "privacy",
  "profile.php",
  "reel",
  "search",
  "settings",
  "share",
  "stories",
  "watch",
]);

function nowIso() {
  return new Date().toISOString();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stableHash(value) {
  return crypto.createHash("sha1").update(String(value || "")).digest("hex");
}

function cleanUrlInput(value) {
  let text = String(value || "").trim();
  if (!text) return "";

  const facebookUrlMatch = text.match(/https?:\/\/(?:[a-z0-9-]+\.)?facebook\.com\/[^\s"'<>]+/i);
  if (facebookUrlMatch) {
    text = facebookUrlMatch[0];
  } else {
    const hrefMatch = text.match(/href\s*=\s*["']([^"']+)["']/i);
    if (hrefMatch) text = hrefMatch[1];
  }

  return text
    .replace(/^[\s"'`<([{]+/g, "")
    .replace(/[\s"'`>)}\],;]+$/g, "")
    .trim();
}

function facebookUrlCandidate(value) {
  const text = cleanUrlInput(value);
  if (!text) return "";

  if (/^https?:\/\//i.test(text)) return text;
  if (/^(?:www\.|m\.|mobile\.)?facebook\.com\//i.test(text)) return `https://${text}`;
  if (text.startsWith("/")) return text;
  if (/^(?:groups\/|profile\.php\?|people\/)/i.test(text)) return `/${text}`;

  return "";
}

function isSafeVanityProfileSegment(value) {
  const segment = String(value || "").trim();
  return /^[a-z0-9.]{5,}$/i.test(segment) && !segment.startsWith(".") && !segment.endsWith(".") && !segment.includes("..");
}

function normalizeUrl(value) {
  const candidate = facebookUrlCandidate(value);
  if (!candidate) return "";

  try {
    const url = new URL(candidate, "https://www.facebook.com");
    if (!FACEBOOK_HOST_RE.test(url.hostname)) return "";
    url.hostname = "www.facebook.com";

    const removeParams = [
      "__cft__",
      "__tn__",
      "mibextid",
      "ref",
      "refid",
      "paipv",
      "eav",
      "fref",
      "locale",
    ];
    removeParams.forEach((param) => url.searchParams.delete(param));
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return "";
  }
}

function normalizeProfileUrl(value) {
  const normalized = normalizeUrl(value);
  if (!normalized) return "";

  try {
    const url = new URL(normalized);
    const parts = url.pathname.split("/").filter(Boolean);

    const groupUserIndex = parts.findIndex((part) => part === "user");
    const groupUserId = groupUserIndex >= 0 ? parts[groupUserIndex + 1] : "";
    if (parts[0] === "groups" && /^\d{3,}$/.test(groupUserId || "")) {
      url.search = "";
      url.pathname = `/groups/${parts[1]}/user/${groupUserId}`;
      return url.toString().replace(/\/$/, "");
    }

    if (parts[0] === "profile.php") {
      const id = url.searchParams.get("id");
      if (!id || !/^\d{3,}$/.test(id)) return "";
      const profile = new URL("https://www.facebook.com/profile.php");
      profile.searchParams.set("id", id);
      return profile.toString();
    }

    if (parts[0] === "people") {
      if (!parts[1]) return "";
      url.search = "";
      return url.toString().replace(/\/$/, "");
    }

    if (!parts.length || BLOCKED_PROFILE_SEGMENTS.has(parts[0]) || parts.includes("posts")) {
      return "";
    }

    if (!isSafeVanityProfileSegment(parts[0]) || parts.some((part) => BLOCKED_PROFILE_SEGMENTS.has(part))) {
      return "";
    }

    url.search = "";
    url.pathname = `/${parts[0]}`;
    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return "";
  }
}

function validateFacebookGroupUrl(value) {
  const normalized = normalizeUrl(value);
  if (!normalized) {
    return { valid: false, normalized: "", error: "Enter a valid Facebook URL." };
  }

  try {
    const url = new URL(normalized);
    const parts = url.pathname.split("/").filter(Boolean);
    const isGroup = parts[0] === "groups" && Boolean(parts[1]);
    if (!isGroup) {
      return {
        valid: false,
        normalized,
        error: "Enter a Facebook group URL like https://www.facebook.com/groups/example.",
      };
    }
    return { valid: true, normalized, error: "" };
  } catch (_) {
    return { valid: false, normalized: "", error: "Enter a valid Facebook group URL." };
  }
}

function toMembersUrl(groupUrl) {
  const normalized = normalizeUrl(groupUrl);
  const url = new URL(normalized);
  const parts = url.pathname.split("/").filter(Boolean);
  const groupKey = parts[1];
  return `https://www.facebook.com/groups/${groupKey}/members`;
}

function extractProfileId(profileUrl) {
  const normalized = normalizeProfileUrl(profileUrl);
  if (!normalized) return "";

  try {
    const url = new URL(normalized);
    const idFromQuery = url.searchParams.get("id");
    if (idFromQuery && /^\d{3,}$/.test(idFromQuery)) return idFromQuery;

    const parts = url.pathname.split("/").filter(Boolean);
    const groupUserIndex = parts.findIndex((part) => part === "user");
    const groupUserId = groupUserIndex >= 0 ? parts[groupUserIndex + 1] : "";
    if (parts[0] === "groups" && /^\d{3,}$/.test(groupUserId || "")) return groupUserId;

    if (parts[0] === "profile.php") return "";
    if (parts[0] === "people" && parts[2] && /^\d{3,}$/.test(parts[2])) return parts[2];
    return "";
  } catch (_) {
    return "";
  }
}

function isFacebookProfileUrl(value) {
  const normalized = normalizeProfileUrl(value);
  if (!normalized) return false;

  try {
    const url = new URL(normalized);
    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length) return false;

    const groupUserIndex = parts.findIndex((part) => part === "user");
    const groupUserId = groupUserIndex >= 0 ? parts[groupUserIndex + 1] : "";
    if (parts[0] === "groups" && /^\d{3,}$/.test(groupUserId || "")) return true;

    if (parts[0] === "profile.php") return Boolean(url.searchParams.get("id"));
    if (parts[0] === "people") return parts.length >= 2;

    return !BLOCKED_PROFILE_SEGMENTS.has(parts[0]) && !parts.includes("groups") && !parts.includes("posts");
  } catch (_) {
    return false;
  }
}

function makeProfileId(profile) {
  const profileId = profile.profileId || extractProfileId(profile.profileUrl);
  if (profileId) return `fb_${profileId}`;

  const url = normalizeProfileUrl(profile.profileUrl);
  if (url) return `url_${stableHash(url)}`;

  return `profile_${stableHash(`${profile.name || ""}:${profile.groupUrl || ""}`)}`;
}

function firstName(fullName) {
  return String(fullName || "").trim().split(/\s+/).filter(Boolean)[0] || "";
}

function personalizeMessage(template, profile) {
  const fullName = String(profile.name || "").trim();
  return String(template || "")
    .replace(/\{first_name\}/gi, firstName(fullName) || fullName || "there")
    .replace(/\{full_name\}/gi, fullName || "there")
    .replace(/\{name\}/gi, firstName(fullName) || fullName || "there");
}

function isLikelySessionExpiredText(text) {
  const lower = String(text || "").toLowerCase();
  return (
    lower.includes("log into facebook") ||
    lower.includes("log in to facebook") ||
    lower.includes("log into messenger") ||
    lower.includes("log in to messenger") ||
    lower.includes("you must log in") ||
    lower.includes("session expired") ||
    lower.includes("your session has expired")
  );
}

module.exports = {
  extractProfileId,
  firstName,
  isFacebookProfileUrl,
  isLikelySessionExpiredText,
  makeProfileId,
  normalizeProfileUrl,
  normalizeUrl,
  nowIso,
  personalizeMessage,
  sleep,
  stableHash,
  toMembersUrl,
  validateFacebookGroupUrl,
};
