const { buildCollectedProfile } = require("./facebookProfiles");
const {
  extractProfileId,
  isFacebookProfileUrl,
  isLikelySessionExpiredText,
  normalizeProfileUrl,
  sleep,
  toMembersUrl,
  validateFacebookGroupUrl,
} = require("./facebookUtils");

function readLimit(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function isAccessProblem(text) {
  const lower = String(text || "").toLowerCase();
  return (
    lower.includes("this content isn't available") ||
    lower.includes("this content is not available") ||
    lower.includes("this page isn't available") ||
    lower.includes("this page is not available") ||
    lower.includes("this group isn't available") ||
    lower.includes("this group is not available") ||
    lower.includes("you can't access this group") ||
    lower.includes("you do not have permission")
  );
}

function cleanMemberName(value) {
  const lines = String(value || "")
    .replace(/\u00a0/g, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const text = lines[0] || "";
  return text
    .replace(/^View\s+/i, "")
    .replace(/^Profile picture of\s+/i, "")
    .replace(/\s+(?:profile|profile picture)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isUsefulMemberName(value) {
  const name = cleanMemberName(value);
  if (!name || name.length < 2 || name.length > 120) return false;
  if (!/[A-Za-z\u00C0-\uFFFF]/.test(name)) return false;
  if (/^(facebook|home|groups|members|invite|joined|join group|message|more|search|see more|people)$/i.test(name)) {
    return false;
  }
  if (/^(admin|moderator|new member|member|pending|invited|mutual friends?)$/i.test(name)) return false;
  return true;
}

function normalizeRawMember(raw = {}) {
  const profileUrl = normalizeProfileUrl(raw.profileUrl || raw.url || raw.profile_url || raw.link);
  const rawProfileId = String(raw.profileId || raw.profile_id || raw.id || extractProfileId(profileUrl) || "").trim();
  const profileId = /^\d{3,}$/.test(rawProfileId) ? rawProfileId : "";
  const fallbackProfileUrl = profileId ? normalizeProfileUrl(`https://www.facebook.com/profile.php?id=${profileId}`) : "";
  const name = cleanMemberName(raw.name || raw.fullName || raw.full_name || raw.title);
  const profilePictureUrl = String(
    raw.profilePictureUrl || raw.profile_picture_url || raw.avatar || raw.avatarUrl || raw.avatar_url || ""
  ).trim();

  if (!isUsefulMemberName(name) || (!profileUrl && !fallbackProfileUrl)) return null;

  return {
    name,
    profileUrl: profileUrl || fallbackProfileUrl,
    profileId,
    profilePictureUrl,
    avatar: profilePictureUrl,
  };
}

function rawProfileKey(raw = {}) {
  const normalized = normalizeRawMember(raw);
  if (!normalized) return "";
  if (normalized.profileId) return `id:${normalized.profileId}`;
  return `url:${normalized.profileUrl.toLowerCase()}`;
}

function mergeRawMembers(existing, incoming) {
  return {
    ...existing,
    ...incoming,
    name: incoming.name || existing.name,
    profileUrl: incoming.profileUrl || existing.profileUrl,
    profileId: incoming.profileId || existing.profileId,
    profilePictureUrl: incoming.profilePictureUrl || existing.profilePictureUrl,
    avatar: incoming.avatar || incoming.profilePictureUrl || existing.avatar || existing.profilePictureUrl,
  };
}

function addRawMember(target, raw) {
  const normalized = normalizeRawMember(raw);
  if (!normalized) return false;

  const key = normalized.profileId ? `id:${normalized.profileId}` : `url:${normalized.profileUrl.toLowerCase()}`;
  target.set(key, target.has(key) ? mergeRawMembers(target.get(key), normalized) : normalized);
  return true;
}

function collectedProfileKey(profile = {}) {
  if (profile.profileId) return `id:${profile.profileId}`;
  if (profile.profileUrl) return `url:${profile.profileUrl.toLowerCase()}`;
  return "";
}

function mergeCollectedProfile(existing, incoming) {
  return {
    ...existing,
    ...incoming,
    id: existing.id || incoming.id,
    name: incoming.name || existing.name,
    profileUrl: incoming.profileUrl || existing.profileUrl,
    profileId: incoming.profileId || existing.profileId,
    profilePictureUrl: incoming.profilePictureUrl || existing.profilePictureUrl,
    avatar: incoming.avatar || incoming.profilePictureUrl || existing.avatar || existing.profilePictureUrl,
    collectedAt: existing.collectedAt || incoming.collectedAt,
  };
}

function ingestRawMembers(rawMembers, groupContext, membersByKey, seenCandidateKeys, log, maxProfiles = Number.POSITIVE_INFINITY) {
  let added = 0;
  let updated = 0;
  let duplicates = 0;

  for (const raw of rawMembers || []) {
    if (membersByKey.size >= maxProfiles) break;
    const normalizedRaw = normalizeRawMember(raw);
    if (!normalizedRaw) continue;

    const profile = buildCollectedProfile(normalizedRaw, groupContext);
    if (!profile?.profileUrl) continue;

    const key = collectedProfileKey(profile);
    if (!key) continue;

    const candidateKey = rawProfileKey(normalizedRaw) || key;
    const firstTimeSeen = !seenCandidateKeys.has(candidateKey);
    seenCandidateKeys.add(candidateKey);

    if (membersByKey.has(key)) {
      const existing = membersByKey.get(key);
      const merged = mergeCollectedProfile(existing, profile);
      membersByKey.set(key, merged);
      if (
        (merged.name !== existing.name ||
          merged.profilePictureUrl !== existing.profilePictureUrl ||
          merged.profileUrl !== existing.profileUrl) &&
        firstTimeSeen
      ) {
        updated += 1;
      } else if (firstTimeSeen) {
        duplicates += 1;
      }
      continue;
    }

    membersByKey.set(key, profile);
    added += 1;
    log.info("Facebook profile collected:", profile.profileUrl);
  }

  return { added, updated, duplicates };
}

function pickGraphqlText(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  return value.text || value.name || value.title || "";
}

function pickGraphqlProfileUrl(obj) {
  const candidates = [
    obj.url,
    obj.uri,
    obj.profileUrl,
    obj.profile_url,
    obj.profile_uri,
    obj.profileLink,
    obj.profile_link,
    obj.permalink_url,
    obj.urlRenderer?.url,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeProfileUrl(candidate);
    if (normalized) return normalized;
  }
  return "";
}

function pickGraphqlProfileId(obj, profileUrl) {
  const candidates = [obj.id, obj.uid, obj.userID, obj.user_id, obj.profileID, obj.profile_id, extractProfileId(profileUrl)];
  for (const candidate of candidates) {
    const match = String(candidate || "").match(/^\d{5,}$/);
    if (match) return match[0];
  }
  return "";
}

function isImageUrl(value) {
  return /(?:fbcdn|scontent|\.jpe?g(?:\?|$)|\.png(?:\?|$)|\.webp(?:\?|$))/i.test(String(value || ""));
}

function pickImageUrl(value, depth = 0) {
  if (!value || depth > 5) return "";
  if (typeof value === "string") return isImageUrl(value) ? value : "";
  if (Array.isArray(value)) {
    for (const item of value) {
      const image = pickImageUrl(item, depth + 1);
      if (image) return image;
    }
    return "";
  }
  if (typeof value !== "object") return "";

  for (const key of ["uri", "url", "src"]) {
    if (isImageUrl(value[key])) return value[key];
  }

  for (const key of [
    "profile_picture",
    "profilePicture",
    "profile_picture_for_actor",
    "profilePictureForActor",
    "squareProfilePicture",
    "image",
    "picture",
    "photo",
    "thumbnail",
  ]) {
    const image = pickImageUrl(value[key], depth + 1);
    if (image) return image;
  }

  return "";
}

function isGraphqlMemberCandidate(obj, name, profileUrl, profileId) {
  const type = String(obj.__typename || obj.__isNode || obj.__isProfile || "").toLowerCase();
  if (type.includes("user") || type.includes("member") || type.includes("profile")) return true;
  if (profileUrl || profileId) {
    return Boolean(obj.profile_picture || obj.profilePicture || obj.profile_picture_for_actor || obj.profilePictureForActor);
  }
  return false;
}

function extractMembersFromGraphqlJson(obj, target, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 24) return;

  if (!Array.isArray(obj)) {
    const profileUrl = pickGraphqlProfileUrl(obj);
    const profileId = pickGraphqlProfileId(obj, profileUrl);
    const name = cleanMemberName(pickGraphqlText(obj.name) || pickGraphqlText(obj.title));

    if (isUsefulMemberName(name) && isGraphqlMemberCandidate(obj, name, profileUrl, profileId)) {
      addRawMember(target, {
        id: profileId,
        profileId,
        name,
        profileUrl,
        profilePictureUrl: pickImageUrl(obj),
      });
    }
  }

  if (Array.isArray(obj)) {
    for (const item of obj) extractMembersFromGraphqlJson(item, target, depth + 1);
    return;
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") extractMembersFromGraphqlJson(value, target, depth + 1);
  }
}

function parseFacebookResponseJson(text) {
  const body = String(text || "").replace(/^\s*for\s*\(;;\);/, "").trim();
  if (!body) return [];

  const parsed = [];
  const tryParse = (chunk) => {
    try {
      parsed.push(JSON.parse(chunk));
      return true;
    } catch (_) {
      return false;
    }
  };

  if (tryParse(body)) return parsed;

  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.replace(/^\s*for\s*\(;;\);/, "").trim();
    if (!trimmed || !/^[{[]/.test(trimmed)) continue;
    tryParse(trimmed);
  }

  return parsed;
}

async function extractPageInfo(page) {
  return page
    .evaluate(() => {
      const text = document.body?.innerText || "";
      const title =
        document.querySelector('h1[dir="auto"]')?.textContent?.trim() ||
        document.querySelector("h1")?.textContent?.trim() ||
        document.title?.replace(/\s*\|\s*Facebook\s*$/i, "").trim() ||
        "";
      return { text: text.slice(0, 4000), title };
    })
    .catch(() => ({ text: "", title: "" }));
}

async function collectVisibleMembers(page) {
  const rows = await page
    .evaluate(() => {
      const cleanLines = (value) =>
        String(value || "")
          .replace(/\u00a0/g, " ")
          .split(/\r?\n/)
          .map((line) => line.replace(/\s+/g, " ").trim())
          .filter(Boolean);

      const cleanText = (value) =>
        cleanLines(value)[0]
          ?.replace(/^View\s+/i, "")
          .replace(/^Profile picture of\s+/i, "")
          .replace(/\s+(?:profile|profile picture)$/i, "")
          .replace(/\s+/g, " ")
          .trim() || "";

      const hasUsefulName = (value) => {
        const name = cleanText(value);
        if (!name || name.length < 2 || name.length > 120) return false;
        if (!/[A-Za-z\u00C0-\uFFFF]/.test(name)) return false;
        if (/^(facebook|home|groups|members|invite|joined|join group|message|more|search|see more|people)$/i.test(name)) {
          return false;
        }
        if (/^(admin|moderator|new member|member|pending|invited|mutual friends?)$/i.test(name)) return false;
        return true;
      };

      const blocked = new Set([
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
        "reel",
        "search",
        "settings",
        "share",
        "stories",
        "watch",
      ]);

      const profileInfoFromHref = (href) => {
        try {
          const url = new URL(href, window.location.href);
          if (!/(^|\.)facebook\.com$/i.test(url.hostname)) return null;

          const parts = url.pathname.split("/").filter(Boolean);
          if (!parts.length) return null;

          if (parts[0] === "profile.php") {
            const id = url.searchParams.get("id") || "";
            return id ? { href: url.toString(), profileId: id } : null;
          }

          if (parts[0] === "people" && parts[1]) {
            const id = /^\d{3,}$/.test(parts[2] || "") ? parts[2] : "";
            url.search = "";
            return { href: url.toString(), profileId: id };
          }

          const userIndex = parts.findIndex((part) => part === "user");
          const groupUserId = userIndex >= 0 ? parts[userIndex + 1] : "";
          if (parts[0] === "groups" && /^\d{3,}$/.test(groupUserId || "")) {
            return { href: url.toString(), profileId: groupUserId };
          }

          if (blocked.has(parts[0]) || parts.includes("groups") || parts.includes("posts")) return null;
          url.search = "";
          return { href: url.toString(), profileId: "" };
        } catch (_) {
          return null;
        }
      };

      const imageSrcFrom = (root) => {
        const images = Array.from(root?.querySelectorAll?.("img, image") || []);
        for (const image of images) {
          const src =
            image.currentSrc ||
            image.src ||
            image.getAttribute("src") ||
            image.getAttribute("xlink:href") ||
            image.href?.baseVal ||
            "";
          if (!src || /emoji|static.xx.fbcdn.net\/rsrc/i.test(src)) continue;

          const rect = image.getBoundingClientRect?.();
          if (rect && rect.width < 18 && rect.height < 18) continue;
          if (/(fbcdn|scontent|\.jpe?g(?:\?|$)|\.png(?:\?|$)|\.webp(?:\?|$))/i.test(src)) return src;
        }
        return "";
      };

      const anchors = Array.from(document.querySelectorAll("a[href]"));
      const profiles = [];
      const seen = new Set();

      for (const anchor of anchors) {
        const profileInfo = profileInfoFromHref(anchor.href || anchor.getAttribute("href") || "");
        if (!profileInfo) continue;

        const candidateKey = profileInfo.profileId || profileInfo.href;
        if (seen.has(candidateKey)) continue;

        let container = anchor.closest('[role="listitem"], [role="article"]');
        if (!container) {
          container = anchor;
          for (let i = 0; i < 5 && container?.parentElement; i += 1) {
            container = container.parentElement;
          }
        }

        const relatedProfileAnchors = Array.from(container?.querySelectorAll?.("a[href]") || [])
          .filter((item) => profileInfoFromHref(item.href || item.getAttribute("href") || ""))
          .slice(0, 8);

        const textCandidates = [
          anchor.innerText,
          anchor.textContent,
          anchor.getAttribute("aria-label"),
          anchor.getAttribute("title"),
          ...relatedProfileAnchors.map((item) => item.innerText || item.textContent || item.getAttribute("aria-label") || ""),
          ...Array.from(container?.querySelectorAll?.('strong, span[dir="auto"]') || [])
            .slice(0, 10)
            .map((item) => item.innerText || item.textContent || ""),
        ];

        const name = textCandidates.map(cleanText).find(hasUsefulName) || "";
        if (!name) continue;

        profiles.push({
          name,
          profileUrl: profileInfo.href,
          profileId: profileInfo.profileId,
          profilePictureUrl: imageSrcFrom(container) || imageSrcFrom(anchor),
        });
        seen.add(candidateKey);
      }

      return profiles;
    })
    .catch(() => []);

  return rows
    .map((row) => ({
      ...row,
      name: cleanMemberName(row.name),
      profileUrl: normalizeProfileUrl(row.profileUrl),
      profileId: String(row.profileId || extractProfileId(row.profileUrl) || "").trim(),
    }))
    .filter((row) => row.name && isFacebookProfileUrl(row.profileUrl));
}

async function scrollMembersPage(page) {
  const metrics = await page.evaluate(() => {
    const scrollables = Array.from(document.querySelectorAll("div, main, section"))
      .filter((el) => {
        const style = window.getComputedStyle(el);
        return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 150;
      })
      .sort((a, b) => b.scrollHeight - a.scrollHeight);

    const target = scrollables[0] || document.scrollingElement || document.documentElement;
    const step = Math.max(900, Math.floor(window.innerHeight * 1.15));
    const beforeTop = target.scrollTop;
    target.scrollTop = Math.min(target.scrollHeight, target.scrollTop + step);
    window.scrollTo(0, Math.min(document.documentElement.scrollHeight, window.scrollY + step));

    return {
      beforeTop,
      afterTop: target.scrollTop,
      scrollHeight: target.scrollHeight,
      clientHeight: target.clientHeight,
      atBottom: target.scrollTop + target.clientHeight >= target.scrollHeight - 16,
    };
  });

  await page.mouse.wheel({ deltaY: Math.max(900, Math.floor(900 * 1.2)) }).catch(() => {});
  return metrics;
}

async function clickMoreMembersButton(page) {
  return page
    .evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('div[role="button"], a[role="button"], button'));
      const target = candidates.find((item) => {
        const text = (item.innerText || item.textContent || item.getAttribute("aria-label") || "").trim();
        if (!/^(see|show|view|load)\s+more\b|more members/i.test(text)) return false;
        const rect = item.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      if (!target) return false;
      target.click();
      return true;
    })
    .catch(() => false);
}

async function openMembersSection(page, groupUrl, membersUrl, log) {
  try {
    await page.goto(membersUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    return;
  } catch (err) {
    log.warn("Facebook members URL failed, trying Members tab:", err.message);
  }

  await page.goto(groupUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(2500);

  const clicked = await page
    .evaluate(() => {
      const candidates = Array.from(document.querySelectorAll("a, div[role='tab'], div[role='button']"));
      const target = candidates.find((item) => {
        const text = (item.innerText || item.textContent || item.getAttribute("aria-label") || "").trim();
        const href = item.href || item.getAttribute("href") || "";
        return /^members\b/i.test(text) || /\/members\b/i.test(href);
      });

      if (!target) return false;
      target.click();
      return true;
    })
    .catch(() => false);

  if (!clicked) {
    throw new Error("The Members section could not be found for this group.");
  }

  await sleep(3500);
}

async function collectMembers({
  session,
  groupUrl,
  maxProfiles = 500,
  maxScrolls = 160,
  scrollDelayMs = 1800,
  onProgress,
  shouldStop,
  log,
}) {
  const validation = validateFacebookGroupUrl(groupUrl);
  if (!validation.valid) throw new Error(validation.error);

  await session.ensureLoggedIn();

  const safeMaxProfiles = readLimit(maxProfiles, 500, 1, 5000);
  const safeMaxScrolls = readLimit(maxScrolls, 160, 1, 1000);
  const safeScrollDelay = readLimit(scrollDelayMs, 1800, 750, 10000);
  const staleLimit = Math.min(30, Math.max(12, Math.ceil(safeMaxScrolls * 0.15)));
  const startedAt = Date.now();
  const page = await session.newPage();
  const membersByKey = new Map();
  const seenCandidateKeys = new Set();
  const networkMembers = new Map();
  let duplicates = 0;
  let errors = 0;
  let groupName = "";
  let lastScrollMetrics = null;

  const onResponse = async (response) => {
    try {
      const responseUrl = response.url();
      if (!/facebook\.com\/api\/graphql/i.test(responseUrl)) return;
      if (response.status() < 200 || response.status() >= 300) return;

      const text = await response.text().catch(() => "");
      for (const parsed of parseFacebookResponseJson(text)) {
        extractMembersFromGraphqlJson(parsed, networkMembers);
      }
    } catch (_) {}
  };

  const emit = (status, extra = {}) => {
    onProgress?.({
      status,
      groupName,
      groupUrl: validation.normalized,
      collected: membersByKey.size,
      duplicates,
      errors,
      maxScrolls: safeMaxScrolls,
      elapsedMs: Date.now() - startedAt,
      ...extra,
    });
  };

  try {
    page.on("response", onResponse);
    await page.setViewport({ width: 1365, height: 920 }).catch(() => {});

    log.info("Facebook member collection started:", validation.normalized);
    emit("opening_group");

    await page.goto(validation.normalized, { waitUntil: "domcontentloaded", timeout: 45000 });
    await sleep(2500);

    let info = await extractPageInfo(page);
    groupName = info.title || "Facebook Group";
    if (isLikelySessionExpiredText(info.text)) {
      throw new Error("Facebook session expired. Please log in again.");
    }
    if (isAccessProblem(info.text)) {
      throw new Error("This group could not be accessed. Check the group URL and your Facebook permissions.");
    }

    emit("opening_members");
    await openMembersSection(page, validation.normalized, toMembersUrl(validation.normalized), log);
    await sleep(3000);

    info = await extractPageInfo(page);
    groupName = info.title || groupName;
    if (isLikelySessionExpiredText(info.text)) {
      throw new Error("Facebook session expired. Please log in again.");
    }
    if (isAccessProblem(info.text)) {
      throw new Error("The Members section could not be accessed by this account.");
    }

    let staleScrolls = 0;
    emit("collecting");

    for (let scroll = 0; scroll < safeMaxScrolls && membersByKey.size < safeMaxProfiles; scroll += 1) {
      if (shouldStop?.()) {
        emit("stopped");
        break;
      }

      const before = membersByKey.size;
      const clickedMore = await clickMoreMembersButton(page);
      if (clickedMore) await sleep(1200);

      const visibleMembers = await collectVisibleMembers(page);
      const groupContext = {
        groupName,
        groupUrl: validation.normalized,
      };

      const ingest = ingestRawMembers(
        [...networkMembers.values(), ...visibleMembers],
        groupContext,
        membersByKey,
        seenCandidateKeys,
        log,
        safeMaxProfiles
      );
      duplicates += ingest.duplicates;

      emit("collecting", {
        scrolls: scroll + 1,
        staleScrolls,
        networkCandidates: networkMembers.size,
        visibleCandidates: visibleMembers.length,
        lastScrollAtBottom: Boolean(lastScrollMetrics?.atBottom),
      });

      if (membersByKey.size === before) staleScrolls += 1;
      else staleScrolls = 0;

      if (staleScrolls >= staleLimit) break;
      lastScrollMetrics = await scrollMembersPage(page);
      await sleep(safeScrollDelay);
    }

    const collected = Array.from(membersByKey.values()).slice(0, safeMaxProfiles);
    const stopped = Boolean(shouldStop?.());

    emit(stopped ? "stopped" : "completed", {
      collected: collected.length,
    });

    log.info(
      stopped ? "Facebook member collection stopped" : "Facebook member collection completed",
      { collected: collected.length, duplicates, errors }
    );

    return {
      success: true,
      stopped,
      groupName,
      groupUrl: validation.normalized,
      profiles: collected,
      collectedProfiles: collected,
      stats: {
        collected: collected.length,
        duplicates,
        errors,
        elapsedMs: Date.now() - startedAt,
      },
    };
  } catch (err) {
    errors += 1;
    log.error("Facebook member collection failed:", err.message);
    emit("error", { error: err.message });
    return {
      success: false,
      error: err.message,
      groupName,
      groupUrl: validation.normalized,
      profiles: Array.from(membersByKey.values()).slice(0, safeMaxProfiles),
      stats: {
        collected: Math.min(membersByKey.size, safeMaxProfiles),
        duplicates,
        errors,
        elapsedMs: Date.now() - startedAt,
      },
    };
  } finally {
    try {
      page.off?.("response", onResponse) || page.removeListener?.("response", onResponse);
    } catch (_) {}
    try {
      await page.close();
    } catch (_) {}
  }
}

module.exports = {
  collectMembers,
};
