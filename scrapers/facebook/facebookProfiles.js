const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const {
  extractProfileId,
  makeProfileId,
  normalizeProfileUrl,
  normalizeUrl,
  nowIso,
  validateFacebookGroupUrl,
} = require("./facebookUtils");

const PROFILE_STATUSES = new Set(["new", "ready", "messaged", "failed", "skipped", "removed"]);
const MESSAGE_STATUSES = new Set(["not_sent", "queued", "sending", "sent", "failed", "skipped"]);

function readProfiles(_userDataPath) {
  return [];
}

function writeProfiles(_userDataPath, profiles) {
  // Profile persistence is disabled; exportProfiles is the only profile data disk write.
  const normalized = dedupeProfiles((profiles || []).map(normalizeProfile).filter(Boolean));
  return normalized;
}

function normalizeProfile(input = {}) {
  let profileUrl = normalizeProfileUrl(input.profileUrl || input.profile_url || input.url || input["Profile URL"]);
  const rawProfileId = String(input.profileId || input.profile_id || extractProfileId(profileUrl) || "").trim();
  const profileId = /^\d{3,}$/.test(rawProfileId) ? rawProfileId : "";
  if (!profileUrl && profileId) {
    profileUrl = normalizeProfileUrl(`https://www.facebook.com/profile.php?id=${profileId}`);
  }
  const name = String(input.name || input.Name || input.fullName || input.full_name || "").trim();

  if (!profileUrl && !profileId && !name) return null;

  const groupUrl = normalizeUrl(input.groupUrl || input.group_url || input.group || input["Group URL"]) || "";
  const status = String(input.status || "new").toLowerCase();
  const messageStatus = String(input.messageStatus || input.message_status || "not_sent").toLowerCase();
  const profilePictureUrl = String(
    input.profilePictureUrl ||
      input.profile_picture_url ||
      input.avatar ||
      input.avatarUrl ||
      input.avatar_url ||
      input.picture ||
      input.pictureUrl ||
      input.image ||
      input.imageUrl ||
      input["Avatar"] ||
      input["Avatar URL"] ||
      input["Profile Picture"] ||
      input["Profile Picture URL"] ||
      ""
  ).trim();

  const profile = {
    id: String(input.id || ""),
    name,
    profileUrl,
    profileId,
    profilePictureUrl,
    avatar: profilePictureUrl,
    groupName: String(input.groupName || input.group_name || input.group || "").trim(),
    groupUrl,
    status: PROFILE_STATUSES.has(status) ? status : "new",
    messageStatus: MESSAGE_STATUSES.has(messageStatus) ? messageStatus : "not_sent",
    lastMessageAt: input.lastMessageAt || input.last_message_at || null,
    messageError: String(input.messageError || input.message_error || "").trim(),
    notes: String(input.notes || input.Notes || "").trim(),
    collectedAt: input.collectedAt || input.collected_at || nowIso(),
    source: String(input.source || "facebook_group"),
  };

  profile.id = profile.id || makeProfileId(profile);
  return profile;
}

function dedupeKey(profile) {
  if (profile.profileId) return `id:${profile.profileId}`;
  if (profile.profileUrl) return `url:${profile.profileUrl.toLowerCase()}`;
  return `fallback:${profile.id}`;
}

function mergeProfiles(existing, incoming) {
  return {
    ...existing,
    ...incoming,
    id: existing.id || incoming.id,
    name: incoming.name || existing.name,
    profileUrl: incoming.profileUrl || existing.profileUrl,
    profileId: incoming.profileId || existing.profileId,
    profilePictureUrl: incoming.profilePictureUrl || existing.profilePictureUrl,
    avatar: incoming.avatar || incoming.profilePictureUrl || existing.avatar || existing.profilePictureUrl,
    groupName: incoming.groupName || existing.groupName,
    groupUrl: incoming.groupUrl || existing.groupUrl,
    status: existing.status === "messaged" ? existing.status : incoming.status || existing.status,
    messageStatus:
      existing.messageStatus && existing.messageStatus !== "not_sent"
        ? existing.messageStatus
        : incoming.messageStatus || existing.messageStatus,
    lastMessageAt: existing.lastMessageAt || incoming.lastMessageAt || null,
    messageError: existing.messageError || incoming.messageError || "",
    notes: existing.notes || incoming.notes || "",
    collectedAt: existing.collectedAt || incoming.collectedAt || nowIso(),
  };
}

function dedupeProfiles(profiles) {
  const byKey = new Map();
  for (const raw of profiles || []) {
    const profile = normalizeProfile(raw);
    if (!profile) continue;
    const key = dedupeKey(profile);
    if (byKey.has(key)) {
      byKey.set(key, mergeProfiles(byKey.get(key), profile));
    } else {
      byKey.set(key, profile);
    }
  }
  return Array.from(byKey.values());
}

function upsertProfiles(userDataPath, incomingProfiles) {
  const existing = readProfiles(userDataPath);
  const existingMap = new Map(existing.map((profile) => [dedupeKey(profile), profile]));
  let added = 0;
  let updated = 0;
  let duplicates = 0;

  for (const raw of incomingProfiles || []) {
    const profile = normalizeProfile(raw);
    if (!profile) continue;
    const key = dedupeKey(profile);
    if (existingMap.has(key)) {
      duplicates += 1;
      existingMap.set(key, mergeProfiles(existingMap.get(key), profile));
      updated += 1;
    } else {
      existingMap.set(key, profile);
      added += 1;
    }
  }

  const profiles = writeProfiles(userDataPath, Array.from(existingMap.values()));
  return { profiles, added, updated, duplicates };
}

function removeProfiles(userDataPath, ids) {
  const idSet = new Set(ids || []);
  const profiles = readProfiles(userDataPath).filter((profile) => !idSet.has(profile.id));
  writeProfiles(userDataPath, profiles);
  return profiles;
}

function replaceProfiles(userDataPath, profiles) {
  return writeProfiles(userDataPath, profiles);
}

function keyFromHeader(header) {
  return String(header || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const HEADER_MAP = {
  name: "name",
  full_name: "name",
  profile_name: "name",
  facebook_name: "name",
  profile_url: "profileUrl",
  facebook_url: "profileUrl",
  facebook_link: "profileUrl",
  profile_link: "profileUrl",
  url: "profileUrl",
  link: "profileUrl",
  avatar: "profilePictureUrl",
  avatar_url: "profilePictureUrl",
  profile_picture: "profilePictureUrl",
  profile_picture_url: "profilePictureUrl",
  photo_url: "profilePictureUrl",
  picture: "profilePictureUrl",
  image: "profilePictureUrl",
  image_url: "profilePictureUrl",
  profile_id: "profileId",
  facebook_id: "profileId",
  id: "profileId",
  group: "groupName",
  group_name: "groupName",
  group_url: "groupUrl",
  status: "status",
  message_status: "messageStatus",
  notes: "notes",
};

function mapImportedRow(row) {
  const mapped = {};
  for (const [key, value] of Object.entries(row || {})) {
    const target = HEADER_MAP[keyFromHeader(key)];
    if (target) mapped[target] = value;
  }
  return normalizeProfile(mapped);
}

function readImportRows(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".json") {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : Array.isArray(parsed.profiles) ? parsed.profiles : [];
  }

  if (ext === ".csv" || ext === ".xlsx" || ext === ".xls") {
    const workbook = XLSX.readFile(filePath, { cellDates: false, raw: false });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return [];
    return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
  }

  throw new Error("Unsupported file type. Use CSV, XLSX, XLS, or JSON.");
}

function importProfiles(_userDataPath, filePaths) {
  const files = Array.isArray(filePaths) ? filePaths : [filePaths];
  const imported = [];
  let totalRows = 0;
  let invalid = 0;

  for (const filePath of files.filter(Boolean)) {
    const rows = readImportRows(filePath);
    totalRows += rows.length;
    for (const row of rows) {
      const profile = mapImportedRow(row);
      const hasProfileUrl = profile?.profileUrl && normalizeUrl(profile.profileUrl);
      const hasProfileId = profile?.profileId;
      if (!profile || (!hasProfileUrl && !hasProfileId)) {
        invalid += 1;
        continue;
      }
      imported.push(profile);
    }
  }

  const profiles = dedupeProfiles(imported);

  return {
    totalRows,
    imported: profiles.length,
    duplicates: Math.max(0, imported.length - profiles.length),
    invalid,
    profiles,
  };
}

function exportProfiles(filePath, profiles, format) {
  const rows = (profiles || []).map((profile) => ({
    name: profile.name || "",
    avatar: profile.profilePictureUrl || profile.avatar || "",
    profile_url: profile.profileUrl || "",
    profile_id: profile.profileId || "",
    group: profile.groupName || "",
    group_url: profile.groupUrl || "",
    status: profile.status || "",
    message_status: profile.messageStatus || "",
    last_message_at: profile.lastMessageAt || "",
    message_error: profile.messageError || "",
    notes: profile.notes || "",
    collected_at: profile.collectedAt || "",
    source: profile.source || "",
  }));

  if (format === "json") {
    fs.writeFileSync(filePath, JSON.stringify(rows, null, 2), "utf8");
    return;
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  if (format === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Facebook Profiles");
    XLSX.writeFile(workbook, filePath);
    return;
  }

  const csv = XLSX.utils.sheet_to_csv(worksheet);
  fs.writeFileSync(filePath, csv, "utf8");
}

function buildCollectedProfile(raw, group) {
  const profileId = String(raw.profileId || extractProfileId(raw.profileUrl) || "").trim();
  const profileUrl =
    normalizeProfileUrl(raw.profileUrl) ||
    (profileId ? normalizeProfileUrl(`https://www.facebook.com/profile.php?id=${profileId}`) : "");
  const profilePictureUrl = raw.profilePictureUrl || raw.avatar || raw.avatarUrl || "";
  return normalizeProfile({
    name: raw.name,
    profileUrl,
    profileId,
    profilePictureUrl,
    avatar: profilePictureUrl,
    groupName: group.groupName,
    groupUrl: validateFacebookGroupUrl(group.groupUrl).normalized || group.groupUrl,
    status: "new",
    messageStatus: "not_sent",
    collectedAt: nowIso(),
    source: "facebook_group",
  });
}

module.exports = {
  buildCollectedProfile,
  dedupeProfiles,
  exportProfiles,
  importProfiles,
  normalizeProfile,
  readProfiles,
  removeProfiles,
  replaceProfiles,
  upsertProfiles,
};
