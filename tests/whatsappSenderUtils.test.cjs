const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildWhatsAppDirectChatIdCandidates,
  buildWhatsAppRecipientTargets,
  classifyWhatsAppChat,
  firstWhatsAppPhoneCandidate,
  isDirectChatId,
  isSendableChatId,
  normalizeChatTarget,
  normalizePhone,
  preferWhatsAppDirectChatIds,
  preferWhatsAppDirectMediaSendChatIds,
  preferWhatsAppDirectSendChatIds,
  serializedId,
  summarizeWhatsAppChat,
} = require("../scrapers/whatsapp/whatsappSenderUtils");

test("sender utilities classify previous WhatsApp chats", () => {
  assert.equal(classifyWhatsAppChat({ isGroup: true }, "120363000000@g.us"), "group");
  assert.equal(classifyWhatsAppChat({}, "201001112222@c.us"), "direct");
  assert.equal(classifyWhatsAppChat({}, "201001112222@lid"), "direct");
  assert.equal(classifyWhatsAppChat({}, "201001112222@s.whatsapp.net"), "direct");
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

test("sender utilities summarize chats from contact phone aliases", () => {
  assert.equal(
    summarizeWhatsAppChat({ id: "999999999999@lid" }, { userid: "201009998888" }).phone,
    "201009998888"
  );
  assert.equal(
    summarizeWhatsAppChat({ id: "999999999999@lid" }, { phoneNumber: "201007776666@c.us" }).phone,
    "201007776666"
  );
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
    {
      type: "chat",
      chatId: "201009998888@c.us",
      chatIds: ["201009998888@c.us"],
      name: "Omar",
      phone: "201009998888",
      chatType: "chat",
      label: "Omar",
    },
    {
      type: "chat",
      chatId: "120363000000@g.us",
      chatIds: ["120363000000@g.us"],
      name: "VIP Group",
      phone: "",
      chatType: "group",
      label: "VIP Group",
    },
  ]);
});

test("sender utilities preserve alternate previous-chat ids", () => {
  const targets = buildWhatsAppRecipientTargets({
    chatTargets: [
      {
        id: "111111111111@lid",
        chatIds: ["111111111111@lid", "201009998888@c.us", "201009998888@s.whatsapp.net"],
        name: "LID Contact",
        type: "direct",
      },
    ],
  });

  assert.deepEqual(targets, [
    {
      type: "chat",
      chatId: "201009998888@c.us",
      chatIds: ["201009998888@c.us", "201009998888@s.whatsapp.net", "111111111111@lid"],
      name: "LID Contact",
      phone: "201009998888",
      chatType: "direct",
      label: "LID Contact",
    },
  ]);
});

test("sender utilities keep status broadcasts out of send targets", () => {
  assert.equal(normalizePhone("+1 (555) 100-2000"), "15551002000");
  assert.equal(isSendableChatId("201001112222@c.us"), true);
  assert.equal(isSendableChatId("not-a-whatsapp-chat-id"), false);
  assert.equal(isSendableChatId("12345"), false);
  assert.equal(isSendableChatId("12345@example.com"), false);
  assert.equal(isDirectChatId("201001112222@lid"), true);
  assert.equal(isSendableChatId("status@broadcast"), false);
  assert.equal(isSendableChatId("12345@broadcast"), false);
  assert.equal(normalizeChatTarget({ id: "12345@broadcast", name: "Broadcast List" }), null);
});

test("sender utilities preserve malformed chat targets as failed send targets", () => {
  assert.deepEqual(
    normalizeChatTarget({ id: "not-a-chat-id", name: "Broken Chat" }),
    {
      type: "chat",
      chatId: "not-a-chat-id",
      chatIds: [],
      name: "Broken Chat",
      phone: "",
      chatType: "chat",
      invalid: true,
      invalidReason: "Invalid WhatsApp chat ID",
    }
  );

  assert.deepEqual(
    buildWhatsAppRecipientTargets({
      chatTargets: [{ id: "not-a-chat-id", name: "Broken Chat" }],
    }),
    [
      {
        type: "chat",
        chatId: "not-a-chat-id",
        chatIds: [],
        name: "Broken Chat",
        phone: "",
        chatType: "chat",
        invalid: true,
        invalidReason: "Invalid WhatsApp chat ID",
        label: "Broken Chat",
      },
    ]
  );
});

test("sender utilities find browser fallback phones without treating LIDs as phone numbers", () => {
  assert.equal(
    firstWhatsAppPhoneCandidate([
      "250938514243828@lid",
      ["201036551991@s.whatsapp.net", "201036551991@c.us"],
    ]),
    "201036551991"
  );

  assert.equal(firstWhatsAppPhoneCandidate(["250938514243828@lid"]), "");
  assert.equal(firstWhatsAppPhoneCandidate(["+20 103 655 1991"]), "201036551991");
});

test("sender utilities serialize WhatsApp wid objects from browser results", () => {
  assert.equal(serializedId({ _serialized: "60123048288@c.us" }), "60123048288@c.us");
  assert.equal(serializedId({ user: "60123048288", server: "c.us" }), "60123048288@c.us");
  assert.equal(serializedId({ id: { user: "60123048288", server: "lid" } }), "60123048288@lid");
  assert.equal(serializedId({ id: "60123048288@s.whatsapp.net" }), "60123048288@s.whatsapp.net");
});

test("sender utilities prefer WhatsApp-resolved direct chat IDs with phone fallback", () => {
  assert.deepEqual(
    buildWhatsAppDirectChatIdCandidates({
      phone: "+60 123 048 288",
      resolvedChatId: { _serialized: "333333333333@lid" },
      originalChatId: "60123048288@c.us",
    }),
    ["60123048288@c.us", "60123048288@s.whatsapp.net", "333333333333@lid"]
  );

  assert.deepEqual(
    buildWhatsAppDirectChatIdCandidates({
      phone: "201001112222",
      resolvedChatId: "201001112222@s.whatsapp.net",
    }),
    ["201001112222@c.us", "201001112222@s.whatsapp.net"]
  );

  assert.deepEqual(
    preferWhatsAppDirectChatIds(["111111111111@lid", "201001112222@s.whatsapp.net", "201001112222@c.us"]),
    ["201001112222@c.us", "201001112222@s.whatsapp.net", "111111111111@lid"]
  );
});

test("sender utilities prefer phone aliases when preparing actual sends", () => {
  assert.deepEqual(
    preferWhatsAppDirectSendChatIds(["201001112222@s.whatsapp.net", "111111111111@lid", "201001112222@c.us"]),
    ["201001112222@c.us", "201001112222@s.whatsapp.net", "111111111111@lid"]
  );
});

test("sender utilities prefer phone aliases when preparing media sends", () => {
  assert.deepEqual(
    preferWhatsAppDirectMediaSendChatIds(["111111111111@lid", "201001112222@s.whatsapp.net", "201001112222@c.us"]),
    ["201001112222@c.us", "201001112222@s.whatsapp.net", "111111111111@lid"]
  );
});
