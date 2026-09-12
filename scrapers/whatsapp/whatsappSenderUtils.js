"use strict";

function serializedId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value._serialized === "string") return value._serialized;
  if (value.user && value.server) return `${value.user}@${value.server}`;
  return "";
}

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function phoneFromChatId(chatId) {
  const id = serializedId(chatId);
  if (!id.endsWith("@c.us")) return "";
  return normalizePhone(id.split("@")[0]);
}

function classifyWhatsAppChat(chat = {}, chatId = "") {
  const id = serializedId(chatId || chat.id).toLowerCase();
  if (chat.isChannel || id.includes("@newsletter")) return "other";
  if (chat.isGroup || id.endsWith("@g.us")) return "group";
  if (chat.isBroadcast || id.endsWith("@broadcast") || id.includes("broadcast")) {
    return id === "status@broadcast" ? "other" : "list";
  }
  if (id.endsWith("@c.us")) return "direct";
  return "other";
}

function isSendableChatId(chatId) {
  const id = serializedId(chatId).toLowerCase();
  return Boolean(id) && id !== "status@broadcast";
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
    contact?.phone ||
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
  const id = serializedId(source.id || source.chatId);
  if (!isSendableChatId(id)) return null;
  return {
    type: "chat",
    chatId: id,
    name: firstText(source.name, source.title, source.phone, id),
    phone: normalizePhone(source.phone),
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
  buildWhatsAppRecipientTargets,
  classifyWhatsAppChat,
  isSendableChatId,
  normalizeChatTarget,
  normalizePhone,
  phoneFromChatId,
  serializedId,
  summarizeWhatsAppChat,
};
