"use strict";

function serializedId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value._serialized === "string") return value._serialized;
  if (typeof value.id === "string") return value.id;
  if (value.id && typeof value.id._serialized === "string") return value.id._serialized;
  if (value.user && value.server) return `${value.user}@${value.server}`;
  if (value.id && value.id.user && value.id.server) return `${value.id.user}@${value.id.server}`;
  if (typeof value.toString === "function") {
    const text = value.toString();
    if (/@(c\.us|g\.us|lid|broadcast|s\.whatsapp\.net|newsletter)$/i.test(text)) return text;
  }
  return "";
}

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function phoneFromChatId(chatId) {
  const id = serializedId(chatId);
  if (!/@(c\.us|lid|s\.whatsapp\.net)$/.test(id)) return "";
  return normalizePhone(id.split("@")[0]);
}

function phoneFromPhoneChatId(chatId) {
  const id = serializedId(chatId);
  if (!PHONE_DIRECT_CHAT_ID_RE.test(id)) return "";
  return normalizePhone(id.split("@")[0]);
}

function firstWhatsAppPhoneCandidate(values = []) {
  const queue = Array.isArray(values) ? values.slice() : [values];
  while (queue.length) {
    const value = queue.shift();
    if (Array.isArray(value)) {
      queue.unshift(...value);
      continue;
    }

    const id = serializedId(value);
    const phoneFromId = phoneFromPhoneChatId(id);
    if (phoneFromId) return phoneFromId;
    if (/@lid$/i.test(id)) continue;

    const phone = normalizePhone(id);
    if (phone.length >= 7) return phone;
  }

  return "";
}

function classifyWhatsAppChat(chat = {}, chatId = "") {
  const id = serializedId(chatId || chat.id).toLowerCase();
  if (chat.isChannel || id.includes("@newsletter")) return "other";
  if (chat.isGroup || id.endsWith("@g.us")) return "group";
  if (chat.isBroadcast || id.endsWith("@broadcast") || id.includes("broadcast")) {
    return id === "status@broadcast" ? "other" : "list";
  }
  if (/@(c\.us|lid|s\.whatsapp\.net)$/.test(id)) return "direct";
  return "other";
}

const DIRECT_CHAT_ID_RE = /^[^@\s]+@(c\.us|lid|s\.whatsapp\.net)$/i;
const PHONE_DIRECT_CHAT_ID_RE = /^[^@\s]+@(c\.us|s\.whatsapp\.net)$/i;
const GROUP_CHAT_ID_RE = /^[^@\s]+@g\.us$/i;
const BROADCAST_CHAT_ID_RE = /^[^@\s]+@broadcast$/i;

function isKnownBlockedChatId(chatId) {
  const id = serializedId(chatId).toLowerCase();
  return id === "status@broadcast" || /@broadcast$/i.test(id) || /@newsletter$/i.test(id);
}

function isValidWhatsAppChatId(chatId) {
  const id = serializedId(chatId).toLowerCase();
  if (!id || isKnownBlockedChatId(id)) return false;
  return DIRECT_CHAT_ID_RE.test(id) || GROUP_CHAT_ID_RE.test(id) || BROADCAST_CHAT_ID_RE.test(id);
}

function isSendableChatId(chatId) {
  const id = serializedId(chatId).toLowerCase();
  if (!id || isKnownBlockedChatId(id)) return false;
  return DIRECT_CHAT_ID_RE.test(id) || GROUP_CHAT_ID_RE.test(id);
}

function isDirectChatId(chatId) {
  return DIRECT_CHAT_ID_RE.test(serializedId(chatId));
}

function directChatIdPreference(id) {
  const text = serializedId(id).toLowerCase();
  if (/@c\.us$/.test(text)) return 0;
  if (/@s\.whatsapp\.net$/.test(text)) return 1;
  if (/@lid$/.test(text)) return 2;
  return 3;
}

function directSendChatIdPreference(id) {
  const text = serializedId(id).toLowerCase();
  if (/@c\.us$/.test(text)) return 0;
  if (/@s\.whatsapp\.net$/.test(text)) return 1;
  if (/@lid$/.test(text)) return 2;
  return 3;
}

function directMediaSendChatIdPreference(id) {
  const text = serializedId(id).toLowerCase();
  if (/@c\.us$/.test(text)) return 0;
  if (/@s\.whatsapp\.net$/.test(text)) return 1;
  if (/@lid$/.test(text)) return 2;
  return 3;
}

function preferWhatsAppDirectChatIds(values = []) {
  const ids = [];
  const seen = new Set();
  const add = (value) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const id = serializedId(value);
    if (!id || !isDirectChatId(id)) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(id);
  };

  add(values);
  return ids.sort((a, b) => directChatIdPreference(a) - directChatIdPreference(b));
}

function preferWhatsAppDirectSendChatIds(values = []) {
  const ids = [];
  const seen = new Set();
  const add = (value) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const id = serializedId(value);
    if (!id || !isDirectChatId(id)) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(id);
  };

  add(values);
  return ids.sort((a, b) => directSendChatIdPreference(a) - directSendChatIdPreference(b));
}

function preferWhatsAppDirectMediaSendChatIds(values = []) {
  const ids = [];
  const seen = new Set();
  const add = (value) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    const id = serializedId(value);
    if (!id || !isDirectChatId(id)) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(id);
  };

  add(values);
  return ids.sort((a, b) => directMediaSendChatIdPreference(a) - directMediaSendChatIdPreference(b));
}

function buildWhatsAppDirectChatIdCandidates({ phone = "", resolvedChatId = "", originalChatId = "" } = {}) {
  const cleanPhone = normalizePhone(phone);
  const candidates = [];
  const seen = new Set();
  const add = (value) => {
    const id = serializedId(value);
    if (!id || !isDirectChatId(id)) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(id);
  };

  add(resolvedChatId);
  add(originalChatId);
  if (cleanPhone.length >= 7) {
    add(`${cleanPhone}@c.us`);
    add(`${cleanPhone}@s.whatsapp.net`);
  }

  return preferWhatsAppDirectChatIds(candidates);
}

function firstText(...values) {
  for (const value of values) {
    const text = String(value || "").trim();
    if (text) return text;
  }
  return "";
}

function summarizeWhatsAppChat(chat = {}, contact = null) {
  const id = serializedId(chat.id);
  const contactId = serializedId(contact?.id);
  const phone = normalizePhone(
    contact?.number ||
    contact?.userid ||
    contact?.phone ||
    phoneFromChatId(contact?.phoneNumber) ||
    phoneFromChatId(contactId) ||
    phoneFromChatId(id)
  );
  const type = classifyWhatsAppChat(chat, id);
  const lastMessage = chat.lastMessage || {};
  const timestamp = Number(chat.timestamp || lastMessage.timestamp || 0) || 0;
  const name = firstText(
    chat.name,
    contact?.name,
    contact?.pushname,
    contact?.shortName,
    phone,
    id
  );

  return {
    id,
    name,
    phone,
    type,
    isGroup: type === "group",
    isList: type === "list",
    isOther: type === "other",
    isArchived: Boolean(chat.archived),
    isPinned: Boolean(chat.pinned),
    isMuted: Boolean(chat.isMuted),
    isReadOnly: Boolean(chat.isReadOnly),
    unreadCount: Number(chat.unreadCount || 0) || 0,
    timestamp,
    lastMessageBody: firstText(lastMessage.body, lastMessage.caption, lastMessage.type),
    sendable: isSendableChatId(id) && !chat.isReadOnly && type !== "other",
  };
}

function normalizeChatTarget(value) {
  if (!value) return null;
  const source = typeof value === "string" ? { id: value } : value;
  const rawChatIds = [];
  const chatIds = [];
  const seen = new Set();
  const collectRawChatId = (entry) => {
    if (Array.isArray(entry)) {
      entry.forEach(collectRawChatId);
      return;
    }
    const candidate = serializedId(entry);
    if (candidate) rawChatIds.push(candidate);
  };
  const addChatId = (candidate) => {
    if (!isSendableChatId(candidate)) return;
    const key = candidate.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    chatIds.push(candidate);
  };

  collectRawChatId(source.id);
  collectRawChatId(source.chatId);
  collectRawChatId(source.chatIds);
  collectRawChatId(source.aliasChatIds);
  rawChatIds.forEach(addChatId);
  const directChatIds = chatIds.filter(isDirectChatId);
  const orderedDirectChatIds = preferWhatsAppDirectChatIds(directChatIds);
  const orderedChatIds = directChatIds.length
    ? [...orderedDirectChatIds, ...chatIds.filter((chatId) => !isDirectChatId(chatId))]
    : chatIds;

  const id = orderedChatIds[0];
  if (!isSendableChatId(id)) {
    const invalidChatId = rawChatIds.find((chatId) => !isKnownBlockedChatId(chatId)) || "";
    if (!invalidChatId) return null;
    return {
      type: "chat",
      chatId: invalidChatId,
      chatIds: [],
      name: firstText(source.name, source.title, source.phone, invalidChatId),
      phone: normalizePhone(source.phone),
      chatType: source.type || "chat",
      invalid: true,
      invalidReason: "Invalid WhatsApp chat ID",
    };
  }
  const phone = normalizePhone(source.phone) || chatIds.map(phoneFromPhoneChatId).find(Boolean) || "";

  return {
    type: "chat",
    chatId: id,
    chatIds: orderedChatIds,
    name: firstText(source.name, source.title, source.phone, id),
    phone,
    chatType: source.type || "chat",
  };
}

function buildWhatsAppRecipientTargets({ numbers = [], chatTargets = [] } = {}) {
  const targets = [];
  const seen = new Set();

  for (const value of Array.isArray(numbers) ? numbers : []) {
    const phone = normalizePhone(value);
    if (!phone) continue;
    const key = `phone:${phone}`;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({
      type: "number",
      phone,
      label: phone,
      raw: value,
    });
  }

  for (const value of Array.isArray(chatTargets) ? chatTargets : []) {
    const target = normalizeChatTarget(value);
    if (!target) continue;
    const key = `chat:${target.chatId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({
      ...target,
      label: target.name || target.phone || target.chatId,
    });
  }

  return targets;
}

module.exports = {
  buildWhatsAppDirectChatIdCandidates,
  buildWhatsAppRecipientTargets,
  classifyWhatsAppChat,
  firstWhatsAppPhoneCandidate,
  isDirectChatId,
  isSendableChatId,
  isValidWhatsAppChatId,
  normalizeChatTarget,
  normalizePhone,
  preferWhatsAppDirectChatIds,
  preferWhatsAppDirectMediaSendChatIds,
  preferWhatsAppDirectSendChatIds,
  phoneFromChatId,
  serializedId,
  summarizeWhatsAppChat,
};
