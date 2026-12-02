const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  buildMediaMessagePayload,
  buildTemplateMessagePayload,
  buildTextMessagePayload,
  createResilientGraphLookup,
  createWhatsAppCrmService,
  graphErrorDetails,
  isOptOutText,
  normalizeWebhookPublicUrl,
} = require("../scrapers/whatsapp/whatsappCrmService");
const {
  isWhatsAppWebhookPath,
} = require("../scrapers/whatsapp/whatsappHttpServer");

const ENV_KEYS = [
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_PERMANENT_ACCESS_TOKEN",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_BUSINESS_ACCOUNT_ID",
  "WHATSAPP_WABA_ID",
  "WHATSAPP_META_APP_ID",
  "META_APP_ID",
  "WHATSAPP_API_VERSION",
];
const TEST_FEATURE_FLAGS = { templates: true, automation: true };

function withoutWhatsappEnv(fn) {
  return async (t) => {
    const previous = {};
    for (const key of ENV_KEYS) {
      previous[key] = process.env[key];
      delete process.env[key];
    }
    t.after(() => {
      for (const key of ENV_KEYS) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
    await fn(t);
  };
}

function tempUserData() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "wa-crm-"));
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function makeService(options = {}) {
  return createWhatsAppCrmService({
    userDataPath: tempUserData(),
    log: { info() {}, warn() {}, error() {} },
    graphRequest: options.graphRequest || (async () => ({ messages: [{ id: "wamid.stubbed" }] })),
    featureFlags: { ...TEST_FEATURE_FLAGS, ...(options.featureFlags || {}) },
  });
}

test("Graph DNS lookup falls back to resolve4 when system lookup is unavailable", async () => {
  const calls = [];
  const lookup = createResilientGraphLookup({
    lookup(hostname, options, callback) {
      calls.push(["lookup", hostname, options.family]);
      const err = new Error("getaddrinfo ENOTFOUND graph.facebook.com");
      err.code = "ENOTFOUND";
      callback(err);
    },
    resolve4(hostname, callback) {
      calls.push(["resolve4", hostname]);
      callback(null, ["102.132.97.18"]);
    },
  });

  const result = await new Promise((resolve, reject) => {
    lookup("graph.facebook.com", { family: 4 }, (err, address, family) => {
      if (err) reject(err);
      else resolve({ address, family });
    });
  });

  assert.deepEqual(calls, [
    ["lookup", "graph.facebook.com", 4],
    ["resolve4", "graph.facebook.com"],
  ]);
  assert.deepEqual(result, { address: "102.132.97.18", family: 4 });
});

test("Graph API errors include nested Meta invalid parameter details", () => {
  const details = graphErrorDetails({
    statusText: "Bad Request",
    data: {
      error: {
        message: "Invalid parameter",
        error_data: { details: "file_type must be image/jpeg or image/png" },
        error_user_msg: "Check the selected image and try again.",
      },
    },
  });

  assert.match(details, /Invalid parameter/);
  assert.match(details, /file_type must be image\/jpeg or image\/png/);
  assert.match(details, /Check the selected image/);
});

test("public webhook URLs default to the WhatsApp webhook path", withoutWhatsappEnv(async () => {
  assert.equal(
    normalizeWebhookPublicUrl("https://example.ngrok-free.dev"),
    "https://example.ngrok-free.dev/webhooks/whatsapp"
  );
  assert.equal(
    normalizeWebhookPublicUrl("https://example.ngrok-free.dev/"),
    "https://example.ngrok-free.dev/webhooks/whatsapp"
  );
  assert.equal(
    normalizeWebhookPublicUrl("https://example.ngrok-free.dev/custom/webhook"),
    "https://example.ngrok-free.dev/custom/webhook"
  );

  const service = makeService();
  const settings = service.saveSettings({
    webhook: { publicUrl: "https://example.ngrok-free.dev/" },
  });
  assert.equal(settings.webhook.publicUrl, "https://example.ngrok-free.dev/webhooks/whatsapp");
}));

test("settings accept Meta App ID aliases and expose configured state", withoutWhatsappEnv(async () => {
  const service = makeService();

  const settings = service.saveSettings({
    mode: "cloud_api",
    meta_app_id: " 987654321 ",
    cloud: {
      phoneNumberId: "phone-123",
    },
  });

  assert.equal(settings.cloud.metaAppId, "987654321");
  assert.equal(settings.cloud.metaAppIdConfigured, true);
  assert.equal(settings.cloud.metaAppIdSource, "stored");
}));

test("legacy Meta App ID settings are migrated into cloud settings", withoutWhatsappEnv(async () => {
  const userDataPath = tempUserData();
  const dataDir = path.join(userDataPath, "whatsapp_crm");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(
    path.join(dataDir, "crm.json"),
    JSON.stringify({
      settings: {
        metaAppId: "legacy-app-123",
        cloud: {
          phoneNumberId: "phone-123",
        },
      },
    }),
    "utf8"
  );
  const service = createWhatsAppCrmService({
    userDataPath,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async () => ({}),
    featureFlags: TEST_FEATURE_FLAGS,
  });

  const settings = service.sanitizedSettings();

  assert.equal(settings.cloud.metaAppId, "legacy-app-123");
  assert.equal(settings.cloud.metaAppIdConfigured, true);
  assert.equal(settings.cloud.metaAppIdSource, "stored");
}));

test("business account name saves separately from Meta returned name", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async () => ({
      id: "phone-123",
      display_phone_number: "+20 100 111 2222",
      verified_name: "Meta Verified Store",
    }),
  });

  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const tested = await service.testConnection();
  assert.equal(tested.settings.businessProfile.metaAccountName, "Meta Verified Store");
  assert.equal(tested.settings.businessProfile.accountName, "");

  const settings = service.saveSettings({
    businessProfile: {
      accountName: "  VeilMiner CRM  ",
    },
  });

  assert.equal(settings.businessProfile.accountName, "VeilMiner CRM");
  assert.equal(settings.businessProfile.metaAccountName, "Meta Verified Store");
  assert.ok(settings.businessProfile.accountNameUpdatedAt);
}));

test("legacy stored public webhook URLs are normalized when settings are read", withoutWhatsappEnv(async () => {
  const userDataPath = tempUserData();
  const dataDir = path.join(userDataPath, "whatsapp_crm");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(
    path.join(dataDir, "crm.json"),
    JSON.stringify({
      settings: {
        webhook: {
          publicUrl: "https://example.ngrok-free.dev/",
        },
      },
    }),
    "utf8"
  );

  const service = createWhatsAppCrmService({
    userDataPath,
    log: { info() {}, warn() {}, error() {} },
  });

  assert.equal(
    service.sanitizedSettings().webhook.publicUrl,
    "https://example.ngrok-free.dev/webhooks/whatsapp"
  );
}));

test("local HTTP server accepts the configured webhook path and root callback alias", () => {
  assert.equal(isWhatsAppWebhookPath("/webhooks/whatsapp"), true);
  assert.equal(isWhatsAppWebhookPath("/"), true);
  assert.equal(isWhatsAppWebhookPath("/api/whatsapp/settings"), false);
});

async function recordRecentInbound(service, { phone = "201001112222", name = "Sara Client", body = "Hi" } = {}) {
  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: phone, profile: { name } }],
              messages: [
                {
                  from: phone,
                  id: `wamid.inbound.${Date.now()}.${Math.random()}`,
                  timestamp: String(Math.floor(Date.now() / 1000)),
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
  return service.saveContact({ name, phone, optInStatus: "opted_in" }).contact;
}

test("templates are active and automations are paused by default", withoutWhatsappEnv(async () => {
  const userDataPath = tempUserData();
  const graphCalls = [];
  const activeService = createWhatsAppCrmService({
    userDataPath,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async (request) => {
      graphCalls.push(request);
      return { messages: [{ id: "wamid.active" }] };
    },
    featureFlags: TEST_FEATURE_FLAGS,
  });
  activeService.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  activeService.saveAutomationRules([
    {
      id: "keyword-price",
      type: "keyword",
      name: "Price keyword",
      enabled: true,
      keywords: ["price"],
      message: "Thanks for asking about pricing.",
      minMinutesBetweenReplies: 0,
    },
  ]);

  const pausedService = createWhatsAppCrmService({
    userDataPath,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async (request) => {
      graphCalls.push(request);
      return { messages: [{ id: "wamid.paused" }] };
    },
  });

  const template = pausedService.saveTemplate({ name: "lead_follow_up", body: "Hi {{1}}" });
  assert.equal(template.name, "lead_follow_up");
  const sentTemplate = await pausedService.sendTemplate({ to: "201001112222", templateName: "hello_world", language: "en_US" });
  assert.equal(sentTemplate.success, true);
  assert.equal(graphCalls.length, 1);
  assert.equal(graphCalls[0].data.type, "template");
  assert.throws(() => pausedService.saveAutomationRules([]), /coming soon/i);

  const rules = pausedService.listAutomationRules();
  assert.equal(rules.length, 1);
  assert.equal(rules[0].enabled, false);
  assert.equal(rules[0].paused, true);

  await pausedService.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.paused.inbound",
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: "price please" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(graphCalls.length, 1);
}));

test("Cloud API message payloads are built without frontend secrets", () => {
  assert.deepEqual(buildTextMessagePayload({ to: "+20 100 111 2222", body: "Hello" }), {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: "201001112222",
    type: "text",
    text: {
      preview_url: false,
      body: "Hello",
    },
  });
  assert.equal(
    buildTextMessagePayload({ to: "201001112222", body: "Line one\n\nLine two" }).text.body,
    "Line one\n\nLine two"
  );
  assert.deepEqual(buildTextMessagePayload({ recipient: "MY.1403709325121885", body: "Reply" }), {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    recipient: "MY.1403709325121885",
    type: "text",
    text: {
      preview_url: false,
      body: "Reply",
    },
  });

  assert.deepEqual(
    buildTemplateMessagePayload({
      to: "201001112222",
      templateName: "appointment_reminder",
      language: "en_US",
      variables: ["Sara", "10 AM"],
    }),
    {
      messaging_product: "whatsapp",
      to: "201001112222",
      type: "template",
      template: {
        name: "appointment_reminder",
        language: { code: "en_US" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Sara" },
              { type: "text", text: "10 AM" },
            ],
          },
        ],
      },
    }
  );

  assert.deepEqual(
    buildTemplateMessagePayload({
      to: "201001112222",
      templateName: "promo_image",
      language: "en_US",
      variables: ["Sara"],
      headerMedia: { id: "uploaded-image-1" },
    }).template.components,
    [
      {
        type: "header",
        parameters: [
          { type: "image", image: { id: "uploaded-image-1" } },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: "Sara" },
        ],
      },
    ]
  );

  assert.deepEqual(
    buildMediaMessagePayload({
      to: "+20 100 111 2222",
      mediaType: "image",
      mediaId: "1234567890",
      caption: "New menu",
    }),
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "201001112222",
      type: "image",
      image: {
        id: "1234567890",
        caption: "New menu",
      },
    }
  );
  assert.equal(
    buildMediaMessagePayload({
      to: "201001112222",
      mediaType: "image",
      mediaId: "1234567890",
      caption: "First line\nSecond line",
    }).image.caption,
    "First line\nSecond line"
  );
});

test("webhook inbound messages create contact, conversation, and one idempotent message", withoutWhatsappEnv(async () => {
  const service = makeService();
  const payload = {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.inbound.1",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "I need pricing" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  const first = await service.handleWebhookPayload(payload);
  const second = await service.handleWebhookPayload(payload);
  const store = service.readStore();

  assert.equal(first.processedMessages, 1);
  assert.equal(second.duplicates, 1);
  assert.equal(store.contacts.length, 1);
  assert.equal(store.contacts[0].name, "Sara Client");
  assert.equal(store.conversations.length, 1);
  assert.equal(store.conversations[0].unreadCount, 1);
  assert.equal(store.messages.length, 1);
  assert.equal(store.messages[0].whatsappMessageId, "wamid.inbound.1");
}));

test("BSUID-only webhook messages can be replied to with recipient field", withoutWhatsappEnv(async () => {
  let sentPayload = null;
  const webhookTimestamp = String(Math.floor(Date.now() / 1000));
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayload = data;
        return { messages: [{ id: "wamid.bsuid.reply" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  await service.handleWebhookPayload({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ user_id: "MY.1403709325121885", profile: { name: "Ryan OOI" } }],
              messages: [
                {
                  from_user_id: "MY.1403709325121885",
                  id: "wamid.bsuid.inbound",
                  timestamp: webhookTimestamp,
                  type: "text",
                  text: { body: "Can you reply?" },
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const store = service.readStore();
  assert.equal(store.contacts[0].phone, "");
  assert.equal(store.contacts[0].userId, "MY.1403709325121885");
  assert.equal(store.conversations[0].userId, "MY.1403709325121885");

  const result = await service.sendMessage({
    contactId: store.contacts[0].id,
    conversationId: store.conversations[0].id,
    body: "Yes, I can reply.",
  });

  assert.equal(result.success, true);
  assert.equal(sentPayload.to, undefined);
  assert.equal(sentPayload.recipient, "MY.1403709325121885");
  assert.equal(sentPayload.text.body, "Yes, I can reply.");
}));

test("stored BSUID-only conversations are backfilled from raw webhook data before reply", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const dataDir = path.join(tempDir, "whatsapp_crm");
  fs.mkdirSync(dataDir, { recursive: true });
  const timestamp = new Date().toISOString();
  fs.writeFileSync(
    path.join(dataDir, "crm.json"),
    JSON.stringify({
      settings: {
        mode: "cloud_api",
        connectionStatus: "connected",
        cloud: { phoneNumberId: "123456", accessTokenConfigured: true, webhookVerifyTokenConfigured: true },
      },
      contacts: [{ id: "wa_contact_masked", name: "Masked Customer", phone: "", whatsappId: "", updatedAt: timestamp }],
      conversations: [{
        id: "wa_conv_masked",
        contactId: "wa_contact_masked",
        phone: "",
        whatsappId: "",
        title: "Masked Customer",
        status: "open",
        unreadCount: 0,
        lastInboundAt: timestamp,
        lastMessageAt: timestamp,
        updatedAt: timestamp,
      }],
      messages: [{
        id: "wa_msg_masked",
        whatsappMessageId: "wamid.masked.inbound",
        conversationId: "wa_conv_masked",
        contactId: "wa_contact_masked",
        direction: "inbound",
        type: "text",
        body: "Hello",
        status: "received",
        timestamp,
        raw: { from_user_id: "MY.1403709325121885", id: "wamid.masked.inbound", type: "text" },
      }],
    }),
    "utf8"
  );

  let sentPayload = null;
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayload = data;
        return { messages: [{ id: "wamid.masked.reply" }] };
      }
      return {};
    },
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: { phoneNumberId: "123456", accessToken: "secret-token", webhookVerifyToken: "verify-token" },
  });

  const store = service.readStore();
  assert.equal(store.contacts[0].userId, "MY.1403709325121885");
  assert.equal(store.conversations[0].userId, "MY.1403709325121885");

  await service.sendMessage({
    conversationId: "wa_conv_masked",
    contactId: "wa_contact_masked",
    body: "Reply from stored conversation",
  });

  assert.equal(sentPayload.recipient, "MY.1403709325121885");
  assert.equal(sentPayload.to, undefined);
}));

test("webhook inbound messages without IDs do not collapse into one duplicate", withoutWhatsappEnv(async () => {
  const service = makeService();
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "First missing-id message" },
                },
                {
                  from: "201001112222",
                  timestamp: "1760000060",
                  type: "text",
                  text: { body: "Second missing-id message" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  const result = await service.handleWebhookPayload(payload);
  const store = service.readStore();

  assert.equal(result.processedMessages, 2);
  assert.equal(result.duplicates, 0);
  assert.equal(store.messages.length, 2);
  assert.deepEqual(store.messages.map((message) => message.body), [
    "First missing-id message",
    "Second missing-id message",
  ]);
}));

test("concurrent webhook inbound messages do not overwrite each other", withoutWhatsappEnv(async () => {
  const service = makeService();
  const payloadFor = (id, body) => ({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id,
                  timestamp: "1760000000",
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

  const [first, second] = await Promise.all([
    service.handleWebhookPayload(payloadFor("wamid.concurrent.1", "First live message")),
    service.handleWebhookPayload(payloadFor("wamid.concurrent.2", "Second live message")),
  ]);
  const store = service.readStore();

  assert.equal(first.processedMessages, 1);
  assert.equal(second.processedMessages, 1);
  assert.equal(store.messages.length, 2);
  assert.deepEqual(
    store.messages.map((message) => message.body).sort(),
    ["First live message", "Second live message"]
  );
  assert.equal(store.conversations.length, 1);
  assert.equal(store.conversations[0].unreadCount, 2);
}));

test("stored duplicate webhook messages do not increment unread count again", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async () => ({ messages: [{ id: "wamid.stubbed" }] }),
    featureFlags: TEST_FEATURE_FLAGS,
  });
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.pruned.duplicate",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "Do not count twice" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  await service.handleWebhookPayload(payload);
  const firstStore = service.readStore();
  firstStore.processedEvents = [];
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(firstStore, null, 2),
    "utf8"
  );

  const repeated = await service.handleWebhookPayload(payload);
  const store = service.readStore();

  assert.equal(repeated.processedMessages, 0);
  assert.equal(repeated.duplicates, 1);
  assert.equal(store.messages.length, 1);
  assert.equal(store.conversations[0].unreadCount, 1);
}));

test("stored missing-id webhook replays do not create delayed duplicates", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async () => ({ messages: [{ id: "wamid.stubbed" }] }),
    featureFlags: TEST_FEATURE_FLAGS,
  });
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "Retry without a provider id" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  await service.handleWebhookPayload(payload);
  const firstStore = service.readStore();
  firstStore.processedEvents = [];
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(firstStore, null, 2),
    "utf8"
  );

  const replay = await service.handleWebhookPayload(payload);
  const store = service.readStore();

  assert.equal(replay.processedMessages, 0);
  assert.equal(replay.duplicates, 1);
  assert.equal(store.messages.length, 1);
  assert.equal(store.messages[0].body, "Retry without a provider id");
  assert.equal(store.conversations[0].unreadCount, 1);
}));

test("ensureConversation opens or creates an in-app CRM chat without a wa.me handoff", withoutWhatsappEnv(async () => {
  const service = makeService();

  const result = service.ensureConversation({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
    leadStage: "Interested",
    tags: ["priority"],
  });
  const repeated = service.ensureConversation({ phone: "201001112222" });
  const store = service.readStore();

  assert.equal(result.contact.phone, "201001112222");
  assert.equal(result.conversation.phone, "201001112222");
  assert.equal(result.conversation.contact.name, "Sara Client");
  assert.equal(repeated.conversation.id, result.conversation.id);
  assert.equal(store.contacts.length, 1);
  assert.equal(store.conversations.length, 1);
  assert.equal(service.listConversations({ search: "Sara" })[0].id, result.conversation.id);
}));

test("unknown quick chat data does not downgrade an existing opt-in", withoutWhatsappEnv(async () => {
  const service = makeService();
  const saved = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  });

  const reopened = service.ensureConversation({
    phone: "201001112222",
    optInStatus: "unknown",
  });

  assert.equal(reopened.contact.id, saved.contact.id);
  assert.equal(reopened.contact.optInStatus, "opted_in");
  assert.equal(service.readStore().contacts[0].optInStatus, "opted_in");
}));

test("webhook inbound messages emit one live update for newly stored messages", withoutWhatsappEnv(async (t) => {
  const service = makeService();
  const events = [];
  const unsubscribe = service.on("webhook-event", (event) => events.push(event));
  t.after(unsubscribe);

  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.live.1",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "Is this available?" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  await service.handleWebhookPayload(payload);
  await service.handleWebhookPayload(payload);

  assert.equal(events.length, 1);
  assert.equal(events[0].processedMessages, 1);
  assert.equal(events[0].messages.length, 1);
  assert.equal(events[0].messages[0].message.whatsappMessageId, "wamid.live.1");
  assert.equal(events[0].messages[0].contact.name, "Sara Client");
  assert.ok(events[0].receivedAt);
}));

test("webhook self-check updates callback status without replacing Meta verification", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
    webhook: { publicUrl: "https://example.ngrok-free.dev/webhooks/whatsapp" },
  });

  const result = service.verifyWebhook({
    "hub.mode": "subscribe",
    "hub.verify_token": "verify-token",
    "hub.challenge": "callback-ok",
    "crm.self_test": "1",
  });
  const settings = service.sanitizedSettings();

  assert.equal(result.success, true);
  assert.equal(result.challenge, "callback-ok");
  assert.equal(settings.webhook.lastVerificationAt, null);
  assert.equal(settings.webhook.lastVerifiedPublicUrl, "");
  assert.equal(settings.webhook.lastCallbackTestStatus, "ok");
  assert.equal(settings.webhook.lastCallbackTestUrl, "https://example.ngrok-free.dev/webhooks/whatsapp");
}));

test("webhook health reports callback readiness gaps", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
    webhook: { publicUrl: "https://example.ngrok-free.dev/webhooks/whatsapp" },
  });
  service.setLocalWebhookUrl("http://127.0.0.1:28783/webhooks/whatsapp");

  const health = service.webhookHealth();

  assert.equal(health.publicUrlInfo.https, true);
  assert.equal(health.verifyTokenConfigured, true);
  assert.equal(health.callbackReachable, false);
  assert.equal(health.status, "needs_check");
  assert.ok(health.issues.some((issue) => /public callback check/i.test(issue.text)));
}));

test("local webhook test message drives inbox storage and live notification event", withoutWhatsappEnv(async (t) => {
  const service = makeService();
  const events = [];
  const unsubscribe = service.on("webhook-event", (event) => events.push(event));
  t.after(unsubscribe);

  const result = await service.sendWebhookTestMessage({
    phone: "+20 100 999 8888",
    name: "Webhook Probe",
    body: "Pipeline check",
  });
  const store = service.readStore();

  assert.equal(result.processedMessages, 1);
  assert.equal(result.conversationId, store.conversations[0].id);
  assert.equal(store.contacts[0].name, "Webhook Probe");
  assert.equal(store.conversations[0].unreadCount, 1);
  assert.equal(store.messages[0].direction, "inbound");
  assert.equal(store.messages[0].body, "Pipeline check");
  assert.equal(events.length, 1);
  assert.equal(events[0].messages[0].message.body, "Pipeline check");
}));

test("webhook image messages are stored immediately and lazily downloaded by local media URL", withoutWhatsappEnv(async () => {
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
  const graphCalls = [];
  const service = makeService({
    graphRequest: async ({ url, responseType }) => {
      graphCalls.push({ url, responseType });
      if (url.includes("/media-image-1")) {
        return {
          id: "media-image-1",
          url: "https://lookaside.example/wa-image",
          mime_type: "image/png",
          file_size: imageBytes.length,
          sha256: "hash",
        };
      }
      if (url === "https://lookaside.example/wa-image" && responseType === "arraybuffer") {
        return { data: imageBytes, headers: { "content-type": "image/png" } };
      }
      return { messages: [{ id: "wamid.stubbed" }] };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.image.1",
                  timestamp: "1760000000",
                  type: "image",
                  image: {
                    id: "media-image-1",
                    mime_type: "image/png",
                    caption: "Product photo",
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const store = service.readStore();
  const storedMessage = store.messages[0];
  assert.equal(storedMessage.type, "image");
  assert.equal(storedMessage.media.downloadStatus, "pending");
  assert.equal(storedMessage.media.localPath, undefined);
  assert.equal(graphCalls.length, 0);

  const clientMessage = service.getMessages(store.conversations[0].id)[0];
  assert.match(clientMessage.media.localUrl, /^\/api\/whatsapp\/media\//);
  assert.equal(clientMessage.media.localPath, undefined);

  const mediaFile = await service.getMediaFile(clientMessage.media.localId);
  const downloadedMessage = service.readStore().messages[0];
  assert.deepEqual(mediaFile.data, imageBytes);
  assert.equal(mediaFile.mimeType, "image/png");
  assert.equal(downloadedMessage.media.downloadStatus, "downloaded");
  assert.ok(fs.existsSync(downloadedMessage.media.localPath));
}));

test("status webhooks correlate to outbound WhatsApp message IDs", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async () => ({ messages: [{ id: "wamid.outbound.1" }] }),
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  await service.sendMessage({
    to: "201001112222",
    body: "Hello",
    test: true,
    allowOutsideWindow: true,
    optInStatus: "opted_in",
  });
  let message = service.readStore().messages.find((row) => row.whatsappMessageId === "wamid.outbound.1");
  assert.equal(message.status, "accepted");

  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [
                { id: "wamid.outbound.1", status: "delivered", timestamp: "1760000001" },
                { id: "wamid.outbound.1", status: "read", timestamp: "1760000002" },
              ],
            },
          },
        ],
      },
    ],
  });

  message = service.readStore().messages.find((row) => row.whatsappMessageId === "wamid.outbound.1");
  assert.equal(message.status, "read");
  assert.equal(message.statusHistory.at(-1).status, "read");
  assert.equal(service.listConversations()[0].lastMessagePreview, "Read");
  assert.equal(service.listConversations()[0].lastMessageStatus, "read");
}));

test("accepted outbound messages explain why they are waiting for sent status", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) return { messages: [{ id: "wamid.waiting.reason" }] };
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
    webhook: { publicUrl: "https://example.ngrok-free.dev/webhooks/whatsapp" },
  });
  service.setLocalWebhookUrl("http://127.0.0.1:28783/webhooks/whatsapp");

  const result = await service.sendMessage({
    to: "201001112222",
    body: "Hello",
    optInStatus: "opted_in",
    allowOutsideWindow: true,
  });
  const [message] = service.getMessages(result.message.conversationId);
  const diagnostics = service.getDeliveryDiagnostics();

  assert.equal(result.message.status, "accepted");
  assert.equal(message.deliveryDiagnostics.state, "awaiting_delivery_status");
  assert.match(message.deliveryDiagnostics.reason, /no webhook events have reached this app/i);
  assert.equal(diagnostics.totals.waitingMessages, 1);
  assert.equal(diagnostics.messages[0].whatsappMessageId, "wamid.waiting.reason");
}));

test("delivery diagnostics record unmatched status webhooks", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) return { messages: [{ id: "wamid.waiting.match" }] };
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
    webhook: { publicUrl: "https://example.ngrok-free.dev/webhooks/whatsapp" },
  });
  service.setLocalWebhookUrl("http://127.0.0.1:28783/webhooks/whatsapp");
  service.verifyWebhook({
    "hub.mode": "subscribe",
    "hub.verify_token": "verify-token",
    "hub.challenge": "ok",
  });
  service.verifyWebhook({
    "hub.mode": "subscribe",
    "hub.verify_token": "verify-token",
    "hub.challenge": "ok",
    "crm.self_test": "1",
  });

  const sent = await service.sendMessage({
    to: "201001112222",
    body: "Hello",
    optInStatus: "opted_in",
    allowOutsideWindow: true,
  });
  const webhookResult = await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [
                { id: "wamid.someone.else", status: "sent" },
              ],
            },
          },
        ],
      },
    ],
  });
  const [message] = service.getMessages(sent.message.conversationId);
  const diagnostics = service.getDeliveryDiagnostics();

  assert.equal(webhookResult.statusEvents, 1);
  assert.equal(webhookResult.statusUpdates, 0);
  assert.equal(webhookResult.unmatchedStatusUpdates, 1);
  assert.equal(diagnostics.webhookDiagnostics.unmatchedStatusEvents[0].id, "wamid.someone.else");
  assert.match(message.deliveryDiagnostics.reason, /recent status IDs did not match/i);
}));

test("sendMessage rejects direct normal messages without a recent inbound message unless explicitly allowed", withoutWhatsappEnv(async () => {
  let calledGraph = false;
  let sentPayload = null;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        calledGraph = true;
        sentPayload = data;
        return { messages: [{ id: "wamid.direct.cold" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });
  const { contact, conversation } = service.saveContact({
    name: "Cold Contact",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  });

  await assert.rejects(
    service.sendMessage({
      contactId: contact.id,
      conversationId: conversation.id,
      to: contact.phone,
      body: "Hello without a recent inbound.",
    }),
    /approved template/
  );
  assert.equal(calledGraph, false);
  assert.equal(service.readStore().messages.length, 0);

  const result = await service.sendMessage({
    contactId: contact.id,
    conversationId: conversation.id,
    to: contact.phone,
    body: "Hello without a recent inbound.",
    allowOutsideWindow: true,
  });
  assert.equal(result.success, true);
  assert.equal(calledGraph, true);
  assert.equal(sentPayload.text.body, "Hello without a recent inbound.");
  assert.equal(service.readStore().messages.length, 1);
}));

test("outbound sends show API accepted in conversation previews without hiding stored payloads", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) return { messages: [{ id: "wamid.preview.accepted" }] };
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  const result = await service.sendMessage({
    to: "201001112222",
    body: "This exact outbound copy should stay in storage.",
    allowOutsideWindow: true,
  });
  const conversationId = result.message.conversationId;
  const [conversation] = service.listConversations();
  const [message] = service.getMessages(conversationId);

  assert.equal(conversation.lastMessagePreview, "API accepted");
  assert.equal(conversation.lastMessageDirection, "outbound");
  assert.equal(conversation.lastMessageStatus, "accepted");
  assert.equal(message.body, "This exact outbound copy should stay in storage.");
}));

test("received webhook messages keep inbound preview text after API accepted outbound sends", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) return { messages: [{ id: "wamid.preview.before.inbound" }] };
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  await service.sendMessage({
    to: "201001112222",
    body: "Outbound body is not the list preview.",
    allowOutsideWindow: true,
  });
  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  id: "wamid.preview.inbound",
                  from: "201001112222",
                  timestamp: String(Math.floor(Date.now() / 1000) + 10),
                  type: "text",
                  text: { body: "Received reply should be visible." },
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const [conversation] = service.listConversations();
  assert.equal(conversation.lastMessagePreview, "Received reply should be visible.");
  assert.equal(conversation.lastMessageDirection, "inbound");
  assert.equal(conversation.lastMessageStatus, "received");
}));

test("sendMessage and sendTemplate reject invalid recipients before Graph calls", withoutWhatsappEnv(async () => {
  let graphCalls = 0;
  const service = makeService({
    graphRequest: async () => {
      graphCalls += 1;
      return { messages: [{ id: "wamid.should.not.send" }] };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });
  const { contact } = service.saveContact({
    name: "No Phone Yet",
  });

  await assert.rejects(
    service.sendMessage({
      to: "not a phone",
      body: "This should not send.",
    }),
    /valid WhatsApp phone number/
  );
  await assert.rejects(
    service.sendMessage({
      contactId: contact.id,
      body: "This contact has no phone.",
    }),
    /valid WhatsApp phone number/
  );
  await assert.rejects(
    service.sendTemplate({
      contactId: contact.id,
      templateName: "hello_world",
      language: "en_US",
    }),
    /valid WhatsApp phone number/
  );

  assert.equal(graphCalls, 0);
  assert.equal(service.readStore().messages.length, 0);
}));

test("sendMessage can upload and send a local image", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "reply.png");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  let sentPayload = null;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/media")) {
        assert.ok(data);
        return { id: "uploaded-image-1" };
      }
      if (url.endsWith("/messages")) {
        sentPayload = data;
        return { messages: [{ id: "wamid.outbound.image.1" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  const result = await service.sendMessage({
    to: "201001112222",
    body: "Here is the photo",
    mediaPath: imagePath,
    test: true,
    allowOutsideWindow: true,
    optInStatus: "opted_in",
  });

  assert.equal(sentPayload.type, "image");
  assert.equal(sentPayload.image.id, "uploaded-image-1");
  assert.equal(sentPayload.image.caption, "Here is the photo");
  assert.equal(result.message.type, "image");
  assert.match(result.message.media.localUrl, /^\/api\/whatsapp\/media\//);
  assert.equal(result.message.media.localPath, undefined);
  assert.ok(fs.existsSync(service.readStore().messages[0].media.localPath));
}));

test("sendMessage can upload and send a local video", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const videoPath = path.join(tempDir, "reply.mp4");
  fs.writeFileSync(videoPath, Buffer.from([0x00, 0x00, 0x00, 0x18]));
  let sentPayload = null;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/media")) {
        assert.ok(data);
        return { id: "uploaded-video-1" };
      }
      if (url.endsWith("/messages")) {
        sentPayload = data;
        return { messages: [{ id: "wamid.outbound.video.1" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  const result = await service.sendMessage({
    to: "201001112222",
    body: "Here is the clip",
    mediaPath: videoPath,
    mediaType: "video",
    test: true,
    allowOutsideWindow: true,
    optInStatus: "opted_in",
  });

  assert.equal(sentPayload.type, "video");
  assert.equal(sentPayload.video.id, "uploaded-video-1");
  assert.equal(sentPayload.video.caption, "Here is the clip");
  assert.equal(result.message.type, "video");
  assert.match(result.message.media.localUrl, /^\/api\/whatsapp\/media\//);
  assert.equal(result.message.media.localPath, undefined);
  assert.ok(fs.existsSync(service.readStore().messages[0].media.localPath));
}));

test("business profile picture upload updates profile and local preview", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "profile.jpg");
  fs.writeFileSync(imagePath, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const calls = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      calls.push({ url, data });
      if (url.includes("/987654321/uploads")) return { id: "upload:session?sig=abc" };
      if (url.includes("upload:session")) return { h: "profile-picture-handle" };
      if (url.endsWith("/whatsapp_business_profile")) return { success: true };
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      metaAppId: "987654321",
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  const result = await service.updateBusinessProfilePicture({ filePath: imagePath });

  assert.match(result.settings.businessProfile.profilePictureLocalUrl, /^\/api\/whatsapp\/media\//);
  const updateCall = calls.find((call) => call.url.endsWith("/whatsapp_business_profile"));
  assert.equal(updateCall.data.profile_picture_handle, "profile-picture-handle");

  const mediaFile = await service.getMediaFile("wa_media_business_profile_picture");
  assert.equal(mediaFile.mimeType, "image/jpeg");
}));

test("opt-out words update contact history without blocking manual sends", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });

  assert.equal(isOptOutText("STOP"), true);
  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Sara Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.stop.1",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "STOP" },
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const contact = service.readStore().contacts[0];
  assert.equal(contact.optInStatus, "opted_out");
  const sent = await service.sendMessage({
    to: "201001112222",
    body: "This should send",
    test: true,
    allowOutsideWindow: true,
  });
  assert.equal(sent.success, true);
}));

test("contact export omits opt-in status fields", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveContact({
    name: "Export Contact",
    phone: "+20 100 111 2222",
    tags: ["vip", "lead"],
    source: "manual",
    optInStatus: "opted_in",
    leadStage: "Interested",
  });

  const csv = service.exportContacts({ format: "csv" }).data;
  assert.doesNotMatch(csv, /opt_in_status/);
  assert.doesNotMatch(csv, /opted_in/);
  assert.match(csv, /Interested/);

  const xlsx = service.exportContacts({ format: "xlsx" }).data;
  assert.ok(Buffer.isBuffer(xlsx));
  assert.ok(xlsx.length > 1000);
}));

test("selected contact export reports the selected count", withoutWhatsappEnv(async () => {
  const service = makeService();
  const first = service.saveContact({
    name: "Selected Export",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  service.saveContact({
    name: "Unselected Export",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  });

  const csv = service.exportContacts({ ids: [first.id], format: "csv" });
  assert.equal(csv.count, 1);
  assert.match(csv.data, /Selected Export/);
  assert.doesNotMatch(csv.data, /Unselected Export/);

  const outputPath = path.join(tempUserData(), "selected-contacts.csv");
  const saved = service.saveExportToFile(outputPath, { ids: [first.id], format: "csv" });
  assert.equal(saved.count, 1);
  assert.equal(saved.format, "csv");
  assert.match(fs.readFileSync(outputPath, "utf8"), /Selected Export/);
}));

test("removing contacts clears linked conversations, messages, and notes", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });
  const { contact, conversation } = service.saveContact({
    name: "Delete Contact",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  });

  await service.sendMessage({
    contactId: contact.id,
    conversationId: conversation.id,
    to: contact.phone,
    body: "Delete test",
    allowOutsideWindow: true,
  });
  service.addNote(conversation.id, { text: "Remove this note" });

  const result = service.removeContacts([contact.id]);
  const store = service.readStore();

  assert.equal(result.removed, 1);
  assert.equal(result.removedConversations, 1);
  assert.equal(result.removedMessages, 1);
  assert.equal(result.removedNotes, 1);
  assert.equal(store.contacts.length, 0);
  assert.equal(store.conversations.length, 0);
  assert.equal(store.messages.length, 0);
  assert.equal(store.notes.length, 0);
}));

test("removing conversations clears chat history without deleting contacts", withoutWhatsappEnv(async () => {
  let messageSequence = 0;
  const service = makeService({
    graphRequest: async () => ({ messages: [{ id: `wamid.remove.conversation.${++messageSequence}` }] }),
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
      webhookVerifyToken: "verify-token",
    },
  });
  const first = service.saveContact({
    name: "Delete Chat",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  });
  const second = service.saveContact({
    name: "Keep Chat",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  });

  await service.sendMessage({
    contactId: first.contact.id,
    conversationId: first.conversation.id,
    to: first.contact.phone,
    body: "Remove this chat",
    allowOutsideWindow: true,
  });
  await service.sendMessage({
    contactId: second.contact.id,
    conversationId: second.conversation.id,
    to: second.contact.phone,
    body: "Keep this chat",
    allowOutsideWindow: true,
  });
  service.addNote(first.conversation.id, { text: "Remove this note" });
  service.addNote(second.conversation.id, { text: "Keep this note" });

  const result = service.removeConversations([first.conversation.id]);
  const store = service.readStore();

  assert.equal(result.removed, 1);
  assert.equal(result.removedMessages, 1);
  assert.equal(result.removedNotes, 1);
  assert.equal(store.contacts.length, 2);
  assert.equal(store.conversations.length, 1);
  assert.equal(store.conversations[0].id, second.conversation.id);
  assert.equal(store.messages.length, 1);
  assert.equal(store.messages[0].conversationId, second.conversation.id);
  assert.equal(store.notes.length, 1);
  assert.equal(store.notes[0].conversationId, second.conversation.id);
  assert.equal(store.contacts.find((contact) => contact.id === first.contact.id).lastMessageAt, null);
}));

test("removing conversations clears processed webhook keys for deleted messages", withoutWhatsappEnv(async () => {
  const service = makeService();
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: "201001112222", profile: { name: "Replay Client" } }],
              messages: [
                {
                  from: "201001112222",
                  id: "wamid.replay.deleted",
                  timestamp: "1760000000",
                  type: "text",
                  text: { body: "Please keep this visible" },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  await service.handleWebhookPayload(payload);
  const firstStore = service.readStore();
  const conversationId = firstStore.conversations[0].id;
  const removed = service.removeConversations([conversationId]);
  const replay = await service.handleWebhookPayload(payload);
  const finalStore = service.readStore();

  assert.equal(removed.removedMessages, 1);
  assert.equal(removed.removedProcessedEvents, 1);
  assert.equal(replay.processedMessages, 1);
  assert.equal(replay.duplicates, 0);
  assert.equal(finalStore.conversations.length, 1);
  assert.equal(finalStore.messages.length, 1);
  assert.equal(finalStore.messages[0].body, "Please keep this visible");
}));

test("api usage fetches Meta limit fields and local usage snapshot", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.includes("/phone-123")) {
        return {
          data: {
            id: "phone-123",
            display_phone_number: "+20 100 111 2222",
            verified_name: "Demo Store",
            quality_rating: "GREEN",
            status: "CONNECTED",
            throughput: { level: "STANDARD" },
            name_status: "APPROVED",
            search_visibility: "VISIBLE",
            account_mode: "LIVE",
            whatsapp_business_manager_messaging_limit: "TIER_1K",
          },
          headers: { "x-app-usage": JSON.stringify({ call_count: 7, total_time: 2 }) },
          status: 200,
        };
      }
      if (url.includes("/waba-123") && url.includes("conversation_analytics")) {
        return {
          data: {
            conversation_analytics: {
              data: [{ data_points: [{ conversation: 4, cost: 1.25 }] }],
            },
          },
          headers: {},
          status: 200,
        };
      }
      if (url.includes("/waba-123") && url.includes("analytics")) {
        return {
          data: {
            analytics: {
              data_points: [{ sent: 12, delivered: 10, read: 8, failed: 1 }],
            },
          },
          headers: {},
          status: 200,
        };
      }
      if (url.includes("/waba-123")) {
        return {
          data: {
            id: "waba-123",
            name: "Demo WABA",
            timezone_id: "Africa/Cairo",
            whatsapp_business_manager_messaging_limit: "TIER_10K",
          },
          headers: {},
          status: 200,
        };
      }
      return { data: {}, headers: {}, status: 200 };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      wabaId: "waba-123",
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const usage = await service.getApiUsage({ days: 7 });

  assert.equal(usage.status, "ok");
  assert.equal(usage.limits.messagingLimit, "TIER_10K");
  assert.equal(usage.limits.qualityRating, "GREEN");
  assert.equal(usage.limits.businessPhone, "+20 100 111 2222");
  assert.equal(usage.remoteUsage.messaging.sent, 12);
  assert.equal(usage.remoteUsage.messaging.delivered, 10);
  assert.equal(usage.remoteUsage.messaging.read, 8);
  assert.equal(usage.remoteUsage.messaging.failed, 1);
  assert.equal(usage.remoteUsage.conversations.total, 4);
  assert.equal(usage.graphUsage.app.call_count, 7);
  assert.equal(usage.limits.limitScope, "Business portfolio");
  assert.equal(usage.limits.limitSource, "waba");
  assert.equal(usage.limits.limitValue, 10000);
  assert.equal(usage.limits.estimatedRemaining24HourRecipients, 10000);
  assert.equal(usage.limits.nameStatus, "APPROVED");
  assert.equal(usage.limits.searchVisibility, "VISIBLE");
  assert.equal(usage.limits.accountMode, "LIVE");
  assert.equal(service.cachedApiUsage().checkedAt, usage.checkedAt);
}));

test("api usage refresh handles string booleans from HTTP query params", withoutWhatsappEnv(async () => {
  let requestCount = 0;
  const service = makeService({
    graphRequest: async ({ url }) => {
      requestCount += 1;
      if (url.includes("/phone-123")) {
        return {
          data: {
            id: "phone-123",
            display_phone_number: "+20 100 111 2222",
            verified_name: "Demo Store",
            quality_rating: "GREEN",
            status: "CONNECTED",
            whatsapp_business_manager_messaging_limit: "TIER_250",
          },
          headers: {},
          status: 200,
        };
      }
      return { data: {}, headers: {}, status: 200 };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const refreshed = await service.getApiUsage({ cachedOnly: "false", days: "7" });
  assert.equal(requestCount, 1);
  assert.equal(refreshed.status, "ok");
  assert.equal(refreshed.limits.messagingLimit, "TIER_250");
  assert.equal(refreshed.limits.limitValue, 250);
  assert.equal(service.readStore().settings.connectionStatus, "connected");
  assert.equal(service.readStore().settings.connectionError, "");

  const cached = await service.getApiUsage({ cachedOnly: "true", days: "1" });
  assert.equal(requestCount, 1);
  assert.equal(cached.checkedAt, refreshed.checkedAt);
}));

test("api usage refresh stays partial when Meta metadata works but analytics fail", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.includes("/phone-123")) {
        return {
          data: {
            id: "phone-123",
            display_phone_number: "+20 100 111 2222",
            verified_name: "Demo Store",
            quality_rating: "GREEN",
            status: "CONNECTED",
          },
          headers: {},
          status: 200,
        };
      }
      if (url.includes("/waba-123") && !url.includes("analytics")) {
        return {
          data: {
            id: "waba-123",
            name: "Demo WABA",
            timezone_id: "Africa/Cairo",
          },
          headers: {},
          status: 200,
        };
      }

      const err = new Error("Missing permissions for analytics");
      err.status = 403;
      throw err;
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      wabaId: "waba-123",
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const usage = await service.getApiUsage({ days: 7 });

  assert.equal(usage.status, "partial");
  assert.match(usage.error, /Connected to Meta/);
  assert.equal(usage.requestErrors.length, 2);
  assert.equal(usage.limits.businessPhone, "+20 100 111 2222");
  assert.equal(usage.account.name, "Demo WABA");
  assert.equal(service.readStore().settings.connectionStatus, "connected");
  assert.equal(service.readStore().settings.connectionError, "");
}));

test("campaigns schedule opted-in recipients with per-contact times", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const first = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const second = service.saveContact({
    name: "Omar Client",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  }).contact;
  const third = service.saveContact({
    name: "Unknown Contact",
    phone: "+20 100 555 6666",
    optInStatus: "unknown",
  }).contact;

  const campaign = service.createCampaign({
    name: "Follow up",
    templateName: "hello_world",
    language: "en_US",
    variables: ["{{name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 60,
    includeUnknownOptIn: "false",
    contactIds: [first.id, second.id, third.id],
  });

  const scheduled = campaign.recipients.filter((recipient) => recipient.status === "scheduled");
  assert.equal(campaign.status, "scheduled");
  assert.equal(campaign.totals.total, 3);
  assert.equal(campaign.totals.scheduled, 3);
  assert.equal(campaign.totals.skipped, 0);
  assert.deepEqual(campaign.variables, []);
  assert.equal(scheduled.length, 3);
  assert.equal(new Date(scheduled[1].scheduledAt).getTime() - new Date(scheduled[0].scheduledAt).getTime(), 60000);
}));

test("removing a campaign deletes it from saved campaign history", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Remove me",
    templateName: "hello_world",
    language: "en_US",
    variables: ["{{name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const result = service.removeCampaign(campaign.id);

  assert.equal(result.removed, 1);
  assert.equal(result.campaign.id, campaign.id);
  assert.equal(service.listCampaigns().length, 0);
  assert.throws(() => service.getCampaign(campaign.id), /Campaign not found/);
}));

test("campaign history returns one row per campaign id", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async () => ({ messages: [{ id: "wamid.stubbed" }] }),
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Duplicate history row",
    mode: "message",
    messageBody: "Hi {{name}}, this should only appear once.",
    allowOutsideWindow: true,
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const store = service.readStore();
  const storedCampaign = store.campaigns.find((item) => item.id === campaign.id);
  store.campaigns.push({
    ...storedCampaign,
    status: "completed_with_errors",
    updatedAt: "2099-01-02T10:00:00.000Z",
    recipients: storedCampaign.recipients.map((recipient) => ({
      ...recipient,
      status: "failed",
      failedAt: "2099-01-02T10:00:00.000Z",
      error: "Failed send",
    })),
    totals: {
      total: 1,
      scheduled: 0,
      sending: 0,
      sent: 0,
      failed: 1,
      skipped: 0,
    },
  });
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(store, null, 2),
    "utf8"
  );

  const matches = service.listCampaigns().filter((item) => item.id === campaign.id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].status, "completed_with_errors");
}));

test("runCampaignNow sends one due recipient and records campaign progress", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: `wamid.campaign.${sentPayloads.length}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "customer_greeting",
    language: "en_US",
    category: "utility",
    status: "approved",
    body: "Hello {{1}}",
    variables: ["customer_name"],
    localDraft: false,
  });
  const first = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const second = service.saveContact({
    name: "Omar Client",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Template blast",
    templateName: "customer_greeting",
    language: "en_US",
    variables: ["{{customer_name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [first.id, second.id],
  });

  const firstRun = await service.runCampaignNow(campaign.id);
  const secondRun = await service.runDueCampaigns({ ignoreSchedule: true });
  const saved = service.getCampaign(campaign.id);

  assert.equal(firstRun.processed, true);
  assert.equal(secondRun.processed, 1);
  assert.equal(saved.status, "completed");
  assert.equal(saved.totals.accepted, 2);
  assert.equal(saved.totals.sent, 0);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[0].template.components[0].parameters[0].text, "Sara Client");
  assert.equal(sentPayloads[1].template.components[0].parameters[0].text, "Omar Client");
}));

test("runCampaignNow returns busy while a campaign send is active", withoutWhatsappEnv(async () => {
  let messageRequests = 0;
  let releaseSend;
  const sendGate = new Promise((resolve) => {
    releaseSend = resolve;
  });
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        messageRequests += 1;
        await sendGate;
        return { messages: [{ id: `wamid.busy.${messageRequests}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);
  const campaign = service.createCampaign({
    name: "Busy guard",
    mode: "message",
    messageBody: "Hi {{name}}, send once.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const firstRun = service.runCampaignNow(campaign.id);
  const secondRun = await service.runCampaignNow(campaign.id);

  assert.equal(secondRun.busy, true);
  assert.equal(messageRequests, 1);

  releaseSend();
  const completed = await firstRun;
  assert.equal(completed.processed, true);
  assert.equal(service.getCampaign(campaign.id).totals.accepted, 1);
  assert.equal(service.getCampaign(campaign.id).totals.sent, 0);
  assert.equal(messageRequests, 1);
}));

test("canceling an active campaign stops queued recipients without restarting", withoutWhatsappEnv(async () => {
  const sendStarted = deferred();
  const releaseSend = deferred();
  let messageRequests = 0;
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        messageRequests += 1;
        sendStarted.resolve();
        await releaseSend.promise;
        return { messages: [{ id: `wamid.cancel.${messageRequests}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const first = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const second = service.saveContact({
    name: "Omar Client",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Stop active",
    mode: "message",
    messageBody: "Hi {{name}}, send once.",
    allowOutsideWindow: true,
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [first.id, second.id],
  });

  const activeRun = service.runCampaignNow(campaign.id);
  await withTimeout(sendStarted.promise, 1000, "Timed out waiting for campaign send to start.");
  const canceled = service.cancelCampaign(campaign.id);

  assert.equal(canceled.status, "canceled");
  assert.equal(canceled.totals.sending, 1);
  assert.equal(canceled.totals.skipped, 1);

  releaseSend.resolve();
  const completedRun = await activeRun;
  const saved = service.getCampaign(campaign.id);
  const due = await service.runDueCampaigns({ ignoreSchedule: true });

  assert.equal(completedRun.campaign.status, "canceled");
  assert.equal(saved.status, "canceled");
  assert.equal(saved.totals.accepted, 1);
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.skipped, 1);
  assert.equal(due.processed, 0);
  assert.equal(messageRequests, 1);
}));

test("removing an active campaign deletes it and stops queued recipients", withoutWhatsappEnv(async () => {
  const sendStarted = deferred();
  const releaseSend = deferred();
  let messageRequests = 0;
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        messageRequests += 1;
        sendStarted.resolve();
        await releaseSend.promise;
        return { messages: [{ id: `wamid.remove.${messageRequests}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const first = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const second = service.saveContact({
    name: "Omar Client",
    phone: "+20 100 333 4444",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Remove active",
    mode: "message",
    messageBody: "Hi {{name}}, send once.",
    allowOutsideWindow: true,
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [first.id, second.id],
  });

  const activeRun = service.runCampaignNow(campaign.id);
  await withTimeout(sendStarted.promise, 1000, "Timed out waiting for campaign send to start.");
  const removed = service.removeCampaign(campaign.id);

  assert.equal(removed.removed, 1);
  assert.equal(removed.stopped, true);
  assert.equal(service.listCampaigns().length, 0);
  assert.throws(() => service.getCampaign(campaign.id), /Campaign not found/);

  releaseSend.resolve();
  const completedRun = await activeRun;
  const due = await service.runDueCampaigns({ ignoreSchedule: true });

  assert.equal(completedRun.removed, true);
  assert.equal(service.listCampaigns().length, 0);
  assert.equal(due.processed, 0);
  assert.equal(messageRequests, 1);
}));

test("normal message campaigns send text with image and video attachments", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "offer.png");
  const videoPath = path.join(tempDir, "demo.mp4");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const videoFd = fs.openSync(videoPath, "w");
  fs.writeSync(videoFd, Buffer.from([0x00, 0x00, 0x00, 0x18]));
  fs.ftruncateSync(videoFd, 16 * 1024 * 1024);
  fs.closeSync(videoFd);

  const sentPayloads = [];
  let uploadCount = 0;
  const service = makeService({
    graphRequest: async ({ url, data, timeout }) => {
      if (url.endsWith("/media")) {
        assert.ok(data);
        assert.ok(timeout >= 120000);
        uploadCount += 1;
        return { id: `uploaded-campaign-${uploadCount}` };
      }
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: `wamid.normal.${sentPayloads.length}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "Normal media blast",
    mode: "message",
    messageBody: "Hi {{name}}, this is the new offer.",
    mediaFiles: [
      { path: imagePath, name: "offer.png", mimeType: "image/png", mediaType: "image" },
      { path: videoPath, name: "demo.mp4", mimeType: "video/mp4", mediaType: "video" },
    ],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  assert.equal(campaign.mode, "message");
  assert.equal(campaign.mediaAttachments.length, 2);
  assert.equal(campaign.mediaAttachments[0].localPath, undefined);
  assert.equal(campaign.mediaAttachments[0].mediaType, "image");
  assert.equal(campaign.mediaAttachments[1].mediaType, "video");
  assert.equal(campaign.mediaAttachments[1].size, 16 * 1024 * 1024);

  await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);
  const storedMessages = service.readStore().messages.filter((message) => message.direction === "outbound");

  assert.equal(saved.status, "completed");
  assert.equal(saved.totals.accepted, 1);
  assert.equal(saved.totals.sent, 0);
  assert.equal(uploadCount, 2);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[0].type, "image");
  assert.equal(sentPayloads[0].image.caption, "Hi Sara Client, this is the new offer.");
  assert.equal(sentPayloads[1].type, "video");
  assert.equal(sentPayloads[1].video.caption, undefined);
  assert.equal(storedMessages.length, 2);
  assert.equal(storedMessages[0].raw.campaignId, campaign.id);
  assert.equal(storedMessages[1].raw.campaignId, campaign.id);
}));

test("normal message campaign retries skip attachments already accepted before a transport failure", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "offer.png");
  const videoPath = path.join(tempDir, "demo.mp4");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  fs.writeFileSync(videoPath, Buffer.from([0x00, 0x00, 0x00, 0x18]));

  const sentPayloads = [];
  let uploadCount = 0;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/media")) {
        uploadCount += 1;
        if (uploadCount === 2) {
          const err = new Error("getaddrinfo ENOTFOUND graph.facebook.com");
          err.code = "ENOTFOUND";
          throw err;
        }
        return { id: `uploaded-partial-${uploadCount}` };
      }
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: `wamid.partial.${sentPayloads.length}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "Partial media blast",
    mode: "message",
    messageBody: "Hi {{name}}, this is the new offer.",
    mediaFiles: [
      { path: imagePath, name: "offer.png", mimeType: "image/png", mediaType: "image" },
      { path: videoPath, name: "demo.mp4", mimeType: "video/mp4", mediaType: "video" },
    ],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  await service.runCampaignNow(campaign.id);
  let saved = service.getCampaign(campaign.id);
  let storedMessages = service.readStore().messages.filter((message) => message.direction === "outbound");

  assert.equal(saved.status, "completed_with_errors");
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.failed, 1);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].type, "image");
  assert.equal(storedMessages.length, 1);
  assert.equal(storedMessages[0].raw.campaignAttachmentId, campaign.mediaAttachments[0].id);
  assert.match(saved.recipients[0].error, /Sent 1 of 2 campaign attachments/);
  assert.match(saved.recipients[0].error, /DNS lookup failed/);

  await service.runCampaignNow(campaign.id);
  saved = service.getCampaign(campaign.id);
  storedMessages = service.readStore().messages.filter((message) => message.direction === "outbound");

  assert.equal(saved.status, "completed");
  assert.equal(saved.totals.accepted, 1);
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.failed, 0);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[1].type, "video");
  assert.equal(sentPayloads[1].video.caption, undefined);
  assert.equal(storedMessages.length, 2);
  assert.equal(storedMessages[1].raw.campaignAttachmentId, campaign.mediaAttachments[1].id);
}));

test("normal message campaigns reject video attachments over 16 MB", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const videoPath = path.join(tempDir, "catalog-demo.mp4");
  const fd = fs.openSync(videoPath, "w");
  fs.writeSync(fd, Buffer.from([0x00, 0x00, 0x00, 0x18]));
  fs.ftruncateSync(fd, 17 * 1024 * 1024);
  fs.closeSync(fd);

  const service = makeService({
    graphRequest: async () => {
      throw new Error("Graph should not be called for over-limit campaign media.");
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  assert.throws(() => service.createCampaign({
    name: "Large media blast",
    mode: "message",
    messageBody: "Hi {{name}}, the large catalog file is attached.",
    mediaFiles: [
      { path: videoPath, name: "catalog-demo.mp4", mimeType: "video/mp4", mediaType: "video" },
    ],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  }), /Campaign media is too large for a WhatsApp video.*under 16 MB/);

  assert.equal(service.listCampaigns().length, 0);
}));

test("normal message campaigns reject unsupported video formats before upload", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const videoPath = path.join(tempDir, "catalog-demo.mov");
  fs.writeFileSync(videoPath, Buffer.from([0x00, 0x00, 0x00, 0x18]));

  const service = makeService({
    graphRequest: async () => {
      throw new Error("Graph should not be called for unsupported campaign media.");
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  assert.throws(() => service.createCampaign({
    name: "Unsupported media blast",
    mode: "message",
    messageBody: "Hi {{name}}, the catalog file is attached.",
    mediaFiles: [
      { path: videoPath, name: "catalog-demo.mov", mimeType: "video/quicktime", mediaType: "video" },
    ],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  }), /Campaign media must be a MP4 or 3GP video/);

  assert.equal(service.listCampaigns().length, 0);
}));

test("normal message campaigns can use imported rows that match active conversations", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: `wamid.normal.imported.${sentPayloads.length}` }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "Imported active normal campaign",
    mode: "message",
    messageBody: "Hi {{name}}, this is a direct follow-up.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    recipientRows: [
      {
        Phone: "+20 100 111 2222",
        Consent: "yes",
      },
    ],
  });

  assert.equal(campaign.mode, "message");
  assert.equal(campaign.totals.total, 1);
  assert.equal(campaign.totals.scheduled, 1);
  assert.equal(campaign.recipients[0].name, "Sara Client");

  await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(saved.status, "completed");
  assert.equal(saved.totals.accepted, 1);
  assert.equal(saved.totals.sent, 0);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].text.body, "Hi Sara Client, this is a direct follow-up.");
  assert.equal(service.readStore().contacts.length, 1);
}));

test("normal message campaigns reject new customers outside the customer service window", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;

  assert.throws(() => service.createCampaign({
    name: "Direct normal campaign",
    mode: "message",
    messageBody: "Hi {{name}}, this should not send as a normal message.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  }), /approved template|24-hour/);

  service.saveTemplate({
    name: "customer_greeting",
    language: "en_US",
    status: "approved",
    body: "Hi {{1}}",
    variables: ["customer_name"],
    localDraft: false,
  });
  const campaign = service.createCampaign({
    name: "Template campaign",
    mode: "template",
    templateName: "customer_greeting",
    language: "en_US",
    variables: ["{{name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  assert.equal(campaign.mode, "template");
  assert.equal(campaign.totals.total, 1);
  assert.equal(campaign.totals.scheduled, 1);
  assert.equal(campaign.recipients[0].error, "");
}));

test("status webhook failure updates linked campaign recipient totals", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: "wamid.accepted.then.failed" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);
  const campaign = service.createCampaign({
    name: "Delayed failure",
    mode: "message",
    messageBody: "Hi {{name}}, this may fail later.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  await service.runCampaignNow(campaign.id);
  assert.equal(service.getCampaign(campaign.id).status, "completed");
  assert.equal(sentPayloads.length, 1);

  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [
                {
                  id: "wamid.accepted.then.failed",
                  status: "failed",
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  errors: [{ title: "Re-engagement message" }],
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const updated = service.getCampaign(campaign.id);
  assert.equal(updated.status, "completed_with_errors");
  assert.equal(updated.totals.sent, 0);
  assert.equal(updated.totals.failed, 1);
  assert.equal(updated.recipients[0].status, "failed");
  assert.equal(updated.recipients[0].error, "Re-engagement message");
}));

test("status webhook delivery confirms accepted campaign recipients", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        return { messages: [{ id: "wamid.accepted.then.delivered" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);
  const campaign = service.createCampaign({
    name: "Delivery confirmation",
    mode: "message",
    messageBody: "Hi {{name}}, this should be confirmed later.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  await service.runCampaignNow(campaign.id);
  const accepted = service.getCampaign(campaign.id);
  assert.equal(accepted.status, "completed");
  assert.equal(accepted.totals.accepted, 1);
  assert.equal(accepted.totals.sent, 0);
  assert.equal(accepted.recipients[0].status, "accepted");

  await service.handleWebhookPayload({
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [
                {
                  id: "wamid.accepted.then.delivered",
                  status: "delivered",
                  timestamp: "1760000010",
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const confirmed = service.getCampaign(campaign.id);
  assert.equal(confirmed.status, "completed");
  assert.equal(confirmed.totals.accepted, 0);
  assert.equal(confirmed.totals.sent, 1);
  assert.equal(confirmed.totals.delivered, 1);
  assert.equal(confirmed.recipients[0].status, "delivered");
  assert.equal(confirmed.recipients[0].deliveredAt, "2025-10-09T08:53:30.000Z");
}));

test("legacy failed campaign messages repair campaign totals when read", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        return { messages: [{ id: "wamid.legacy.failed" }] };
      }
      return {};
    },
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);
  const campaign = service.createCampaign({
    name: "Legacy failed status",
    mode: "message",
    messageBody: "Hi {{name}}, legacy repair.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });
  await service.runCampaignNow(campaign.id);

  const store = service.readStore();
  const message = store.messages.find((item) => item.whatsappMessageId === "wamid.legacy.failed");
  const storedCampaign = store.campaigns.find((item) => item.id === campaign.id);
  message.status = "failed";
  message.error = "Re-engagement message";
  message.statusHistory.push({ status: "failed", at: "2026-09-08T06:46:48.000Z" });
  storedCampaign.status = "completed";
  storedCampaign.recipients[0].status = "sent";
  storedCampaign.totals = {
    total: 1,
    scheduled: 0,
    sending: 0,
    sent: 1,
    failed: 0,
    skipped: 0,
  };
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(store, null, 2),
    "utf8"
  );

  const repaired = service.getCampaign(campaign.id);
  assert.equal(repaired.status, "completed_with_errors");
  assert.equal(repaired.totals.sent, 0);
  assert.equal(repaired.totals.failed, 1);
  assert.equal(repaired.recipients[0].error, "Re-engagement message");
}));

test("campaign recipients fail when WhatsApp send returns no message id", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return {};
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "No id response",
    mode: "message",
    messageBody: "Hi {{name}}, this should require confirmation.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const result = await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(sentPayloads.length, 1);
  assert.equal(saved.status, "completed_with_errors");
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.failed, 1);
  assert.match(saved.recipients[0].error, /message ID/);
  assert.equal(service.readStore().messages.filter((message) => message.direction === "outbound").length, 0);
}));

test("campaign recipients store helpful retryable network errors", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/messages")) {
        const err = new Error("getaddrinfo ENOTFOUND graph.facebook.com");
        err.code = "ENOTFOUND";
        throw err;
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "Network outage",
    mode: "message",
    messageBody: "Hi {{name}}, this should explain network failures.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const result = await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(saved.status, "completed_with_errors");
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.failed, 1);
  assert.match(saved.recipients[0].error, /Cannot reach WhatsApp Cloud API \(graph\.facebook\.com\)/);
  assert.match(saved.recipients[0].error, /DNS lookup failed/);
  assert.doesNotMatch(saved.recipients[0].error, /getaddrinfo ENOTFOUND/);
}));

test("campaign recipients normalize TLS close-notify media upload errors", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const videoPath = path.join(tempDir, "reply.mp4");
  fs.writeFileSync(videoPath, Buffer.from([0x00, 0x00, 0x00, 0x18]));

  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.endsWith("/media")) {
        throw new Error("27148032:error:100003e8:SSL routines:OPENSSL_internal:SSLV3_ALERT_CLOSE_NOTIFY:..\\..\\third_party\\boringssl\\src\\ssl\\tls_record.cc:486:SSL alert number 0");
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);

  const campaign = service.createCampaign({
    name: "Upload interruption",
    mode: "message",
    messageBody: "Hi {{name}}, this upload should report cleanly.",
    mediaFiles: [
      { path: videoPath, name: "reply.mp4", mimeType: "video/mp4", mediaType: "video" },
    ],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const result = await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(saved.status, "completed_with_errors");
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.totals.failed, 1);
  assert.match(saved.recipients[0].error, /Cannot reach WhatsApp Cloud API \(graph\.facebook\.com\)/);
  assert.match(saved.recipients[0].error, /TLS connection was closed during the upload/);
  assert.doesNotMatch(saved.recipients[0].error, /SSLV3_ALERT_CLOSE_NOTIFY|boringssl/);
}));

test("completed campaigns with unconfirmed sends can be retried", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const sentPayloads = [];
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: "wamid.recovered.1" }] };
      }
      return {};
    },
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = await recordRecentInbound(service);
  const campaign = service.createCampaign({
    name: "Recover unconfirmed",
    mode: "message",
    messageBody: "Hi {{name}}, retry this send.",
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const store = service.readStore();
  const storedCampaign = store.campaigns.find((item) => item.id === campaign.id);
  storedCampaign.status = "completed";
  storedCampaign.finishedAt = "2026-09-06T09:43:01.649Z";
  storedCampaign.recipients[0].status = "sent";
  storedCampaign.recipients[0].sentAt = "2026-09-06T09:43:01.649Z";
  storedCampaign.recipients[0].messageId = "";
  storedCampaign.totals = {
    total: 1,
    scheduled: 0,
    sending: 0,
    sent: 1,
    failed: 0,
    skipped: 0,
  };
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(store, null, 2),
    "utf8"
  );

  const result = await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(saved.status, "completed");
  assert.equal(saved.totals.accepted, 1);
  assert.equal(saved.totals.sent, 0);
  assert.equal(saved.recipients[0].messageId, "wamid.recovered.1");
  assert.equal(sentPayloads.length, 1);
}));

test("hello_world campaigns ignore stale variables and send zero template parameters", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: "wamid.hello_world.1" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;

  const campaign = service.createCampaign({
    name: "Hello world",
    templateName: "hello_world",
    language: "en_US",
    variables: ["{{customer_name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });
  await service.runCampaignNow(campaign.id);

  assert.deepEqual(campaign.variables, []);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].template.name, "hello_world");
  assert.equal(sentPayloads[0].template.components, undefined);
}));

test("failed completed campaigns can retry recipients after template variables are fixed", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const sentPayloads = [];
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        return { messages: [{ id: "wamid.retry.1" }] };
      }
      return {};
    },
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const campaign = service.createCampaign({
    name: "Retry hello",
    templateName: "hello_world",
    language: "en_US",
    variables: [],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [contact.id],
  });

  const store = service.readStore();
  const storedCampaign = store.campaigns.find((item) => item.id === campaign.id);
  storedCampaign.status = "completed_with_errors";
  storedCampaign.variables = ["{{customer_name}}"];
  storedCampaign.recipients[0].status = "failed";
  storedCampaign.recipients[0].failedAt = "2026-09-06T09:43:01.649Z";
  storedCampaign.recipients[0].error = "(#132000) Number of parameters does not match the expected number of params";
  storedCampaign.totals = {
    total: 1,
    scheduled: 0,
    sending: 0,
    sent: 0,
    failed: 1,
    skipped: 0,
  };
  fs.writeFileSync(
    path.join(tempDir, "whatsapp_crm", "crm.json"),
    JSON.stringify(store, null, 2),
    "utf8"
  );

  const result = await service.runCampaignNow(campaign.id);
  const retried = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(retried.status, "completed");
  assert.equal(retried.totals.accepted, 1);
  assert.equal(retried.totals.sent, 0);
  assert.equal(retried.totals.failed, 0);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].template.name, "hello_world");
  assert.equal(sentPayloads[0].template.components, undefined);
}));

test("sendTemplate validates the exact approved template language before Graph calls", withoutWhatsappEnv(async () => {
  let graphCalls = 0;
  const service = makeService({
    graphRequest: async () => {
      graphCalls += 1;
      return { messages: [{ id: "wamid.should.not.send" }] };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "customer_greeting",
    language: "en_US",
    status: "approved",
    body: "Hello {{1}}",
    variables: ["customer_name"],
    localDraft: false,
  });

  await assert.rejects(
    service.sendTemplate({
      to: "201001112222",
      templateName: "customer_greeting",
      language: "ms_MY",
      variables: ["Sara Client"],
    }),
    /ms_MY translation/
  );
  assert.equal(graphCalls, 0);
}));

test("sendTemplate includes parameter names for approved named templates", withoutWhatsappEnv(async () => {
  let sentPayload = null;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayload = data;
      }
      return { messages: [{ id: "wamid.named.template" }] };
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "named_order_update",
    language: "en_US",
    category: "utility",
    status: "approved",
    body: "Hi {{customer_name}}, your order {{order_number}} is ready.",
    localDraft: false,
  });

  await service.sendTemplate({
    to: "201001112222",
    templateName: "named_order_update",
    language: "en_US",
    variables: ["Sara Client", "A1001"],
  });

  assert.deepEqual(sentPayload.template.components, [
    {
      type: "body",
      parameters: [
        { type: "text", parameter_name: "customer_name", text: "Sara Client" },
        { type: "text", parameter_name: "order_number", text: "A1001" },
      ],
    },
  ]);
}));

test("sendTemplate uploads a local image for approved image-header templates", withoutWhatsappEnv(async () => {
  const imagePath = path.join(tempUserData(), "header.png");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  let sentPayload = null;
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/media")) {
        return { id: "uploaded-template-header" };
      }
      if (url.endsWith("/messages")) {
        sentPayload = data;
        return { messages: [{ id: "wamid.template.image" }] };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "promo_image",
    language: "en_US",
    category: "marketing",
    status: "approved",
    headerType: "image",
    body: "Hi {{1}}, see the new offer.",
    variables: ["customer_name"],
    localDraft: false,
  });

  const result = await service.sendTemplate({
    to: "201001112222",
    templateName: "promo_image",
    language: "en_US",
    variables: ["Sara Client"],
    templateHeaderImagePath: imagePath,
    templateHeaderImageFilename: "header.png",
    templateHeaderImageMimeType: "image/png",
  });

  assert.deepEqual(sentPayload.template.components, [
    {
      type: "header",
      parameters: [
        { type: "image", image: { id: "uploaded-template-header" } },
      ],
    },
    {
      type: "body",
      parameters: [
        { type: "text", text: "Sara Client" },
      ],
    },
  ]);
  assert.equal(result.message.type, "template");
  assert.equal(result.message.media.mediaType, "image");
  assert.match(result.message.media.localUrl, /^\/api\/whatsapp\/media\//);
}));

test("invalid Meta template names cannot be marked approved", withoutWhatsappEnv(async () => {
  const service = makeService();

  assert.throws(() => service.saveTemplate({
    name: "business app",
    language: "en_US",
    status: "approved",
    body: "Hello",
  }), /valid Meta template name/);
  assert.throws(() => service.saveTemplate({
    name: "123_offer",
    language: "en_US",
    status: "approved",
    body: "Hello",
  }), /valid Meta template name/);

  const draft = service.saveTemplate({
    name: "business app",
    language: "en_US",
    status: "draft",
    body: "Hello",
  });

  assert.equal(draft.status, "draft");
  assert.equal(draft.localDraft, true);
}));

test("stale approved templates with invalid Meta names are not campaign sendable", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const service = createWhatsAppCrmService({
    userDataPath: tempDir,
    log: { info() {}, warn() {}, error() {} },
    graphRequest: async () => ({ messages: [{ id: "wamid.should.not_send" }] }),
    featureFlags: TEST_FEATURE_FLAGS,
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;
  const storePath = path.join(tempDir, "whatsapp_crm", "crm.json");
  const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
  store.messageTemplates = [{
    id: "template_business_app_bad",
    name: "business app",
    language: "en_US",
    category: "marketing",
    status: "approved",
    body: "Hello",
    variables: [],
    localDraft: false,
  }];
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2), "utf8");

  const listed = service.listTemplates().find((template) => template.name === "business app");
  assert.equal(listed.status, "draft");
  assert.equal(listed.localDraft, true);

  assert.throws(() => service.createCampaign({
    name: "Bad template",
    templateName: "business app",
    language: "en_US",
    startAt: "2099-01-01T10:00:00.000Z",
    contactIds: [contact.id],
  }), /valid Meta template name/);
}));

test("Meta template translation failures stop remaining campaign recipients", withoutWhatsappEnv(async () => {
  const sentPayloads = [];
  const service = makeService({
    graphRequest: async ({ url, data }) => {
      if (url.endsWith("/messages")) {
        sentPayloads.push(data);
        const err = new Error("(#132001) Template name does not exist in the translation");
        err.status = 400;
        err.responseData = {
          error: {
            code: 132001,
            message: "Template name does not exist in the translation",
          },
        };
        throw err;
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "customer_greeting",
    language: "en_US",
    status: "approved",
    body: "Hello {{1}}",
    variables: ["customer_name"],
    localDraft: false,
  });
  const first = service.saveContact({ name: "Aukerja Malaysia", phone: "+60 12 111 2222", optInStatus: "opted_in" }).contact;
  const second = service.saveContact({ name: "Modeling Agency Kuala Lumpur Malaysia", phone: "+60 12 333 4444", optInStatus: "opted_in" }).contact;

  const campaign = service.createCampaign({
    name: "Malaysia outreach",
    templateName: "customer_greeting",
    language: "en_US",
    variables: ["{{customer_name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    contactIds: [first.id, second.id],
  });
  const result = await service.runCampaignNow(campaign.id);
  const saved = service.getCampaign(campaign.id);

  assert.equal(result.processed, true);
  assert.equal(sentPayloads.length, 1);
  assert.equal(saved.status, "completed_with_errors");
  assert.match(saved.error, /not approved or does not exist.*en_US/i);
  assert.equal(saved.totals.failed, 1);
  assert.equal(saved.totals.skipped, 1);
  assert.equal(saved.recipients[0].status, "failed");
  assert.equal(saved.recipients[1].status, "skipped");
  assert.match(saved.recipients[1].error, /Campaign stopped/i);
}));

test("campaign creation validates local template variable count", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "two_part_update",
    language: "en_US",
    category: "utility",
    status: "approved",
    body: "Hello {{1}}, your appointment is {{2}}.",
    variables: ["customer_name", "appointment_time"],
    localDraft: false,
  });
  const contact = service.saveContact({
    name: "Sara Client",
    phone: "+20 100 111 2222",
    optInStatus: "opted_in",
  }).contact;

  assert.throws(() => service.createCampaign({
    name: "Bad variables",
    templateName: "two_part_update",
    language: "en_US",
    variables: ["{{customer_name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    contactIds: [contact.id],
  }), /expects 2 body variables, but 1 was provided/);
}));

test("syncTemplatesFromMeta imports approved translations and demotes stale local approvals", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ url }) => {
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (url.includes("/waba-123/message_templates")) {
        return {
          data: [
            {
              id: "meta-template-1",
              name: "customer_greeting",
              language: "en_US",
              category: "UTILITY",
              status: "APPROVED",
              components: [{ type: "BODY", text: "Hello {{1}}" }],
            },
          ],
        };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "stale_local_template",
    language: "en_US",
    status: "approved",
    body: "This one is not in Meta.",
    localDraft: false,
  });

  const result = await service.syncTemplatesFromMeta();
  const synced = result.templates.find((template) => template.name === "customer_greeting");
  const stale = result.templates.find((template) => template.name === "stale_local_template");

  assert.equal(result.synced, 1);
  assert.equal(result.settings.cloud.wabaId, "waba-123");
  assert.equal(synced.status, "approved");
  assert.equal(synced.localDraft, false);
  assert.deepEqual(synced.variables, ["customer_name"]);
  assert.equal(stale.status, "draft");
  assert.equal(stale.localDraft, true);
}));

test("submitTemplateToMeta creates a Meta review request and stores pending status", withoutWhatsappEnv(async () => {
  const requests = [];
  const service = makeService({
    graphRequest: async ({ method, url, data }) => {
      requests.push({ method, url, data });
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (method === "POST" && url.includes("/waba-123/message_templates")) {
        return { id: "meta-template-2", status: "PENDING", category: "UTILITY" };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const result = await service.submitTemplateToMeta({
    name: "follow_up_notice",
    language: "en-US",
    category: "utility",
    body: "Hi {{customer_name}}, your order {{order_number}} is ready.",
  });

  const createRequest = requests.find((request) => request.method === "POST");
  assert.equal(createRequest.data.name, "follow_up_notice");
  assert.equal(createRequest.data.language, "en_US");
  assert.equal(createRequest.data.category, "UTILITY");
  assert.equal(createRequest.data.parameter_format, "NAMED");
  assert.deepEqual(createRequest.data.components, [
    {
      type: "BODY",
      text: "Hi {{customer_name}}, your order {{order_number}} is ready.",
      example: {
        body_text_named_params: [
          { param_name: "customer_name", example: "Ahmed Ali" },
          { param_name: "order_number", example: "A1001" },
        ],
      },
    },
  ]);
  assert.equal(result.template.status, "pending");
  assert.equal(result.template.localDraft, true);
  assert.equal(result.template.metaTemplateId, "meta-template-2");
  assert.equal(result.template.parameterFormat, "named");
  assert.deepEqual(result.template.variables, ["customer_name", "order_number"]);
}));

test("submitTemplateToMeta uploads an image header sample and stores it locally", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "header.png");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const requests = [];
  const service = makeService({
    graphRequest: async ({ method, url, data, headers }) => {
      requests.push({ method, url, data, headers });
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (url.includes("/987654321/uploads")) {
        return { id: "upload:template-header?sig=abc" };
      }
      if (url.includes("upload:template-header")) {
        assert.ok(Buffer.isBuffer(data));
        assert.equal(headers.Authorization, "OAuth secret-token");
        return { h: "template-header-handle" };
      }
      if (method === "POST" && url.includes("/waba-123/message_templates")) {
        return { id: "meta-template-image", status: "PENDING", category: "MARKETING" };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      metaAppId: "987654321",
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const result = await service.submitTemplateToMeta({
    name: "promo_image",
    language: "en_US",
    category: "marketing",
    headerType: "image",
    templateHeaderImagePath: imagePath,
    templateHeaderImageFilename: "header.png",
    templateHeaderImageMimeType: "image/png",
    body: "Hi {{customer_name}}, this offer is ready.",
  });

  const createRequest = requests.find((request) =>
    request.method === "POST" && request.url.includes("/waba-123/message_templates")
  );
  assert.deepEqual(createRequest.data.components, [
    {
      type: "HEADER",
      format: "IMAGE",
      example: { header_handle: ["template-header-handle"] },
    },
    {
      type: "BODY",
      text: "Hi {{customer_name}}, this offer is ready.",
      example: {
        body_text_named_params: [
          { param_name: "customer_name", example: "Ahmed Ali" },
        ],
      },
    },
  ]);
  assert.equal(result.template.status, "pending");
  assert.equal(result.template.header.type, "image");
  assert.equal(result.template.header.media.filename, "header.png");
  assert.match(result.template.header.media.localUrl, /^\/api\/whatsapp\/media\//);
  const stored = service.readStore().messageTemplates.find((template) => template.name === "promo_image");
  assert.ok(fs.existsSync(stored.header.media.localPath));
}));

test("submitTemplateToMeta image headers require Meta App ID before upload", withoutWhatsappEnv(async () => {
  const tempDir = tempUserData();
  const imagePath = path.join(tempDir, "header.png");
  fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  let graphCalls = 0;
  const service = makeService({
    graphRequest: async () => {
      graphCalls += 1;
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  await assert.rejects(
    service.submitTemplateToMeta({
      name: "promo_image",
      language: "en_US",
      category: "marketing",
      headerType: "image",
      templateHeaderImagePath: imagePath,
      templateHeaderImageFilename: "header.png",
      templateHeaderImageMimeType: "image/png",
      body: "Hi {{customer_name}}, this offer is ready.",
    }),
    /Meta App ID is required to upload template header image/
  );
  assert.equal(graphCalls, 0);
}));

test("submitTemplateToMeta keeps numbered placeholders positional", withoutWhatsappEnv(async () => {
  const requests = [];
  const service = makeService({
    graphRequest: async ({ method, url, data }) => {
      requests.push({ method, url, data });
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (method === "POST" && url.includes("/waba-123/message_templates")) {
        return { id: "meta-template-positional", status: "PENDING", category: "MARKETING" };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const result = await service.submitTemplateToMeta({
    name: "numbered_offer",
    language: "en_US",
    category: "marketing",
    body: "Hi {{1}}, save {{2}} today.",
    variables: ["customer_name", "discount"],
  });

  const createRequest = requests.find((request) => request.method === "POST");
  assert.equal(createRequest.data.parameter_format, "POSITIONAL");
  assert.deepEqual(createRequest.data.components, [
    {
      type: "BODY",
      text: "Hi {{1}}, save {{2}} today.",
      example: { body_text: [["Ahmed Ali", "Sample 2"]] },
    },
  ]);
  assert.equal(result.template.parameterFormat, "positional");
  assert.deepEqual(result.template.variables, ["customer_name", "discount"]);
}));

test("submitTemplateToMeta normalizes English label for no-variable marketing templates", withoutWhatsappEnv(async () => {
  const requests = [];
  const service = makeService({
    graphRequest: async ({ method, url, data }) => {
      requests.push({ method, url, data });
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (method === "POST" && url.includes("/waba-123/message_templates")) {
        return { id: "meta-template-business-app", status: "PENDING", category: "MARKETING" };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });

  const result = await service.submitTemplateToMeta({
    name: "business_app",
    language: "English",
    category: "marketing",
    body: "Business Finder App is ready. Get the app here: https://veilminer.online/businessapp",
  });

  const createRequest = requests.find((request) => request.method === "POST");
  assert.equal(createRequest.data.language, "en_US");
  assert.equal(createRequest.data.category, "MARKETING");
  assert.equal(createRequest.data.parameter_format, undefined);
  assert.deepEqual(createRequest.data.components, [
    {
      type: "BODY",
      text: "Business Finder App is ready. Get the app here: https://veilminer.online/businessapp",
    },
  ]);
  assert.equal(result.template.language, "en_US");
  assert.deepEqual(result.template.variables, []);
}));

test("submitTemplateToMeta rejects oversized bodies before Graph calls", withoutWhatsappEnv(async () => {
  const requests = [];
  const service = makeService({
    graphRequest: async (request) => {
      requests.push(request);
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      wabaId: "waba-123",
      accessToken: "secret-token",
    },
  });

  await assert.rejects(() => service.submitTemplateToMeta({
    name: "business_app",
    language: "English",
    category: "marketing",
    body: "A".repeat(1025),
  }), /Template body is 1025 characters/);

  assert.equal(requests.length, 0);
}));

test("template status webhooks update submitted templates to approved", withoutWhatsappEnv(async () => {
  const service = makeService({
    graphRequest: async ({ method, url }) => {
      if (url.includes("/phone-123?")) {
        return { whatsapp_business_account: { id: "waba-123" } };
      }
      if (method === "POST" && url.includes("/waba-123/message_templates")) {
        return { id: "meta-template-3", status: "PENDING", category: "UTILITY" };
      }
      return {};
    },
  });
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "phone-123",
      accessToken: "secret-token",
    },
  });
  await service.submitTemplateToMeta({
    name: "status_update_notice",
    language: "en_US",
    category: "utility",
    body: "Hello {{customer_name}}",
  });

  const result = await service.handleWebhookPayload({
    entry: [{
      id: "waba-123",
      changes: [{
        field: "message_template_status_update",
        value: {
          event: "APPROVED",
          message_template_id: "meta-template-3",
          message_template_name: "status_update_notice",
          message_template_language: "en-US",
        },
      }],
    }],
  });
  const template = service.listTemplates().find((row) => row.name === "status_update_notice");

  assert.equal(result.templateStatusEvents, 1);
  assert.equal(result.templateUpdates, 1);
  assert.equal(template.status, "approved");
  assert.equal(template.localDraft, false);
}));

test("simple approved templates auto-fill variable labels", withoutWhatsappEnv(async () => {
  const service = makeService();

  const template = service.saveTemplate({
    name: "simple_notice",
    language: "en_US",
    category: "utility",
    status: "approved",
    body: "Hi {{1}}, we can call {{2}}.",
  });

  assert.equal(template.localDraft, false);
  assert.deepEqual(template.variables, ["customer_name", "phone"]);
}));

test("campaigns can be created directly from imported recipient rows", withoutWhatsappEnv(async () => {
  const service = makeService();
  service.saveSettings({
    mode: "cloud_api",
    cloud: {
      phoneNumberId: "123456",
      accessToken: "secret-token",
    },
  });
  service.saveTemplate({
    name: "customer_greeting",
    language: "en_US",
    category: "utility",
    status: "approved",
    body: "Hello {{1}}",
    variables: ["customer_name"],
  });

  const campaign = service.createCampaign({
    name: "Imported audience",
    templateName: "customer_greeting",
    language: "en_US",
    variables: ["{{customer_name}}"],
    startAt: "2099-01-01T10:00:00.000Z",
    intervalSeconds: 30,
    recipientRows: [
      {
        "Customer Name": "Sara Client",
        "Mobile Number": "+20 100 111 2222",
        Consent: "yes",
        Stage: "interested",
      },
      {
        Name: "Omar Client",
        Phone: "+20 100 333 4444",
        Consent: "no",
      },
    ],
  });

  assert.equal(campaign.status, "scheduled");
  assert.equal(campaign.totals.total, 2);
  assert.equal(campaign.totals.scheduled, 2);
  assert.equal(campaign.totals.skipped, 0);
  assert.equal(campaign.recipients[0].name, "Sara Client");
  assert.equal(campaign.recipients[1].name, "Omar Client");
  assert.equal(campaign.recipients[1].error, "");
  assert.equal(service.readStore().contacts.length, 2);
  assert.equal(service.readStore().contacts[0].optInStatus, "opted_in");
  assert.equal(service.readStore().contacts[0].leadStage, "Interested");
}));
