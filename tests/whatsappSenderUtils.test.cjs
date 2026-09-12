const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildWhatsAppRecipientTargets,
  classifyWhatsAppChat,
  isSendableChatId,
  normalizePhone,
  summarizeWhatsAppChat,
} = require("../scrapers/whatsapp/whatsappSenderUtils");

test("sender utilities classify previous WhatsApp chats", () => {
  assert.equal(classifyWhatsAppChat({ isGroup: true }, "120363000000@g.us"), "group");
  assert.equal(classifyWhatsAppChat({}, "201001112222@c.us"), "direct");
  assert.equal(classifyWhatsAppChat({ isBroadcast: true }, "12345@broadcast"), "list");
  assert.equal(classifyWhatsAppChat({}, "status@broadcast"), "other");
  assert.equal(classifyWhatsAppChat({ isChannel: true }, "123@newsletter"), "other");
});

test("sender utilities summarize chats for the renderer", () => {
  const chat = {
    id: { _serialized: "201001112222@c.us" },
    name: "Sara Client",
    unreadCount: 3,
    timestamp: 1760000000,
    lastMessage: { body: "Can you send details?" },
  };

  assert.deepEqual(summarizeWhatsAppChat(chat, { number: "+20 100 111 2222" }), {
    id: "201001112222@c.us",
    name: "Sara Client",
    phone: "201001112222",
    type: "direct",
    isGroup: false,
    isList: false,
    isOther: false,
    isArchived: false,
    isPinned: false,
    isMuted: false,
    isReadOnly: false,
    unreadCount: 3,
    timestamp: 1760000000,
    lastMessageBody: "Can you send details?",
    sendable: true,
  });
});

test("sender utilities normalize mixed phone and previous-chat targets", () => {
  const targets = buildWhatsAppRecipientTargets({
    numbers: ["+20 100 111 2222", "201001112222", "  "],
    chatTargets: [
      { id: "201009998888@c.us", name: "Omar" },
      { chatId: "120363000000@g.us", name: "VIP Group", type: "group" },
      { id: "status@broadcast", name: "Status" },
      { id: "201009998888@c.us", name: "Omar duplicate" },
    ],
  });

  assert.deepEqual(targets, [
    { type: "number", phone: "201001112222", label: "201001112222", raw: "+20 100 111 2222" },
    { type: "chat", chatId: "201009998888@c.us", name: "Omar", phone: "", chatType: "chat", label: "Omar" },
    { type: "chat", chatId: "120363000000@g.us", name: "VIP Group", phone: "", chatType: "group", label: "VIP Group" },
  ]);
});

test("sender utilities keep status broadcasts out of send targets", () => {
  assert.equal(normalizePhone("+1 (555) 100-2000"), "15551002000");
  assert.equal(isSendableChatId("201001112222@c.us"), true);
  assert.equal(isSendableChatId("status@broadcast"), false);
});
