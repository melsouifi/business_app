const crypto = require("crypto");
const dns = require("dns");
const { EventEmitter } = require("events");
const FormData = require("form-data");
const fs = require("fs");
const http = require("http");
const https = require("https");
const mime = require("mime-types");
const path = require("path");
const XLSX = require("xlsx");

const DEFAULT_API_VERSION = "v26.0";
const MAX_PROCESSED_EVENTS = 2000;
const BYTES_PER_MB = 1024 * 1024;
const MAX_OUTBOUND_IMAGE_BYTES = 5 * BYTES_PER_MB;
const MAX_OUTBOUND_VIDEO_BYTES = 16 * BYTES_PER_MB;
const MAX_OUTBOUND_DOCUMENT_BYTES = 100 * BYTES_PER_MB;
const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const OPT_OUT_WORDS = new Set(["STOP", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"]);
const VALID_MESSAGE_STATUSES = new Set(["queued", "accepted", "sent", "delivered", "read", "failed", "received"]);
const VALID_OPT_IN_STATUSES = new Set(["unknown", "opted_in", "opted_out"]);
const MEDIA_MESSAGE_TYPES = new Set(["image", "document", "audio", "video", "sticker"]);
const OUTBOUND_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
const OUTBOUND_VIDEO_MIME_TYPES = new Set(["video/mp4", "video/3gpp"]);
const OUTBOUND_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "text/csv",
  "text/plain",
]);
const CAMPAIGN_MODES = new Set(["template", "message"]);
const LEAD_STAGES = ["New", "Interested", "Follow Up", "Won", "Lost"];
const CAMPAIGN_STATUSES = new Set(["draft", "scheduled", "running", "completed", "completed_with_errors", "canceled"]);
const CAMPAIGN_RECIPIENT_STATUSES = new Set(["scheduled", "sending", "accepted", "sent", "delivered", "read", "failed", "skipped"]);
const META_TEMPLATE_CATEGORIES = new Set(["marketing", "utility", "authentication"]);
const CAMPAIGN_MIN_INTERVAL_SECONDS = 2;
const CAMPAIGN_MAX_INTERVAL_SECONDS = 24 * 60 * 60;
const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const API_USAGE_DEFAULT_DAYS = 30;
const API_USAGE_MAX_DAYS = 365;
const GRAPH_REQUEST_TIMEOUT_MS = 20000;
const GRAPH_MEDIA_UPLOAD_TIMEOUT_MS = 120000;
const GRAPH_REQUEST_TRANSIENT_RETRIES = 1;
const GRAPH_REQUEST_RETRY_DELAY_MS = 650;
const WEBHOOK_CALLBACK_CHECK_TIMEOUT_MS = 15000;
const GRAPH_TRANSPORT_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ENOTFOUND",
  "ERR_NETWORK",
  "ESOCKETTIMEDOUT",
  "ETIMEDOUT",
]);
const META_TEMPLATE_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const META_TEMPLATE_PARAMETER_FORMATS = new Set(["named", "positional"]);
const META_TEMPLATE_BODY_MAX_CHARS = 1024;
const META_TEMPLATE_LANGUAGE_ALIASES = new Map([
  ["english", "en_US"],
  ["english_us", "en_US"],
  ["english_usa", "en_US"],
  ["english_united_states", "en_US"],
  ["en_us", "en_US"],
  ["english_uk", "en_GB"],
  ["english_gb", "en_GB"],
  ["english_united_kingdom", "en_GB"],
  ["en_gb", "en_GB"],
  ["arabic", "ar"],
  ["malay", "ms"],
  ["bahasa_melayu", "ms"],
  ["indonesian", "id"],
  ["spanish", "es"],
  ["french", "fr"],
  ["german", "de"],
  ["portuguese", "pt_BR"],
  ["portuguese_brazil", "pt_BR"],
  ["hindi", "hi"],
  ["turkish", "tr"],
  ["russian", "ru"],
  ["chinese_simplified", "zh_CN"],
  ["chinese_traditional", "zh_TW"],
]);
const WHATSAPP_CRM_FEATURE_FLAGS = Object.freeze({
  templates: true,
  automation: false,
});
const WHATSAPP_CRM_COMING_SOON_MESSAGE =
  "Coming soon. This WhatsApp CRM feature is temporarily disabled while it is being updated and will be reactivated later.";
const NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE =
  "Normal WhatsApp messages can only be sent inside the 24-hour customer-service window. Use an approved template for new or inactive customers.";

try {
  dns.setDefaultResultOrder?.("ipv4first");
} catch (_) {
  // Older Node/Electron builds may not expose configurable DNS ordering.
}

function featureDisabledError(featureName) {
  const err = new Error(`${featureName} are coming soon. This functionality is temporarily disabled while it is being updated.`);
  err.status = 403;
  err.reason = "coming_soon";
  err.help = WHATSAPP_CRM_COMING_SOON_MESSAGE;
  return err;
}

function normalizeFeatureFlags(overrides = {}) {
  return {
    ...WHATSAPP_CRM_FEATURE_FLAGS,
    ...(overrides && typeof overrides === "object" ? overrides : {}),
  };
}

function templatesFeatureDisabled(featureFlags = WHATSAPP_CRM_FEATURE_FLAGS) {
  return !featureFlags.templates;
}

function automationFeatureDisabled(featureFlags = WHATSAPP_CRM_FEATURE_FLAGS) {
  return !featureFlags.automation;
}

function nowIso() {
  return new Date().toISOString();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function stableHash(value) {
  return crypto.createHash("sha1").update(String(value || "")).digest("hex").slice(0, 16);
}

function makeId(prefix) {
  if (crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function cleanMessageText(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
}

function isValidMetaTemplateName(value) {
  const name = cleanText(value);
  return Boolean(name && META_TEMPLATE_NAME_PATTERN.test(name));
}

function invalidMetaTemplateNameMessage(name) {
  const label = cleanText(name) || "selected template";
  return `WhatsApp template "${label}" is not a valid Meta template name. Use the exact Meta template identifier, for example "business_app"; it must start with a lowercase letter and only use lowercase letters, numbers, and underscores.`;
}

function templateLanguageAliasKey(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeTemplateLanguage(value, fallback = "en_US") {
  const raw = cleanText(value || fallback);
  const alias = META_TEMPLATE_LANGUAGE_ALIASES.get(templateLanguageAliasKey(raw));
  if (alias) return alias;

  const text = raw.replace(/-/g, "_");
  const locale = text.match(/^([A-Za-z]{2,3})_([A-Za-z]{2})$/);
  if (locale) return `${locale[1].toLowerCase()}_${locale[2].toUpperCase()}`;
  if (/^[A-Za-z]{2,3}$/.test(text)) return text.toLowerCase();
  return text || fallback;
}

function isValidMetaTemplateLanguageCode(value) {
  return /^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(normalizeTemplateLanguage(value));
}

function templateBodyCharacterCount(value) {
  return Array.from(cleanMessageText(value)).length;
}

function assertMetaTemplateBodyLength(body) {
  const count = templateBodyCharacterCount(body);
  if (count > META_TEMPLATE_BODY_MAX_CHARS) {
    throw new Error(
      `Template body is ${count} characters. WhatsApp template bodies can be up to ` +
      `${META_TEMPLATE_BODY_MAX_CHARS} characters; shorten the message before submitting it to Meta.`
    );
  }
}

function templateLanguageKey(value) {
  return normalizeTemplateLanguage(value || "en_US").toLowerCase();
}

function normalizeMetaTemplateCategory(value, fallback = "marketing") {
  const text = cleanText(value || fallback).toLowerCase();
  return META_TEMPLATE_CATEGORIES.has(text) ? text : fallback;
}

function normalizeBoolean(value, fallback = false) {
  if (value === true || value === false) return value;
  if (value === undefined || value === null || value === "") return fallback;
  const text = cleanText(value).toLowerCase();
  if (["true", "1", "yes", "y", "on"].includes(text)) return true;
  if (["false", "0", "no", "n", "off"].includes(text)) return false;
  return Boolean(value);
}

function messagingLimitToNumber(value) {
  const text = cleanText(value).toUpperCase().replace(/^TIER_/, "");
  if (!text || text === "UNAVAILABLE" || text === "UNKNOWN") return null;
  if (text === "UNLIMITED") return null;
  const match = text.match(/^(\d+(?:\.\d+)?)(K|M)?$/);
  if (!match) return null;
  const multiplier = match[2] === "M" ? 1000000 : match[2] === "K" ? 1000 : 1;
  const numeric = Number(match[1]) * multiplier;
  return Number.isFinite(numeric) ? numeric : null;
}

function cleanFilename(value, fallback = "media") {
  const base = path.basename(String(value || fallback));
  return base.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").replace(/\s+/g, " ").trim().slice(0, 140) || fallback;
}

function normalizeMimeType(value, filePath = "") {
  const resolved = cleanText(value) || (filePath ? mime.lookup(filePath) : "") || "";
  if (resolved === "image/jpg") return "image/jpeg";
  if (resolved === "video/3gp") return "video/3gpp";
  return resolved.toLowerCase();
}

function normalizeOutboundMediaType(value, { mimeType, filePath, fallback = "image" } = {}) {
  const requested = cleanText(value).toLowerCase();
  if (requested === "image" || requested === "video" || requested === "document") return requested;

  const resolvedMime = normalizeMimeType(mimeType, filePath);
  if (resolvedMime.startsWith("video/")) return "video";
  if (resolvedMime.startsWith("image/")) return "image";
  if (OUTBOUND_DOCUMENT_MIME_TYPES.has(resolvedMime)) return "document";

  const fromFallback = cleanText(fallback).toLowerCase();
  if (fromFallback === "video" || fromFallback === "document") return fromFallback;
  return "image";
}

function mediaLimitBytes(mediaType) {
  if (mediaType === "document") return MAX_OUTBOUND_DOCUMENT_BYTES;
  if (mediaType === "video") return MAX_OUTBOUND_VIDEO_BYTES;
  return MAX_OUTBOUND_IMAGE_BYTES;
}

function mediaLimitLabel(mediaType) {
  return `${Math.floor(mediaLimitBytes(mediaType) / BYTES_PER_MB)} MB`;
}

function mediaSizeLabel(bytes) {
  const size = Number(bytes || 0);
  if (size < BYTES_PER_MB) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / BYTES_PER_MB).toFixed(size >= 10 * BYTES_PER_MB ? 0 : 1)} MB`;
}

function mediaReadableTypes(mediaType) {
  if (mediaType === "document") return "PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, or ZIP document";
  if (mediaType === "video") return "MP4 or 3GP video";
  return "JPG or PNG image";
}

function isAllowedOutboundMime(mediaType, mimeType) {
  if (mediaType === "document") return OUTBOUND_DOCUMENT_MIME_TYPES.has(mimeType);
  if (mediaType === "video") return OUTBOUND_VIDEO_MIME_TYPES.has(mimeType);
  return OUTBOUND_IMAGE_MIME_TYPES.has(mimeType);
}

function nativeMediaTypeForMime(mimeType) {
  if (OUTBOUND_IMAGE_MIME_TYPES.has(mimeType)) return "image";
  if (OUTBOUND_VIDEO_MIME_TYPES.has(mimeType)) return "video";
  return "";
}

function mediaDownloadErrorMessage(err, messageType = "media") {
  const raw = cleanText(err?.message || err);
  const status = Number(err?.status || err?.statusCode || err?.response?.status || 0);
  const mediaLabel = cleanText(messageType) || "media";
  if (
    status === 401 ||
    status === 403 ||
    /permission|permissions|not authorized|access denied|unsupported get request|cannot be loaded|does not exist|oauth/i.test(raw)
  ) {
    return `WhatsApp denied access to this ${mediaLabel}. Check that the Cloud API access token is current and has media download permission, then reopen the message.`;
  }
  return raw || `Could not download WhatsApp ${mediaLabel}.`;
}

function normalizeCampaignMode(value) {
  const mode = cleanText(value).toLowerCase();
  return CAMPAIGN_MODES.has(mode) ? mode : "template";
}

function normalizeTemplateHeaderType(value) {
  const text = cleanText(value).toLowerCase();
  if (!text || text === "none") return "";
  if (text === "image" || text === "header_image") return "image";
  if (text === "video" || text === "document" || text === "text") return text;
  const upper = text.toUpperCase();
  if (upper === "IMAGE") return "image";
  return "";
}

function normalizeTemplateHeaderMedia(input = {}) {
  if (!input || typeof input !== "object") return null;
  const localPath = cleanText(input.localPath || input.filePath || input.path || input.mediaPath);
  const id = cleanText(input.id || input.mediaId);
  const url = cleanText(input.url || input.link || input.mediaUrl);
  const localId = cleanText(input.localId);
  const localUrl = localId ? mediaLocalUrl(localId) : cleanText(input.localUrl);
  const filename = cleanFilename(input.filename || input.fileName || input.name || path.basename(localPath || "template-header.jpg"));
  const mimeType = normalizeMimeType(input.mimeType || input.mediaMimeType, localPath || filename) || "image/jpeg";
  const size = Math.max(0, Number(input.size || 0));
  if (!localPath && !id && !url && !localId && !localUrl) return null;
  return {
    id,
    mediaType: "image",
    localId,
    localPath,
    localUrl,
    url,
    filename,
    mimeType,
    size,
    source: cleanText(input.source || (localPath || localId ? "local" : id ? "media_id" : "url")),
  };
}

function templateHeaderFromComponents(components = [], fallbackHeader = null) {
  const headerComponent = (Array.isArray(components) ? components : [])
    .find((component) => cleanText(component?.type).toUpperCase() === "HEADER");
  if (!headerComponent) return normalizeTemplateHeader(fallbackHeader);
  const type = normalizeTemplateHeaderType(headerComponent.format || headerComponent.type);
  if (type !== "image") return null;
  const media = normalizeTemplateHeaderMedia(fallbackHeader?.media);
  return {
    type: "image",
    format: "IMAGE",
    ...(media ? { media } : {}),
  };
}

function normalizeTemplateHeader(input = {}, fallbackHeader = null) {
  const source = input?.header && typeof input.header === "object" ? input.header : (input || {});
  const type = normalizeTemplateHeaderType(
    input?.headerType ||
    input?.templateHeaderType ||
    source.type ||
    source.format ||
    fallbackHeader?.type ||
    fallbackHeader?.format
  );
  if (type !== "image") return null;
  const media = normalizeTemplateHeaderMedia(
    input?.headerMedia ||
    input?.templateHeaderMedia ||
    input?.headerImage ||
    source.media ||
    source.image ||
    fallbackHeader?.media
  );
  return {
    type: "image",
    format: "IMAGE",
    ...(media ? { media } : {}),
  };
}

function templateHasImageHeader(template = {}) {
  return normalizeTemplateHeaderType(template?.header?.type || template?.headerType) === "image";
}

function publicTemplateHeaderMedia(media = null) {
  const safe = normalizeTemplateHeaderMedia(media);
  if (!safe) return null;
  delete safe.localPath;
  if (safe.localId) safe.localUrl = mediaLocalUrl(safe.localId);
  return safe;
}

function publicTemplateHeader(header = null) {
  const normalized = normalizeTemplateHeader(header);
  if (!normalized) return null;
  return {
    type: normalized.type,
    format: normalized.format,
    ...(normalized.media ? { media: publicTemplateHeaderMedia(normalized.media) } : {}),
  };
}

function extensionForMedia({ mimeType, filename, messageType } = {}) {
  const fromName = path.extname(cleanFilename(filename || "")).replace(/^\./, "").toLowerCase();
  if (fromName) return fromName;
  const fromMime = mime.extension(normalizeMimeType(mimeType));
  if (fromMime) return fromMime === "jpeg" ? "jpg" : fromMime;
  if (messageType === "image") return "jpg";
  if (messageType === "video") return "mp4";
  if (messageType === "audio") return "bin";
  if (messageType === "sticker") return "webp";
  return "bin";
}

function localMediaId(seed) {
  return `wa_media_${stableHash(seed || makeId("media"))}`;
}

function mediaLocalUrl(localId) {
  return localId ? `/api/whatsapp/media/${encodeURIComponent(localId)}` : "";
}

function normalizeWebhookPublicUrl(value) {
  const text = cleanText(value);
  if (!text) return "";

  try {
    const url = new URL(text);
    const pathname = url.pathname.replace(/\/+$/g, "");
    if (!pathname) {
      url.pathname = "/webhooks/whatsapp";
    }
    return url.toString();
  } catch (_) {
    return text;
  }
}

function normalizePhone(value) {
  let digits = String(value ?? "")
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[^\d]/g, "");

  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.length >= 7 && digits.length <= 15 ? digits : "";
}

function normalizeWhatsAppUserId(value) {
  const text = cleanText(value);
  if (!text) return "";
  return /^[A-Za-z]{2}(?:\.ENT)?\.[A-Za-z0-9_-]{1,128}$/.test(text) ? text : "";
}

function normalizeRecipientIdentity(input = {}) {
  const phone = normalizePhone(input.to || input.phone || input.from || input.waId || input.whatsappId);
  const userId = normalizeWhatsAppUserId(
    input.recipient ||
    input.userId ||
    input.whatsappUserId ||
    input.fromUserId ||
    input.from_user_id ||
    input.user_id ||
    input.to ||
    input.phone ||
    input.from ||
    input.waId ||
    input.whatsappId
  );
  const parentUserId = normalizeWhatsAppUserId(
    input.parentUserId ||
    input.whatsappParentUserId ||
    input.fromParentUserId ||
    input.from_parent_user_id ||
    input.parent_user_id
  );
  return { phone, userId, parentUserId };
}

function assignPayloadRecipient(payload, input = {}) {
  const { phone, userId } = normalizeRecipientIdentity(input);
  if (!phone && !userId) throw new Error("A valid WhatsApp phone number or user ID is required.");
  if (phone) payload.to = phone;
  if (userId) payload.recipient = userId;
  return payload;
}

function normalizeTag(value) {
  return cleanText(value).slice(0, 40);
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

function normalizeLeadStage(value) {
  const text = cleanText(value);
  const normalized = text.replace(/[_-]+/g, " ").toLowerCase();
  return LEAD_STAGES.find((stage) => stage.toLowerCase() === normalized) || "New";
}

function normalizeOptInStatus(value) {
  const text = cleanText(value).toLowerCase();
  return VALID_OPT_IN_STATUSES.has(text) ? text : "unknown";
}

function resolveOptInStatus(inputStatus, existingStatus) {
  const current = normalizeOptInStatus(existingStatus);
  const hasIncoming = inputStatus !== undefined && inputStatus !== null && cleanText(inputStatus) !== "";
  if (!hasIncoming) return current;

  const incoming = normalizeOptInStatus(inputStatus);
  if (incoming === "unknown" && current !== "unknown") return current;
  return incoming;
}

function isOptOutText(value) {
  const text = cleanText(value).toUpperCase().replace(/[.!?]+$/g, "");
  return OPT_OUT_WORDS.has(text);
}

function defaultAutomationRules() {
  return [
    {
      id: "greeting",
      type: "greeting",
      name: "Greeting message",
      enabled: false,
      message: "Thanks for messaging us. We received your message and will reply soon.",
      oncePerContact: true,
      lastSentAt: null,
    },
    {
      id: "away-hours",
      type: "away_hours",
      name: "Away-hours reply",
      enabled: false,
      message: "Thanks for your message. Our team is currently away and will reply during business hours.",
      startHour: 9,
      endHour: 18,
      days: [1, 2, 3, 4, 5],
      minMinutesBetweenReplies: 240,
      lastSentAt: null,
    },
    {
      id: "keyword-price",
      type: "keyword",
      name: "Price keyword",
      enabled: false,
      keywords: ["price", "pricing", "cost"],
      message: "Thanks for asking about pricing. Please share what service you need and our team will send details.",
      minMinutesBetweenReplies: 120,
      lastSentAt: null,
    },
    {
      id: "keyword-location",
      type: "keyword",
      name: "Location keyword",
      enabled: false,
      keywords: ["location", "address", "where"],
      message: "We can help with location details. Please tell us which branch or area you are asking about.",
      minMinutesBetweenReplies: 120,
      lastSentAt: null,
    },
    {
      id: "keyword-support",
      type: "keyword",
      name: "Support keyword",
      enabled: false,
      keywords: ["support", "help", "problem"],
      message: "Our support team received your request. Please send the issue details and a contact name.",
      minMinutesBetweenReplies: 120,
      lastSentAt: null,
    },
  ];
}

function defaultTemplates() {
  return [
    {
      id: "template_hello_world",
      name: "hello_world",
      language: "en_US",
      category: "utility",
      status: "approved",
      body: "Hello World",
      variables: [],
      localDraft: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
  ];
}

function defaultApiUsage() {
  return {
    status: "not_checked",
    checkedAt: null,
    error: "",
    days: API_USAGE_DEFAULT_DAYS,
    window: { from: null, to: null },
    limits: {
      messagingLimit: "",
      limitScope: "",
      limitSource: "",
      limitValue: "",
      last24HourUniqueRecipients: "",
      estimatedRemaining24HourRecipients: "",
      qualityRating: "",
      phoneStatus: "",
      throughput: "",
      businessPhone: "",
      verifiedName: "",
      platformType: "",
      codeVerificationStatus: "",
      nameStatus: "",
      searchVisibility: "",
      accountMode: "",
    },
    localUsage: {},
    remoteUsage: {},
    graphUsage: {},
    requestErrors: [],
  };
}

function defaultStore() {
  return {
    version: 1,
    settings: {
      mode: "not_configured",
      connectionStatus: "not_connected",
      connectionError: "",
      updatedAt: null,
      cloud: {
        apiVersion: DEFAULT_API_VERSION,
        metaAppId: "",
        metaAppIdConfigured: false,
        metaAppIdSource: "",
        wabaId: "",
        phoneNumberId: "",
        businessPhone: "",
        accessTokenConfigured: false,
        accessTokenSource: "",
        appSecretConfigured: false,
        appSecretSource: "",
        webhookVerifyTokenConfigured: false,
        webhookVerifyTokenSource: "",
      },
      manual: {
        phoneNumber: "",
        defaultMessage: "Hello, I would like to chat with you.",
      },
      webhook: {
        localUrl: "",
        publicUrl: "",
        lastVerificationAt: null,
        lastVerifiedPublicUrl: "",
        lastEventAt: null,
        lastSignatureErrorAt: null,
        lastCallbackTestAt: null,
        lastCallbackTestUrl: "",
        lastCallbackTestStatus: "not_checked",
        lastCallbackTestError: "",
      },
      businessProfile: {
        accountName: "",
        accountNameUpdatedAt: null,
        metaAccountName: "",
        metaAccountNameUpdatedAt: null,
        profilePictureLocalId: "",
        profilePictureLocalUrl: "",
        profilePictureMimeType: "",
        profilePictureFilename: "",
        profilePictureUpdatedAt: null,
      },
    },
    webhookDiagnostics: {
      lastStatusAt: "",
      lastMatchedStatusAt: "",
      lastUnmatchedStatusAt: "",
      lastStatusMessageId: "",
      lastMatchedStatusMessageId: "",
      lastUnmatchedStatusMessageId: "",
      recentStatusEvents: [],
      unmatchedStatusEvents: [],
    },
    contacts: [],
    conversations: [],
    messages: [],
    messageTemplates: defaultTemplates(),
    tags: [],
    notes: [],
    automationRules: defaultAutomationRules(),
    campaigns: [],
    apiUsage: defaultApiUsage(),
    processedEvents: [],
  };
}

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, numeric));
}

function normalizeIsoDate(value, fallback = "") {
  const text = cleanText(value);
  if (!text) return fallback;
  const time = new Date(text).getTime();
  if (!Number.isFinite(time)) return fallback;
  return new Date(time).toISOString();
}

function isoTimestampMs(value) {
  const time = new Date(value || "").getTime();
  return Number.isFinite(time) ? time : 0;
}

function isInsideCustomerServiceWindow(lastInboundAt, nowMs = Date.now()) {
  const lastInboundMs = isoTimestampMs(lastInboundAt);
  if (!lastInboundMs) return false;
  const ageMs = nowMs - lastInboundMs;
  return ageMs >= 0 && ageMs <= CUSTOMER_SERVICE_WINDOW_MS;
}

function customerServiceWindowInfo(lastInboundAt, nowMs = Date.now()) {
  const lastInboundMs = isoTimestampMs(lastInboundAt);
  const active = isInsideCustomerServiceWindow(lastInboundAt, nowMs);
  return {
    active,
    lastInboundAt: lastInboundMs ? new Date(lastInboundMs).toISOString() : "",
    expiresAt: lastInboundMs ? new Date(lastInboundMs + CUSTOMER_SERVICE_WINDOW_MS).toISOString() : "",
    requiresTemplate: !active,
  };
}

function customerServiceWindowClosedError() {
  const err = new Error(NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE);
  err.status = 400;
  err.reason = "customer_service_window_closed";
  return err;
}

function normalizeCampaignStatus(value, fallback = "scheduled") {
  const status = cleanText(value).toLowerCase();
  return CAMPAIGN_STATUSES.has(status) ? status : fallback;
}

function normalizeWebhookStatusEventDiagnostic(input = {}) {
  return {
    id: cleanText(input.id),
    status: cleanText(input.status).toLowerCase(),
    at: normalizeIsoDate(input.at),
    receivedAt: normalizeIsoDate(input.receivedAt),
    matched: Boolean(input.matched),
    messageId: cleanText(input.messageId),
    error: cleanText(input.error).slice(0, 280),
  };
}

function normalizeWebhookDiagnostics(input = {}) {
  const raw = input && typeof input === "object" ? input : {};
  return {
    lastStatusAt: normalizeIsoDate(raw.lastStatusAt),
    lastMatchedStatusAt: normalizeIsoDate(raw.lastMatchedStatusAt),
    lastUnmatchedStatusAt: normalizeIsoDate(raw.lastUnmatchedStatusAt),
    lastStatusMessageId: cleanText(raw.lastStatusMessageId),
    lastMatchedStatusMessageId: cleanText(raw.lastMatchedStatusMessageId),
    lastUnmatchedStatusMessageId: cleanText(raw.lastUnmatchedStatusMessageId),
    recentStatusEvents: (Array.isArray(raw.recentStatusEvents) ? raw.recentStatusEvents : [])
      .map(normalizeWebhookStatusEventDiagnostic)
      .filter((event) => event.id || event.status || event.at || event.receivedAt)
      .slice(-50),
    unmatchedStatusEvents: (Array.isArray(raw.unmatchedStatusEvents) ? raw.unmatchedStatusEvents : [])
      .map((event) => normalizeWebhookStatusEventDiagnostic({ ...event, matched: false }))
      .filter((event) => event.id || event.status || event.at || event.receivedAt)
      .slice(-50),
  };
}

function normalizeCampaignRecipientStatus(value, fallback = "scheduled") {
  const status = cleanText(value).toLowerCase();
  return CAMPAIGN_RECIPIENT_STATUSES.has(status) ? status : fallback;
}

function campaignRecipientSentOrBetter(recipient = {}) {
  return ["sent", "delivered", "read"].includes(recipient.status);
}

function campaignRecipientDeliveryConfirmed(recipient = {}) {
  return ["delivered", "read"].includes(recipient.status);
}

function campaignTotals(campaign = {}) {
  const recipients = Array.isArray(campaign.recipients) ? campaign.recipients : [];
  return {
    total: recipients.length,
    scheduled: recipients.filter((recipient) => recipient.status === "scheduled").length,
    sending: recipients.filter((recipient) => recipient.status === "sending").length,
    accepted: recipients.filter((recipient) => recipient.status === "accepted").length,
    sent: recipients.filter(campaignRecipientSentOrBetter).length,
    delivered: recipients.filter(campaignRecipientDeliveryConfirmed).length,
    read: recipients.filter((recipient) => recipient.status === "read").length,
    failed: recipients.filter((recipient) => recipient.status === "failed").length,
    skipped: recipients.filter((recipient) => recipient.status === "skipped").length,
  };
}

function campaignRecipientHasConfirmedSend(recipient = {}) {
  return campaignRecipientSentOrBetter(recipient) && Boolean(cleanText(recipient.messageId));
}

function campaignRecipientNeedsSendRetry(recipient = {}) {
  return recipient.status === "failed" || (campaignRecipientSentOrBetter(recipient) && !cleanText(recipient.messageId));
}

function campaignResultMessageId(result = {}) {
  const primary = cleanText(result.message?.whatsappMessageId || result.message?.id);
  if (primary) return primary;
  const messages = Array.isArray(result.messages) ? result.messages : [];
  const fallback = messages.find((message) => cleanText(message?.whatsappMessageId || message?.id));
  return cleanText(fallback?.whatsappMessageId || fallback?.id);
}

function campaignMessageWasAccepted(message = {}) {
  return message.direction === "outbound" && message.status !== "failed" && Boolean(cleanText(message.whatsappMessageId));
}

function campaignAttachmentMatchesMessage(attachment = {}, message = {}) {
  const rawAttachmentId = cleanText(message.raw?.campaignAttachmentId);
  if (rawAttachmentId && rawAttachmentId === cleanText(attachment.id)) return true;

  const media = message.media || {};
  const messageType = cleanText(message.type || media.mediaType).toLowerCase();
  const attachmentType = cleanText(attachment.mediaType).toLowerCase();
  if (messageType !== attachmentType) return false;

  const messageLocalId = cleanText(media.localId);
  const attachmentLocalId = cleanText(attachment.localId);
  if (messageLocalId && attachmentLocalId && messageLocalId === attachmentLocalId) return true;

  const messagePath = cleanText(media.localPath).toLowerCase();
  const attachmentPath = cleanText(attachment.localPath).toLowerCase();
  if (messagePath && attachmentPath && messagePath === attachmentPath) return true;

  const messageFilename = cleanText(media.filename).toLowerCase();
  const attachmentFilename = cleanText(attachment.filename).toLowerCase();
  const messageMime = normalizeMimeType(media.mimeType);
  const attachmentMime = normalizeMimeType(attachment.mimeType);
  return Boolean(
    messageFilename &&
    attachmentFilename &&
    messageFilename === attachmentFilename &&
    (!messageMime || !attachmentMime || messageMime === attachmentMime)
  );
}

function campaignSentAttachmentMatches(store = {}, campaign = {}, recipient = {}, attachments = []) {
  const campaignId = cleanText(campaign.id);
  const recipientId = cleanText(recipient.id);
  if (!campaignId || !recipientId || !attachments.length) return [];

  const candidates = (store.messages || []).filter((message) =>
    campaignMessageWasAccepted(message) &&
    cleanText(message.raw?.campaignId) === campaignId &&
    cleanText(message.raw?.campaignRecipientId) === recipientId
  );
  const usedMessageIds = new Set();
  const matches = [];

  attachments.forEach((attachment, index) => {
    const message = candidates.find((candidate) =>
      !usedMessageIds.has(candidate.id) &&
      campaignAttachmentMatchesMessage(attachment, candidate)
    );
    if (!message) return;
    usedMessageIds.add(message.id);
    matches.push({ index, attachment, message });
  });

  return matches;
}

function resetCampaignRecipientForRetry(recipient = {}) {
  recipient.status = "scheduled";
  recipient.acceptedAt = "";
  recipient.sentAt = "";
  recipient.deliveredAt = "";
  recipient.readAt = "";
  recipient.failedAt = "";
  recipient.messageId = "";
  recipient.error = "";
  return recipient;
}

function normalizeCampaignMediaAttachment(input = {}, seed = "") {
  const source = typeof input === "string" ? { path: input } : (input || {});
  const localPath = cleanText(source.localPath || source.filePath || source.path || source.mediaPath);
  const mimeType = normalizeMimeType(source.mimeType || source.mediaMimeType, localPath);
  const mediaType = normalizeOutboundMediaType(source.mediaType || source.messageType || source.kind, {
    mimeType,
    filePath: localPath,
  });
  const localId = cleanText(source.localId);
  return {
    id: cleanText(source.id) || `wa_campaign_media_${stableHash(`${seed}:${localPath || source.filename || source.name || localId}`)}`,
    mediaType,
    localId,
    localPath,
    localUrl: localId ? mediaLocalUrl(localId) : cleanText(source.localUrl),
    filename: cleanFilename(source.filename || source.fileName || source.name || path.basename(localPath || `${mediaType}.bin`)),
    mimeType,
    size: Math.max(0, Number(source.size || 0)),
    source: cleanText(source.source || "local"),
  };
}

function normalizeCampaignMediaAttachments(input = [], seed = "") {
  return (Array.isArray(input) ? input : [])
    .map((attachment, index) => normalizeCampaignMediaAttachment(attachment, `${seed}:${index}`))
    .filter((attachment) => attachment.localPath || attachment.localId || attachment.localUrl);
}

function publicCampaignMediaAttachment(attachment = {}) {
  const safe = { ...normalizeCampaignMediaAttachment(attachment) };
  delete safe.localPath;
  if (safe.localId) safe.localUrl = mediaLocalUrl(safe.localId);
  return safe;
}

function normalizeCampaignRecord(input = {}) {
  const timestamp = normalizeIsoDate(input.createdAt, nowIso());
  const intervalSeconds = clampNumber(
    input.intervalSeconds ?? input.schedule?.intervalSeconds,
    CAMPAIGN_MIN_INTERVAL_SECONDS,
    CAMPAIGN_MAX_INTERVAL_SECONDS,
    30
  );
  const recipients = (Array.isArray(input.recipients) ? input.recipients : []).map((recipient, index) => ({
    id: cleanText(recipient.id) || `wa_campaign_recipient_${stableHash(`${input.id}:${recipient.contactId || recipient.phone}:${index}`)}`,
    contactId: cleanText(recipient.contactId),
    phone: normalizePhone(recipient.phone),
    name: cleanText(recipient.name),
    status: normalizeCampaignRecipientStatus(recipient.status),
    scheduledAt: normalizeIsoDate(recipient.scheduledAt, normalizeIsoDate(input.startAt || input.schedule?.startAt, timestamp)),
    acceptedAt: normalizeIsoDate(recipient.acceptedAt),
    sentAt: normalizeIsoDate(recipient.sentAt),
    deliveredAt: normalizeIsoDate(recipient.deliveredAt),
    readAt: normalizeIsoDate(recipient.readAt),
    failedAt: normalizeIsoDate(recipient.failedAt),
    messageId: cleanText(recipient.messageId),
    error: cleanText(recipient.error).slice(0, 260),
    attempts: Math.max(0, Number(recipient.attempts || 0)),
  }));
  const mode = normalizeCampaignMode(input.mode);
  const campaign = {
    id: cleanText(input.id) || makeId("wa_campaign"),
    name: cleanText(input.name || "WhatsApp campaign"),
    mode,
    templateName: cleanText(input.templateName),
    language: cleanText(input.language || "en_US"),
    variables: Array.isArray(input.variables) ? input.variables.map(cleanText) : [],
    messageBody: cleanMessageText(input.messageBody || input.body || input.message),
    mediaAttachments: normalizeCampaignMediaAttachments(input.mediaAttachments || input.attachments || input.media || [], input.id || timestamp),
    templateHeaderMedia: normalizeTemplateHeaderMedia(input.templateHeaderMedia || input.headerMedia || input.templateHeaderImage),
    includeUnknownOptIn: normalizeBoolean(input.includeUnknownOptIn),
    allowOutsideWindow: normalizeBoolean(input.allowOutsideWindow),
    intervalSeconds,
    startAt: normalizeIsoDate(input.startAt || input.schedule?.startAt, timestamp),
    status: normalizeCampaignStatus(input.status),
    recipients,
    totals: {},
    createdAt: timestamp,
    updatedAt: normalizeIsoDate(input.updatedAt, timestamp),
    startedAt: normalizeIsoDate(input.startedAt),
    finishedAt: normalizeIsoDate(input.finishedAt),
    canceledAt: normalizeIsoDate(input.canceledAt),
    error: cleanText(input.error).slice(0, 260),
  };
  campaign.totals = campaignTotals(campaign);
  return campaign;
}

function publicCampaign(campaign = {}) {
  const normalized = normalizeCampaignRecord(campaign);
  const { includeUnknownOptIn, ...publicCampaignData } = normalized;
  return {
    ...publicCampaignData,
    mediaAttachments: normalized.mediaAttachments.map(publicCampaignMediaAttachment),
    templateHeaderMedia: publicTemplateHeaderMedia(normalized.templateHeaderMedia),
    recipients: normalized.recipients.map((recipient) => ({ ...recipient })),
  };
}

function campaignRecordTimestamp(campaign = {}) {
  const candidate = campaign.updatedAt || campaign.finishedAt || campaign.canceledAt || campaign.createdAt || campaign.startAt || "";
  const timestamp = new Date(candidate).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function uniqueCampaignRecords(campaigns = []) {
  const byId = new Map();
  campaigns.forEach((campaign, index) => {
    const key = cleanText(campaign?.id) || `campaign:${index}`;
    const existing = byId.get(key);
    if (!existing || campaignRecordTimestamp(campaign) >= campaignRecordTimestamp(existing)) {
      byId.set(key, campaign);
    }
  });
  return Array.from(byId.values());
}

function resolveCampaignText(value = "", contact = {}) {
  return String(value ?? "")
    .replace(/\{\{\s*name\s*\}\}/gi, contact.name || "")
    .replace(/\{\{\s*customer_name\s*\}\}/gi, contact.name || "")
    .replace(/\{\{\s*contact_name\s*\}\}/gi, contact.name || "")
    .replace(/\{\{\s*phone\s*\}\}/gi, contact.phone || contact.whatsappId || "")
    .replace(/\{\{\s*whatsapp_id\s*\}\}/gi, contact.whatsappId || contact.phone || "")
    .replace(/\{\{\s*stage\s*\}\}/gi, contact.leadStage || "");
}

function resolveCampaignVariables(variables = [], contact = {}) {
  return (Array.isArray(variables) ? variables : []).map((value) =>
    resolveCampaignText(value, contact)
  );
}

function normalizeMessageTemplates(templates) {
  const rows = Array.isArray(templates) && templates.length ? templates : defaultTemplates();
  return rows.map((template) => {
    const variables = Array.isArray(template?.variables) ? template.variables.map(cleanText).filter(Boolean) : [];
    const isOldBuiltInHelloWorld =
      cleanText(template?.id) === "template_hello_world" &&
      cleanText(template?.name) === "hello_world" &&
      cleanText(template?.body) === "Hello {{1}}" &&
      variables.length === 1 &&
      variables[0] === "customer_name";

    const normalizedTemplate = isOldBuiltInHelloWorld
      ? {
        ...template,
        body: "Hello World",
        variables: [],
      }
      : template;

    const migratedTemplate = {
      ...normalizedTemplate,
      header: normalizeTemplateHeader(normalizedTemplate, normalizedTemplate?.header),
      parameterFormat: normalizeTemplateParameterFormat(
        normalizedTemplate?.parameterFormat || normalizedTemplate?.parameter_format,
        inferTemplateParameterFormat(normalizedTemplate?.body)
      ),
    };

    if (
      cleanText(migratedTemplate?.status).toLowerCase() === "approved" &&
      !isValidMetaTemplateName(migratedTemplate?.name)
    ) {
      return {
        ...migratedTemplate,
        status: "draft",
        localDraft: true,
        syncWarning: invalidMetaTemplateNameMessage(migratedTemplate?.name),
      };
    }

    return migratedTemplate;
  });
}

function templateTranslationKey(template = {}) {
  return `${cleanText(template.name).toLowerCase()}::${templateLanguageKey(template.language || "en_US")}`;
}

function metaTemplateBody(template = {}) {
  const body = (Array.isArray(template.components) ? template.components : [])
    .find((component) => cleanText(component.type).toUpperCase() === "BODY");
  return cleanText(body?.text || template.body);
}

function normalizeMetaTemplate(template = {}, timestamp = nowIso(), existing = null) {
  const name = cleanText(template.name);
  const language = normalizeTemplateLanguage(template.language || "en_US");
  const status = cleanText(template.status || "draft").toLowerCase();
  const body = metaTemplateBody(template);
  const parameterFormat = normalizeTemplateParameterFormat(
    template.parameter_format || template.parameterFormat || existing?.parameterFormat,
    inferTemplateParameterFormat(body)
  );
  return {
    ...(existing || {}),
    id: cleanText(existing?.id) || cleanText(template.id) || `wa_template_${stableHash(`${name}:${language}`)}`,
    metaTemplateId: cleanText(template.id || existing?.metaTemplateId),
    name,
    language,
    category: normalizeMetaTemplateCategory(template.category || existing?.category || "marketing"),
    status,
    header: templateHeaderFromComponents(template.components, template.header || existing?.header),
    parameterFormat,
    body,
    variables: normalizeTemplateVariableLabels(body, existing?.variables || template.variables || []),
    localDraft: status !== "approved",
    source: "meta",
    metaSyncedAt: timestamp,
    createdAt: normalizeIsoDate(existing?.createdAt, timestamp),
    updatedAt: timestamp,
  };
}

function mergeSyncedMetaTemplates(existingTemplates = [], metaTemplates = [], timestamp = nowIso()) {
  const existingRows = normalizeMessageTemplates(existingTemplates);
  const existingByKey = new Map(existingRows.map((template) => [templateTranslationKey(template), template]));
  const syncedKeys = new Set();
  const syncedRows = [];

  for (const row of metaTemplates) {
    const key = templateTranslationKey(row);
    if (!key.startsWith("::")) {
      syncedKeys.add(key);
      syncedRows.push(normalizeMetaTemplate(row, timestamp, existingByKey.get(key)));
    }
  }

  const localRows = existingRows
    .filter((template) => !syncedKeys.has(templateTranslationKey(template)))
    .map((template) => {
      const wasApprovedLocal = cleanText(template.status).toLowerCase() === "approved" && template.localDraft !== true;
      if (!wasApprovedLocal) return template;
      return {
        ...template,
        status: "draft",
        localDraft: true,
        updatedAt: timestamp,
        syncWarning: "This template was not returned by the last Meta sync.",
      };
    });

  return [...syncedRows, ...localRows];
}

function upsertMetaTemplateRecord(store = {}, row = {}, timestamp = nowIso(), patch = {}) {
  const rows = normalizeMessageTemplates(store.messageTemplates);
  const metaTemplateId = cleanText(row.id || row.metaTemplateId);
  const key = templateTranslationKey(row);
  let existingIndex = rows.findIndex((template) =>
    metaTemplateId &&
    cleanText(template.metaTemplateId || template.id) === metaTemplateId
  );
  if (existingIndex < 0) {
    existingIndex = rows.findIndex((template) => templateTranslationKey(template) === key);
  }

  const existing = existingIndex >= 0 ? rows[existingIndex] : null;
  const template = {
    ...normalizeMetaTemplate(row, timestamp, existing),
    ...patch,
  };
  template.localDraft = cleanText(template.status).toLowerCase() !== "approved";

  if (existingIndex >= 0) rows[existingIndex] = template;
  else rows.push(template);
  store.messageTemplates = rows;
  return template;
}

function templateBodyPlaceholderInfo(body = "") {
  const tokens = [];
  const numberedIndexes = [];
  const namedLabels = [];
  String(body || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, rawToken) => {
    const token = cleanText(rawToken);
    if (!token) return "";
    tokens.push(token);
    if (/^\d+$/.test(token)) {
      const index = Number(token);
      if (Number.isInteger(index) && index > 0) numberedIndexes.push(index);
    } else {
      const name = normalizeNamedTemplateVariableName(token, namedLabels.length);
      if (name && !namedLabels.includes(name)) namedLabels.push(name);
    }
    return "";
  });
  return {
    tokens,
    hasNumbered: numberedIndexes.length > 0,
    hasNamed: namedLabels.length > 0,
    numberedIndexes,
    numberedMax: numberedIndexes.length ? Math.max(...numberedIndexes) : 0,
    namedLabels,
  };
}

function templateBodyParameterCount(body = "") {
  const info = templateBodyPlaceholderInfo(body);
  if (info.numberedMax) return info.numberedMax;
  return info.namedLabels.length || null;
}

function templateExpectedBodyParameterCount(template = {}) {
  const bodyCount = templateBodyParameterCount(template.body);
  if (bodyCount !== null) return bodyCount;
  return Array.isArray(template.variables) ? template.variables.map(cleanText).filter(Boolean).length : 0;
}

function defaultTemplateVariableName(index) {
  return ["customer_name", "phone", "stage"][index] || `variable_${index + 1}`;
}

function normalizeTemplateVariableLabels(body = "", variables = []) {
  const labels = Array.isArray(variables) ? variables.map(cleanText).filter(Boolean) : [];
  const info = templateBodyPlaceholderInfo(body);
  if (info.hasNamed && !info.hasNumbered) return info.namedLabels;

  const expected = info.numberedMax || labels.length;
  if (!expected) return [];

  return Array.from({ length: expected }, (_item, index) =>
    labels[index] || defaultTemplateVariableName(index)
  );
}

function normalizeNamedTemplateVariableName(value, index) {
  const text = cleanText(value)
    .replace(/^\{\{\s*/, "")
    .replace(/\s*\}\}$/, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return text || defaultTemplateVariableName(index);
}

function inferTemplateParameterFormat(body = "") {
  const info = templateBodyPlaceholderInfo(body);
  return info.hasNamed && !info.hasNumbered ? "named" : "positional";
}

function normalizeTemplateParameterFormat(value, fallback = "positional") {
  const text = cleanText(value).toLowerCase();
  if (META_TEMPLATE_PARAMETER_FORMATS.has(text)) return text;
  return META_TEMPLATE_PARAMETER_FORMATS.has(fallback) ? fallback : "positional";
}

function normalizeTemplateBodyForMeta(body = "", variables = []) {
  const text = cleanMessageText(body);
  const suppliedLabels = Array.isArray(variables)
    ? variables.map((item, index) => normalizeNamedTemplateVariableName(item, index)).filter(Boolean)
    : [];
  const info = templateBodyPlaceholderInfo(text);

  if (!info.tokens.length) {
    return { body: text, variables: [], parameterCount: 0, parameterFormat: "positional" };
  }

  if (info.hasNumbered && info.hasNamed) {
    throw new Error("Use either numbered placeholders like {{1}} or named placeholders like {{customer_name}}, not both in the same template.");
  }

  if (info.hasNumbered) {
    const maxIndex = info.numberedMax;
    for (let index = 1; index <= maxIndex; index += 1) {
      if (!info.numberedIndexes.includes(index)) {
        throw new Error("Meta template placeholders must be sequential. Use {{1}}, {{2}}, {{3}} without skipping a number.");
      }
    }
    return {
      body: text.replace(/\{\{\s*(\d+)\s*\}\}/g, (_match, rawIndex) => `{{${Number(rawIndex)}}}`),
      variables: normalizeTemplateVariableLabels(text, suppliedLabels),
      parameterCount: maxIndex,
      parameterFormat: "positional",
    };
  }

  const namedIndexes = new Map();
  const labels = [];
  let nextIndex = 1;
  const normalizedBody = text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, rawToken) => {
    const variableName = normalizeNamedTemplateVariableName(rawToken, nextIndex - 1);
    if (!namedIndexes.has(variableName)) {
      namedIndexes.set(variableName, variableName);
      labels.push(variableName);
      nextIndex += 1;
    }
    return `{{${namedIndexes.get(variableName)}}}`;
  });

  return {
    body: normalizedBody,
    variables: labels,
    parameterCount: labels.length,
    parameterFormat: "named",
  };
}

function templateExampleValue(label, index) {
  const text = cleanText(label).toLowerCase();
  if (/name|customer|contact/.test(text)) return "Ahmed Ali";
  if (/phone|mobile|whatsapp/.test(text)) return "201001112222";
  if (/code|otp|pin/.test(text)) return "123456";
  if (/order|invoice|booking|reference|ref/.test(text)) return "A1001";
  if (/date|day/.test(text)) return "October 15";
  if (/time/.test(text)) return "10:30 AM";
  if (/amount|price|total|cost/.test(text)) return "250 EGP";
  if (/stage|status/.test(text)) return "Interested";
  return `Sample ${index + 1}`;
}

function templateHeaderSampleHandleFromInput(input = {}) {
  return cleanText(
    input.headerSampleHandle ||
    input.templateHeaderSampleHandle ||
    input.header?.sampleHandle ||
    input.header?.exampleHandle ||
    input.header?.handle ||
    input.header?.example?.header_handle?.[0]
  );
}

function buildMetaTemplateCreationPayload(input = {}) {
  const name = cleanText(input.name);
  if (!name) throw new Error("Template name is required.");
  if (!isValidMetaTemplateName(name)) throw new Error(invalidMetaTemplateNameMessage(name));

  const language = normalizeTemplateLanguage(input.language || "en_US");
  if (!isValidMetaTemplateLanguageCode(language)) {
    throw new Error(`Template language "${cleanText(input.language)}" is not a valid Meta language code. Use a code like en_US.`);
  }

  const category = normalizeMetaTemplateCategory(input.category || "marketing");
  if (category === "authentication") {
    throw new Error("Authentication templates must use Meta's OTP template format. Create Marketing or Utility templates from this form for now.");
  }

  const normalized = normalizeTemplateBodyForMeta(input.body, input.variables);
  if (!normalized.body) throw new Error("Template body is required.");
  assertMetaTemplateBodyLength(normalized.body);

  const header = normalizeTemplateHeader(input);
  const components = [];
  if (header?.type === "image") {
    const sampleHandle = templateHeaderSampleHandleFromInput(input);
    if (!sampleHandle) {
      throw new Error("Select a JPG or PNG image for this template header before submitting it to Meta.");
    }
    components.push({
      type: "HEADER",
      format: "IMAGE",
      example: { header_handle: [sampleHandle] },
    });
  }

  const bodyComponent = {
    type: "BODY",
    text: normalized.body,
  };
  if (normalized.parameterCount > 0) {
    bodyComponent.example = normalized.parameterFormat === "named"
      ? {
        body_text_named_params: normalized.variables.map((name, index) => ({
          param_name: name,
          example: templateExampleValue(name, index),
        })),
      }
      : {
        body_text: [normalized.variables.map(templateExampleValue)],
      };
  }
  components.push(bodyComponent);

  return {
    payload: {
      name,
      language,
      category: category.toUpperCase(),
      components,
      ...(normalized.parameterCount > 0 ? { parameter_format: normalized.parameterFormat.toUpperCase() } : {}),
    },
    normalized: {
      name,
      language,
      category,
      header,
      parameterFormat: normalized.parameterFormat,
      body: normalized.body,
      variables: normalized.variables,
    },
  };
}

function findMessageTemplate(store = {}, templateName, language) {
  const name = cleanText(templateName).toLowerCase();
  const lang = language ? templateLanguageKey(language) : "";
  if (!name) return null;

  const templates = Array.isArray(store.messageTemplates) ? store.messageTemplates : [];
  return templates.find((template) =>
    cleanText(template.name).toLowerCase() === name &&
    (!lang || templateLanguageKey(template.language || "en_US") === lang)
  ) || templates.find((template) => cleanText(template.name).toLowerCase() === name) || null;
}

function findExactMessageTemplate(store = {}, templateName, language) {
  const name = cleanText(templateName).toLowerCase();
  const lang = templateLanguageKey(language || "en_US");
  if (!name) return null;

  const templates = Array.isArray(store.messageTemplates) ? store.messageTemplates : [];
  return templates.find((template) =>
    cleanText(template.name).toLowerCase() === name &&
    templateLanguageKey(template.language || "en_US") === lang
  ) || null;
}

function campaignConfigurationError(message, reason = "campaign_configuration_error", status = 400) {
  const err = new Error(message);
  err.status = status;
  err.reason = reason;
  err.isCampaignConfigurationError = true;
  return err;
}

function validateTemplateForSend(store = {}, templateName, language = "en_US") {
  const name = cleanText(templateName);
  const lang = normalizeTemplateLanguage(language || "en_US");
  if (!name) throw new Error("Template name is required.");
  if (!isValidMetaTemplateName(name)) {
    throw campaignConfigurationError(
      invalidMetaTemplateNameMessage(name),
      "template_invalid_name"
    );
  }
  if (!isValidMetaTemplateLanguageCode(lang)) {
    throw campaignConfigurationError(
      `Template language "${cleanText(language)}" is not a valid Meta language code. Use a code like en_US.`,
      "template_invalid_language"
    );
  }

  const exact = findExactMessageTemplate(store, name, lang);
  if (!exact) {
    const templates = Array.isArray(store.messageTemplates) ? store.messageTemplates : [];
    const translations = templates
      .filter((template) => cleanText(template.name).toLowerCase() === name.toLowerCase())
      .map((template) => cleanText(template.language || "en_US"))
      .filter(Boolean);
    const suffix = translations.length
      ? ` Saved translation${translations.length === 1 ? "" : "s"}: ${Array.from(new Set(translations)).join(", ")}.`
      : "";
    throw campaignConfigurationError(
      `Template "${name}" is not saved as an approved ${lang} translation in this CRM.${suffix} Sync templates from Meta or choose the exact approved language.`,
      "template_not_saved_translation"
    );
  }

  if (cleanText(exact.status).toLowerCase() !== "approved" || exact.localDraft === true) {
    throw campaignConfigurationError(
      `Template "${name}" (${lang}) is saved as a draft or local-only template. Sync approved templates from Meta before sending.`,
      "template_not_approved_translation"
    );
  }

  return exact;
}

function normalizeTemplateVariablesForSend({ store, template, templateName, language, variables = [], components } = {}) {
  const values = Array.isArray(variables) ? variables.map((value) => String(value ?? "")) : [];
  if (Array.isArray(components) && components.length) return values;

  const resolvedTemplate = template || findExactMessageTemplate(store, templateName, language);
  if (!resolvedTemplate) return values;

  const expected = templateExpectedBodyParameterCount(resolvedTemplate);
  if (expected === 0) return [];
  if (values.length === expected) return values;

  throw new Error(
    `Template "${resolvedTemplate.name}" (${resolvedTemplate.language || cleanText(language) || "default language"}) expects ` +
    `${expected} body variable${expected === 1 ? "" : "s"}, but ${values.length} ` +
    `${values.length === 1 ? "was" : "were"} provided. Update the send variables to match the approved Meta template.`
  );
}

function bodyParameterCountFromPayload(payload = {}) {
  const body = (payload.template?.components || []).find((component) => cleanText(component.type).toLowerCase() === "body");
  return Array.isArray(body?.parameters) ? body.parameters.length : 0;
}

function isTemplateParameterMismatchError(err) {
  const code = Number(err?.responseData?.error?.code || err?.code || 0);
  return code === 132000 || /number of parameters|expected number of params/i.test(cleanText(err?.message));
}

function templateParameterMismatchError(err, payload = {}) {
  if (!isTemplateParameterMismatchError(err)) return err;
  const name = cleanText(payload.template?.name) || "selected template";
  const count = bodyParameterCountFromPayload(payload);
  const message =
    `WhatsApp template parameter mismatch for "${name}": sent ${count} body ` +
    `variable${count === 1 ? "" : "s"}, but Meta expected a different count. ` +
    "Update this CRM template's variable list/body to match the approved Meta template.";
  const next = new Error(message);
  next.status = err.status;
  next.responseData = err.responseData;
  next.cause = err;
  return next;
}

function isTemplateTranslationMissingError(err) {
  const code = Number(err?.responseData?.error?.code || err?.code || 0);
  return code === 132001 || /template name does not exist in the translation/i.test(cleanText(err?.message));
}

function templateTranslationMissingError(err, payload = {}) {
  if (!isTemplateTranslationMissingError(err)) return err;
  const name = cleanText(payload.template?.name) || "selected template";
  const language = cleanText(payload.template?.language?.code) || "selected language";
  const next = campaignConfigurationError(
    `WhatsApp template "${name}" is not approved or does not exist for language "${language}" in Meta. Sync templates from Meta, choose the exact approved language, or approve that translation in WhatsApp Manager.`,
    "template_translation_missing",
    err.status || 400
  );
  next.responseData = err.responseData;
  next.cause = err;
  return next;
}

function normalizeTemplateSendError(err, payload = {}) {
  return templateTranslationMissingError(templateParameterMismatchError(err, payload), payload);
}

function isCampaignConfigurationError(err) {
  return Boolean(err?.isCampaignConfigurationError) ||
    /^template_/.test(cleanText(err?.reason));
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return clone(fallback);
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : clone(fallback);
  } catch (_) {
    return clone(fallback);
  }
}

function writeJsonFile(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function mergeStore(raw) {
  const fallback = defaultStore();
  const legacyMetaAppId = cleanText(
    raw?.settings?.cloud?.metaAppId ||
    raw?.settings?.cloud?.meta_app_id ||
    raw?.settings?.cloud?.appId ||
    raw?.settings?.cloud?.app_id ||
    raw?.settings?.metaAppId ||
    raw?.settings?.meta_app_id ||
    raw?.metaAppId ||
    raw?.meta_app_id
  );
  const store = {
    ...fallback,
    ...(raw || {}),
    settings: {
      ...fallback.settings,
      ...(raw?.settings || {}),
      cloud: { ...fallback.settings.cloud, ...(raw?.settings?.cloud || {}) },
      manual: { ...fallback.settings.manual, ...(raw?.settings?.manual || {}) },
      webhook: { ...fallback.settings.webhook, ...(raw?.settings?.webhook || {}) },
      businessProfile: { ...fallback.settings.businessProfile, ...(raw?.settings?.businessProfile || {}) },
    },
  };

  store.contacts = Array.isArray(store.contacts) ? store.contacts : [];
  store.conversations = Array.isArray(store.conversations) ? store.conversations : [];
  store.messages = Array.isArray(store.messages) ? store.messages : [];
  backfillBusinessScopedUserIds(store);
  store.messageTemplates = normalizeMessageTemplates(store.messageTemplates);
  store.tags = Array.isArray(store.tags) ? store.tags : [];
  store.notes = Array.isArray(store.notes) ? store.notes : [];
  store.automationRules = Array.isArray(store.automationRules) && store.automationRules.length
    ? store.automationRules
    : defaultAutomationRules();
  store.campaigns = Array.isArray(store.campaigns) ? store.campaigns.map(normalizeCampaignRecord) : [];
  store.apiUsage = {
    ...defaultApiUsage(),
    ...(store.apiUsage || {}),
    limits: { ...defaultApiUsage().limits, ...(store.apiUsage?.limits || {}) },
    window: { ...defaultApiUsage().window, ...(store.apiUsage?.window || {}) },
    localUsage: store.apiUsage?.localUsage || {},
    remoteUsage: store.apiUsage?.remoteUsage || {},
    graphUsage: store.apiUsage?.graphUsage || {},
    requestErrors: Array.isArray(store.apiUsage?.requestErrors) ? store.apiUsage.requestErrors : [],
  };
  store.webhookDiagnostics = normalizeWebhookDiagnostics(store.webhookDiagnostics);
  store.processedEvents = Array.isArray(store.processedEvents) ? store.processedEvents : [];
  store.settings.webhook.publicUrl = normalizeWebhookPublicUrl(store.settings.webhook.publicUrl);
  if (legacyMetaAppId && !cleanText(store.settings.cloud.metaAppId)) {
    store.settings.cloud.metaAppId = legacyMetaAppId;
  }
  if (
    store.settings.mode === "not_configured" &&
    store.settings.cloud.apiVersion === "v20.0" &&
    !store.settings.cloud.wabaId &&
    !store.settings.cloud.phoneNumberId
  ) {
    store.settings.cloud.apiVersion = DEFAULT_API_VERSION;
  }
  return store;
}

function canUseSafeStorage(safeStorage) {
  try {
    return Boolean(safeStorage?.isEncryptionAvailable?.());
  } catch (_) {
    return false;
  }
}

function encryptSecret(value, safeStorage) {
  const text = String(value || "");
  if (!text) return null;
  if (canUseSafeStorage(safeStorage)) {
    return {
      type: "electron_safe_storage",
      value: safeStorage.encryptString(text).toString("base64"),
      updatedAt: nowIso(),
    };
  }
  return { type: "plain_backend_file", value: text, updatedAt: nowIso() };
}

function decryptSecret(entry, safeStorage) {
  if (!entry || !entry.value) return "";
  try {
    if (entry.type === "electron_safe_storage" && safeStorage?.decryptString) {
      return safeStorage.decryptString(Buffer.from(entry.value, "base64"));
    }
    if (entry.type === "plain_backend_file") return String(entry.value || "");
  } catch (_) {
    return "";
  }
  return "";
}

function secretConfigured(entry) {
  return Boolean(entry?.value);
}

function envValue(...names) {
  for (const name of names) {
    const value = process.env[name];
    if (value) return String(value);
  }
  return "";
}

function firstTextValue(...values) {
  for (const value of values) {
    const text = cleanText(value);
    if (text) return text;
  }
  return "";
}

function metaAppIdFromInput(input = {}) {
  return firstTextValue(
    input.metaAppId,
    input.meta_app_id,
    input.appId,
    input.app_id
  );
}

function sourceLabel(envName, stored) {
  if (envName) return "env";
  if (stored) return "stored";
  return "";
}

function graphErrorDetails(response) {
  const parseData = (value) => {
    if (Buffer.isBuffer(value)) {
      try {
        return JSON.parse(value.toString("utf8"));
      } catch (_) {
        return { error: { message: value.toString("utf8") } };
      }
    }
    if (typeof value === "string") {
      try {
        return JSON.parse(value);
      } catch (_) {
        return { error: { message: value } };
      }
    }
    return value && typeof value === "object" ? value : {};
  };
  const data = parseData(response?.data);
  const error = data?.error && typeof data.error === "object" ? data.error : {};
  const details = error.error_data && typeof error.error_data === "object"
    ? error.error_data.details || error.error_data.message
    : error.error_data;
  const parts = [
    error.message,
    details,
    error.error_user_title,
    error.error_user_msg,
    data.message,
    response?.statusText,
  ]
    .map(cleanText)
    .filter(Boolean)
    .filter((item, index, list) => list.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index);
  if (parts.length) return parts.join(": ");
  return "WhatsApp API request failed";
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function graphEndpointHost(url) {
  try {
    return new URL(cleanText(url)).hostname || "Meta endpoint";
  } catch (_) {
    return "Meta endpoint";
  }
}

function isDnsResolutionError(err) {
  const code = cleanText(err?.code).toUpperCase();
  const message = cleanText(err?.message);
  return code === "ENOTFOUND" || code === "EAI_AGAIN" || /ENOTFOUND|getaddrinfo|EAI_AGAIN/i.test(message);
}

function createResilientGraphLookup({ lookup = dns.lookup.bind(dns), resolve4 = dns.resolve4.bind(dns) } = {}) {
  return function resilientGraphLookup(hostname, options, callback) {
    const opts = typeof options === "number"
      ? { family: options }
      : { ...(options || {}) };
    const wantsAll = Boolean(opts.all);
    const lookupOptions = {
      ...opts,
      family: opts.family || 4,
      all: wantsAll,
    };

    lookup(hostname, lookupOptions, (err, address, family) => {
      if (!err) {
        callback(null, address, family);
        return;
      }
      if (!isDnsResolutionError(err)) {
        callback(err);
        return;
      }

      resolve4(hostname, (fallbackErr, addresses = []) => {
        const resolved = Array.isArray(addresses) ? addresses.filter(Boolean) : [];
        if (!fallbackErr && resolved.length) {
          if (wantsAll) {
            callback(null, resolved.map((item) => ({ address: item, family: 4 })));
          } else {
            callback(null, resolved[0], 4);
          }
          return;
        }
        callback(err);
      });
    });
  };
}

const resilientGraphLookup = createResilientGraphLookup();
const graphHttpAgent = new http.Agent({ family: 4, lookup: resilientGraphLookup });
const graphHttpsAgent = new https.Agent({ family: 4, lookup: resilientGraphLookup });

function isGraphTransportError(err) {
  if (!err || err.status || err.response) return false;
  const code = cleanText(err.code).toUpperCase();
  if (GRAPH_TRANSPORT_ERROR_CODES.has(code)) return true;

  const message = cleanText(err.message);
  return /getaddrinfo|ENOTFOUND|EAI_AGAIN|timeout of \d+ms exceeded|socket hang up|Network Error|SSLV3_ALERT_CLOSE_NOTIFY|alert close notify/i.test(message);
}

function graphTransportReason(err) {
  const code = cleanText(err?.code).toUpperCase();
  const message = cleanText(err?.message);
  if (code === "ENOTFOUND" || /ENOTFOUND|getaddrinfo/i.test(message)) return "DNS lookup failed";
  if (code === "EAI_AGAIN") return "DNS lookup timed out";
  if (code === "ECONNABORTED" || code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT" || /timeout of \d+ms exceeded/i.test(message)) {
    const timeoutMs = Number(err?.config?.timeout || err?.timeout || GRAPH_REQUEST_TIMEOUT_MS);
    return `Request timed out after ${Math.round(timeoutMs / 1000)} seconds`;
  }
  if (code === "ECONNREFUSED") return "Connection was refused";
  if (code === "ECONNRESET" || /socket hang up/i.test(message)) return "Connection was interrupted";
  if (/SSLV3_ALERT_CLOSE_NOTIFY|alert close notify/i.test(message)) return "TLS connection was closed during the upload";
  if (code === "ENETUNREACH" || code === "EHOSTUNREACH" || code === "ENETDOWN") return "Network route was unavailable";
  return "Network connection failed";
}

function normalizeGraphTransportError(err, url) {
  if (!isGraphTransportError(err)) return err;
  if (err.isGraphTransportError) return err;
  const host = graphEndpointHost(err?.config?.url || url);
  const next = new Error(
    `Cannot reach WhatsApp Cloud API (${host}). ${graphTransportReason(err)}. ` +
    "Check internet, DNS, VPN, proxy, or firewall, then retry."
  );
  next.code = cleanText(err.code) || "GRAPH_TRANSPORT_ERROR";
  next.status = 0;
  next.isGraphTransportError = true;
  next.isRetryable = true;
  next.cause = err;
  return next;
}

function requestTextUrl(urlString, { timeout = WEBHOOK_CALLBACK_CHECK_TIMEOUT_MS, redirects = 3 } = {}) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(cleanText(urlString));
    } catch (_) {
      reject(new Error("Public webhook URL is not a valid URL."));
      return;
    }

    const transport = parsedUrl.protocol === "https:" ? https : parsedUrl.protocol === "http:" ? http : null;
    if (!transport) {
      reject(new Error("Public webhook URL must start with http:// or https://."));
      return;
    }

    const request = transport.request(
      parsedUrl,
      {
        method: "GET",
        headers: {
          "User-Agent": "WhatsAppCRM-WebhookCheck/1.0",
          "ngrok-skip-browser-warning": "true",
        },
      },
      (response) => {
        const statusCode = Number(response.statusCode || 0);
        const redirectLocation = response.headers.location;
        if ([301, 302, 303, 307, 308].includes(statusCode) && redirectLocation && redirects > 0) {
          response.resume();
          const nextUrl = new URL(redirectLocation, parsedUrl).toString();
          requestTextUrl(nextUrl, { timeout, redirects: redirects - 1 }).then(resolve, reject);
          return;
        }

        const chunks = [];
        let bytes = 0;
        response.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > 1024 * 1024) {
            request.destroy(new Error("Public webhook response was too large."));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          resolve({
            statusCode,
            headers: response.headers || {},
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );

    request.setTimeout(timeout, () => {
      request.destroy(new Error(`Public webhook check timed out after ${Math.round(timeout / 1000)} seconds.`));
    });
    request.on("error", reject);
    request.end();
  });
}

function webhookUrlInfo(value) {
  const text = cleanText(value);
  if (!text) {
    return {
      configured: false,
      valid: false,
      https: false,
      publicHost: false,
      host: "",
      reason: "missing",
    };
  }

  try {
    const parsed = new URL(text);
    const host = parsed.hostname.toLowerCase();
    const localHost =
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    return {
      configured: true,
      valid: true,
      https: parsed.protocol === "https:",
      publicHost: !localHost,
      host,
      reason: "",
    };
  } catch (_) {
    return {
      configured: true,
      valid: false,
      https: false,
      publicHost: false,
      host: "",
      reason: "invalid",
    };
  }
}

function webhookCheckErrorMessage(err) {
  const message = cleanText(err?.message || err);
  const code = cleanText(err?.code).toUpperCase();
  if (code === "ENOTFOUND" || /ENOTFOUND|getaddrinfo/i.test(message)) return "Public webhook host could not be resolved.";
  if (code === "ECONNREFUSED") return "Public webhook connection was refused.";
  if (code === "ECONNRESET" || /socket hang up/i.test(message)) return "Public webhook connection was interrupted.";
  if (code === "ETIMEDOUT" || /timed out/i.test(message)) return message || "Public webhook check timed out.";
  return message || "Public webhook check failed.";
}

function formDataContentLength(form) {
  if (!form || typeof form.getLength !== "function") return Promise.resolve(0);
  return new Promise((resolve) => {
    form.getLength((err, length) => {
      const size = Number(length || 0);
      resolve(err || !Number.isFinite(size) || size <= 0 ? 0 : size);
    });
  });
}

async function defaultGraphRequest({ method = "GET", url, data, headers = {}, responseType, rawResponse = false, timeout = GRAPH_REQUEST_TIMEOUT_MS, retries = GRAPH_REQUEST_TRANSIENT_RETRIES }) {
  const axios = require("axios");
  const retryLimit = Math.max(0, Number(retries || 0));
  for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
    try {
      const response = await axios({
        method,
        url,
        data,
        headers,
        responseType,
        timeout,
        httpAgent: graphHttpAgent,
        httpsAgent: graphHttpsAgent,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: () => true,
      });

      if (response.status >= 400) {
        const details = graphErrorDetails(response);
        const err = new Error(details);
        err.status = response.status;
        err.responseData = response.data;
        throw err;
      }

      if (rawResponse) {
        return {
          data: response.data,
          headers: response.headers || {},
          status: response.status,
        };
      }

      return response.data;
    } catch (err) {
      if (!isGraphTransportError(err) || attempt >= retryLimit) {
        throw normalizeGraphTransportError(err, url);
      }
      await delay(GRAPH_REQUEST_RETRY_DELAY_MS * (attempt + 1));
    }
  }

  throw normalizeGraphTransportError(new Error("WhatsApp API request failed"), url);
}

function parseGraphBody(data) {
  if (Buffer.isBuffer(data)) {
    const text = data.toString("utf8");
    try {
      return JSON.parse(text);
    } catch (_) {
      return text;
    }
  }
  if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) {
    const text = Buffer.from(data).toString("utf8");
    try {
      return JSON.parse(text);
    } catch (_) {
      return text;
    }
  }
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch (_) {
      return data;
    }
  }
  return data && typeof data === "object" ? data : {};
}

function graphMessageId(apiResult = {}) {
  return cleanText(apiResult?.messages?.[0]?.id);
}

function requireGraphMessageId(apiResult = {}, label = "WhatsApp message") {
  const messageId = graphMessageId(apiResult);
  if (messageId) return messageId;

  const err = new Error(`${label} did not return a WhatsApp message ID. The recipient was not marked as sent.`);
  err.responseData = apiResult;
  throw err;
}

function normalizeHeaders(headers = {}) {
  const normalized = {};
  for (const [key, value] of Object.entries(headers || {})) {
    normalized[String(key).toLowerCase()] = value;
  }
  return normalized;
}

function parseHeaderJson(headers = {}, name) {
  const normalized = normalizeHeaders(headers);
  const value = normalized[String(name).toLowerCase()];
  if (!value) return null;
  try {
    return typeof value === "string" ? JSON.parse(value) : value;
  } catch (_) {
    return { raw: String(value) };
  }
}

function extractGraphUsage(headers = {}) {
  const app = parseHeaderJson(headers, "x-app-usage");
  const business = parseHeaderJson(headers, "x-business-use-case-usage");
  const page = parseHeaderJson(headers, "x-page-usage");
  return {
    app: app || {},
    business: business || {},
    page: page || {},
    hasHeaders: Boolean(app || business || page),
  };
}

function mergeGraphUsage(left = {}, right = {}) {
  return {
    app: { ...(left.app || {}), ...(right.app || {}) },
    business: { ...(left.business || {}), ...(right.business || {}) },
    page: { ...(left.page || {}), ...(right.page || {}) },
    hasHeaders: Boolean(left.hasHeaders || right.hasHeaders),
  };
}

function sumAnalyticsFields(value, fields) {
  const totals = Object.fromEntries(fields.map((field) => [field, 0]));
  const visit = (entry) => {
    if (!entry || typeof entry !== "object") return;
    if (Array.isArray(entry)) {
      entry.forEach(visit);
      return;
    }
    for (const [key, child] of Object.entries(entry)) {
      if (Object.prototype.hasOwnProperty.call(totals, key)) {
        const numeric = Number(child);
        if (Number.isFinite(numeric)) totals[key] += numeric;
      }
      if (child && typeof child === "object") visit(child);
    }
  };
  visit(value);
  return totals;
}

function buildGraphFieldsUrl(apiVersion, objectId, fields) {
  const params = new URLSearchParams();
  params.set("fields", fields);
  return `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(objectId)}?${params}`;
}

function publicContactRecord(contact = {}) {
  const { optInStatus, optedInAt, optedOutAt, ...publicContact } = contact || {};
  return publicContact;
}

function backfillBusinessScopedUserIds(store = {}) {
  const contactsById = new Map((store.contacts || []).map((contact) => [contact.id, contact]));
  const conversationsById = new Map((store.conversations || []).map((conversation) => [conversation.id, conversation]));

  for (const message of store.messages || []) {
    const identity = normalizeRecipientIdentity({
      userId: message.userId || message.fromUserId || message.raw?.from_user_id || message.raw?.user_id,
      parentUserId: message.parentUserId || message.fromParentUserId || message.raw?.from_parent_user_id || message.raw?.parent_user_id,
      phone: message.raw?.from,
    });
    if (!identity.userId && !identity.parentUserId) continue;

    if (identity.userId && !message.userId) message.userId = identity.userId;
    if (identity.parentUserId && !message.parentUserId) message.parentUserId = identity.parentUserId;

    const contact = contactsById.get(message.contactId);
    if (contact) {
      if (identity.userId && !contact.userId) contact.userId = identity.userId;
      if (identity.parentUserId && !contact.parentUserId) contact.parentUserId = identity.parentUserId;
      if (!contact.name && identity.userId) contact.name = identity.userId;
    }

    const conversation = conversationsById.get(message.conversationId);
    if (conversation) {
      if (identity.userId && !conversation.userId) conversation.userId = identity.userId;
      if (identity.parentUserId && !conversation.parentUserId) conversation.parentUserId = identity.parentUserId;
      if (!conversation.title && identity.userId) conversation.title = identity.userId;
    }
  }
}

function contactExportRow(contact = {}, conversations = []) {
  const conversation = conversations.find((item) => item.contactId === contact.id);
  return {
    name: contact.name || "",
    phone: contact.phone || "",
    whatsapp_id: contact.whatsappId || "",
    whatsapp_user_id: contact.userId || "",
    whatsapp_parent_user_id: contact.parentUserId || "",
    whatsapp_username: contact.username || "",
    tags: (contact.tags || []).join(" | "),
    source: contact.source || "",
    lead_stage: contact.leadStage || "New",
    follow_up_at: contact.followUpAt || "",
    assigned_agent: conversation?.assignedAgent || contact.assignedAgent || "",
    last_message_at: contact.lastMessageAt || "",
    created_at: contact.createdAt || "",
    updated_at: contact.updatedAt || "",
  };
}

function normalizeImportColumnKey(value) {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function readImportRowValue(row = {}, keys = []) {
  if (!row || typeof row !== "object") return "";

  for (const key of keys) {
    if (cleanText(row[key])) return row[key];
  }

  const normalizedKeys = new Set(keys.map(normalizeImportColumnKey));
  for (const [key, value] of Object.entries(row)) {
    if (normalizedKeys.has(normalizeImportColumnKey(key)) && cleanText(value)) return value;
  }

  return "";
}

function firstPhoneLikeImportValue(row = {}) {
  return Object.values(row || {}).find((value) => normalizePhone(value)) || "";
}

function importRowTags(value) {
  return String(value || "")
    .split(/[|,]/)
    .map(normalizeTag)
    .filter(Boolean);
}

function normalizeImportOptInStatus(value) {
  const text = cleanText(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (["opted_in", "yes", "true", "1", "confirmed", "subscribed", "allowed"].includes(text)) return "opted_in";
  if (["opted_out", "no", "false", "0", "unsubscribed", "blocked"].includes(text)) return "opted_out";
  return normalizeOptInStatus(value);
}

function contactInputFromImportRow(row = {}, { defaultSource = "import" } = {}) {
  const phone = normalizePhone(readImportRowValue(row, [
    "phone",
    "Phone",
    "Phone Number",
    "Mobile",
    "Mobile Number",
    "WhatsApp",
    "WhatsApp Number",
    "WhatsApp ID",
    "whatsappId",
    "whatsapp_id",
    "Contact Number",
    "Telephone",
    "Tel",
  ]) || firstPhoneLikeImportValue(row));
  if (!phone) return null;

  const id = cleanText(row.contactId || row.id);
  const input = {
    name: readImportRowValue(row, [
      "name",
      "Name",
      "Full Name",
      "Customer",
      "Customer Name",
      "Contact Name",
      "Place Name",
      "Business Name",
      "Company",
    ]),
    phone,
    whatsappId: normalizePhone(readImportRowValue(row, [
      "whatsapp_id",
      "whatsappId",
      "WhatsApp ID",
      "WhatsApp Number",
    ]) || phone),
    tags: importRowTags(readImportRowValue(row, ["tags", "Tags", "Tag"])),
    source: readImportRowValue(row, ["source", "Source"]) || defaultSource,
    optInStatus: normalizeImportOptInStatus(readImportRowValue(row, [
      "opt_in_status",
      "optInStatus",
      "Opt In Status",
      "Opt-in Status",
      "Opt In",
      "Consent",
      "Subscribed",
    ])),
    leadStage: readImportRowValue(row, ["lead_stage", "leadStage", "Lead Stage", "Stage", "Status"]) || "New",
    followUpAt: readImportRowValue(row, ["follow_up_at", "followUpAt", "Follow Up At", "Follow-up At"]),
  };

  if (id && !id.startsWith("campaign_import_")) input.id = id;
  return input;
}

function campaignRecipientRowsFromInput(input = {}) {
  const rows = [];
  for (const key of ["recipientRows", "recipients", "contacts", "contactRows", "rows", "importRows", "audienceRows"]) {
    if (Array.isArray(input[key])) rows.push(...input[key]);
  }
  return rows;
}

function exportContactsRows(contacts, conversations, format = "csv") {
  const rows = (contacts || []).map((contact) => contactExportRow(contact, conversations || []));
  if (format === "json") return JSON.stringify(rows, null, 2);

  const worksheet = XLSX.utils.json_to_sheet(rows);
  if (format === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "WhatsApp Contacts");
    return XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
  }

  return XLSX.utils.sheet_to_csv(worksheet);
}

function buildTextMessagePayload({ to, recipient, userId, body, previewUrl = false }) {
  const text = cleanMessageText(body);
  if (!text) throw new Error("Message text is required.");
  return assignPayloadRecipient({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    type: "text",
    text: {
      preview_url: Boolean(previewUrl),
      body: text,
    },
  }, { to, recipient, userId });
}

function buildMediaMessagePayload({ to, recipient, userId, mediaType = "image", mediaId, mediaUrl, caption = "", filename = "" }) {
  const type = cleanText(mediaType || "image").toLowerCase();
  const id = cleanText(mediaId);
  const link = cleanText(mediaUrl);
  if (!MEDIA_MESSAGE_TYPES.has(type)) throw new Error("Unsupported WhatsApp media type.");
  if (!id && !link) throw new Error("A WhatsApp media ID or public media URL is required.");

  const mediaObject = id ? { id } : { link };
  const text = cleanMessageText(caption);
  if (text && ["image", "video", "document"].includes(type)) mediaObject.caption = text;
  if (type === "document" && filename) mediaObject.filename = cleanFilename(filename);

  return assignPayloadRecipient({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    type,
    [type]: mediaObject,
  }, { to, recipient, userId });
}

function templateHeaderMediaParameter(media = {}) {
  const id = cleanText(media.id || media.mediaId);
  const link = cleanText(media.link || media.url || media.mediaUrl);
  if (!id && !link) return null;
  return {
    type: "image",
    image: id ? { id } : { link },
  };
}

function buildTemplateMessagePayload({ to, recipient, userId, templateName, language = "en_US", variables = [], components, parameterFormat, variableNames = [], headerMedia }) {
  const name = cleanText(templateName);
  if (!name) throw new Error("Template name is required.");
  if (!isValidMetaTemplateName(name)) throw new Error(invalidMetaTemplateNameMessage(name));
  const languageCode = normalizeTemplateLanguage(language || "en_US");
  if (!isValidMetaTemplateLanguageCode(languageCode)) {
    throw new Error(`Template language "${cleanText(language)}" is not a valid Meta language code. Use a code like en_US.`);
  }

  const payload = assignPayloadRecipient({
    messaging_product: "whatsapp",
    type: "template",
    template: {
      name,
      language: { code: languageCode },
    },
  }, { to, recipient, userId });

  if (Array.isArray(components) && components.length) {
    payload.template.components = components;
  } else {
    const builtComponents = [];
    const headerParameter = templateHeaderMediaParameter(headerMedia);
    if (headerParameter) {
      builtComponents.push({
        type: "header",
        parameters: [headerParameter],
      });
    }
    if (Array.isArray(variables) && variables.length) {
      const format = normalizeTemplateParameterFormat(parameterFormat);
      const names = Array.isArray(variableNames)
        ? variableNames.map((value, index) => normalizeNamedTemplateVariableName(value, index))
        : [];
      builtComponents.push({
        type: "body",
        parameters: variables.map((value, index) => ({
          type: "text",
          ...(format === "named" && names[index] ? { parameter_name: names[index] } : {}),
          text: String(value ?? ""),
        })),
      });
    }
    if (builtComponents.length) payload.template.components = builtComponents;
  }

  return payload;
}

function parseWebhookMessage(rawMessage = {}, contactProfile = {}) {
  const type = cleanText(rawMessage.type || "unknown");
  const identity = normalizeRecipientIdentity({
    phone: rawMessage.from || contactProfile.wa_id,
    waId: contactProfile.wa_id,
    userId: rawMessage.from_user_id || contactProfile.user_id,
    parentUserId: rawMessage.from_parent_user_id || contactProfile.parent_user_id,
  });
  const parsed = {
    whatsappMessageId: cleanText(rawMessage.id),
    from: identity.phone,
    fromUserId: identity.userId,
    fromParentUserId: identity.parentUserId,
    timestamp: rawMessage.timestamp ? new Date(Number(rawMessage.timestamp) * 1000).toISOString() : nowIso(),
    type,
    body: "",
    media: null,
    interactive: null,
    raw: rawMessage,
    profileName: cleanText(contactProfile?.profile?.name || contactProfile?.profile?.username || contactProfile?.name),
  };

  if (type === "text") {
    parsed.body = cleanMessageText(rawMessage.text?.body);
  } else if (["image", "document", "audio", "video", "sticker"].includes(type)) {
    const media = rawMessage[type] || {};
    parsed.body = cleanMessageText(media.caption) || cleanText(media.filename || `[${type}]`);
    parsed.media = {
      id: cleanText(media.id),
      mimeType: cleanText(media.mime_type),
      sha256: cleanText(media.sha256),
      filename: cleanText(media.filename),
      caption: cleanText(media.caption),
    };
    parsed.media.localId = localMediaId(parsed.media.id || `${parsed.whatsappMessageId}:${type}`);
    parsed.media.localUrl = mediaLocalUrl(parsed.media.localId);
  } else if (type === "interactive") {
    const interactive = rawMessage.interactive || {};
    const reply = interactive.button_reply || interactive.list_reply || {};
    parsed.body = cleanText(reply.title || reply.id || "[interactive reply]");
    parsed.interactive = {
      type: cleanText(interactive.type),
      id: cleanText(reply.id),
      title: cleanText(reply.title),
      description: cleanText(reply.description),
    };
  } else if (type === "button") {
    parsed.body = cleanText(rawMessage.button?.text || rawMessage.button?.payload || "[button reply]");
    parsed.interactive = {
      type: "button",
      id: cleanText(rawMessage.button?.payload),
      title: cleanText(rawMessage.button?.text),
    };
  } else {
    parsed.body = cleanText(rawMessage[type]?.caption || `[${type || "message"}]`);
  }

  return parsed;
}

function publicMedia(media) {
  if (!media) return null;
  const safe = { ...media };
  delete safe.localPath;
  if (safe.localId) safe.localUrl = mediaLocalUrl(safe.localId);
  return safe;
}

function outboundStatusPreview(status) {
  const normalized = cleanText(status).toLowerCase();
  const labels = {
    queued: "Queued",
    accepted: "API accepted",
    sent: "Confirmed by WhatsApp",
    delivered: "Delivered",
    read: "Read",
    failed: "Failed",
  };
  return labels[normalized] || "API accepted";
}

function conversationPreviewFromMessage(message = {}) {
  if (!message) return "";
  if (message.direction === "outbound") return outboundStatusPreview(message.status);

  const body = cleanText(message.body);
  if (body && !(message.media && body === `[${message.type}]`)) return body.slice(0, 180);
  if (message.media?.filename) return message.media.filename;
  if (message.media?.mimeType) return message.media.mimeType;
  if (message.type && message.type !== "text") return `${message.type} message`;
  return "";
}

function latestConversationMessage(store = {}, conversationId = "") {
  const id = cleanText(conversationId);
  if (!id) return null;
  return (store.messages || [])
    .filter((message) => message.conversationId === id)
    .sort((a, b) => new Date(b.timestamp || b.createdAt || 0) - new Date(a.timestamp || a.createdAt || 0))[0] || null;
}

function publicMessage(message = {}) {
  return {
    ...message,
    media: publicMedia(message.media),
  };
}

function buildWebhookMessageEvent({ message, contact, conversation }) {
  return {
    message: {
      id: message.id,
      whatsappMessageId: message.whatsappMessageId,
      conversationId: message.conversationId,
      contactId: message.contactId,
      direction: message.direction,
      type: message.type,
      body: message.body,
      media: publicMedia(message.media),
      status: message.status,
      userId: message.userId,
      parentUserId: message.parentUserId,
      timestamp: message.timestamp,
    },
    contact: {
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      whatsappId: contact.whatsappId,
      userId: contact.userId,
      parentUserId: contact.parentUserId,
    },
    conversation: {
      id: conversation.id,
      title: conversation.title,
      phone: conversation.phone,
      whatsappId: conversation.whatsappId,
      userId: conversation.userId,
      parentUserId: conversation.parentUserId,
      unreadCount: conversation.unreadCount,
      status: conversation.status,
      leadStage: conversation.leadStage,
      lastMessageAt: conversation.lastMessageAt,
      lastInboundAt: conversation.lastInboundAt,
      lastMessagePreview: conversation.lastMessagePreview,
    },
  };
}

function publicConversation(conversation = {}, contact = {}, latestMessage = null) {
  const preview = conversationPreviewFromMessage(latestMessage);
  return {
    ...conversation,
    lastMessagePreview: preview || conversation.lastMessagePreview || "",
    lastMessageDirection: latestMessage?.direction || conversation.lastMessageDirection || "",
    lastMessageStatus: latestMessage?.status || conversation.lastMessageStatus || "",
    customerServiceWindow: customerServiceWindowInfo(conversation.lastInboundAt),
    contact: publicContactRecord(contact || {}),
  };
}

function createWhatsAppCrmService({
  userDataPath,
  log = console,
  safeStorage,
  graphRequest = defaultGraphRequest,
  featureFlags = {},
  beforeOutboundMessage = null,
  releaseOutboundMessage = null,
} = {}) {
  const dataDir = path.join(userDataPath || process.cwd(), "whatsapp_crm");
  const storePath = path.join(dataDir, "crm.json");
  const secretsPath = path.join(dataDir, "secrets.json");
  const activeFeatureFlags = normalizeFeatureFlags(featureFlags);
  const sendRateState = new Map();
  const activeCampaigns = new Set();
  const canceledActiveCampaigns = new Set();
  const removedActiveCampaigns = new Set();
  const events = new EventEmitter();
  events.setMaxListeners(40);
  let campaignScheduler = null;
  let webhookProcessingQueue = Promise.resolve();

  function enqueueWebhookProcessing(task) {
    const run = webhookProcessingQueue.catch(() => {}).then(task);
    webhookProcessingQueue = run.catch(() => {});
    return run;
  }

  function readStore() {
    ensureDir(dataDir);
    return reconcileCampaignStatusesFromMessages(mergeStore(readJsonFile(storePath, defaultStore())));
  }

  function writeStore(store) {
    writeJsonFile(storePath, mergeStore(store));
  }

  async function requestGraph(args = {}) {
    try {
      return await graphRequest(args);
    } catch (err) {
      throw normalizeGraphTransportError(err, args.url);
    }
  }

  async function reserveOutboundMessage(input = {}, channel = "whatsapp") {
    if (typeof beforeOutboundMessage !== "function") return null;
    return beforeOutboundMessage({ input, channel });
  }

  async function refundOutboundMessage(reservation, err = null) {
    if (!reservation || typeof releaseOutboundMessage !== "function") return;
    try {
      await releaseOutboundMessage(reservation, err);
    } catch (refundErr) {
      log.warn?.("Could not refund WhatsApp trial usage:", refundErr.message);
    }
  }

  function readSecrets() {
    ensureDir(dataDir);
    return readJsonFile(secretsPath, {});
  }

  function writeSecrets(secrets) {
    writeJsonFile(secretsPath, secrets || {});
  }

  function mediaDir() {
    const dirPath = path.join(dataDir, "media");
    ensureDir(dirPath);
    return dirPath;
  }

  function saveMediaBuffer(buffer, { mediaId, mimeType, filename, messageType, localId } = {}) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || "");
    if (!bytes.length) throw new Error("Downloaded media was empty.");

    const resolvedMime = normalizeMimeType(mimeType) || "application/octet-stream";
    const resolvedLocalId = cleanText(localId) || localMediaId(mediaId || `${filename}:${bytes.length}:${resolvedMime}`);
    const extension = extensionForMedia({ mimeType: resolvedMime, filename, messageType });
    const safeName = cleanFilename(filename || `${messageType || "media"}.${extension}`);
    const localPath = path.join(mediaDir(), `${resolvedLocalId}.${extension}`);

    fs.writeFileSync(localPath, bytes);
    return {
      localId: resolvedLocalId,
      localPath,
      localUrl: mediaLocalUrl(resolvedLocalId),
      filename: safeName,
      mimeType: resolvedMime,
      size: bytes.length,
    };
  }

  function validateLocalMediaFile(filePath, { mediaType, mimeType, filename, maxBytes, label = "Media" } = {}) {
    const resolvedPath = path.resolve(String(filePath || ""));
    if (!resolvedPath || !fs.existsSync(resolvedPath)) throw new Error(`${label} file was not found.`);

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) throw new Error(`${label} path must be a file.`);

    const resolvedMime = normalizeMimeType(mimeType, resolvedPath);
    const originalMediaType = normalizeOutboundMediaType(mediaType, { mimeType: resolvedMime, filePath: resolvedPath });
    const resolvedMediaType = originalMediaType;
    const limitBytes = Number(maxBytes || mediaLimitBytes(resolvedMediaType));
    const nativeMediaType = nativeMediaTypeForMime(resolvedMime);

    if (resolvedMediaType === "document" && nativeMediaType) {
      const nativeLimit = mediaLimitBytes(nativeMediaType);
      if (stat.size > nativeLimit) {
        throw new Error(`${label} is too large for a WhatsApp ${nativeMediaType}. Use a ${nativeMediaType} under ${mediaLimitLabel(nativeMediaType)}; this file is ${mediaSizeLabel(stat.size)}.`);
      }
      throw new Error(`${label} is a ${nativeMediaType} file. Send it as ${nativeMediaType}, not as a document.`);
    }

    if (!isAllowedOutboundMime(resolvedMediaType, resolvedMime)) {
      throw new Error(`${label} must be a ${mediaReadableTypes(resolvedMediaType)}.`);
    }
    if (stat.size > limitBytes) {
      if (!maxBytes && (originalMediaType === "image" || originalMediaType === "video")) {
        throw new Error(`${label} is too large for a WhatsApp ${originalMediaType}. Use a ${originalMediaType} under ${mediaLimitLabel(originalMediaType)}; this file is ${mediaSizeLabel(stat.size)}.`);
      }
      throw new Error(`${label} is too large. Use a ${resolvedMediaType} under ${mediaLimitLabel(resolvedMediaType)}.`);
    }

    return {
      filePath: resolvedPath,
      filename: cleanFilename(filename || path.basename(resolvedPath)),
      mimeType: resolvedMime,
      mediaType: resolvedMediaType,
      originalMediaType,
      size: stat.size,
    };
  }

  function validateLocalImageFile(filePath, { mimeType, filename, maxBytes = MAX_OUTBOUND_IMAGE_BYTES, label = "Image" } = {}) {
    return validateLocalMediaFile(filePath, {
      mediaType: "image",
      mimeType,
      filename,
      maxBytes,
      label,
    });
  }

  function copyLocalMediaToMediaStore(fileInfo, { mediaId, localId } = {}) {
    const extension = extensionForMedia({
      mimeType: fileInfo.mimeType,
      filename: fileInfo.filename,
      messageType: fileInfo.mediaType || "image",
    });
    const resolvedLocalId = cleanText(localId) || localMediaId(mediaId || `${fileInfo.filePath}:${fileInfo.size}:${fileInfo.mimeType}`);
    const localPath = path.join(mediaDir(), `${resolvedLocalId}.${extension}`);
    fs.copyFileSync(fileInfo.filePath, localPath);
    return {
      localId: resolvedLocalId,
      localPath,
      localUrl: mediaLocalUrl(resolvedLocalId),
      filename: fileInfo.filename,
      mimeType: fileInfo.mimeType,
      mediaType: fileInfo.mediaType || normalizeOutboundMediaType("", { mimeType: fileInfo.mimeType }),
      size: fileInfo.size,
    };
  }

  function copyLocalImageToMediaStore(fileInfo, { mediaId, localId } = {}) {
    return copyLocalMediaToMediaStore({ ...fileInfo, mediaType: "image" }, { mediaId, localId });
  }

  function scheduleVideoMediaDownload(messageEvents = []) {
    const mediaRefs = (Array.isArray(messageEvents) ? messageEvents : [])
      .map((event) => event?.message || event)
      .filter((message) =>
        cleanText(message?.type).toLowerCase() === "video" &&
        cleanText(message?.media?.id || message?.media?.localId)
      )
      .map((message) => ({
        id: cleanText(message.id),
        whatsappMessageId: cleanText(message.whatsappMessageId),
        mediaId: cleanText(message.media?.id),
        localId: cleanText(message.media?.localId),
      }));

    if (!mediaRefs.length) return;

    setTimeout(() => {
      enqueueWebhookProcessing(async () => {
        const store = readStore();
        let changed = false;

        for (const ref of mediaRefs) {
          const message = store.messages.find((item) =>
            (ref.id && item.id === ref.id) ||
            (ref.whatsappMessageId && item.whatsappMessageId === ref.whatsappMessageId) ||
            (ref.mediaId && item.media?.id === ref.mediaId) ||
            (ref.localId && item.media?.localId === ref.localId)
          );
          if (!message?.media?.id) continue;
          if (message.media.localPath && fs.existsSync(message.media.localPath)) continue;

          message.media = await downloadAndStoreMedia(message.media, message.type, store);
          changed = true;
        }

        if (changed) writeStore(refreshConfigFlags(store));
      }).catch((err) => log.warn?.("WhatsApp video media warm download failed:", err.message));
    }, 0);
  }

  function assertMediaPath(localPath) {
    const baseDir = path.resolve(mediaDir());
    const resolvedPath = path.resolve(String(localPath || ""));
    const comparableBase = process.platform === "win32" ? baseDir.toLowerCase() : baseDir;
    const comparablePath = process.platform === "win32" ? resolvedPath.toLowerCase() : resolvedPath;
    if (!comparablePath.startsWith(`${comparableBase}${path.sep}`)) {
      const err = new Error("Media path is outside the WhatsApp CRM media directory.");
      err.status = 403;
      throw err;
    }
    return resolvedPath;
  }

  async function uploadMessageMedia(filePath, config, input = {}) {
    const fileInfo = validateLocalMediaFile(filePath, {
      mediaType: input.mediaType,
      mimeType: input.mimeType,
      filename: input.filename,
      label: input.label || "Message media",
    });
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", fileInfo.mimeType);
    form.append("file", fs.createReadStream(fileInfo.filePath), {
      filename: fileInfo.filename,
      contentType: fileInfo.mimeType,
      knownLength: fileInfo.size,
    });

    const formHeaders = { ...form.getHeaders() };
    const contentLength = await formDataContentLength(form);
    if (contentLength) formHeaders["Content-Length"] = String(contentLength);

    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/media`;
    const apiResult = await requestGraph({
      method: "POST",
      url,
      data: form,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        ...formHeaders,
      },
      timeout: GRAPH_MEDIA_UPLOAD_TIMEOUT_MS,
      retries: 0,
    });
    const id = cleanText(apiResult?.id);
    if (!id) throw new Error("WhatsApp media upload did not return a media ID.");
    return { ...fileInfo, id, apiResult };
  }

  async function uploadMessageImage(filePath, config, input = {}) {
    return uploadMessageMedia(filePath, config, { ...input, mediaType: "image", label: "Message image" });
  }

  function requireMetaAppIdForUpload(config = {}, label = "Meta media") {
    const appId = cleanText(config.metaAppId);
    if (!appId) {
      throw new Error(
        `Meta App ID is required to upload ${label.toLowerCase()} with the WhatsApp resumable upload API. ` +
        "Enter the Meta App ID in WhatsApp CRM settings, save, then try again."
      );
    }
    return appId;
  }

  async function uploadMetaResumableFileHandle(fileInfo, config, label = "Meta media") {
    const appPath = requireMetaAppIdForUpload(config, label);
    const createParams = new URLSearchParams({
      file_length: String(fileInfo.size),
      file_type: fileInfo.mimeType,
      file_name: fileInfo.filename,
    });
    const createUrl = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(appPath)}/uploads?${createParams}`;
    const uploadSession = await requestGraph({
      method: "POST",
      url: createUrl,
      headers: { Authorization: `Bearer ${config.accessToken}` },
      timeout: GRAPH_MEDIA_UPLOAD_TIMEOUT_MS,
      retries: 0,
    });
    const uploadId = cleanText(uploadSession?.id);
    if (!uploadId) throw new Error(`Meta did not return an upload session for this ${label.toLowerCase()}.`);

    const uploadResult = await requestGraph({
      method: "POST",
      url: `https://graph.facebook.com/${config.apiVersion}/${uploadId}`,
      data: fs.readFileSync(fileInfo.filePath),
      headers: {
        Authorization: `OAuth ${config.accessToken}`,
        "Content-Type": fileInfo.mimeType,
        file_offset: "0",
      },
      timeout: GRAPH_MEDIA_UPLOAD_TIMEOUT_MS,
      retries: 0,
    });
    const handle = cleanText(uploadResult?.h || uploadResult?.handle || uploadResult?.file_handle);
    if (!handle) throw new Error(`Meta did not return a media handle for this ${label.toLowerCase()}.`);
    return handle;
  }

  function templateHeaderImagePathFromInput(input = {}) {
    return cleanText(
      input.headerImagePath ||
      input.headerMediaPath ||
      input.templateHeaderImagePath ||
      input.templateHeaderMediaPath
    );
  }

  function templateHeaderSampleFileInfoFromInput(input = {}, label = "Template header image") {
    const directPath = templateHeaderImagePathFromInput(input);
    if (directPath) {
      return validateLocalImageFile(directPath, {
        mimeType: templateHeaderImageMimeFromInput(input),
        filename: templateHeaderImageFilenameFromInput(input),
        label,
      });
    }

    const media = templateHeaderMediaFromInput(input);
    if (!media?.localPath) return null;
    return validateLocalImageFile(media.localPath, {
      mimeType: media.mimeType || templateHeaderImageMimeFromInput(input),
      filename: media.filename || templateHeaderImageFilenameFromInput(input),
      label,
    });
  }

  async function prepareTemplateSubmissionInput(input = {}, config = {}) {
    const header = normalizeTemplateHeader(input);
    if (header?.type !== "image" || templateHeaderSampleHandleFromInput(input)) return input;

    const fileInfo = templateHeaderSampleFileInfoFromInput(input);
    if (!fileInfo) {
      throw new Error("Select a JPG or PNG image for this template header before submitting it to Meta.");
    }

    const sampleHandle = await uploadMetaResumableFileHandle(fileInfo, config, "Template header image");
    const media = normalizeTemplateHeaderMedia({
      ...(header.media || {}),
      localPath: fileInfo.filePath,
      filename: fileInfo.filename,
      mimeType: fileInfo.mimeType,
      size: fileInfo.size,
      source: "local",
    });

    return {
      ...input,
      headerSampleHandle: sampleHandle,
      templateHeaderImagePath: fileInfo.filePath,
      templateHeaderImageFilename: fileInfo.filename,
      templateHeaderImageMimeType: fileInfo.mimeType,
      templateHeaderMedia: media,
      header: {
        type: "image",
        format: "IMAGE",
        media,
        sampleHandle,
      },
    };
  }

  function templateHeaderImageFilenameFromInput(input = {}) {
    return cleanText(
      input.headerImageFilename ||
      input.headerMediaFilename ||
      input.templateHeaderImageFilename ||
      input.templateHeaderMediaFilename ||
      input.filename
    );
  }

  function templateHeaderImageMimeFromInput(input = {}) {
    return cleanText(
      input.headerImageMimeType ||
      input.headerMediaMimeType ||
      input.templateHeaderImageMimeType ||
      input.templateHeaderMediaMimeType ||
      input.mimeType
    );
  }

  function templateHeaderMediaFromInput(input = {}, template = {}) {
    return normalizeTemplateHeaderMedia(
      input.headerMedia ||
      input.templateHeaderMedia ||
      input.headerImage ||
      input.templateHeaderImage ||
      {
        id: input.headerImageId || input.headerMediaId || input.templateHeaderImageId || input.templateHeaderMediaId,
        url: input.headerImageUrl || input.headerMediaUrl || input.templateHeaderImageUrl || input.templateHeaderMediaUrl,
        filename: templateHeaderImageFilenameFromInput(input),
        mimeType: templateHeaderImageMimeFromInput(input),
      }
    ) || normalizeTemplateHeaderMedia(template?.header?.media);
  }

  function hasTemplateHeaderMediaInput(input = {}) {
    return Boolean(
      templateHeaderImagePathFromInput(input) ||
      cleanText(input.headerImageId || input.headerMediaId || input.templateHeaderImageId || input.templateHeaderMediaId) ||
      cleanText(input.headerImageUrl || input.headerMediaUrl || input.templateHeaderImageUrl || input.templateHeaderMediaUrl) ||
      normalizeTemplateHeaderMedia(input.headerMedia || input.templateHeaderMedia || input.headerImage || input.templateHeaderImage)
    );
  }

  function saveTemplateHeaderImage(input = {}, existingTemplate = null, id = "", timestamp = nowIso()) {
    const header = normalizeTemplateHeader(input, existingTemplate?.header);
    if (!header) return null;

    const filePath = templateHeaderImagePathFromInput(input);
    const clearMedia = normalizeBoolean(input.clearTemplateHeaderImage || input.clearHeaderMedia, false);
    let media = clearMedia
      ? null
      : normalizeTemplateHeaderMedia(
        input.headerMedia ||
        input.templateHeaderMedia ||
        input.headerImage ||
        input.templateHeaderImage ||
        header.media ||
        existingTemplate?.header?.media
      );

    if (filePath) {
      const fileInfo = validateLocalImageFile(filePath, {
        mimeType: templateHeaderImageMimeFromInput(input),
        filename: templateHeaderImageFilenameFromInput(input),
        label: "Template header image",
      });
      media = copyLocalImageToMediaStore(fileInfo, {
        localId: `wa_template_header_${stableHash(`${id}:${fileInfo.filePath}:${timestamp}`)}`,
      });
      media.source = "local";
    }

    return {
      type: header.type,
      format: header.format,
      ...(media ? { media: normalizeTemplateHeaderMedia(media) } : {}),
    };
  }

  function prepareCampaignTemplateHeaderMedia(input = {}, template = {}, timestamp = nowIso()) {
    if (!templateHasImageHeader(template)) {
      if (hasTemplateHeaderMediaInput(input)) throw new Error("Selected template does not use an image header.");
      return null;
    }

    const filePath = templateHeaderImagePathFromInput(input);
    if (filePath) {
      const fileInfo = validateLocalImageFile(filePath, {
        mimeType: templateHeaderImageMimeFromInput(input),
        filename: templateHeaderImageFilenameFromInput(input),
        label: "Campaign template header image",
      });
      const saved = copyLocalImageToMediaStore(fileInfo, {
        localId: `wa_campaign_template_header_${stableHash(`${template.name}:${fileInfo.filePath}:${timestamp}`)}`,
      });
      saved.source = "campaign";
      return normalizeTemplateHeaderMedia(saved);
    }

    const media = templateHeaderMediaFromInput(input, template);
    if (media?.localPath || media?.id || media?.url || media?.localId) return media;
    throw new Error("Select an image for this template header before scheduling.");
  }

  async function prepareTemplateHeaderImageForSend(input = {}, template = {}, config = {}) {
    if (Array.isArray(input.components) && input.components.length) return null;

    if (!templateHasImageHeader(template)) {
      if (hasTemplateHeaderMediaInput(input)) throw new Error("Selected template does not use an image header.");
      return null;
    }

    const filePath = templateHeaderImagePathFromInput(input);
    if (filePath) {
      const uploaded = await uploadMessageMedia(filePath, config, {
        mediaType: "image",
        mimeType: templateHeaderImageMimeFromInput(input),
        filename: templateHeaderImageFilenameFromInput(input),
        label: "Template header image",
      });
      return {
        payloadMedia: { id: uploaded.id },
        messageMedia: {
          id: uploaded.id,
          ...copyLocalImageToMediaStore(uploaded, { mediaId: uploaded.id }),
          caption: "",
          source: "template_header_upload",
        },
      };
    }

    const media = templateHeaderMediaFromInput(input, template);
    if (media?.localPath) {
      const uploaded = await uploadMessageMedia(media.localPath, config, {
        mediaType: "image",
        mimeType: media.mimeType,
        filename: media.filename,
        label: "Template header image",
      });
      return {
        payloadMedia: { id: uploaded.id },
        messageMedia: {
          id: uploaded.id,
          ...copyLocalImageToMediaStore(uploaded, { mediaId: uploaded.id }),
          caption: "",
          source: "template_header_upload",
        },
      };
    }

    if (media?.id || media?.url) {
      return {
        payloadMedia: media.id ? { id: media.id } : { link: media.url },
        messageMedia: {
          id: media.id || "",
          url: media.url || "",
          mimeType: media.mimeType || "image/jpeg",
          mediaType: "image",
          filename: media.filename,
          localId: media.localId || "",
          localUrl: media.localId ? mediaLocalUrl(media.localId) : media.localUrl || "",
          caption: "",
          source: media.id ? "media_id" : "url",
        },
      };
    }

    throw new Error("Select an image for this template header before sending.");
  }

  async function downloadAndStoreMedia(media = {}, messageType = "image", store = readStore()) {
    const mediaId = cleanText(media.id);
    if (!mediaId) return media;

    const config = resolveCloudConfig(store);
    if (!config.accessToken) {
      return {
        ...media,
        localId: media.localId || localMediaId(mediaId),
        localUrl: mediaLocalUrl(media.localId || localMediaId(mediaId)),
        downloadStatus: "failed",
        downloadError: "Access token is required to download WhatsApp media.",
      };
    }

    try {
      const params = new URLSearchParams();
      if (config.phoneNumberId) params.set("phone_number_id", config.phoneNumberId);
      const infoUrl = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(mediaId)}${params.toString() ? `?${params}` : ""}`;
      const mediaInfo = await requestGraph({
        method: "GET",
        url: infoUrl,
        headers: { Authorization: `Bearer ${config.accessToken}` },
      });
      const downloadUrl = cleanText(mediaInfo?.url);
      if (!downloadUrl) throw new Error("WhatsApp media URL was not returned.");

      const downloaded = await requestGraph({
        method: "GET",
        url: downloadUrl,
        headers: { Authorization: `Bearer ${config.accessToken}` },
        responseType: "arraybuffer",
        rawResponse: true,
      });
      const contentType = normalizeMimeType(
        String(downloaded?.headers?.["content-type"] || downloaded?.headers?.["Content-Type"] || "").split(";")[0]
      );
      const data = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded?.data || "");
      const saved = saveMediaBuffer(data, {
        mediaId,
        localId: media.localId,
        mimeType: contentType || mediaInfo?.mime_type || media.mimeType,
        filename: media.filename,
        messageType,
      });

      return {
        ...media,
        ...saved,
        id: mediaId,
        sha256: cleanText(media.sha256 || mediaInfo?.sha256),
        downloadStatus: "downloaded",
        downloadError: "",
        graphFileSize: Number(mediaInfo?.file_size || 0) || saved.size,
      };
    } catch (err) {
      log.warn?.("WhatsApp media download failed:", err.message);
      const localId = media.localId || localMediaId(mediaId);
      return {
        ...media,
        localId,
        localUrl: mediaLocalUrl(localId),
        downloadStatus: "failed",
        downloadError: mediaDownloadErrorMessage(err, messageType).slice(0, 260),
      };
    }
  }

  function resolveCloudConfig(store = readStore()) {
    const secrets = readSecrets();
    const envToken = envValue("WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PERMANENT_ACCESS_TOKEN");
    const envAppSecret = envValue("WHATSAPP_APP_SECRET");
    const envVerifyToken = envValue("WHATSAPP_WEBHOOK_VERIFY_TOKEN");
    const envPhoneNumberId = envValue("WHATSAPP_PHONE_NUMBER_ID");
    const envWabaId = envValue("WHATSAPP_BUSINESS_ACCOUNT_ID", "WHATSAPP_WABA_ID");
    const envMetaAppId = envValue("WHATSAPP_META_APP_ID", "META_APP_ID");
    const envApiVersion = envValue("WHATSAPP_API_VERSION");
    const storedToken = decryptSecret(secrets.accessToken, safeStorage);
    const storedAppSecret = decryptSecret(secrets.appSecret, safeStorage);
    const storedVerifyToken = decryptSecret(secrets.webhookVerifyToken, safeStorage);

    return {
      apiVersion: envApiVersion || store.settings.cloud.apiVersion || DEFAULT_API_VERSION,
      metaAppId: envMetaAppId || store.settings.cloud.metaAppId || "",
      wabaId: envWabaId || store.settings.cloud.wabaId || "",
      phoneNumberId: envPhoneNumberId || store.settings.cloud.phoneNumberId || "",
      accessToken: envToken || storedToken,
      appSecret: envAppSecret || storedAppSecret,
      webhookVerifyToken: envVerifyToken || storedVerifyToken,
      sources: {
        metaAppId: envMetaAppId ? "env" : store.settings.cloud.metaAppId ? "stored" : "",
        wabaId: envWabaId ? "env" : store.settings.cloud.wabaId ? "stored" : "",
        phoneNumberId: envPhoneNumberId ? "env" : store.settings.cloud.phoneNumberId ? "stored" : "",
        accessToken: sourceLabel(envToken, storedToken),
        appSecret: sourceLabel(envAppSecret, storedAppSecret),
        webhookVerifyToken: sourceLabel(envVerifyToken, storedVerifyToken),
      },
    };
  }

  function refreshConfigFlags(store = readStore()) {
    const config = resolveCloudConfig(store);
    store.settings.cloud.apiVersion = config.apiVersion || DEFAULT_API_VERSION;
    store.settings.cloud.metaAppId = config.metaAppId || "";
    store.settings.cloud.metaAppIdConfigured = Boolean(config.metaAppId);
    store.settings.cloud.metaAppIdSource = config.sources.metaAppId;
    store.settings.cloud.wabaId = config.wabaId || "";
    store.settings.cloud.phoneNumberId = config.phoneNumberId || "";
    store.settings.cloud.accessTokenConfigured = Boolean(config.accessToken);
    store.settings.cloud.accessTokenSource = config.sources.accessToken;
    store.settings.cloud.appSecretConfigured = Boolean(config.appSecret);
    store.settings.cloud.appSecretSource = config.sources.appSecret;
    store.settings.cloud.webhookVerifyTokenConfigured = Boolean(config.webhookVerifyToken);
    store.settings.cloud.webhookVerifyTokenSource = config.sources.webhookVerifyToken;
    return store;
  }

  function sanitizedSettings(store = readStore()) {
    const refreshed = refreshConfigFlags(store);
    const settings = clone(refreshed.settings);
    settings.cloud = {
      ...settings.cloud,
      accessToken: "",
      appSecret: "",
      webhookVerifyToken: "",
    };
    settings.storage = {
      path: dataDir,
      secretsEncrypted: canUseSafeStorage(safeStorage),
    };
    return settings;
  }

  function saveSettings(input = {}) {
    const store = readStore();
    const secrets = readSecrets();
    const mode = cleanText(input.mode || store.settings.mode);
    const timestamp = nowIso();

    if (["cloud_api", "manual", "not_configured"].includes(mode)) {
      store.settings.mode = mode;
    }

    const rootMetaAppId = metaAppIdFromInput(input);
    if (rootMetaAppId) {
      store.settings.cloud.metaAppId = rootMetaAppId;
    }

    if (input.cloud && typeof input.cloud === "object") {
      store.settings.cloud.apiVersion = cleanText(input.cloud.apiVersion || store.settings.cloud.apiVersion || DEFAULT_API_VERSION);
      store.settings.cloud.metaAppId = firstTextValue(
        metaAppIdFromInput(input.cloud),
        metaAppIdFromInput(input),
        store.settings.cloud.metaAppId
      );
      store.settings.cloud.wabaId = cleanText(input.cloud.wabaId || store.settings.cloud.wabaId);
      store.settings.cloud.phoneNumberId = cleanText(input.cloud.phoneNumberId || store.settings.cloud.phoneNumberId);

      if (cleanText(input.cloud.accessToken)) {
        secrets.accessToken = encryptSecret(input.cloud.accessToken, safeStorage);
      }
      if (cleanText(input.cloud.appSecret)) {
        secrets.appSecret = encryptSecret(input.cloud.appSecret, safeStorage);
      }
      if (cleanText(input.cloud.webhookVerifyToken)) {
        secrets.webhookVerifyToken = encryptSecret(input.cloud.webhookVerifyToken, safeStorage);
      }
    }

    if (input.manual && typeof input.manual === "object") {
      const phone = normalizePhone(input.manual.phoneNumber || store.settings.manual.phoneNumber);
      store.settings.manual.phoneNumber = phone;
      store.settings.manual.defaultMessage = cleanText(input.manual.defaultMessage || store.settings.manual.defaultMessage);
      if (store.settings.mode === "manual") {
        store.settings.connectionStatus = phone ? "connected" : "not_connected";
        store.settings.connectionError = phone ? "" : "Manual mode needs a valid WhatsApp number.";
      }
    }

    if (input.webhook && typeof input.webhook === "object") {
      const nextPublicUrl = Object.prototype.hasOwnProperty.call(input.webhook, "publicUrl")
        ? input.webhook.publicUrl
        : store.settings.webhook.publicUrl;
      store.settings.webhook.publicUrl = normalizeWebhookPublicUrl(nextPublicUrl);
    }

    if (input.businessProfile && typeof input.businessProfile === "object") {
      const nextName = Object.prototype.hasOwnProperty.call(input.businessProfile, "accountName")
        ? input.businessProfile.accountName
        : store.settings.businessProfile.accountName;
      store.settings.businessProfile.accountName = cleanText(nextName).slice(0, 80);
      store.settings.businessProfile.accountNameUpdatedAt = timestamp;
    }

    store.settings.updatedAt = timestamp;
    writeSecrets(secrets);
    writeStore(refreshConfigFlags(store));
    return sanitizedSettings();
  }

  function setLocalWebhookUrl(localUrl) {
    const store = readStore();
    store.settings.webhook.localUrl = cleanText(localUrl);
    store.settings.updatedAt = nowIso();
    writeStore(refreshConfigFlags(store));
    return sanitizedSettings(store);
  }

  function saveWebhookCallbackCheck({ status, error = "", url = "", at = nowIso() } = {}) {
    const store = readStore();
    store.settings.webhook.lastCallbackTestAt = at;
    store.settings.webhook.lastCallbackTestUrl = cleanText(url || store.settings.webhook.publicUrl);
    store.settings.webhook.lastCallbackTestStatus = cleanText(status || "error") || "error";
    store.settings.webhook.lastCallbackTestError = cleanText(error).slice(0, 280);
    store.settings.updatedAt = at;
    writeStore(refreshConfigFlags(store));
    return store;
  }

  function webhookHealth(store = readStore()) {
    const refreshed = refreshConfigFlags(store);
    const settings = refreshed.settings;
    const webhook = settings.webhook || {};
    const diagnostics = normalizeWebhookDiagnostics(refreshed.webhookDiagnostics);
    const publicUrl = cleanText(webhook.publicUrl);
    const localUrl = cleanText(webhook.localUrl);
    const publicInfo = webhookUrlInfo(publicUrl);
    const lastVerifiedPublicUrl = cleanText(webhook.lastVerifiedPublicUrl);
    const lastCallbackTestUrl = cleanText(webhook.lastCallbackTestUrl);
    const callbackMatchesPublicUrl = Boolean(
      webhook.lastCallbackTestAt &&
      publicUrl &&
      (!lastCallbackTestUrl || lastCallbackTestUrl === publicUrl)
    );
    const callbackReachable = webhook.lastCallbackTestStatus === "ok" && callbackMatchesPublicUrl;
    const verificationMatchesPublicUrl = Boolean(
      webhook.lastVerificationAt &&
      publicUrl &&
      (!lastVerifiedPublicUrl || lastVerifiedPublicUrl === publicUrl)
    );
    const issues = [];

    if (settings.mode !== "cloud_api") issues.push({ severity: "error", text: "Official Cloud API mode is not selected." });
    if (!localUrl) issues.push({ severity: "error", text: "The local webhook listener is not running." });
    if (!publicInfo.configured) issues.push({ severity: "error", text: "A public HTTPS webhook URL is required." });
    else if (!publicInfo.valid) issues.push({ severity: "error", text: "The public webhook URL is not valid." });
    else {
      if (!publicInfo.https) issues.push({ severity: "error", text: "The public webhook URL must use HTTPS." });
      if (!publicInfo.publicHost) issues.push({ severity: "error", text: "The public webhook URL cannot be localhost or a private network address." });
    }
    if (!settings.cloud.webhookVerifyTokenConfigured) issues.push({ severity: "error", text: "Webhook verify token is missing." });
    if (settings.connectionStatus !== "connected") issues.push({ severity: "warning", text: "Cloud API connection has not passed the latest test." });
    if (!webhook.lastVerificationAt) {
      issues.push({ severity: "warning", text: "Meta has not verified the saved webhook URL in this app yet." });
    } else if (!verificationMatchesPublicUrl) {
      issues.push({ severity: "warning", text: "The public webhook URL changed after the last Meta verification." });
    }
    if (!webhook.lastCallbackTestAt) {
      issues.push({ severity: "warning", text: "Run the public callback check before expecting inbound messages." });
    } else if (!callbackReachable) {
      issues.push({
        severity: "error",
        text: webhook.lastCallbackTestError || "The last public callback check did not reach this app.",
      });
    }
    if (webhook.lastSignatureErrorAt) {
      issues.push({ severity: "warning", text: "A webhook signature check failed recently." });
    }
    if (!webhook.lastEventAt) {
      issues.push({ severity: "info", text: "No webhook events have reached this app yet." });
    }

    const blockingIssues = issues.filter((issue) => issue.severity === "error");
    return {
      mode: settings.mode,
      connectionStatus: settings.connectionStatus,
      localUrl,
      publicUrl,
      publicUrlInfo: publicInfo,
      verifyTokenConfigured: Boolean(settings.cloud.webhookVerifyTokenConfigured),
      appSecretConfigured: Boolean(settings.cloud.appSecretConfigured),
      lastVerificationAt: webhook.lastVerificationAt || "",
      lastVerifiedPublicUrl,
      verificationMatchesPublicUrl,
      lastEventAt: webhook.lastEventAt || "",
      lastSignatureErrorAt: webhook.lastSignatureErrorAt || "",
      lastStatusAt: diagnostics.lastStatusAt || "",
      lastMatchedStatusAt: diagnostics.lastMatchedStatusAt || "",
      lastUnmatchedStatusAt: diagnostics.lastUnmatchedStatusAt || "",
      lastStatusMessageId: diagnostics.lastStatusMessageId || "",
      lastMatchedStatusMessageId: diagnostics.lastMatchedStatusMessageId || "",
      lastUnmatchedStatusMessageId: diagnostics.lastUnmatchedStatusMessageId || "",
      recentStatusEvents: diagnostics.recentStatusEvents.slice(-10),
      unmatchedStatusEvents: diagnostics.unmatchedStatusEvents.slice(-10),
      lastCallbackTestAt: webhook.lastCallbackTestAt || "",
      lastCallbackTestUrl,
      lastCallbackTestStatus: webhook.lastCallbackTestStatus || "not_checked",
      lastCallbackTestError: webhook.lastCallbackTestError || "",
      callbackReachable,
      canReceiveInbound: blockingIssues.length === 0,
      status: blockingIssues.length ? "blocked" : issues.some((issue) => issue.severity === "warning") ? "needs_check" : "ready",
      issues,
    };
  }

  function hasIsoTimeAtOrAfter(value, reference) {
    const time = new Date(value || "").getTime();
    const referenceTime = new Date(reference || "").getTime();
    return Number.isFinite(time) && Number.isFinite(referenceTime) && time >= referenceTime;
  }

  function secondsSinceIso(value) {
    const time = new Date(value || "").getTime();
    if (!Number.isFinite(time)) return 0;
    return Math.max(0, Math.round((Date.now() - time) / 1000));
  }

  function appendWebhookDiagnosticEvent(list, event, limit = 50) {
    const rows = Array.isArray(list) ? list : [];
    rows.push(event);
    return rows.slice(-limit);
  }

  function deliveryReasonsForAcceptedMessage(message = {}, store = readStore(), health = webhookHealth(store)) {
    const status = cleanText(message.status).toLowerCase();
    if (message.direction !== "outbound" || !["queued", "accepted"].includes(status)) return null;

    const diagnostics = normalizeWebhookDiagnostics(store.webhookDiagnostics);
    const whatsappMessageId = cleanText(message.whatsappMessageId);
    const acceptedAt = status === "accepted"
      ? messageStatusAt(message, "accepted")
      : message.timestamp || message.createdAt || "";
    const recentStatuses = diagnostics.recentStatusEvents || [];
    const unmatchedStatuses = diagnostics.unmatchedStatusEvents || [];
    const matchedThisMessage = recentStatuses.some((event) =>
      event.matched &&
      whatsappMessageId &&
      event.id === whatsappMessageId
    );
    const unmatchedAfterAccepted = unmatchedStatuses.some((event) =>
      hasIsoTimeAtOrAfter(event.receivedAt || event.at, acceptedAt)
    );
    const statusAfterAccepted = recentStatuses.some((event) =>
      hasIsoTimeAtOrAfter(event.receivedAt || event.at, acceptedAt)
    );
    const reasons = [];

    if (!whatsappMessageId) {
      reasons.push({
        code: "missing_message_id",
        severity: "error",
        text: "Meta accepted the API request but no WhatsApp message ID was saved, so delivery status webhooks cannot be matched.",
      });
    }

    for (const issue of (health.issues || []).filter((item) => item.severity === "error").slice(0, 3)) {
      reasons.push({
        code: "webhook_blocked",
        severity: "error",
        text: issue.text,
      });
    }

    if (!health.lastEventAt) {
      reasons.push({
        code: "no_webhook_events",
        severity: "warning",
        text: "Meta accepted the message, but no webhook events have reached this app yet. Delivery cannot move to sent until Meta calls the saved webhook URL.",
      });
    } else if (!diagnostics.lastStatusAt) {
      reasons.push({
        code: "no_status_webhooks",
        severity: "warning",
        text: "Webhook events are reaching the app, but no delivery status events have arrived. Check that the Meta webhook subscription includes WhatsApp message status updates.",
      });
    } else if (!matchedThisMessage && unmatchedAfterAccepted) {
      reasons.push({
        code: "status_not_matched",
        severity: "warning",
        text: "Delivery status webhooks are arriving, but recent status IDs did not match this local message ID. Confirm the webhook is connected to the same WhatsApp Business Account and phone number.",
      });
    } else if (!matchedThisMessage && statusAfterAccepted) {
      reasons.push({
        code: "waiting_for_this_message_status",
        severity: "info",
        text: "Other delivery status webhooks have arrived since this send, but none for this message ID yet.",
      });
    }

    if (!reasons.some((reason) => reason.severity === "error")) {
      for (const issue of (health.issues || []).filter((item) => item.severity === "warning").slice(0, 2)) {
        reasons.push({
          code: "webhook_needs_check",
          severity: "warning",
          text: issue.text,
        });
      }
    }

    if (!reasons.length) {
      reasons.push({
        code: "awaiting_meta_status",
        severity: "info",
        text: "Meta accepted the request and returned a message ID. The app is waiting for a sent, delivered, read, or failed status webhook for that ID.",
      });
    }

    return {
      state: "awaiting_delivery_status",
      label: status === "queued" ? "Queued locally" : "API accepted, waiting for delivery status",
      status,
      whatsappMessageId,
      acceptedAt,
      ageSeconds: secondsSinceIso(acceptedAt),
      reason: reasons[0]?.text || "",
      reasons,
      webhook: {
        status: health.status,
        lastEventAt: health.lastEventAt || "",
        lastStatusAt: diagnostics.lastStatusAt || "",
        lastMatchedStatusAt: diagnostics.lastMatchedStatusAt || "",
        lastUnmatchedStatusAt: diagnostics.lastUnmatchedStatusAt || "",
      },
    };
  }

  function publicMessageWithDelivery(message = {}, store = readStore()) {
    const row = publicMessage(message);
    const deliveryDiagnostics = deliveryReasonsForAcceptedMessage(message, store);
    if (deliveryDiagnostics) row.deliveryDiagnostics = deliveryDiagnostics;
    return row;
  }

  function publicCampaignWithDelivery(campaign = {}, store = readStore()) {
    const row = publicCampaign(campaign);
    row.recipients = row.recipients.map((recipient) => {
      if (recipient.status !== "accepted") return recipient;
      const message = (store.messages || []).find((item) =>
        (recipient.messageId && item.whatsappMessageId === recipient.messageId) ||
        (
          cleanText(item.raw?.campaignId) === row.id &&
          cleanText(item.raw?.campaignRecipientId) === recipient.id
        )
      );
      const diagnostics = message
        ? deliveryReasonsForAcceptedMessage(message, store)
        : {
            state: "missing_local_message",
            label: "API accepted, local message missing",
            status: recipient.status,
            whatsappMessageId: cleanText(recipient.messageId),
            acceptedAt: recipient.acceptedAt || "",
            ageSeconds: secondsSinceIso(recipient.acceptedAt),
            reason: "This campaign recipient is marked API accepted, but the matching local outbound message record was not found. A delivery status webhook cannot update it until the local message ID is available.",
            reasons: [
              {
                code: "missing_local_message",
                severity: "error",
                text: "This campaign recipient is marked API accepted, but the matching local outbound message record was not found. A delivery status webhook cannot update it until the local message ID is available.",
              },
            ],
            webhook: {
              status: webhookHealth(store).status,
              lastEventAt: store.settings?.webhook?.lastEventAt || "",
            },
          };
      return diagnostics ? { ...recipient, deliveryDiagnostics: diagnostics } : recipient;
    });
    return row;
  }

  async function checkWebhookReachability() {
    const store = readStore();
    const config = resolveCloudConfig(store);
    const publicUrl = cleanText(store.settings.webhook.publicUrl);
    const at = nowIso();

    function finish(success, error = "", details = {}) {
      const checkedStore = saveWebhookCallbackCheck({
        status: success ? "ok" : "error",
        error,
        url: publicUrl,
        at,
      });
      return {
        success: true,
        reachable: success,
        error,
        ...details,
        webhookHealth: webhookHealth(checkedStore),
        settings: sanitizedSettings(checkedStore),
      };
    }

    const publicInfo = webhookUrlInfo(publicUrl);
    if (!publicInfo.configured) return finish(false, "Add a public HTTPS webhook URL first.");
    if (!publicInfo.valid) return finish(false, "Public webhook URL is not valid.");
    if (!publicInfo.https) return finish(false, "Public webhook URL must use HTTPS.");
    if (!publicInfo.publicHost) return finish(false, "Public webhook URL cannot be localhost or a private network address.");
    if (!config.webhookVerifyToken) return finish(false, "Webhook verify token is missing.");

    let checkUrl;
    try {
      checkUrl = new URL(publicUrl);
    } catch (_) {
      return finish(false, "Public webhook URL is not valid.");
    }

    const challenge = `crm_check_${stableHash(`${at}:${Math.random()}`)}`;
    checkUrl.searchParams.set("hub.mode", "subscribe");
    checkUrl.searchParams.set("hub.verify_token", config.webhookVerifyToken);
    checkUrl.searchParams.set("hub.challenge", challenge);
    checkUrl.searchParams.set("crm.self_test", "1");

    try {
      const response = await requestTextUrl(checkUrl.toString());
      const body = cleanText(response.body);
      if (response.statusCode !== 200) {
        return finish(false, `Public webhook returned HTTP ${response.statusCode}.`, {
          statusCode: response.statusCode,
          responseBody: body.slice(0, 180),
        });
      }
      if (body !== challenge) {
        return finish(false, "Public webhook did not return the expected verification challenge.", {
          statusCode: response.statusCode,
          responseBody: body.slice(0, 180),
        });
      }
      return finish(true, "", { statusCode: response.statusCode });
    } catch (err) {
      return finish(false, webhookCheckErrorMessage(err));
    }
  }

  async function sendWebhookTestMessage(input = {}) {
    const phone = normalizePhone(input.phone) || "201000000001";
    const name = cleanText(input.name || "Webhook Test");
    const body = cleanMessageText(input.body || `Webhook test message ${nowIso()}`);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await handleWebhookPayload({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                contacts: [{ wa_id: phone, profile: { name } }],
                messages: [
                  {
                    from: phone,
                    id: `wamid.crm-test.${stableHash(`${phone}:${body}:${timestamp}:${Math.random()}`)}`,
                    timestamp,
                    type: "text",
                    text: { body },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    return {
      ...result,
      webhookHealth: webhookHealth(),
      conversationId: result.messages[0]?.conversation?.id || "",
    };
  }

  function verifyWebhook(query = {}) {
    const store = readStore();
    const config = resolveCloudConfig(store);
    const mode = query["hub.mode"] || query.hub_mode || query.mode;
    const token = query["hub.verify_token"] || query.hub_verify_token || query.verify_token;
    const challenge = query["hub.challenge"] || query.hub_challenge || query.challenge;
    const selfTest = normalizeBoolean(query["crm.self_test"] || query.crm_self_test || query.self_test);

    if (mode === "subscribe" && config.webhookVerifyToken && token === config.webhookVerifyToken) {
      if (selfTest) {
        store.settings.webhook.lastCallbackTestAt = nowIso();
        store.settings.webhook.lastCallbackTestStatus = "ok";
        store.settings.webhook.lastCallbackTestError = "";
        store.settings.webhook.lastCallbackTestUrl = store.settings.webhook.publicUrl;
      } else {
        store.settings.webhook.lastVerificationAt = nowIso();
        store.settings.webhook.lastVerifiedPublicUrl = store.settings.webhook.publicUrl;
      }
      store.settings.connectionStatus = store.settings.connectionStatus === "connected" ? "connected" : "not_connected";
      writeStore(refreshConfigFlags(store));
      return { success: true, challenge: String(challenge || "") };
    }

    if (selfTest) {
      store.settings.webhook.lastCallbackTestAt = nowIso();
      store.settings.webhook.lastCallbackTestStatus = "error";
      store.settings.webhook.lastCallbackTestError = "Webhook verification failed.";
      store.settings.webhook.lastCallbackTestUrl = store.settings.webhook.publicUrl;
      writeStore(refreshConfigFlags(store));
    }

    return { success: false, status: 403, error: "Webhook verification failed." };
  }

  function verifySignature(rawBody, signatureHeader) {
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (!config.appSecret) return { valid: true, skipped: true };
    if (!signatureHeader || !String(signatureHeader).startsWith("sha256=")) {
      store.settings.webhook.lastSignatureErrorAt = nowIso();
      writeStore(refreshConfigFlags(store));
      return { valid: false, skipped: false };
    }

    const expected = `sha256=${crypto.createHmac("sha256", config.appSecret).update(rawBody).digest("hex")}`;
    const expectedBuffer = Buffer.from(expected);
    const actualBuffer = Buffer.from(String(signatureHeader));
    const valid = expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);

    if (!valid) {
      store.settings.webhook.lastSignatureErrorAt = nowIso();
      writeStore(refreshConfigFlags(store));
    }

    return { valid, skipped: false };
  }

  function markProcessed(store, key) {
    if (!key) return true;
    if (store.processedEvents.some((event) => event.key === key)) return false;
    store.processedEvents.push({ key, at: nowIso() });
    if (store.processedEvents.length > MAX_PROCESSED_EVENTS) {
      store.processedEvents = store.processedEvents.slice(-MAX_PROCESSED_EVENTS);
    }
    return true;
  }

  function webhookMessageEventKey(rawMessage = {}) {
    const whatsappMessageId = cleanText(rawMessage.id);
    if (whatsappMessageId) return `message:${whatsappMessageId}`;

    const type = cleanText(rawMessage.type || "unknown");
    const media = rawMessage[type] || {};
    return `message-fallback:${stableHash(JSON.stringify({
      from: cleanText(rawMessage.from),
      fromUserId: cleanText(rawMessage.from_user_id),
      timestamp: cleanText(rawMessage.timestamp),
      type,
      text: cleanMessageText(rawMessage.text?.body),
      mediaId: cleanText(media.id),
      interactive: rawMessage.interactive || null,
      button: rawMessage.button || null,
    }))}`;
  }

  function findContactIndex(store, input = {}) {
    const { phone, userId, parentUserId } = normalizeRecipientIdentity(input);
    const whatsappId = normalizePhone(input.whatsappId || input.waId || input.from || phone);
    return store.contacts.findIndex((contact) =>
      (whatsappId && contact.whatsappId === whatsappId) ||
      (phone && contact.phone === phone) ||
      (userId && (contact.userId === userId || contact.parentUserId === userId)) ||
      (parentUserId && contact.parentUserId === parentUserId) ||
      (input.id && contact.id === input.id)
    );
  }

  function upsertContact(store, input = {}) {
    const timestamp = nowIso();
    const identity = normalizeRecipientIdentity(input);
    const phone = identity.phone;
    const whatsappId = normalizePhone(input.whatsappId || input.waId || input.from || phone);
    const userId = identity.userId;
    const parentUserId = identity.parentUserId;
    if (!phone && !whatsappId && !userId && !cleanText(input.name)) throw new Error("Contact needs a name, valid phone number, or WhatsApp user ID.");

    const index = findContactIndex(store, { ...input, phone, whatsappId, userId, parentUserId });
    const existing = index >= 0 ? store.contacts[index] : null;
    const incomingTags = uniqueStrings([...(existing?.tags || []), ...(Array.isArray(input.tags) ? input.tags : String(input.tags || "").split(","))].map(normalizeTag));
    const source = cleanText(input.source || existing?.source || "manual");
    const optInStatus = resolveOptInStatus(input.optInStatus, existing?.optInStatus);
    const name = cleanText(input.name || input.profileName || input.username || existing?.name || userId || "");
    const contact = {
      ...(existing || {}),
      id: existing?.id || cleanText(input.id) || `wa_contact_${stableHash(whatsappId || phone || userId || name)}`,
      name,
      phone: phone || existing?.phone || "",
      whatsappId: whatsappId || existing?.whatsappId || phone || "",
      userId: userId || existing?.userId || "",
      parentUserId: parentUserId || existing?.parentUserId || "",
      username: cleanText(input.username || existing?.username || ""),
      tags: incomingTags,
      source,
      optInStatus,
      optedInAt: optInStatus === "opted_in" ? input.optedInAt || existing?.optedInAt || timestamp : existing?.optedInAt || null,
      optedOutAt: optInStatus === "opted_out" ? input.optedOutAt || existing?.optedOutAt || timestamp : existing?.optedOutAt || null,
      leadStage: normalizeLeadStage(input.leadStage || existing?.leadStage || "New"),
      followUpAt: cleanText(input.followUpAt || existing?.followUpAt || ""),
      assignedAgent: cleanText(input.assignedAgent || existing?.assignedAgent || ""),
      lastMessageAt: input.lastMessageAt || existing?.lastMessageAt || null,
      createdAt: existing?.createdAt || timestamp,
      updatedAt: timestamp,
    };

    if (index >= 0) store.contacts[index] = contact;
    else store.contacts.push(contact);
    return contact;
  }

  function upsertConversation(store, contact, patch = {}) {
    const timestamp = nowIso();
    const userId = normalizeWhatsAppUserId(contact.userId || patch.userId);
    const parentUserId = normalizeWhatsAppUserId(contact.parentUserId || patch.parentUserId);
    let conversation = store.conversations.find((item) =>
      item.contactId === contact.id ||
      (userId && (item.userId === userId || item.parentUserId === userId)) ||
      (parentUserId && item.parentUserId === parentUserId)
    );
    if (!conversation) {
      conversation = {
        id: `wa_conv_${stableHash(contact.id)}`,
        contactId: contact.id,
        phone: contact.phone,
        whatsappId: contact.whatsappId,
        userId: contact.userId || "",
        parentUserId: contact.parentUserId || "",
        title: contact.name || contact.phone || contact.whatsappId || contact.userId || "WhatsApp contact",
        status: "open",
        unreadCount: 0,
        assignedAgent: contact.assignedAgent || "",
        tags: [...(contact.tags || [])],
        leadStage: contact.leadStage || "New",
        followUpAt: contact.followUpAt || "",
        lastMessageAt: null,
        lastInboundAt: null,
        lastOutboundAt: null,
        lastMessagePreview: "",
        lastMessageDirection: "",
        lastMessageStatus: "",
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      store.conversations.push(conversation);
    }

    Object.assign(conversation, {
      phone: contact.phone || conversation.phone,
      whatsappId: contact.whatsappId || conversation.whatsappId,
      userId: contact.userId || conversation.userId || patch.userId || "",
      parentUserId: contact.parentUserId || conversation.parentUserId || patch.parentUserId || "",
      title: contact.name || conversation.title,
      assignedAgent: patch.assignedAgent !== undefined ? cleanText(patch.assignedAgent) : conversation.assignedAgent,
      tags: patch.tags ? uniqueStrings(patch.tags.map(normalizeTag)) : uniqueStrings([...(conversation.tags || []), ...(contact.tags || [])]),
      leadStage: patch.leadStage ? normalizeLeadStage(patch.leadStage) : contact.leadStage || conversation.leadStage || "New",
      followUpAt: patch.followUpAt !== undefined ? cleanText(patch.followUpAt) : contact.followUpAt || conversation.followUpAt || "",
      updatedAt: timestamp,
    });

    if (patch.status && ["open", "closed"].includes(patch.status)) conversation.status = patch.status;
    if (patch.lastMessageAt) conversation.lastMessageAt = patch.lastMessageAt;
    if (patch.lastInboundAt) conversation.lastInboundAt = patch.lastInboundAt;
    if (patch.lastOutboundAt) conversation.lastOutboundAt = patch.lastOutboundAt;
    if (patch.lastMessagePreview !== undefined) conversation.lastMessagePreview = cleanText(patch.lastMessagePreview).slice(0, 180);
    if (patch.lastMessageDirection !== undefined) conversation.lastMessageDirection = cleanText(patch.lastMessageDirection);
    if (patch.lastMessageStatus !== undefined) conversation.lastMessageStatus = cleanText(patch.lastMessageStatus);
    if (patch.incrementUnread) conversation.unreadCount = Number(conversation.unreadCount || 0) + 1;
    if (patch.clearUnread) conversation.unreadCount = 0;

    return conversation;
  }

  function findConversationForContact(store, contact = {}) {
    const phone = normalizePhone(contact.phone || contact.whatsappId);
    const userId = normalizeWhatsAppUserId(contact.userId);
    const parentUserId = normalizeWhatsAppUserId(contact.parentUserId);
    return store.conversations
      .filter((conversation) =>
        conversation.contactId === contact.id ||
        (phone && (conversation.phone === phone || conversation.whatsappId === phone)) ||
        (userId && (conversation.userId === userId || conversation.parentUserId === userId)) ||
        (parentUserId && conversation.parentUserId === parentUserId)
      )
      .sort((a, b) => new Date(b.lastMessageAt || b.updatedAt || 0) - new Date(a.lastMessageAt || a.updatedAt || 0))[0] || null;
  }

  function publicContact(contact = {}, store = readStore()) {
    const conversation = findConversationForContact(store, contact);
    return {
      ...publicContactRecord(contact),
      conversationId: conversation?.id || "",
      conversationStatus: conversation?.status || "",
      lastInboundAt: conversation?.lastInboundAt || "",
      lastOutboundAt: conversation?.lastOutboundAt || "",
      customerServiceWindow: customerServiceWindowInfo(conversation?.lastInboundAt || contact.lastInboundAt),
    };
  }

  function contactHasOpenCustomerServiceWindow(store, contact = {}, nowMs = Date.now()) {
    const conversation = findConversationForContact(store, contact);
    return isInsideCustomerServiceWindow(conversation?.lastInboundAt || contact.lastInboundAt, nowMs);
  }

  function outboundRecipientIdentity(input = {}, contact = {}, conversation = {}) {
    const direct = normalizeRecipientIdentity(input);
    const stored = normalizeRecipientIdentity({
      phone: contact.phone || contact.whatsappId || conversation.phone || conversation.whatsappId,
      userId: contact.userId || conversation.userId,
      parentUserId: contact.parentUserId || conversation.parentUserId,
    });
    return {
      phone: direct.phone || stored.phone,
      userId: direct.userId || stored.userId || stored.parentUserId,
      parentUserId: direct.parentUserId || stored.parentUserId,
    };
  }

  function messageStatusAt(message = {}, status) {
    const history = Array.isArray(message.statusHistory) ? message.statusHistory : [];
    const entry = [...history].reverse().find((item) => item.status === status && item.at);
    return entry?.at || message.timestamp || message.createdAt || nowIso();
  }

  function applyCampaignRecipientConfirmation(recipient, status, statusAt, messageId) {
    const statusRank = {
      scheduled: 0,
      sending: 1,
      accepted: 2,
      sent: 3,
      delivered: 4,
      read: 5,
    };
    const incomingRank = statusRank[status] || 0;
    const currentRank = statusRank[recipient.status] || 0;
    let changed = false;

    if (incomingRank >= currentRank && recipient.status !== status) {
      recipient.status = status;
      changed = true;
    }

    if (messageId && recipient.messageId !== messageId) {
      recipient.messageId = messageId;
      changed = true;
    }

    if (status === "sent" && !recipient.sentAt) {
      recipient.sentAt = statusAt;
      changed = true;
    }
    if (status === "delivered") {
      if (!recipient.sentAt) recipient.sentAt = statusAt;
      if (!recipient.deliveredAt) recipient.deliveredAt = statusAt;
      changed = true;
    }
    if (status === "read") {
      if (!recipient.sentAt) recipient.sentAt = statusAt;
      if (!recipient.deliveredAt) recipient.deliveredAt = statusAt;
      if (!recipient.readAt) recipient.readAt = statusAt;
      changed = true;
    }

    if (recipient.error) {
      recipient.error = "";
      changed = true;
    }
    return changed;
  }

  function reconcileCampaignStatusesFromMessages(store) {
    for (const message of store.messages || []) {
      if (message.status !== "failed") continue;

      const campaignId = cleanText(message.raw?.campaignId);
      const recipientId = cleanText(message.raw?.campaignRecipientId);
      if (!campaignId || !recipientId) continue;

      const campaign = store.campaigns.find((item) => item.id === campaignId);
      const recipient = campaign?.recipients.find((item) => item.id === recipientId);
      if (!campaign || !recipient || recipient.status === "failed") continue;

      recipient.status = "failed";
      recipient.failedAt = recipient.failedAt || messageStatusAt(message, "failed");
      recipient.error = message.error || recipient.error || "WhatsApp reported this message as failed.";
      finishCampaignIfDone(campaign);
    }
    return store;
  }

  function addMessage(store, input = {}) {
    const whatsappMessageId = cleanText(input.whatsappMessageId);
    if (whatsappMessageId) {
      const existing = store.messages.find((message) => message.whatsappMessageId === whatsappMessageId);
      if (existing) return { message: existing, created: false };
    }

    const direction = input.direction || "inbound";
    const webhookEventKey = direction === "inbound" && input.raw && typeof input.raw === "object"
      ? cleanText(input.webhookEventKey || webhookMessageEventKey(input.raw))
      : "";
    if (webhookEventKey) {
      const existing = store.messages.find((message) => {
        if (cleanText(message.webhookEventKey) === webhookEventKey) return true;
        if (!message.whatsappMessageId && message.raw && typeof message.raw === "object") {
          return webhookMessageEventKey(message.raw) === webhookEventKey;
        }
        return false;
      });
      if (existing) return { message: existing, created: false };
    }

    const timestamp = input.timestamp || nowIso();
    const status = VALID_MESSAGE_STATUSES.has(input.status) ? input.status : direction === "inbound" ? "received" : "queued";
    const message = {
      id: input.id || makeId("wa_msg"),
      whatsappMessageId,
      conversationId: input.conversationId,
      contactId: input.contactId,
      direction,
      type: input.type || "text",
      body: cleanMessageText(input.body),
      media: input.media || null,
      interactive: input.interactive || null,
      userId: normalizeWhatsAppUserId(input.userId),
      parentUserId: normalizeWhatsAppUserId(input.parentUserId),
      webhookEventKey,
      status,
      statusHistory: [{ status, at: timestamp }],
      error: cleanText(input.error),
      timestamp,
      createdAt: nowIso(),
      raw: input.raw || null,
    };
    store.messages.push(message);
    return { message, created: true };
  }

  function statusEventTimestamp(statusEvent = {}) {
    return statusEvent.timestamp ? new Date(Number(statusEvent.timestamp) * 1000).toISOString() : nowIso();
  }

  function statusEventError(statusEvent = {}) {
    if (!Array.isArray(statusEvent.errors) || !statusEvent.errors.length) return "";
    return cleanText(statusEvent.errors.map((err) => err.message || err.title || err.code).filter(Boolean).join("; "));
  }

  function recordWebhookStatusDiagnostic(store, statusEvent = {}, statusResult = null) {
    const receivedAt = nowIso();
    const diagnostics = normalizeWebhookDiagnostics(store.webhookDiagnostics);
    const event = normalizeWebhookStatusEventDiagnostic({
      id: statusEvent.id,
      status: statusEvent.status,
      at: statusEventTimestamp(statusEvent),
      receivedAt,
      matched: Boolean(statusResult?.message),
      messageId: statusResult?.message?.id || "",
      error: statusEventError(statusEvent),
    });

    diagnostics.lastStatusAt = event.at || receivedAt;
    diagnostics.lastStatusMessageId = event.id;
    diagnostics.recentStatusEvents = appendWebhookDiagnosticEvent(diagnostics.recentStatusEvents, event);

    if (event.matched) {
      diagnostics.lastMatchedStatusAt = event.at || receivedAt;
      diagnostics.lastMatchedStatusMessageId = event.id;
    } else {
      diagnostics.lastUnmatchedStatusAt = event.at || receivedAt;
      diagnostics.lastUnmatchedStatusMessageId = event.id;
      diagnostics.unmatchedStatusEvents = appendWebhookDiagnosticEvent(diagnostics.unmatchedStatusEvents, event);
    }

    store.webhookDiagnostics = diagnostics;
    return event;
  }

  function reconcileCampaignRecipientStatus(store, message, status, statusAt, error = "") {
    const campaignId = cleanText(message?.raw?.campaignId);
    const recipientId = cleanText(message?.raw?.campaignRecipientId);
    if (!campaignId || !recipientId) return null;

    const campaign = store.campaigns.find((item) => item.id === campaignId);
    const recipient = campaign?.recipients.find((item) => item.id === recipientId);
    if (!campaign || !recipient) return null;

    if (status === "failed") {
      recipient.status = "failed";
      recipient.failedAt = statusAt;
      recipient.error = error || "WhatsApp reported this message as failed.";
      finishCampaignIfDone(campaign);
      return publicCampaignWithDelivery(campaign, store);
    }

    if (recipient.status === "failed") return null;

    const changed = ["sent", "delivered", "read"].includes(status)
      ? applyCampaignRecipientConfirmation(recipient, status, statusAt, message.whatsappMessageId)
      : false;

    if (!changed) return null;
    finishCampaignIfDone(campaign);
    return publicCampaignWithDelivery(campaign, store);
  }

  function updateMessageStatus(store, statusEvent = {}) {
    const whatsappMessageId = cleanText(statusEvent.id);
    if (!whatsappMessageId) return null;
    const message = store.messages.find((item) => item.whatsappMessageId === whatsappMessageId);
    if (!message) return null;

    const status = cleanText(statusEvent.status).toLowerCase();
    const statusAt = statusEventTimestamp(statusEvent);
    let error = "";
    if (VALID_MESSAGE_STATUSES.has(status)) {
      message.status = status;
      message.statusHistory = Array.isArray(message.statusHistory) ? message.statusHistory : [];
      message.statusHistory.push({
        status,
        at: statusAt,
      });
    }
    error = statusEventError(statusEvent);
    if (error) {
      message.error = error;
    }
    if (message.direction === "outbound") {
      const conversation = store.conversations.find((item) => item.id === message.conversationId);
      const latestMessage = latestConversationMessage(store, message.conversationId);
      if (conversation && (!latestMessage || latestMessage.id === message.id)) {
        conversation.lastMessagePreview = conversationPreviewFromMessage(message);
        conversation.lastMessageDirection = "outbound";
        conversation.lastMessageStatus = message.status;
        conversation.updatedAt = nowIso();
      }
    }
    const campaign = VALID_MESSAGE_STATUSES.has(status)
      ? reconcileCampaignRecipientStatus(store, message, status, statusAt, error || message.error)
      : null;
    return { message, campaign };
  }

  async function runAutomation(store, contact, conversation, parsedMessage) {
    if (automationFeatureDisabled(activeFeatureFlags)) return [];
    if (store.settings.mode !== "cloud_api") return [];
    const body = cleanText(parsedMessage.body).toLowerCase();
    if (!body || isOptOutText(body)) return [];

    const replies = [];
    const now = new Date();
    const eligibleRules = store.automationRules.filter((rule) => rule.enabled && cleanText(rule.message));

    for (const rule of eligibleRules) {
      let shouldSend = false;
      if (rule.type === "greeting" && !contact.greetingSentAt) {
        shouldSend = true;
        contact.greetingSentAt = nowIso();
      } else if (rule.type === "away_hours") {
        const day = now.getDay();
        const hour = now.getHours();
        const activeDays = Array.isArray(rule.days) ? rule.days : [1, 2, 3, 4, 5];
        const outsideHours = !activeDays.includes(day) || hour < Number(rule.startHour || 9) || hour >= Number(rule.endHour || 18);
        shouldSend = outsideHours;
      } else if (rule.type === "keyword") {
        const keywords = Array.isArray(rule.keywords) ? rule.keywords : [];
        shouldSend = keywords.some((keyword) => body.includes(cleanText(keyword).toLowerCase()));
      }

      if (!shouldSend) continue;
      const lastSentAt = rule.lastSentAt ? new Date(rule.lastSentAt).getTime() : 0;
      const minMs = Number(rule.minMinutesBetweenReplies || 0) * 60 * 1000;
      if (lastSentAt && minMs && Date.now() - lastSentAt < minMs) continue;

      try {
        const sent = await sendMessageInternal(store, {
          to: contact.phone || contact.whatsappId,
          body: rule.message,
          contactId: contact.id,
          conversationId: conversation.id,
          skipWrite: true,
          automationRuleId: rule.id,
        });
        rule.lastSentAt = nowIso();
        replies.push(sent);
      } catch (err) {
        log.warn("WhatsApp automation reply skipped:", err.message);
      }
    }

    return replies;
  }

  function templateStatusFromWebhookEvent(value = {}) {
    const event = cleanText(value.event || value.status || value.decision).toUpperCase();
    if (event === "APPROVED" || event === "REINSTATED") return "approved";
    if (event === "REJECTED") return "rejected";
    if (event === "PENDING") return "pending";
    if (event === "PAUSED") return "paused";
    if (event === "DISABLED") return "disabled";
    if (event === "DELETED") return "deleted";
    if (event === "PENDING_DELETION") return "pending_deletion";
    if (event === "IN_APPEAL") return "in_appeal";
    if (event === "FLAGGED") return "flagged";
    return event.toLowerCase() || "pending";
  }

  function templateStatusWebhookEventKey(entry = {}, value = {}) {
    return [
      "template_status",
      cleanText(entry.id),
      cleanText(value.message_template_id),
      cleanText(value.message_template_name),
      normalizeTemplateLanguage(value.message_template_language || ""),
      cleanText(value.event || value.status || value.decision),
      cleanText(value.reason || value.rejection_reason),
    ].join(":");
  }

  function updateTemplateStatusFromWebhook(store = {}, value = {}) {
    const timestamp = nowIso();
    const metaTemplateId = cleanText(value.message_template_id || value.template_id || value.id);
    const name = cleanText(value.message_template_name || value.name);
    const language = normalizeTemplateLanguage(value.message_template_language || value.language || "en_US");
    const status = templateStatusFromWebhookEvent(value);
    if (!metaTemplateId && !name) return null;

    const existing = (store.messageTemplates || []).find((template) =>
      (metaTemplateId && cleanText(template.metaTemplateId || template.id) === metaTemplateId) ||
      (name && cleanText(template.name).toLowerCase() === name.toLowerCase() && templateLanguageKey(template.language || "en_US") === templateLanguageKey(language))
    ) || null;

    return upsertMetaTemplateRecord(store, {
      id: metaTemplateId || existing?.metaTemplateId || existing?.id,
      name: name || existing?.name,
      language: language || existing?.language,
      category: value.message_template_category || value.category || existing?.category || "marketing",
      status,
      body: existing?.body || "",
      variables: existing?.variables || [],
      components: existing?.body ? [{ type: "BODY", text: existing.body }] : [],
    }, timestamp, {
      metaStatusUpdatedAt: timestamp,
      metaStatusEvent: cleanText(value.event || value.status || value.decision),
      rejectionReason: cleanText(value.reason || value.rejection_reason),
    });
  }

  async function handleWebhookPayload(payload = {}) {
    return enqueueWebhookProcessing(() => processWebhookPayload(payload));
  }

  async function processWebhookPayload(payload = {}) {
    const store = readStore();
    const result = {
      success: true,
      processedMessages: 0,
      statusEvents: 0,
      statusUpdates: 0,
      unmatchedStatusUpdates: 0,
      templateStatusEvents: 0,
      templateUpdates: 0,
      duplicates: 0,
      automationReplies: 0,
      messages: [],
      campaigns: [],
      templates: [],
    };

    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        if (cleanText(change.field) === "message_template_status_update") {
          const eventKey = templateStatusWebhookEventKey(entry, value);
          if (!markProcessed(store, eventKey)) {
            result.duplicates += 1;
            continue;
          }
          result.templateStatusEvents += 1;
          const template = updateTemplateStatusFromWebhook(store, value);
          if (template) {
            result.templateUpdates += 1;
            result.templates.push(template);
          }
          continue;
        }

        const contactsByWaId = new Map(
          (value.contacts || [])
            .map((contact) => [normalizePhone(contact.wa_id), contact])
            .filter(([key]) => key)
        );
        const contactsByUserId = new Map(
          (value.contacts || [])
            .flatMap((contact) => [
              [normalizeWhatsAppUserId(contact.user_id), contact],
              [normalizeWhatsAppUserId(contact.parent_user_id), contact],
            ])
            .filter(([key]) => key)
        );

        for (const rawMessage of value.messages || []) {
          const eventKey = webhookMessageEventKey(rawMessage);
          if (!markProcessed(store, eventKey)) {
            result.duplicates += 1;
            continue;
          }

          const profile =
            contactsByWaId.get(normalizePhone(rawMessage.from)) ||
            contactsByUserId.get(normalizeWhatsAppUserId(rawMessage.from_user_id || rawMessage.from_parent_user_id || rawMessage.from)) ||
            {};
          const parsed = parseWebhookMessage(rawMessage, profile);
          if (parsed.media) {
            const localId = parsed.media.localId || localMediaId(parsed.media.id || `${parsed.whatsappMessageId}:${parsed.type}`);
            parsed.media = {
              ...parsed.media,
              localId,
              localUrl: mediaLocalUrl(localId),
              downloadStatus: parsed.media.downloadStatus || "pending",
              downloadError: "",
            };
          }
          const contact = upsertContact(store, {
            name: parsed.profileName,
            phone: parsed.from,
            whatsappId: parsed.from,
            userId: parsed.fromUserId,
            parentUserId: parsed.fromParentUserId,
            username: profile?.profile?.username,
            source: "whatsapp_webhook",
          });
          const conversation = upsertConversation(store, contact, {
            status: "open",
          });

          const messageResult = addMessage(store, {
            whatsappMessageId: parsed.whatsappMessageId,
            conversationId: conversation.id,
            contactId: contact.id,
            direction: "inbound",
            type: parsed.type,
            body: parsed.body,
            media: parsed.media,
            interactive: parsed.interactive,
            userId: parsed.fromUserId,
            parentUserId: parsed.fromParentUserId,
            webhookEventKey: eventKey,
            status: "received",
            timestamp: parsed.timestamp,
            raw: rawMessage,
          });
          if (!messageResult.created) {
            result.duplicates += 1;
            continue;
          }

          upsertConversation(store, contact, {
            status: "open",
            incrementUnread: true,
            lastMessageAt: parsed.timestamp,
            lastInboundAt: parsed.timestamp,
            lastMessagePreview: conversationPreviewFromMessage(messageResult.message),
            lastMessageDirection: "inbound",
            lastMessageStatus: "received",
          });
          contact.lastMessageAt = parsed.timestamp;
          contact.updatedAt = nowIso();
          result.messages.push(buildWebhookMessageEvent({
            message: messageResult.message,
            contact,
            conversation,
          }));

          if (isOptOutText(parsed.body)) {
            contact.optInStatus = "opted_out";
            contact.optedOutAt = nowIso();
            contact.updatedAt = nowIso();
          }

          result.processedMessages += 1;
          const automationReplies = await runAutomation(store, contact, conversation, parsed);
          result.automationReplies += automationReplies.length;
        }

        for (const statusEvent of value.statuses || []) {
          const eventKey = `status:${statusEvent.id}:${statusEvent.status}:${statusEvent.timestamp || ""}`;
          if (!markProcessed(store, eventKey)) {
            result.duplicates += 1;
            continue;
          }
          const statusResult = updateMessageStatus(store, statusEvent);
          const statusDiagnostic = recordWebhookStatusDiagnostic(store, statusEvent, statusResult);
          result.statusEvents += 1;
          if (statusResult) {
            result.statusUpdates += 1;
            if (statusResult.campaign) result.campaigns.push(statusResult.campaign);
          } else if (!statusDiagnostic.matched) {
            result.unmatchedStatusUpdates += 1;
          }
        }
      }
    }

    store.settings.webhook.lastEventAt = nowIso();
    writeStore(refreshConfigFlags(store));
    log.info?.("WhatsApp webhook processed:", {
      processedMessages: result.processedMessages,
      statusEvents: result.statusEvents,
      statusUpdates: result.statusUpdates,
      unmatchedStatusUpdates: result.unmatchedStatusUpdates,
      templateStatusEvents: result.templateStatusEvents,
      templateUpdates: result.templateUpdates,
      duplicates: result.duplicates,
      automationReplies: result.automationReplies,
    });
    for (const campaign of result.campaigns) {
      events.emit("campaign-event", { campaign, at: store.settings.webhook.lastEventAt });
    }
    if (result.messages.length || result.statusUpdates || result.unmatchedStatusUpdates || result.templateUpdates) {
      try {
        events.emit("webhook-event", {
          ...result,
          webhookHealth: webhookHealth(store),
          receivedAt: store.settings.webhook.lastEventAt,
        });
      } catch (err) {
        log.warn("WhatsApp webhook event listener failed:", err.message);
      }
    }
    scheduleVideoMediaDownload(result.messages);
    return result;
  }

  async function handleWebhookHttp(rawBody, headers = {}) {
    const signature = headers["x-hub-signature-256"] || headers["X-Hub-Signature-256"];
    const signatureResult = verifySignature(rawBody, signature);
    if (!signatureResult.valid) {
      return { success: false, status: 403, error: "Invalid WhatsApp webhook signature." };
    }

    let payload;
    try {
      payload = JSON.parse(rawBody || "{}");
    } catch (_) {
      return { success: false, status: 400, error: "Invalid JSON webhook payload." };
    }

    return handleWebhookPayload(payload);
  }

  function checkSendRate(key = "default") {
    const now = Date.now();
    const windowMs = 60 * 1000;
    const max = 30;
    const rows = (sendRateState.get(key) || []).filter((timestamp) => now - timestamp < windowMs);
    if (rows.length >= max) {
      const err = new Error("Rate limit reached. Wait before sending more WhatsApp messages.");
      err.status = 429;
      throw err;
    }
    rows.push(now);
    sendRateState.set(key, rows);
  }

  async function sendMessageInternal(existingStore, input = {}) {
    checkSendRate("send-message");
    const store = existingStore || readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Official WhatsApp Cloud API mode is not connected.");
    if (!config.phoneNumberId || !config.accessToken) {
      throw new Error("Phone Number ID and access token are required to send WhatsApp messages.");
    }

    const inputIdentity = normalizeRecipientIdentity(input);
    const contactIndex = findContactIndex(store, { ...input, id: input.contactId, phone: inputIdentity.phone, userId: inputIdentity.userId });
    if (contactIndex < 0 && !inputIdentity.phone && !inputIdentity.userId) throw new Error("A valid WhatsApp phone number or user ID is required.");
    const contact = contactIndex >= 0
      ? store.contacts[contactIndex]
      : upsertContact(store, { phone: inputIdentity.phone, whatsappId: inputIdentity.phone, userId: inputIdentity.userId, source: "manual", optInStatus: input.optInStatus });
    if (contactIndex >= 0) {
      if (inputIdentity.userId && !contact.userId) contact.userId = inputIdentity.userId;
      if (inputIdentity.parentUserId && !contact.parentUserId) contact.parentUserId = inputIdentity.parentUserId;
    }

    const conversation = input.conversationId
      ? store.conversations.find((item) => item.id === input.conversationId) || upsertConversation(store, contact)
      : upsertConversation(store, contact);
    const recipient = outboundRecipientIdentity(input, contact, conversation);
    if (!recipient.phone && !recipient.userId) throw new Error("A valid WhatsApp phone number or user ID is required.");

    if (!normalizeBoolean(input.allowOutsideWindow, false) && !contactHasOpenCustomerServiceWindow(store, contact)) {
      throw customerServiceWindowClosedError();
    }

    const caption = cleanMessageText(input.body);
    const hasMedia = Boolean(input.mediaPath || input.imagePath || input.mediaId || input.mediaUrl);
    const requestedMediaType = normalizeOutboundMediaType(input.mediaType || input.messageType, {
      mimeType: input.mediaMimeType || input.mimeType,
      filePath: input.mediaPath || input.imagePath,
    });
    let payload;
    let messageType = "text";
    let messageBody = "";
    let messageMedia = null;
    let uploadedMedia = null;

    if (hasMedia) {
      messageType = requestedMediaType;
      if (input.mediaPath || input.imagePath) {
        uploadedMedia = await uploadMessageMedia(input.mediaPath || input.imagePath, config, {
          mediaType: requestedMediaType,
          mimeType: input.mediaMimeType || input.mimeType,
          filename: input.mediaFilename || input.filename,
          label: requestedMediaType === "document"
            ? "Message document"
            : requestedMediaType === "video"
              ? "Message video"
              : "Message image",
        });
        messageType = uploadedMedia.mediaType;
        payload = buildMediaMessagePayload({
          to: recipient.phone,
          recipient: recipient.userId,
          mediaType: uploadedMedia.mediaType,
          mediaId: uploadedMedia.id,
          caption,
          filename: uploadedMedia.filename,
        });
        messageMedia = {
          id: uploadedMedia.id,
          ...copyLocalMediaToMediaStore(uploadedMedia, { mediaId: uploadedMedia.id }),
          caption,
          source: "upload",
        };
      } else {
        payload = buildMediaMessagePayload({
          to: recipient.phone,
          recipient: recipient.userId,
          mediaType: requestedMediaType,
          mediaId: input.mediaId,
          mediaUrl: input.mediaUrl,
          caption,
          filename: input.mediaFilename || input.filename,
        });
        const localId = input.mediaId ? localMediaId(input.mediaId) : "";
        messageMedia = {
          id: cleanText(input.mediaId),
          url: cleanText(input.mediaUrl),
          mimeType: cleanText(input.mediaMimeType || input.mimeType || requestedMediaType),
          mediaType: requestedMediaType,
          caption,
          localId,
          localUrl: mediaLocalUrl(localId),
          source: input.mediaId ? "media_id" : "url",
        };
      }
      messageBody = caption || `[${messageType}]`;
    } else {
      payload = buildTextMessagePayload({ to: recipient.phone, recipient: recipient.userId, body: input.body, previewUrl: input.previewUrl });
      messageBody = payload.text.body;
    }

    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    let trialReservation = null;
    let apiResult;
    let whatsappMessageId;
    try {
      trialReservation = await reserveOutboundMessage(input, "whatsapp_message");
      apiResult = await requestGraph({
        method: "POST",
        url,
        data: payload,
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
      });
      whatsappMessageId = requireGraphMessageId(apiResult, "WhatsApp message");
    } catch (err) {
      await refundOutboundMessage(trialReservation, err);
      throw err;
    }
    const timestamp = nowIso();
    const messageResult = addMessage(store, {
      whatsappMessageId,
      conversationId: conversation.id,
      contactId: contact.id,
      direction: "outbound",
      type: messageType,
      body: messageBody,
      media: messageMedia,
      userId: recipient.userId,
      parentUserId: recipient.parentUserId,
      status: "accepted",
      timestamp,
      raw: {
        request: payload,
        response: apiResult,
        automationRuleId: input.automationRuleId || null,
        campaignId: input.campaignId || null,
        campaignRecipientId: input.campaignRecipientId || null,
        campaignAttachmentId: input.campaignAttachmentId || null,
        campaignAttachmentIndex: Number.isFinite(Number(input.campaignAttachmentIndex)) ? Number(input.campaignAttachmentIndex) : null,
        campaignAttachmentCount: Number.isFinite(Number(input.campaignAttachmentCount)) ? Number(input.campaignAttachmentCount) : null,
      },
    });
    upsertConversation(store, contact, {
      lastMessageAt: timestamp,
      lastOutboundAt: timestamp,
      lastMessagePreview: conversationPreviewFromMessage(messageResult.message),
      lastMessageDirection: "outbound",
      lastMessageStatus: "accepted",
      clearUnread: true,
    });
    contact.lastMessageAt = timestamp;
    contact.updatedAt = timestamp;
    if (!existingStore || !input.skipWrite) writeStore(refreshConfigFlags(store));
    return { success: true, message: publicMessageWithDelivery(messageResult.message, store), apiResult };
  }

  async function sendMessage(input = {}) {
    return sendMessageInternal(null, input);
  }

  async function sendTemplate(input = {}) {
    if (templatesFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("WhatsApp templates");
    checkSendRate("send-template");
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Official WhatsApp Cloud API mode is not connected.");
    if (!config.phoneNumberId || !config.accessToken) {
      throw new Error("Phone Number ID and access token are required to send WhatsApp templates.");
    }

    const inputIdentity = normalizeRecipientIdentity(input);
    const contactIndex = findContactIndex(store, { ...input, id: input.contactId, phone: inputIdentity.phone, userId: inputIdentity.userId });
    if (contactIndex < 0 && !inputIdentity.phone && !inputIdentity.userId) throw new Error("A valid WhatsApp phone number or user ID is required.");
    const contact = contactIndex >= 0
      ? store.contacts[contactIndex]
      : upsertContact(store, { phone: inputIdentity.phone, whatsappId: inputIdentity.phone, userId: inputIdentity.userId, source: "manual", optInStatus: input.optInStatus });
    if (contactIndex >= 0) {
      if (inputIdentity.userId && !contact.userId) contact.userId = inputIdentity.userId;
      if (inputIdentity.parentUserId && !contact.parentUserId) contact.parentUserId = inputIdentity.parentUserId;
    }
    const conversation = input.conversationId
      ? store.conversations.find((item) => item.id === input.conversationId) || upsertConversation(store, contact)
      : upsertConversation(store, contact);
    const recipient = outboundRecipientIdentity(input, contact, conversation);
    if (!recipient.phone && !recipient.userId) throw new Error("A valid WhatsApp phone number or user ID is required.");

    const template = validateTemplateForSend(store, input.templateName, input.language || "en_US");
    const variables = normalizeTemplateVariablesForSend({
      store,
      template,
      templateName: input.templateName,
      language: template.language || input.language,
      variables: input.variables,
      components: input.components,
    });
    const headerImage = await prepareTemplateHeaderImageForSend(input, template, config);

    const payload = buildTemplateMessagePayload({
      to: recipient.phone,
      recipient: recipient.userId,
      templateName: template.name || input.templateName,
      language: template.language || input.language,
      variables,
      components: input.components,
      parameterFormat: template.parameterFormat,
      variableNames: template.variables,
      headerMedia: headerImage?.payloadMedia,
    });
    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    let apiResult;
    let trialReservation = null;
    let whatsappMessageId = "";
    try {
      trialReservation = await reserveOutboundMessage(input, "whatsapp_template");
      apiResult = await requestGraph({
        method: "POST",
        url,
        data: payload,
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
      });
      whatsappMessageId = requireGraphMessageId(apiResult, "WhatsApp template");
    } catch (err) {
      await refundOutboundMessage(trialReservation, err);
      throw normalizeTemplateSendError(err, payload);
    }

    const timestamp = nowIso();
    const messageResult = addMessage(store, {
      whatsappMessageId,
      conversationId: conversation.id,
      contactId: contact.id,
      direction: "outbound",
      type: "template",
      body: `${payload.template.name} (${payload.template.language.code})`,
      media: headerImage?.messageMedia || null,
      userId: recipient.userId,
      parentUserId: recipient.parentUserId,
      status: "accepted",
      timestamp,
      raw: {
        request: payload,
        response: apiResult,
        campaignId: input.campaignId || null,
        campaignRecipientId: input.campaignRecipientId || null,
      },
    });
    upsertConversation(store, contact, {
      lastMessageAt: timestamp,
      lastOutboundAt: timestamp,
      lastMessagePreview: conversationPreviewFromMessage(messageResult.message),
      lastMessageDirection: "outbound",
      lastMessageStatus: "accepted",
      clearUnread: true,
    });
    contact.lastMessageAt = timestamp;
    contact.updatedAt = timestamp;
    writeStore(refreshConfigFlags(store));
    return { success: true, message: publicMessageWithDelivery(messageResult.message, store), apiResult };
  }

  async function testConnection() {
    const store = readStore();
    const timestamp = nowIso();

    if (store.settings.mode === "manual") {
      const phone = normalizePhone(store.settings.manual.phoneNumber);
      store.settings.connectionStatus = phone ? "connected" : "error";
      store.settings.connectionError = phone ? "" : "Manual mode needs a valid WhatsApp number.";
      store.settings.updatedAt = timestamp;
      writeStore(refreshConfigFlags(store));
      return { success: Boolean(phone), settings: sanitizedSettings(store), error: store.settings.connectionError };
    }

    const config = resolveCloudConfig(store);
    store.settings.connectionStatus = "testing";
    store.settings.connectionError = "";
    writeStore(refreshConfigFlags(store));

    try {
      if (!config.phoneNumberId || !config.accessToken) {
        throw new Error("Phone Number ID and access token are required.");
      }
      const fields = "id,display_phone_number,verified_name";
      const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(config.accessToken)}`;
      const apiResult = await requestGraph({ method: "GET", url });
      const nextStore = readStore();
      nextStore.settings.connectionStatus = "connected";
      nextStore.settings.connectionError = "";
      nextStore.settings.cloud.businessPhone = cleanText(apiResult.display_phone_number || nextStore.settings.cloud.businessPhone);
      const verifiedName = cleanText(apiResult.verified_name);
      if (verifiedName) {
        nextStore.settings.businessProfile = {
          ...(nextStore.settings.businessProfile || {}),
          metaAccountName: verifiedName,
          metaAccountNameUpdatedAt: nowIso(),
        };
      }
      nextStore.settings.updatedAt = nowIso();
      writeStore(refreshConfigFlags(nextStore));
      return { success: true, settings: sanitizedSettings(nextStore), apiResult: { id: apiResult.id, verified_name: apiResult.verified_name, display_phone_number: apiResult.display_phone_number } };
    } catch (err) {
      const failedStore = readStore();
      failedStore.settings.connectionStatus = "error";
      failedStore.settings.connectionError = cleanText(err.message).slice(0, 240);
      failedStore.settings.updatedAt = nowIso();
      writeStore(refreshConfigFlags(failedStore));
      return { success: false, settings: sanitizedSettings(failedStore), error: failedStore.settings.connectionError };
    }
  }

  function listConversations(filters = {}) {
    const store = readStore();
    const search = cleanText(filters.search).toLowerCase();
    const rows = store.conversations
      .map((conversation) => {
        const contact = store.contacts.find((item) => item.id === conversation.contactId) || {};
        return publicConversation(conversation, contact, latestConversationMessage(store, conversation.id));
      })
      .filter((conversation) => {
        if (filters.status && filters.status !== "all" && conversation.status !== filters.status) return false;
        if (normalizeBoolean(filters.unreadOnly) && Number(conversation.unreadCount || 0) <= 0) return false;
        if (filters.assignedAgent && conversation.assignedAgent !== filters.assignedAgent) return false;
        if (filters.tag && !(conversation.tags || []).includes(filters.tag)) return false;
        if (filters.leadStage && filters.leadStage !== "all" && conversation.leadStage !== filters.leadStage) return false;
        if (!search) return true;
        const haystack = [conversation.title, conversation.phone, conversation.lastMessagePreview, conversation.contact?.name, conversation.contact?.whatsappId]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(search);
      })
      .sort((a, b) => new Date(b.lastMessageAt || b.updatedAt || 0) - new Date(a.lastMessageAt || a.updatedAt || 0));
    return rows;
  }

  function getMessages(conversationId) {
    const store = readStore();
    const conversation = store.conversations.find((item) => item.id === conversationId);
    if (conversation) {
      conversation.unreadCount = 0;
      conversation.updatedAt = nowIso();
      writeStore(refreshConfigFlags(store));
    }
    return store.messages
      .filter((message) => message.conversationId === conversationId)
      .sort((a, b) => new Date(a.timestamp || a.createdAt || 0) - new Date(b.timestamp || b.createdAt || 0))
      .map((message) => publicMessageWithDelivery(message, store));
  }

  function listContacts(filters = {}) {
    const store = readStore();
    const search = cleanText(filters.search).toLowerCase();
    return store.contacts
      .filter((contact) => {
        if (filters.optInStatus && filters.optInStatus !== "all" && contact.optInStatus !== filters.optInStatus) return false;
        if (filters.leadStage && filters.leadStage !== "all" && contact.leadStage !== filters.leadStage) return false;
        if (filters.tag && !(contact.tags || []).includes(filters.tag)) return false;
        if (!search) return true;
        return [contact.name, contact.phone, contact.whatsappId, contact.source, ...(contact.tags || [])].join(" ").toLowerCase().includes(search);
      })
      .sort((a, b) => new Date(b.lastMessageAt || b.updatedAt || 0) - new Date(a.lastMessageAt || a.updatedAt || 0))
      .map((contact) => publicContact(contact, store));
  }

  function ensureConversation(input = {}) {
    const store = readStore();
    const nestedContact = input.contact && typeof input.contact === "object" ? input.contact : {};
    const contactId = cleanText(input.contactId || input.id || nestedContact.id);
    const existingContact = contactId ? store.contacts.find((item) => item.id === contactId) : null;
    const phone = normalizePhone(
      input.phone ||
      input.to ||
      input.whatsappId ||
      input.waId ||
      nestedContact.phone ||
      nestedContact.whatsappId ||
      existingContact?.phone ||
      existingContact?.whatsappId
    );

    if (!phone) throw new Error("A valid WhatsApp phone number is required to start an in-app chat.");

    const contact = upsertContact(store, {
      ...nestedContact,
      id: existingContact?.id || contactId || nestedContact.id,
      name: input.name || nestedContact.name || existingContact?.name || "",
      phone,
      whatsappId: normalizePhone(input.whatsappId || input.waId || nestedContact.whatsappId || existingContact?.whatsappId || phone),
      tags: input.tags ?? nestedContact.tags ?? existingContact?.tags ?? [],
      source: input.source || nestedContact.source || existingContact?.source || "manual",
      optInStatus: input.optInStatus || nestedContact.optInStatus || existingContact?.optInStatus || "unknown",
      leadStage: input.leadStage || nestedContact.leadStage || existingContact?.leadStage || "New",
      followUpAt: input.followUpAt ?? nestedContact.followUpAt ?? existingContact?.followUpAt ?? "",
      assignedAgent: input.assignedAgent ?? nestedContact.assignedAgent ?? existingContact?.assignedAgent ?? "",
    });
    const conversation = upsertConversation(store, contact, {
      assignedAgent: contact.assignedAgent,
      tags: contact.tags,
      leadStage: contact.leadStage,
      followUpAt: contact.followUpAt,
      status: input.status,
    });

    writeStore(refreshConfigFlags(store));
    return {
      contact,
      conversation: publicConversation(conversation, contact),
    };
  }

  function saveContact(input = {}) {
    const store = readStore();
    const contact = upsertContact(store, input);
    const conversation = upsertConversation(store, contact, {
      assignedAgent: contact.assignedAgent,
      tags: contact.tags,
      leadStage: contact.leadStage,
      followUpAt: contact.followUpAt,
    });
    writeStore(refreshConfigFlags(store));
    return { contact, conversation };
  }

  function removeContacts(ids = []) {
    const store = readStore();
    const requestedIds = Array.isArray(ids)
      ? ids
      : String(ids || "").split(",");
    const idSet = new Set(requestedIds.map(cleanText).filter(Boolean));
    if (!idSet.size) {
      return {
        removed: 0,
        removedConversations: 0,
        removedMessages: 0,
        removedNotes: 0,
        contacts: store.contacts.length,
      };
    }

    const contactIds = new Set(
      store.contacts
        .filter((contact) => idSet.has(contact.id))
        .map((contact) => contact.id)
    );
    if (!contactIds.size) {
      return {
        removed: 0,
        removedConversations: 0,
        removedMessages: 0,
        removedNotes: 0,
        contacts: store.contacts.length,
      };
    }

    const conversationIds = new Set(
      store.conversations
        .filter((conversation) => contactIds.has(conversation.contactId))
        .map((conversation) => conversation.id)
    );
    const before = {
      contacts: store.contacts.length,
      conversations: store.conversations.length,
      messages: store.messages.length,
      notes: store.notes.length,
    };

    const messagesToRemove = store.messages.filter((message) =>
      contactIds.has(message.contactId) || conversationIds.has(message.conversationId)
    );
    store.contacts = store.contacts.filter((contact) => !contactIds.has(contact.id));
    store.conversations = store.conversations.filter((conversation) => !contactIds.has(conversation.contactId));
    store.messages = store.messages.filter((message) =>
      !contactIds.has(message.contactId) && !conversationIds.has(message.conversationId)
    );
    store.notes = store.notes.filter((note) =>
      !contactIds.has(note.contactId) && !conversationIds.has(note.conversationId)
    );
    const removedProcessedEvents = purgeProcessedEventsForMessages(store, messagesToRemove);

    writeStore(refreshConfigFlags(store));
    return {
      removed: before.contacts - store.contacts.length,
      removedConversations: before.conversations - store.conversations.length,
      removedMessages: before.messages - store.messages.length,
      removedNotes: before.notes - store.notes.length,
      removedProcessedEvents,
      contacts: store.contacts.length,
    };
  }

  function resetContactLastMessageFromStore(store, contactIds = new Set()) {
    for (const contact of store.contacts || []) {
      if (contactIds.size && !contactIds.has(contact.id)) continue;
      const latestMessage = (store.messages || [])
        .filter((message) => message.contactId === contact.id)
        .sort((a, b) => new Date(b.timestamp || b.createdAt || 0) - new Date(a.timestamp || a.createdAt || 0))[0];
      contact.lastMessageAt = latestMessage?.timestamp || latestMessage?.createdAt || null;
      contact.updatedAt = nowIso();
    }
  }

  function purgeProcessedEventsForMessages(store, messages = []) {
    if (!Array.isArray(store.processedEvents) || !messages.length) return 0;

    const exactKeys = new Set();
    const whatsappMessageIds = new Set();
    for (const message of messages) {
      const whatsappMessageId = cleanText(message.whatsappMessageId);
      if (whatsappMessageId) {
        whatsappMessageIds.add(whatsappMessageId);
        exactKeys.add(`message:${whatsappMessageId}`);
      }
      const webhookEventKey = cleanText(message.webhookEventKey);
      if (webhookEventKey) exactKeys.add(webhookEventKey);
      if (message.raw && typeof message.raw === "object") {
        exactKeys.add(webhookMessageEventKey(message.raw));
      }
    }

    if (!exactKeys.size && !whatsappMessageIds.size) return 0;
    const before = store.processedEvents.length;
    store.processedEvents = store.processedEvents.filter((event) => {
      const key = cleanText(event.key);
      if (exactKeys.has(key)) return false;
      for (const whatsappMessageId of whatsappMessageIds) {
        if (key.startsWith(`status:${whatsappMessageId}:`)) return false;
      }
      return true;
    });
    return before - store.processedEvents.length;
  }

  function removeConversations(ids = []) {
    const store = readStore();
    const requestedIds = Array.isArray(ids)
      ? ids
      : String(ids || "").split(",");
    const idSet = new Set(requestedIds.map(cleanText).filter(Boolean));
    if (!idSet.size) {
      return {
        removed: 0,
        removedMessages: 0,
        removedNotes: 0,
        conversations: store.conversations.length,
      };
    }

    const conversationsToRemove = store.conversations.filter((conversation) => idSet.has(conversation.id));
    const conversationIds = new Set(conversationsToRemove.map((conversation) => conversation.id));
    if (!conversationIds.size) {
      return {
        removed: 0,
        removedMessages: 0,
        removedNotes: 0,
        conversations: store.conversations.length,
      };
    }

    const contactIds = new Set(conversationsToRemove.map((conversation) => conversation.contactId).filter(Boolean));
    const before = {
      conversations: store.conversations.length,
      messages: store.messages.length,
      notes: store.notes.length,
    };

    const messagesToRemove = store.messages.filter((message) =>
      conversationIds.has(message.conversationId) || contactIds.has(message.contactId)
    );
    store.conversations = store.conversations.filter((conversation) => !conversationIds.has(conversation.id));
    store.messages = store.messages.filter((message) =>
      !conversationIds.has(message.conversationId) && !contactIds.has(message.contactId)
    );
    store.notes = store.notes.filter((note) =>
      !conversationIds.has(note.conversationId) && !contactIds.has(note.contactId)
    );
    const removedProcessedEvents = purgeProcessedEventsForMessages(store, messagesToRemove);
    resetContactLastMessageFromStore(store, contactIds);

    writeStore(refreshConfigFlags(store));
    return {
      removed: before.conversations - store.conversations.length,
      removedMessages: before.messages - store.messages.length,
      removedNotes: before.notes - store.notes.length,
      removedProcessedEvents,
      conversations: store.conversations.length,
    };
  }

  function importContactsRows(rows = []) {
    const store = readStore();
    let imported = 0;
    let invalid = 0;
    const contacts = [];
    for (const row of rows || []) {
      try {
        const contactInput = contactInputFromImportRow(row);
        if (!contactInput) {
          invalid += 1;
          continue;
        }
        const contact = upsertContact(store, contactInput);
        upsertConversation(store, contact);
        contacts.push(contact);
        imported += 1;
      } catch (_) {
        invalid += 1;
      }
    }
    writeStore(refreshConfigFlags(store));
    return { imported, invalid, contacts };
  }

  function updateConversation(conversationId, patch = {}) {
    const store = readStore();
    const conversation = store.conversations.find((item) => item.id === conversationId);
    if (!conversation) throw new Error("Conversation not found.");
    if (patch.status && ["open", "closed"].includes(patch.status)) conversation.status = patch.status;
    if (patch.assignedAgent !== undefined) conversation.assignedAgent = cleanText(patch.assignedAgent);
    if (patch.tags !== undefined) conversation.tags = uniqueStrings((Array.isArray(patch.tags) ? patch.tags : String(patch.tags).split(",")).map(normalizeTag));
    if (patch.leadStage !== undefined) conversation.leadStage = normalizeLeadStage(patch.leadStage);
    if (patch.followUpAt !== undefined) conversation.followUpAt = cleanText(patch.followUpAt);
    conversation.updatedAt = nowIso();

    const contact = store.contacts.find((item) => item.id === conversation.contactId);
    if (contact) {
      contact.tags = uniqueStrings([...(contact.tags || []), ...(conversation.tags || [])]);
      contact.leadStage = conversation.leadStage;
      contact.followUpAt = conversation.followUpAt;
      contact.assignedAgent = conversation.assignedAgent;
      contact.updatedAt = nowIso();
    }

    writeStore(refreshConfigFlags(store));
    return conversation;
  }

  function addNote(conversationId, input = {}) {
    const store = readStore();
    const conversation = store.conversations.find((item) => item.id === conversationId);
    if (!conversation) throw new Error("Conversation not found.");
    const text = cleanText(input.text);
    if (!text) throw new Error("Note text is required.");
    const note = {
      id: makeId("wa_note"),
      conversationId,
      contactId: conversation.contactId,
      text,
      author: cleanText(input.author || "Team"),
      createdAt: nowIso(),
    };
    store.notes.push(note);
    writeStore(refreshConfigFlags(store));
    return note;
  }

  function getNotes(conversationId) {
    const store = readStore();
    return store.notes
      .filter((note) => note.conversationId === conversationId)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  async function getMediaFile(localIdOrMessageId) {
    const key = cleanText(localIdOrMessageId);
    if (!key) {
      const err = new Error("Media ID is required.");
      err.status = 400;
      throw err;
    }

    const store = readStore();
    const businessProfile = store.settings.businessProfile || {};
    if (businessProfile.profilePictureLocalId === key) {
      const extension = extensionForMedia({
        mimeType: businessProfile.profilePictureMimeType,
        filename: businessProfile.profilePictureFilename,
        messageType: "image",
      });
      const filePath = assertMediaPath(path.join(mediaDir(), `${key}.${extension}`));
      if (!fs.existsSync(filePath)) {
        const err = new Error("Business profile photo is not available locally.");
        err.status = 404;
        throw err;
      }
      return {
        data: fs.readFileSync(filePath),
        mimeType: normalizeMimeType(businessProfile.profilePictureMimeType, filePath) || "image/jpeg",
        filename: cleanFilename(businessProfile.profilePictureFilename || path.basename(filePath)),
      };
    }

    const message = store.messages.find((item) =>
      item.id === key || item.media?.localId === key || item.media?.id === key
    );
    if (!message?.media) {
      const err = new Error("Media file was not found.");
      err.status = 404;
      throw err;
    }

    let media = message.media;
    if ((!media.localPath || !fs.existsSync(media.localPath)) && media.id) {
      media = await downloadAndStoreMedia(media, message.type, store);
      message.media = media;
      writeStore(refreshConfigFlags(store));
    }

    if (!media.localPath || !fs.existsSync(media.localPath)) {
      const err = new Error(media.downloadError || "Media file is not available locally.");
      err.status = 404;
      throw err;
    }

    const filePath = assertMediaPath(media.localPath);
    return {
      data: fs.readFileSync(filePath),
      mimeType: normalizeMimeType(media.mimeType, filePath) || "application/octet-stream",
      filename: cleanFilename(media.filename || path.basename(filePath)),
    };
  }

  async function updateBusinessProfilePicture(input = {}) {
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Official WhatsApp Cloud API mode is not connected.");
    if (!config.phoneNumberId || !config.accessToken) {
      throw new Error("Phone Number ID and access token are required to update the profile picture.");
    }

    const fileInfo = validateLocalImageFile(input.filePath || input.path, {
      mimeType: input.mimeType,
      filename: input.fileName || input.filename,
      maxBytes: MAX_PROFILE_IMAGE_BYTES,
      label: "Profile picture",
    });
    const appPath = requireMetaAppIdForUpload(config, "profile picture");
    const createParams = new URLSearchParams({
      file_length: String(fileInfo.size),
      file_type: fileInfo.mimeType,
      file_name: fileInfo.filename,
    });
    const createUrl = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(appPath)}/uploads?${createParams}`;
    const uploadSession = await requestGraph({
      method: "POST",
      url: createUrl,
      headers: { Authorization: `Bearer ${config.accessToken}` },
    });
    const uploadId = cleanText(uploadSession?.id);
    if (!uploadId) throw new Error("Meta did not return a profile picture upload session.");

    const uploadResult = await requestGraph({
      method: "POST",
      url: `https://graph.facebook.com/${config.apiVersion}/${uploadId}`,
      data: fs.readFileSync(fileInfo.filePath),
      headers: {
        Authorization: `OAuth ${config.accessToken}`,
        "Content-Type": fileInfo.mimeType,
        file_offset: "0",
      },
    });
    const handle = cleanText(uploadResult?.h || uploadResult?.handle || uploadResult?.profile_picture_handle);
    if (!handle) throw new Error("Meta did not return a profile picture handle.");

    const profileUrl = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/whatsapp_business_profile`;
    const apiResult = await requestGraph({
      method: "POST",
      url: profileUrl,
      data: {
        messaging_product: "whatsapp",
        profile_picture_handle: handle,
      },
      headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    });

    const saved = copyLocalImageToMediaStore(fileInfo, { localId: "wa_media_business_profile_picture" });
    store.settings.businessProfile = {
      ...(store.settings.businessProfile || {}),
      profilePictureLocalId: saved.localId,
      profilePictureLocalUrl: saved.localUrl,
      profilePictureMimeType: saved.mimeType,
      profilePictureFilename: saved.filename,
      profilePictureUpdatedAt: nowIso(),
    };
    store.settings.updatedAt = nowIso();
    writeStore(refreshConfigFlags(store));
    return { success: true, settings: sanitizedSettings(store), apiResult: { success: apiResult?.success !== false } };
  }

  function exportContacts({ ids = [], format = "csv" } = {}) {
    const store = readStore();
    const idSet = new Set(Array.isArray(ids) ? ids : []);
    const contacts = idSet.size ? store.contacts.filter((contact) => idSet.has(contact.id)) : store.contacts;
    const safeFormat = ["csv", "xlsx", "json"].includes(format) ? format : "csv";
    const data = exportContactsRows(contacts, store.conversations, safeFormat);
    return {
      format: safeFormat,
      data,
      filename: `whatsapp-contacts.${safeFormat}`,
      count: contacts.length,
      mimeType:
        safeFormat === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : safeFormat === "json"
            ? "application/json"
            : "text/csv; charset=utf-8",
    };
  }

  function saveExportToFile(filePath, args = {}) {
    const result = exportContacts(args);
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(filePath, result.data);
    return { success: true, filePath, count: result.count, format: result.format };
  }

  function listTemplates() {
    return readStore().messageTemplates;
  }

  async function resolveTemplateSyncWabaId(config = {}) {
    const configuredWabaId = cleanText(config.wabaId);
    if (configuredWabaId) return configuredWabaId;

    const phoneNumberId = cleanText(config.phoneNumberId);
    if (!phoneNumberId) return "";

    const response = await graphJsonRequest({
      method: "GET",
      url: buildGraphFieldsUrl(config.apiVersion, phoneNumberId, "whatsapp_business_account"),
      headers: { Authorization: `Bearer ${config.accessToken}` },
    });
    const account = response.body?.whatsapp_business_account;
    return cleanText(account?.id || account);
  }

  async function syncTemplatesFromMeta() {
    if (templatesFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("WhatsApp templates");
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Official WhatsApp Cloud API mode is not connected.");
    if (!config.accessToken) throw new Error("Access token is required to sync WhatsApp templates.");

    const wabaId = await resolveTemplateSyncWabaId(config);
    if (!wabaId) {
      throw new Error("WABA ID is required to sync WhatsApp templates. Enter the WhatsApp Business Account ID in settings.");
    }

    const timestamp = nowIso();
    const fields = "id,name,language,category,status,components,parameter_format";
    const params = new URLSearchParams({ fields, limit: "100" });
    let nextUrl = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(wabaId)}/message_templates?${params}`;
    const rows = [];

    for (let page = 0; nextUrl && page < 10; page += 1) {
      const response = await graphJsonRequest({
        method: "GET",
        url: nextUrl,
        headers: { Authorization: `Bearer ${config.accessToken}` },
      });
      const body = response.body || {};
      if (Array.isArray(body.data)) rows.push(...body.data);
      nextUrl = cleanText(body.paging?.next);
    }

    const nextStore = readStore();
    nextStore.settings.cloud.wabaId = wabaId;
    nextStore.messageTemplates = mergeSyncedMetaTemplates(nextStore.messageTemplates, rows, timestamp);
    writeStore(refreshConfigFlags(nextStore));
    return {
      success: true,
      templates: nextStore.messageTemplates,
      synced: rows.length,
      settings: sanitizedSettings(nextStore),
    };
  }

  function saveTemplate(input = {}) {
    if (templatesFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("WhatsApp templates");
    const store = readStore();
    const timestamp = nowIso();
    const id = cleanText(input.id) || `wa_template_${stableHash(`${input.name}:${input.language}:${timestamp}`)}`;
    const existingIndex = store.messageTemplates.findIndex((template) => template.id === id);
    const status = cleanText(input.status || "draft");
    const language = normalizeTemplateLanguage(input.language || "en_US");
    if (!isValidMetaTemplateLanguageCode(language)) {
      throw new Error(`Template language "${cleanText(input.language)}" is not a valid Meta language code. Use a code like en_US.`);
    }
    const body = cleanText(input.body);
    assertMetaTemplateBodyLength(body);
    const template = {
      ...(existingIndex >= 0 ? store.messageTemplates[existingIndex] : {}),
      id,
      name: cleanText(input.name),
      language,
      category: normalizeMetaTemplateCategory(input.category || "marketing"),
      status,
      header: saveTemplateHeaderImage(input, existingIndex >= 0 ? store.messageTemplates[existingIndex] : null, id, timestamp),
      parameterFormat: normalizeTemplateParameterFormat(input.parameterFormat || input.parameter_format, inferTemplateParameterFormat(input.body)),
      body,
      variables: normalizeTemplateVariableLabels(input.body, input.variables),
      localDraft: input.localDraft === undefined ? status.toLowerCase() !== "approved" : input.localDraft !== false,
      createdAt: existingIndex >= 0 ? store.messageTemplates[existingIndex].createdAt : timestamp,
      updatedAt: timestamp,
    };
    if (!template.name) throw new Error("Template name is required.");
    if (status.toLowerCase() === "approved" && !isValidMetaTemplateName(template.name)) {
      throw new Error(invalidMetaTemplateNameMessage(template.name));
    }
    if (existingIndex >= 0) store.messageTemplates[existingIndex] = template;
    else store.messageTemplates.push(template);
    writeStore(refreshConfigFlags(store));
    return template;
  }

  async function submitTemplateToMeta(input = {}) {
    if (templatesFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("WhatsApp templates");
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Official WhatsApp Cloud API mode is not connected.");
    if (!config.accessToken) throw new Error("Access token is required to submit WhatsApp templates to Meta.");

    const submissionInput = await prepareTemplateSubmissionInput(input, config);
    const { payload, normalized } = buildMetaTemplateCreationPayload(submissionInput);
    const wabaId = await resolveTemplateSyncWabaId(config);
    if (!wabaId) {
      throw new Error("WABA ID is required to submit WhatsApp templates. Enter the WhatsApp Business Account ID in settings.");
    }

    const response = await graphJsonRequest({
      method: "POST",
      url: `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(wabaId)}/message_templates`,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      data: payload,
    });

    const timestamp = nowIso();
    const apiTemplate = response.body || {};
    const nextStore = readStore();
    nextStore.settings.cloud.wabaId = wabaId;
    const metaTemplateId = cleanText(apiTemplate.id || apiTemplate.message_template_id);
    const existingTemplate = nextStore.messageTemplates.find((template) =>
      (metaTemplateId && cleanText(template.metaTemplateId || template.id) === metaTemplateId) ||
      templateTranslationKey(template) === templateTranslationKey(normalized)
    ) || null;
    const templateId = cleanText(input.id) || cleanText(existingTemplate?.id) || metaTemplateId || `wa_template_${stableHash(`${normalized.name}:${normalized.language}`)}`;
    const storedHeader = saveTemplateHeaderImage(submissionInput, existingTemplate, templateId, timestamp);
    const template = upsertMetaTemplateRecord(nextStore, {
      id: metaTemplateId,
      name: normalized.name,
      language: normalized.language,
      category: cleanText(apiTemplate.category || payload.category),
      status: cleanText(apiTemplate.status || "PENDING"),
      header: storedHeader || normalized.header,
      parameterFormat: normalized.parameterFormat,
      body: normalized.body,
      variables: normalized.variables,
      components: payload.components,
    }, timestamp, {
      submittedToMetaAt: timestamp,
      metaSubmissionResponse: apiTemplate,
    });
    writeStore(refreshConfigFlags(nextStore));

    return {
      success: true,
      template,
      templates: nextStore.messageTemplates,
      submitted: true,
      meta: {
        id: template.metaTemplateId || cleanText(apiTemplate.id),
        status: template.status,
        category: template.category,
      },
      settings: sanitizedSettings(nextStore),
    };
  }

  function listAutomationRules() {
    const rules = readStore().automationRules;
    if (!automationFeatureDisabled(activeFeatureFlags)) return rules;
    return rules.map((rule) => ({
      ...rule,
      enabled: false,
      paused: true,
      pausedReason: WHATSAPP_CRM_COMING_SOON_MESSAGE,
    }));
  }

  function saveAutomationRules(rules = []) {
    if (automationFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("Automations");
    const store = readStore();
    store.automationRules = (Array.isArray(rules) ? rules : []).map((rule) => ({
      id: cleanText(rule.id) || makeId("wa_rule"),
      type: ["greeting", "away_hours", "keyword"].includes(rule.type) ? rule.type : "keyword",
      name: cleanText(rule.name || "Automation rule"),
      enabled: Boolean(rule.enabled),
      message: cleanText(rule.message),
      keywords: Array.isArray(rule.keywords) ? uniqueStrings(rule.keywords.map(cleanText)) : [],
      startHour: Math.max(0, Math.min(23, Number(rule.startHour ?? 9))),
      endHour: Math.max(0, Math.min(24, Number(rule.endHour ?? 18))),
      days: Array.isArray(rule.days) ? rule.days.map(Number).filter((day) => day >= 0 && day <= 6) : [1, 2, 3, 4, 5],
      minMinutesBetweenReplies: Math.max(0, Number(rule.minMinutesBetweenReplies || 120)),
      oncePerContact: Boolean(rule.oncePerContact),
      lastSentAt: rule.lastSentAt || null,
    }));
    writeStore(refreshConfigFlags(store));
    return store.automationRules;
  }

  function analytics(filters = {}) {
    const store = readStore();
    const from = filters.from ? new Date(filters.from).getTime() : null;
    const to = filters.to ? new Date(filters.to).getTime() + 24 * 60 * 60 * 1000 - 1 : null;
    const inRange = (value) => {
      const time = new Date(value || 0).getTime();
      if (!Number.isFinite(time)) return false;
      if (from && time < from) return false;
      if (to && time > to) return false;
      return true;
    };
    const messages = store.messages.filter((message) => inRange(message.timestamp || message.createdAt));
    const contacts = store.contacts.filter((contact) => inRange(contact.createdAt || contact.updatedAt));
    return {
      totalConversations: store.conversations.length,
      openConversations: store.conversations.filter((conversation) => conversation.status === "open").length,
      unreadConversations: store.conversations.filter((conversation) => Number(conversation.unreadCount || 0) > 0).length,
      newContacts: contacts.length,
      messagesSent: messages.filter((message) => message.direction === "outbound").length,
      messagesReceived: messages.filter((message) => message.direction === "inbound").length,
      failedMessages: messages.filter((message) => message.status === "failed").length,
    };
  }

  function cachedApiUsage() {
    return clone(readStore().apiUsage || defaultApiUsage());
  }

  function localUsage(store, days = API_USAGE_DEFAULT_DAYS) {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const from = now - days * dayMs;
    const from24 = now - dayMs;
    const messageRecipient = (message) => {
      const contact = store.contacts.find((item) => item.id === message.contactId) || {};
      const conversation = store.conversations.find((item) => item.id === message.conversationId) || {};
      return normalizePhone(
        contact.phone ||
        contact.whatsappId ||
        conversation.phone ||
        conversation.whatsappId ||
        message.raw?.request?.to
      );
    };
    const inWindow = (message, start) => {
      const time = new Date(message.timestamp || message.createdAt || 0).getTime();
      return Number.isFinite(time) && time >= start && time <= now;
    };
    const windowMessages = store.messages.filter((message) => inWindow(message, from));
    const outbound = windowMessages.filter((message) => message.direction === "outbound");
    const inbound = windowMessages.filter((message) => message.direction === "inbound");
    const outbound24 = store.messages.filter((message) => message.direction === "outbound" && inWindow(message, from24));
    const template24 = outbound24.filter((message) => message.type === "template");
    const campaignRows = Array.isArray(store.campaigns) ? store.campaigns : [];
    const statusCounts = Object.fromEntries(Array.from(VALID_MESSAGE_STATUSES).map((status) => [status, 0]));
    for (const message of outbound) {
      const status = VALID_MESSAGE_STATUSES.has(message.status) ? message.status : "queued";
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    }

    return {
      periodDays: days,
      outboundMessages: outbound.length,
      inboundMessages: inbound.length,
      templateMessages: outbound.filter((message) => message.type === "template").length,
      mediaMessages: outbound.filter((message) => message.media).length,
      uniqueRecipients: new Set(outbound.map(messageRecipient).filter(Boolean)).size,
      last24Hours: {
        outboundMessages: outbound24.length,
        templateMessages: template24.length,
        uniqueRecipients: new Set(outbound24.map(messageRecipient).filter(Boolean)).size,
      },
      byStatus: statusCounts,
      campaigns: {
        total: campaignRows.length,
        scheduled: campaignRows.filter((campaign) => campaign.status === "scheduled").length,
        running: campaignRows.filter((campaign) => campaign.status === "running").length,
        completed: campaignRows.filter((campaign) => campaign.status === "completed" || campaign.status === "completed_with_errors").length,
        canceled: campaignRows.filter((campaign) => campaign.status === "canceled").length,
      },
    };
  }

  async function graphJsonRequest(args = {}) {
    const result = await requestGraph({ ...args, rawResponse: true });
    if (
      result &&
      typeof result === "object" &&
      Object.prototype.hasOwnProperty.call(result, "data") &&
      (Object.prototype.hasOwnProperty.call(result, "headers") || Object.prototype.hasOwnProperty.call(result, "status"))
    ) {
      return {
        body: parseGraphBody(result.data),
        headers: normalizeHeaders(result.headers || {}),
        status: result.status || 200,
      };
    }
    return { body: parseGraphBody(result), headers: {}, status: 200 };
  }

  async function requestGraphFields(snapshot, label, objectId, fieldSets, config) {
    let lastError = null;
    for (const fields of fieldSets) {
      try {
        const response = await graphJsonRequest({
          method: "GET",
          url: buildGraphFieldsUrl(config.apiVersion, objectId, fields),
          headers: { Authorization: `Bearer ${config.accessToken}` },
        });
        snapshot.graphUsage = mergeGraphUsage(snapshot.graphUsage, extractGraphUsage(response.headers));
        return response.body;
      } catch (err) {
        lastError = err;
      }
    }
    if (lastError) {
      snapshot.requestErrors.push({
        label,
        status: lastError.status || lastError.statusCode || null,
        error: cleanText(lastError.message).slice(0, 260),
      });
    }
    return null;
  }

  function applyPhoneLimitFields(snapshot, phone = {}) {
    if (!phone || typeof phone !== "object") return;
    const throughput = phone.throughput && typeof phone.throughput === "object"
      ? cleanText(phone.throughput.level || phone.throughput.status || phone.throughput.mps || JSON.stringify(phone.throughput))
      : cleanText(phone.throughput);
    const messagingLimit = cleanText(
      phone.whatsapp_business_manager_messaging_limit ||
      phone.messaging_limit_tier ||
      snapshot.limits.messagingLimit
    );
    snapshot.limits = {
      ...snapshot.limits,
      messagingLimit,
      limitScope: messagingLimit ? "Business portfolio" : snapshot.limits.limitScope,
      limitSource: messagingLimit ? "phone_number" : snapshot.limits.limitSource,
      limitValue: messagingLimitToNumber(messagingLimit) || snapshot.limits.limitValue,
      qualityRating: cleanText(phone.quality_rating || phone.quality_score?.score || snapshot.limits.qualityRating),
      phoneStatus: cleanText(phone.status || snapshot.limits.phoneStatus),
      throughput: throughput || snapshot.limits.throughput,
      businessPhone: cleanText(phone.display_phone_number || snapshot.limits.businessPhone),
      verifiedName: cleanText(phone.verified_name || snapshot.limits.verifiedName),
      platformType: cleanText(phone.platform_type || snapshot.limits.platformType),
      codeVerificationStatus: cleanText(phone.code_verification_status || snapshot.limits.codeVerificationStatus),
      nameStatus: cleanText(phone.name_status || phone.new_name_status || snapshot.limits.nameStatus),
      searchVisibility: cleanText(phone.search_visibility || snapshot.limits.searchVisibility),
      accountMode: cleanText(phone.account_mode || snapshot.limits.accountMode),
    };
  }

  function applyDerivedLimitFields(snapshot) {
    const limitValue = messagingLimitToNumber(snapshot.limits?.messagingLimit);
    const last24HourUniqueRecipients = Number(snapshot.localUsage?.last24Hours?.uniqueRecipients || 0);
    snapshot.limits = {
      ...snapshot.limits,
      limitValue: limitValue || snapshot.limits?.limitValue || "",
      last24HourUniqueRecipients,
      estimatedRemaining24HourRecipients: limitValue
        ? Math.max(0, limitValue - last24HourUniqueRecipients)
        : "",
    };
    return snapshot;
  }

  function hasReturnedMetaMetadata(snapshot = {}) {
    const phone = snapshot.raw?.phone;
    const account = snapshot.raw?.account;
    return Boolean(
      (phone && typeof phone === "object" && (phone.id || phone.display_phone_number || phone.verified_name)) ||
      (account && typeof account === "object" && (account.id || account.name))
    );
  }

  function markMetaUsageConnectionState(store, snapshot) {
    const phone = snapshot.raw?.phone;
    const phoneConnected = phone && typeof phone === "object" && (phone.id || phone.display_phone_number || phone.verified_name);
    if (phoneConnected) {
      store.settings.connectionStatus = "connected";
      store.settings.connectionError = "";
      store.settings.cloud.businessPhone = cleanText(phone.display_phone_number || store.settings.cloud.businessPhone);
      store.settings.updatedAt = snapshot.checkedAt || nowIso();
      return;
    }

    if (snapshot.status === "error") {
      store.settings.connectionStatus = "error";
      store.settings.connectionError = cleanText(snapshot.error || "Meta API usage refresh failed.").slice(0, 240);
      store.settings.updatedAt = snapshot.checkedAt || nowIso();
    }
  }

  async function getApiUsage(input = {}) {
    const store = readStore();
    if (normalizeBoolean(input.cachedOnly)) return cachedApiUsage();

    const days = Math.round(clampNumber(input.days, 1, API_USAGE_MAX_DAYS, API_USAGE_DEFAULT_DAYS));
    const checkedAt = nowIso();
    const toUnix = Math.floor(Date.now() / 1000);
    const fromUnix = toUnix - days * 24 * 60 * 60;
    const snapshot = {
      ...defaultApiUsage(),
      status: "ok",
      checkedAt,
      days,
      window: {
        from: new Date(fromUnix * 1000).toISOString(),
        to: new Date(toUnix * 1000).toISOString(),
      },
      localUsage: localUsage(store, days),
      graphUsage: {},
      requestErrors: [],
    };

    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") {
      snapshot.status = "error";
      snapshot.error = "Cloud API mode is required to fetch Meta limits.";
      applyDerivedLimitFields(snapshot);
      store.apiUsage = snapshot;
      writeStore(refreshConfigFlags(store));
      return clone(snapshot);
    }
    if (!config.accessToken || (!config.phoneNumberId && !config.wabaId)) {
      snapshot.status = "error";
      snapshot.error = "Access token and a Phone Number ID or WABA ID are required.";
      applyDerivedLimitFields(snapshot);
      store.apiUsage = snapshot;
      writeStore(refreshConfigFlags(store));
      return clone(snapshot);
    }

    if (config.phoneNumberId) {
      const phone = await requestGraphFields(snapshot, "phone_number", config.phoneNumberId, [
        "id,display_phone_number,verified_name,quality_rating,status,code_verification_status,platform_type,throughput,name_status,search_visibility,account_mode,whatsapp_business_manager_messaging_limit",
        "id,display_phone_number,verified_name,quality_rating,status,code_verification_status,platform_type,name_status,search_visibility,account_mode,whatsapp_business_manager_messaging_limit",
        "id,display_phone_number,verified_name,quality_rating,status,code_verification_status,platform_type,whatsapp_business_manager_messaging_limit",
        "id,display_phone_number,verified_name,quality_rating,status",
        "id,display_phone_number,verified_name",
      ], config);
      snapshot.raw = { ...(snapshot.raw || {}), phone };
      applyPhoneLimitFields(snapshot, phone);
    }

    if (config.wabaId) {
      const account = await requestGraphFields(snapshot, "whatsapp_business_account", config.wabaId, [
        "id,name,timezone_id,currency,status,whatsapp_business_manager_messaging_limit",
        "id,name,timezone_id,whatsapp_business_manager_messaging_limit",
        "id,name,timezone_id",
        "id,name",
      ], config);
      if (account?.whatsapp_business_manager_messaging_limit) {
        snapshot.limits.messagingLimit = cleanText(account.whatsapp_business_manager_messaging_limit);
        snapshot.limits.limitScope = "Business portfolio";
        snapshot.limits.limitSource = "waba";
        snapshot.limits.limitValue = messagingLimitToNumber(snapshot.limits.messagingLimit) || snapshot.limits.limitValue;
      }
      snapshot.account = {
        id: cleanText(account?.id || config.wabaId),
        name: cleanText(account?.name),
        timezoneId: cleanText(account?.timezone_id),
        currency: cleanText(account?.currency),
        status: cleanText(account?.status),
      };

      const messagingAnalytics = await requestGraphFields(snapshot, "messaging_analytics", config.wabaId, [
        `analytics.start(${fromUnix}).end(${toUnix}).granularity(DAY)`,
      ], config);
      const conversationAnalytics = await requestGraphFields(snapshot, "conversation_analytics", config.wabaId, [
        `conversation_analytics.start(${fromUnix}).end(${toUnix}).granularity(DAILY).dimensions(["CONVERSATION_CATEGORY","CONVERSATION_DIRECTION"])`,
        `conversation_analytics.start(${fromUnix}).end(${toUnix}).granularity(DAILY)`,
      ], config);

      const messagingTotals = sumAnalyticsFields(messagingAnalytics?.analytics, ["sent", "delivered", "read", "failed"]);
      const conversationTotals = sumAnalyticsFields(conversationAnalytics?.conversation_analytics, ["conversation", "conversations", "cost"]);
      snapshot.remoteUsage = {
        messaging: {
          sent: messagingTotals.sent,
          delivered: messagingTotals.delivered,
          read: messagingTotals.read,
          failed: messagingTotals.failed,
          available: Boolean(messagingAnalytics?.analytics),
        },
        conversations: {
          total: conversationTotals.conversation + conversationTotals.conversations,
          cost: Number((conversationTotals.cost || 0).toFixed(4)),
          available: Boolean(conversationAnalytics?.conversation_analytics),
        },
      };
      snapshot.raw = {
        ...(snapshot.raw || {}),
        account,
        messagingAnalytics,
        conversationAnalytics,
      };
    }

    if (snapshot.requestErrors.length && snapshot.status === "ok") {
      const hasUsableMetaData = Boolean(
        snapshot.limits.messagingLimit ||
        snapshot.remoteUsage?.messaging?.available ||
        snapshot.remoteUsage?.conversations?.available ||
        hasReturnedMetaMetadata(snapshot)
      );
      snapshot.status = hasUsableMetaData ? "partial" : "error";
      snapshot.error = hasUsableMetaData
        ? "Connected to Meta, but some limits or analytics fields were unavailable. Review Meta Request Errors for details."
        : snapshot.requestErrors.map((item) => `${item.label}: ${item.error}`).join("; ").slice(0, 400);
    }

    applyDerivedLimitFields(snapshot);
    markMetaUsageConnectionState(store, snapshot);
    if (snapshot.account?.name) {
      store.settings.businessProfile = {
        ...(store.settings.businessProfile || {}),
        metaAccountName: cleanText(snapshot.account.name),
        metaAccountNameUpdatedAt: snapshot.checkedAt || nowIso(),
      };
    }
    store.apiUsage = snapshot;
    writeStore(refreshConfigFlags(store));
    return clone(snapshot);
  }

  function listCampaigns(filters = {}) {
    const store = readStore();
    const status = cleanText(filters.status || "all").toLowerCase();
    return uniqueCampaignRecords(store.campaigns)
      .map((campaign) => publicCampaignWithDelivery(campaign, store))
      .filter((campaign) => status === "all" || !status || campaign.status === status)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  function getCampaign(campaignId) {
    const store = readStore();
    const campaign = store.campaigns.find((item) => item.id === campaignId);
    if (!campaign) throw new Error("Campaign not found.");
    return publicCampaignWithDelivery(campaign, store);
  }

  function getDeliveryDiagnostics(filters = {}) {
    const store = readStore();
    const limit = Math.round(clampNumber(filters.limit, 1, 500, 200));
    const allWaitingMessages = (store.messages || [])
      .filter((message) =>
        message.direction === "outbound" &&
        ["queued", "accepted"].includes(cleanText(message.status).toLowerCase())
      )
      .sort((a, b) => new Date(b.timestamp || b.createdAt || 0) - new Date(a.timestamp || a.createdAt || 0));
    const waitingMessages = allWaitingMessages
      .slice(0, limit)
      .map((message) => publicMessageWithDelivery(message, store));
    const campaigns = uniqueCampaignRecords(store.campaigns)
      .map((campaign) => publicCampaignWithDelivery(campaign, store))
      .filter((campaign) => campaign.recipients.some((recipient) => recipient.deliveryDiagnostics));
    const diagnostics = normalizeWebhookDiagnostics(store.webhookDiagnostics);

    return {
      webhookHealth: webhookHealth(store),
      webhookDiagnostics: diagnostics,
      totals: {
        waitingMessages: allWaitingMessages.length,
        waitingCampaignRecipients: campaigns.reduce(
          (sum, campaign) => sum + campaign.recipients.filter((recipient) => recipient.deliveryDiagnostics).length,
          0
        ),
        recentStatusEvents: diagnostics.recentStatusEvents.length,
        unmatchedStatusEvents: diagnostics.unmatchedStatusEvents.length,
      },
      messages: waitingMessages,
      campaigns,
    };
  }

  function campaignMediaInputs(input = {}) {
    const rows = [];
    for (const key of ["mediaAttachments", "mediaFiles", "attachments", "mediaPaths"]) {
      if (Array.isArray(input[key])) rows.push(...input[key]);
    }
    if (input.mediaPath || input.imagePath) {
      rows.push({
        path: input.mediaPath || input.imagePath,
        filename: input.mediaFilename || input.filename,
        mimeType: input.mediaMimeType || input.mimeType,
        mediaType: input.mediaType,
      });
    }

    const seen = new Set();
    return rows.filter((item) => {
      const filePath = cleanText(typeof item === "string" ? item : item?.path || item?.filePath || item?.localPath || item?.mediaPath);
      if (!filePath || seen.has(filePath.toLowerCase())) return false;
      seen.add(filePath.toLowerCase());
      return true;
    });
  }

  function prepareCampaignMediaAttachments(input = {}, timestamp = nowIso()) {
    return campaignMediaInputs(input).map((item, index) => {
      const source = typeof item === "string" ? { path: item } : (item || {});
      const filePath = source.path || source.filePath || source.localPath || source.mediaPath;
      const fileInfo = validateLocalMediaFile(filePath, {
        mediaType: source.mediaType || source.kind || source.messageType,
        mimeType: source.mimeType || source.mediaMimeType,
        filename: source.filename || source.fileName || source.name,
        label: "Campaign media",
      });
      const saved = copyLocalMediaToMediaStore(fileInfo, {
        localId: localMediaId(`campaign:${timestamp}:${index}:${fileInfo.filePath}:${fileInfo.size}:${fileInfo.mimeType}`),
      });
      return normalizeCampaignMediaAttachment({
        ...saved,
        id: `wa_campaign_media_${stableHash(`${timestamp}:${index}:${saved.localId}`)}`,
        source: "campaign",
      }, `${timestamp}:${index}`);
    });
  }

  function createCampaign(input = {}) {
    const store = readStore();
    const config = resolveCloudConfig(store);
    if (store.settings.mode !== "cloud_api") throw new Error("Cloud API mode is required for scheduled campaigns.");
    if (!config.phoneNumberId || !config.accessToken) {
      throw new Error("Phone Number ID and access token are required for scheduled campaigns.");
    }

    const mode = normalizeCampaignMode(input.mode);
    if (mode === "template" && templatesFeatureDisabled(activeFeatureFlags)) throw featureDisabledError("WhatsApp templates");
    const templateName = cleanText(input.templateName);
    const campaignLanguage = cleanText(input.language || "en_US");
    const messageBody = cleanMessageText(input.messageBody || input.body || input.message);
    if (mode === "template" && !templateName) throw new Error("Template name is required.");
    const template = mode === "template"
      ? validateTemplateForSend(store, templateName, campaignLanguage)
      : null;

    const requestedIds = new Set(
      (Array.isArray(input.contactIds) ? input.contactIds : String(input.contactIds || "").split(","))
        .map(cleanText)
        .filter(Boolean)
    );
    const selectedContacts = [];
    const selectedKeys = new Set();
    const addSelectedContact = (contact) => {
      if (!contact) return;
      const phone = normalizePhone(contact.phone || contact.whatsappId);
      const key = phone ? `phone:${phone}` : cleanText(contact.id) ? `id:${cleanText(contact.id)}` : "";
      if (!key || selectedKeys.has(key)) return;
      selectedKeys.add(key);
      selectedContacts.push(contact);
    };

    store.contacts
      .filter((contact) => requestedIds.has(contact.id))
      .forEach(addSelectedContact);

    const recipientRows = campaignRecipientRowsFromInput(input);
    let invalidRecipientRows = 0;
    for (const row of recipientRows) {
      const contactInput = contactInputFromImportRow(row, { defaultSource: "campaign_import" });
      if (!contactInput) {
        invalidRecipientRows += 1;
        continue;
      }
      const contact = upsertContact(store, contactInput);
      upsertConversation(store, contact);
      addSelectedContact(contact);
    }

    if (!requestedIds.size && !recipientRows.length) throw new Error("Choose at least one campaign recipient.");
    if (recipientRows.length && invalidRecipientRows === recipientRows.length && !requestedIds.size) {
      throw new Error("No valid phone numbers were found in the campaign audience.");
    }
    if (!selectedContacts.length) throw new Error("Campaign recipients were not found.");

    const timestamp = nowIso();
    const now = Date.now();
    const requestedStart = normalizeIsoDate(input.startAt, timestamp);
    const startTime = Math.max(new Date(requestedStart).getTime(), now);
    const intervalSeconds = Math.round(clampNumber(
      input.intervalSeconds,
      CAMPAIGN_MIN_INTERVAL_SECONDS,
      CAMPAIGN_MAX_INTERVAL_SECONDS,
      30
    ));
    const includeUnknownOptIn = normalizeBoolean(input.includeUnknownOptIn, true);
    const rawVariables = Array.isArray(input.variables)
      ? input.variables.map((item) => String(item ?? ""))
      : String(input.variablesText || "").split(",").map((item) => item.trim()).filter(Boolean);
    const variables = mode === "template"
      ? normalizeTemplateVariablesForSend({
        store,
        template,
        templateName: template.name || templateName,
        language: template.language || campaignLanguage,
        variables: rawVariables,
      })
      : [];
    const mediaAttachments = mode === "message" ? prepareCampaignMediaAttachments(input, timestamp) : [];
    const templateHeaderMedia = mode === "template" ? prepareCampaignTemplateHeaderMedia(input, template, timestamp) : null;
    if (mode === "message" && !messageBody && !mediaAttachments.length) {
      throw new Error("Enter normal message text or attach media or a document before scheduling.");
    }

    let scheduledIndex = 0;
    let windowClosedRecipients = 0;
    const allowNormalOutsideWindow = normalizeBoolean(input.allowOutsideWindow, false);
    const recipients = selectedContacts.map((contact, index) => {
      const phone = normalizePhone(contact.phone || contact.whatsappId);
      let status = "scheduled";
      let error = "";
      if (!phone) {
        status = "skipped";
        error = "No valid WhatsApp phone number.";
      } else if (mode === "message" && !allowNormalOutsideWindow && !contactHasOpenCustomerServiceWindow(store, contact, now)) {
        status = "skipped";
        error = NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE;
        windowClosedRecipients += 1;
      }

      const scheduledAt = status === "scheduled"
        ? new Date(startTime + scheduledIndex++ * intervalSeconds * 1000).toISOString()
        : "";
      return {
        id: `wa_campaign_recipient_${stableHash(`${contact.id}:${timestamp}:${index}`)}`,
        contactId: contact.id,
        phone,
        name: contact.name || contact.phone || contact.whatsappId || "WhatsApp contact",
        status,
        scheduledAt,
        acceptedAt: "",
        sentAt: "",
        deliveredAt: "",
        readAt: "",
        failedAt: "",
        messageId: "",
        error,
        attempts: 0,
      };
    });

    if (!recipients.some((recipient) => recipient.status === "scheduled")) {
      throw new Error(windowClosedRecipients ? NORMAL_MESSAGE_WINDOW_CLOSED_MESSAGE : "No recipients can be scheduled. Check phone numbers.");
    }

    const campaign = normalizeCampaignRecord({
      id: makeId("wa_campaign"),
      name: input.name || `${mode === "message" ? "Normal message" : templateName} campaign`,
      mode,
      templateName: template?.name || templateName,
      language: template?.language || campaignLanguage,
      variables,
      messageBody,
      mediaAttachments,
      templateHeaderMedia,
      includeUnknownOptIn,
      allowOutsideWindow: allowNormalOutsideWindow,
      intervalSeconds,
      startAt: new Date(startTime).toISOString(),
      status: "scheduled",
      recipients,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    store.campaigns.push(campaign);
    writeStore(refreshConfigFlags(store));
    const publicRow = publicCampaignWithDelivery(campaign, store);
    events.emit("campaign-event", { campaign: publicRow, at: nowIso() });
    return publicRow;
  }

  function finishCampaignIfDone(campaign) {
    campaign.totals = campaignTotals(campaign);
    const pending = campaign.recipients.some((recipient) => recipient.status === "scheduled" || recipient.status === "sending");
    if (!pending && campaign.status !== "canceled") {
      campaign.status = campaign.totals.failed || campaign.totals.skipped ? "completed_with_errors" : "completed";
      campaign.finishedAt = campaign.finishedAt || nowIso();
    } else if (campaign.status !== "canceled") {
      campaign.status = "scheduled";
    }
    campaign.updatedAt = nowIso();
    return campaign;
  }

  function markCampaignCanceled(campaign, timestamp = nowIso(), reason = "Campaign canceled.") {
    campaign.status = "canceled";
    campaign.canceledAt = campaign.canceledAt || timestamp;
    campaign.finishedAt = campaign.finishedAt || timestamp;
    campaign.updatedAt = timestamp;
    for (const recipient of campaign.recipients || []) {
      if (recipient.status === "scheduled") {
        recipient.status = "skipped";
        recipient.failedAt = timestamp;
        recipient.error = reason;
      }
    }
    campaign.totals = campaignTotals(campaign);
    return campaign;
  }

  function stopCampaignForConfigurationError(campaign, activeRecipientId, message) {
    const timestamp = nowIso();
    const error = cleanText(message).slice(0, 260);
    campaign.error = error;
    campaign.finishedAt = campaign.finishedAt || timestamp;
    campaign.updatedAt = timestamp;
    for (const recipient of campaign.recipients || []) {
      if (recipient.id === activeRecipientId) continue;
      if (recipient.status === "scheduled" || recipient.status === "sending") {
        recipient.status = "skipped";
        recipient.failedAt = recipient.failedAt || timestamp;
        recipient.error = `Campaign stopped: ${error}`.slice(0, 260);
      }
    }
    campaign.totals = campaignTotals(campaign);
    return campaign;
  }

  function removeActiveCampaignRecord(store, campaignId) {
    if (!removedActiveCampaigns.has(campaignId)) return false;
    const index = store.campaigns.findIndex((item) => item.id === campaignId);
    if (index >= 0) {
      store.campaigns.splice(index, 1);
      writeStore(refreshConfigFlags(store));
    }
    return true;
  }

  async function sendCampaignMessage(campaign = {}, recipient = {}, contact = {}) {
    const body = cleanMessageText(resolveCampaignText(campaign.messageBody, contact));
    const attachments = Array.isArray(campaign.mediaAttachments) ? campaign.mediaAttachments : [];
    if (!body && !attachments.length) throw new Error("Campaign message has no text or media.");

    if (!attachments.length) {
      return sendMessageInternal(null, {
        to: recipient.phone,
        contactId: recipient.contactId,
        body,
        campaignId: campaign.id,
        campaignRecipientId: recipient.id,
        allowOutsideWindow: campaign.allowOutsideWindow,
      });
    }

    const existingStore = readStore();
    const existingMatches = campaignSentAttachmentMatches(existingStore, campaign, recipient, attachments);
    const alreadySentIndexes = new Set(existingMatches.map((match) => match.index));
    const results = existingMatches.map((match) => ({
      success: true,
      message: publicMessageWithDelivery(match.message, existingStore),
      apiResult: null,
      skippedExistingAttachment: true,
    }));
    for (let index = 0; index < attachments.length; index += 1) {
      if (alreadySentIndexes.has(index)) continue;
      const attachment = attachments[index];
      try {
        const result = await sendMessageInternal(null, {
          to: recipient.phone,
          contactId: recipient.contactId,
          body: index === 0 ? body : "",
          mediaPath: attachment.localPath,
          mediaType: attachment.mediaType,
          mediaFilename: attachment.filename,
          mediaMimeType: attachment.mimeType,
          campaignId: campaign.id,
          campaignRecipientId: recipient.id,
          campaignAttachmentId: attachment.id,
          campaignAttachmentIndex: index,
          campaignAttachmentCount: attachments.length,
          allowOutsideWindow: campaign.allowOutsideWindow,
        });
        results.push(result);
      } catch (err) {
        const partialMatches = campaignSentAttachmentMatches(readStore(), campaign, recipient, attachments);
        if (partialMatches.length) {
          const filename = cleanText(attachment.filename);
          const failedLabel = filename ? ` ${filename}` : "";
          const partialErr = new Error(
            `Sent ${partialMatches.length} of ${attachments.length} campaign attachments. ` +
            `Attachment ${index + 1}${failedLabel} failed: ${cleanText(err.message)}`
          );
          partialErr.code = err.code;
          partialErr.status = err.status;
          partialErr.isRetryable = err.isRetryable;
          partialErr.partialMessages = partialMatches.map((match) => match.message);
          partialErr.cause = err;
          throw partialErr;
        }
        throw err;
      }
    }

    return {
      success: true,
      message: results[0]?.message || null,
      messages: results.map((result) => result.message).filter(Boolean),
      apiResults: results.map((result) => result.apiResult).filter(Boolean),
    };
  }

  async function sendNextCampaignRecipient(campaignId, { ignoreSchedule = false, now = Date.now() } = {}) {
    if (activeCampaigns.has(campaignId)) {
      const store = readStore();
      const campaign = store.campaigns.find((item) => item.id === campaignId);
      if (!campaign && removedActiveCampaigns.has(campaignId)) {
        return { success: true, busy: true, removed: true, campaign: null };
      }
      if (!campaign) throw new Error("Campaign not found.");
      return { success: true, busy: true, campaign: publicCampaignWithDelivery(campaign, store) };
    }

    activeCampaigns.add(campaignId);
    try {
      let store = readStore();
      let campaign = store.campaigns.find((item) => item.id === campaignId);
      if (!campaign) throw new Error("Campaign not found.");
      if (campaign.status === "canceled") return { success: true, campaign: publicCampaignWithDelivery(campaign, store), skipped: true };

      const recipient = campaign.recipients.find((item) =>
        item.status === "scheduled" &&
        (ignoreSchedule || !item.scheduledAt || new Date(item.scheduledAt).getTime() <= now)
      );
      if (!recipient) {
        finishCampaignIfDone(campaign);
        writeStore(refreshConfigFlags(store));
        return { success: true, campaign: publicCampaignWithDelivery(campaign, store), processed: false };
      }

      const contact = store.contacts.find((item) => item.id === recipient.contactId) || {};
      recipient.status = "sending";
      recipient.attempts = Number(recipient.attempts || 0) + 1;
      recipient.error = "";
      campaign.status = "running";
      campaign.startedAt = campaign.startedAt || nowIso();
      campaign.updatedAt = nowIso();
      campaign.totals = campaignTotals(campaign);
      writeStore(refreshConfigFlags(store));

      try {
        const result = campaign.mode === "message"
          ? await sendCampaignMessage(campaign, recipient, contact)
          : await sendTemplate({
            to: recipient.phone,
            contactId: recipient.contactId,
            templateName: campaign.templateName,
            language: campaign.language,
            variables: resolveCampaignVariables(campaign.variables, contact),
            templateHeaderMedia: campaign.templateHeaderMedia,
            campaignId: campaign.id,
            campaignRecipientId: recipient.id,
          });

        store = readStore();
        campaign = store.campaigns.find((item) => item.id === campaignId);
        if (removeActiveCampaignRecord(store, campaignId)) {
          return { success: true, removed: true, campaign: null, processed: true };
        }
        if (!campaign && removedActiveCampaigns.has(campaignId)) {
          return { success: true, removed: true, campaign: null, processed: true };
        }
        if (campaign && canceledActiveCampaigns.has(campaignId)) {
          markCampaignCanceled(campaign);
        }
        const freshRecipient = campaign?.recipients.find((item) => item.id === recipient.id);
        if (freshRecipient) {
          const sentMessageId = campaignResultMessageId(result);
          if (!sentMessageId) {
            throw new Error("WhatsApp API did not return a message ID for this campaign recipient.");
          }
          freshRecipient.status = "accepted";
          freshRecipient.acceptedAt = nowIso();
          freshRecipient.messageId = sentMessageId;
          freshRecipient.error = "";
        }
      } catch (err) {
        store = readStore();
        campaign = store.campaigns.find((item) => item.id === campaignId);
        if (removeActiveCampaignRecord(store, campaignId)) {
          return { success: true, removed: true, campaign: null, processed: true };
        }
        if (!campaign && removedActiveCampaigns.has(campaignId)) {
          return { success: true, removed: true, campaign: null, processed: true };
        }
        if (campaign && canceledActiveCampaigns.has(campaignId)) {
          markCampaignCanceled(campaign);
        }
        const freshRecipient = campaign?.recipients.find((item) => item.id === recipient.id);
        if (freshRecipient) {
          const message = cleanText(err.message).slice(0, 260);
          const partialMessageId = campaignResultMessageId({ messages: err.partialMessages || [] });
          freshRecipient.status = "failed";
          freshRecipient.failedAt = nowIso();
          freshRecipient.acceptedAt = partialMessageId ? freshRecipient.acceptedAt || nowIso() : freshRecipient.acceptedAt;
          freshRecipient.messageId = partialMessageId || freshRecipient.messageId || "";
          freshRecipient.error = message;
          if (campaign && isCampaignConfigurationError(err)) {
            stopCampaignForConfigurationError(campaign, freshRecipient.id, message);
          }
        }
      }

      if (!campaign) throw new Error("Campaign not found.");
      finishCampaignIfDone(campaign);
      writeStore(refreshConfigFlags(store));
      const publicRow = publicCampaignWithDelivery(campaign, store);
      events.emit("campaign-event", { campaign: publicRow, at: nowIso() });
      return { success: true, campaign: publicRow, processed: true };
    } finally {
      activeCampaigns.delete(campaignId);
      canceledActiveCampaigns.delete(campaignId);
      removedActiveCampaigns.delete(campaignId);
    }
  }

  async function runDueCampaigns(options = {}) {
    const now = options.now ? new Date(options.now).getTime() : Date.now();
    const limit = Math.max(1, Math.min(10, Number(options.limit || 5)));
    const store = readStore();
    const dueCampaigns = store.campaigns
      .filter((campaign) =>
        ["scheduled", "running"].includes(campaign.status) &&
        !(templatesFeatureDisabled(activeFeatureFlags) && campaign.mode === "template") &&
        campaign.recipients.some((recipient) =>
          recipient.status === "scheduled" &&
          (options.ignoreSchedule || !recipient.scheduledAt || new Date(recipient.scheduledAt).getTime() <= now)
        )
      )
      .sort((a, b) => new Date(a.startAt || a.createdAt || 0) - new Date(b.startAt || b.createdAt || 0))
      .slice(0, limit);

    const results = [];
    for (const campaign of dueCampaigns) {
      results.push(await sendNextCampaignRecipient(campaign.id, { ignoreSchedule: Boolean(options.ignoreSchedule), now }));
    }
    return { success: true, processed: results.filter((result) => result.processed).length, campaigns: results.map((result) => result.campaign).filter(Boolean) };
  }

  async function runCampaignNow(campaignId) {
    const store = readStore();
    const campaign = store.campaigns.find((item) => item.id === campaignId);
    if (!campaign) throw new Error("Campaign not found.");
    if (templatesFeatureDisabled(activeFeatureFlags) && campaign.mode === "template") throw featureDisabledError("WhatsApp templates");
    if (campaign.status === "canceled") throw new Error("Canceled campaigns cannot be run.");
    if (activeCampaigns.has(campaignId)) {
      return { success: true, busy: true, campaign: publicCampaignWithDelivery(campaign, store) };
    }
    if (campaign.status === "completed") {
      const unconfirmedRecipients = campaign.recipients.filter((recipient) => recipient.status === "sent" && !campaignRecipientHasConfirmedSend(recipient));
      if (!unconfirmedRecipients.length) {
        throw new Error("Completed campaigns cannot be run again.");
      }
      for (const recipient of unconfirmedRecipients) {
        resetCampaignRecipientForRetry(recipient);
      }
      campaign.finishedAt = "";
    }
    if (campaign.status === "completed_with_errors") {
      const retryRecipients = campaign.recipients.filter(campaignRecipientNeedsSendRetry);
      if (!retryRecipients.length) throw new Error("This campaign has no failed or unconfirmed recipients to retry.");
      for (const recipient of retryRecipients) {
        resetCampaignRecipientForRetry(recipient);
      }
      campaign.finishedAt = "";
    }

    const now = Date.now();
    let pendingIndex = 0;
    for (const recipient of campaign.recipients) {
      if (recipient.status !== "scheduled") continue;
      recipient.scheduledAt = new Date(now + pendingIndex++ * Number(campaign.intervalSeconds || 30) * 1000).toISOString();
      recipient.error = "";
    }
    campaign.startAt = new Date(now).toISOString();
    campaign.status = "scheduled";
    campaign.updatedAt = nowIso();
    campaign.totals = campaignTotals(campaign);
    writeStore(refreshConfigFlags(store));
    return sendNextCampaignRecipient(campaignId, { ignoreSchedule: true, now });
  }

  function cancelCampaign(campaignId) {
    const store = readStore();
    const campaign = store.campaigns.find((item) => item.id === campaignId);
    if (!campaign) throw new Error("Campaign not found.");
    if (campaign.status === "completed" || campaign.status === "completed_with_errors") {
      throw new Error("Completed campaigns cannot be canceled.");
    }

    if (activeCampaigns.has(campaign.id)) {
      canceledActiveCampaigns.add(campaign.id);
    }
    markCampaignCanceled(campaign);
    writeStore(refreshConfigFlags(store));
    const publicRow = publicCampaignWithDelivery(campaign, store);
    events.emit("campaign-event", { campaign: publicRow, at: nowIso() });
    return publicRow;
  }

  function removeCampaign(campaignId) {
    const store = readStore();
    const id = cleanText(campaignId);
    if (!id) return { removed: 0, campaigns: store.campaigns.length };

    const index = store.campaigns.findIndex((item) => item.id === id);
    if (index < 0) return { removed: 0, campaigns: store.campaigns.length };

    const active = activeCampaigns.has(id);
    const [campaign] = store.campaigns.splice(index, 1);
    if (active) {
      removedActiveCampaigns.add(id);
    }
    writeStore(refreshConfigFlags(store));
    events.emit("campaign-event", { campaign: null, removedCampaignId: id, at: nowIso() });
    const totals = campaignTotals(campaign);
    return {
      removed: 1,
      campaign: publicCampaignWithDelivery(campaign, store),
      campaigns: store.campaigns.length,
      stopped: active || totals.scheduled > 0 || totals.sending > 0,
    };
  }

  function startCampaignScheduler({ intervalMs = 2000 } = {}) {
    const safeInterval = Math.round(clampNumber(intervalMs, 1000, 60000, 2000));
    if (campaignScheduler) return { success: true, running: true, intervalMs: safeInterval };
    campaignScheduler = setInterval(() => {
      runDueCampaigns({ limit: 5 }).catch((err) => log.warn?.("WhatsApp campaign scheduler failed:", err.message));
    }, safeInterval);
    campaignScheduler.unref?.();
    runDueCampaigns({ limit: 5 }).catch((err) => log.warn?.("WhatsApp campaign scheduler failed:", err.message));
    return { success: true, running: true, intervalMs: safeInterval };
  }

  function stopCampaignScheduler() {
    if (campaignScheduler) clearInterval(campaignScheduler);
    campaignScheduler = null;
    return { success: true, running: false };
  }

  function manualChatLink({ phone, message } = {}) {
    const number = normalizePhone(phone || readStore().settings.manual.phoneNumber);
    if (!number) throw new Error("A valid WhatsApp number is required.");
    const text = cleanText(message || readStore().settings.manual.defaultMessage);
    return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  }

  return {
    addNote,
    analytics,
    cachedApiUsage,
    cancelCampaign,
    checkWebhookReachability,
    createCampaign,
    exportContacts,
    getApiUsage,
    getCampaign,
    getDeliveryDiagnostics,
    getMediaFile,
    getMessages,
    getNotes,
    handleWebhookHttp,
    handleWebhookPayload,
    ensureConversation,
    importContactsRows,
    listAutomationRules,
    listCampaigns,
    listContacts,
    listConversations,
    listTemplates,
    manualChatLink,
    on: (eventName, listener) => {
      events.on(eventName, listener);
      return () => events.off(eventName, listener);
    },
    readStore,
    removeCampaign,
    removeConversations,
    removeContacts,
    resolveCloudConfig,
    runCampaignNow,
    runDueCampaigns,
    sanitizedSettings,
    saveAutomationRules,
    saveContact,
    saveExportToFile,
    saveSettings,
    saveTemplate,
    sendWebhookTestMessage,
    sendMessage,
    sendTemplate,
    setLocalWebhookUrl,
    startCampaignScheduler,
    stopCampaignScheduler,
    submitTemplateToMeta,
    syncTemplatesFromMeta,
    testConnection,
    updateBusinessProfilePicture,
    updateConversation,
    verifySignature,
    verifyWebhook,
    webhookHealth,
  };
}

module.exports = {
  LEAD_STAGES,
  buildMediaMessagePayload,
  buildTemplateMessagePayload,
  buildTextMessagePayload,
  contactExportRow,
  createResilientGraphLookup,
  createWhatsAppCrmService,
  exportContactsRows,
  graphErrorDetails,
  isOptOutText,
  normalizeWhatsAppUserId,
  normalizeWebhookPublicUrl,
  normalizePhone,
  parseWebhookMessage,
};
