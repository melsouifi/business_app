import "/src/assets/tailwind.css";
import { createApp, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";

const searchParams = new URLSearchParams(window.location.search);
const sceneName = searchParams.get("scene") || "home";

const now = new Date("2026-09-06T12:00:00+02:00");
const iso = (minutesOffset = 0) => new Date(now.getTime() + minutesOffset * 60000).toISOString();

const demo = {
  locationResults: [
    {
      country: "Egypt",
      state: "Cairo",
      cities: ["Nasr City", "New Cairo"],
      results: [
        {
          "Place Name": "Nile Dental Clinic",
          Category: "Dental clinic",
          Rating: "4.8",
          "Number Of Reviews": "324",
          Website: "https://niledental.example",
          "Phone Number": "+20 100 123 4567",
          Address: "Makram Ebeid St, Nasr City, Cairo",
          "email 1": "hello@niledental.example",
          Facebook: "https://facebook.com/niledental",
          Instagram: "https://instagram.com/niledental",
          "Map Url": "https://maps.google.com/?cid=10001",
        },
        {
          "Place Name": "Cairo Fitness Studio",
          Category: "Gym",
          Rating: "4.6",
          "Number Of Reviews": "211",
          Website: "https://cairofitness.example",
          "Phone Number": "+20 111 987 6543",
          Address: "90 Street, New Cairo",
          "email 1": "sales@cairofitness.example",
          Facebook: "https://facebook.com/cairofitness",
          "Map Url": "https://maps.google.com/?cid=10002",
        },
        {
          "Place Name": "Lotus Coffee Roasters",
          Category: "Cafe",
          Rating: "4.7",
          "Number Of Reviews": "508",
          Website: "https://lotuscoffee.example",
          "Phone Number": "+20 122 555 0199",
          Address: "Zamalek, Cairo",
          "email 1": "partners@lotuscoffee.example",
          Instagram: "https://instagram.com/lotuscoffee",
          "Map Url": "https://maps.google.com/?cid=10003",
        },
      ],
    },
  ],
  websiteResults: [
    {
      Website: "https://niledental.example",
      "Place Name": "Nile Dental Clinic",
      "email 1": "hello@niledental.example",
      "email 2": "appointments@niledental.example",
      Facebook: "https://facebook.com/niledental",
      Instagram: "https://instagram.com/niledental",
      LinkedIn: "https://linkedin.com/company/niledental",
    },
    {
      Website: "https://cairofitness.example",
      "Place Name": "Cairo Fitness Studio",
      "email 1": "sales@cairofitness.example",
      Facebook: "https://facebook.com/cairofitness",
      YouTube: "https://youtube.com/@cairofitness",
    },
    {
      Website: "https://lotuscoffee.example",
      "Place Name": "Lotus Coffee Roasters",
      "email 1": "partners@lotuscoffee.example",
      Instagram: "https://instagram.com/lotuscoffee",
      Twitter: "https://x.com/lotuscoffee",
    },
  ],
  reviewResults: [
    {
      map_url: "https://maps.google.com/?cid=10001",
      reviews: [
        {
          "User Name": "Mona A.",
          "User Rating": "5",
          "Review Date": "2 weeks ago",
          "Review Content": "Professional team, quick booking, and clear follow-up.",
          "Profile Link": "https://maps.google.com",
        },
        {
          "User Name": "Karim S.",
          "User Rating": "4",
          "Review Date": "1 month ago",
          "Review Content": "Good service and friendly staff.",
          "Profile Link": "https://maps.google.com",
        },
        {
          "User Name": "Sara M.",
          "User Rating": "5",
          "Review Date": "3 months ago",
          "Review Content": "Great experience. The staff explained every step.",
          "Profile Link": "https://maps.google.com",
        },
      ],
    },
  ],
  facebookPages: [
    {
      id: "page-1",
      pageName: "Nile Dental Clinic",
      pageUrl: "https://facebook.com/niledental",
      email: "hello@niledental.example",
      emailAddresses: ["hello@niledental.example"],
      phoneNumber: "+20 100 123 4567",
      contactNumbers: ["+20 100 123 4567"],
      website: "https://niledental.example",
      fullAddress: "Nasr City, Cairo",
      city: "Cairo",
      country: "Egypt",
      category: "Dental clinic",
      followersCount: "18K",
      followersNumber: 18000,
      likesCount: "14K",
      likesNumber: 14000,
      rating: "4.8",
      reviewsCount: "324",
      description: "Family dental care and cosmetic dentistry.",
    },
    {
      id: "page-2",
      pageName: "Cairo Fitness Studio",
      pageUrl: "https://facebook.com/cairofitness",
      email: "sales@cairofitness.example",
      emailAddresses: ["sales@cairofitness.example"],
      phoneNumber: "+20 111 987 6543",
      contactNumbers: ["+20 111 987 6543"],
      website: "https://cairofitness.example",
      fullAddress: "New Cairo",
      city: "Cairo",
      country: "Egypt",
      category: "Gym",
      followersCount: "42K",
      followersNumber: 42000,
      likesCount: "39K",
      likesNumber: 39000,
      rating: "4.6",
      reviewsCount: "211",
    },
    {
      id: "page-3",
      pageName: "Lotus Coffee Roasters",
      pageUrl: "https://facebook.com/lotuscoffee",
      email: "partners@lotuscoffee.example",
      emailAddresses: ["partners@lotuscoffee.example"],
      phoneNumber: "+20 122 555 0199",
      contactNumbers: ["+20 122 555 0199"],
      website: "https://lotuscoffee.example",
      fullAddress: "Zamalek",
      city: "Cairo",
      country: "Egypt",
      category: "Cafe",
      followersCount: "26K",
      followersNumber: 26000,
      likesCount: "22K",
      likesNumber: 22000,
      rating: "4.7",
      reviewsCount: "508",
    },
  ],
  facebookProfiles: [
    {
      id: "profile-1",
      profileId: "1000001",
      name: "Ahmed Hassan",
      profileUrl: "https://facebook.com/ahmed.hassan",
      groupName: "Cairo Business Owners",
      groupUrl: "https://www.facebook.com/groups/cairo.business",
      messageStatus: "not_sent",
      collectedAt: iso(-90),
    },
    {
      id: "profile-2",
      profileId: "1000002",
      name: "Sara Mostafa",
      profileUrl: "https://facebook.com/sara.mostafa",
      groupName: "Cairo Business Owners",
      groupUrl: "https://www.facebook.com/groups/cairo.business",
      messageStatus: "sent",
      collectedAt: iso(-80),
    },
    {
      id: "profile-3",
      profileId: "1000003",
      name: "Omar Khaled",
      profileUrl: "https://facebook.com/omar.khaled",
      groupName: "Cairo Business Owners",
      groupUrl: "https://www.facebook.com/groups/cairo.business",
      messageStatus: "not_sent",
      collectedAt: iso(-70),
    },
  ],
  crm: {
    settings: {
      mode: "cloud_api",
      connectionStatus: "connected",
      cloud: {
        apiVersion: "v26.0",
        wabaId: "123456789012345",
        phoneNumberId: "109876543210987",
        accessTokenConfigured: true,
        accessTokenSource: "stored",
        appSecretConfigured: true,
        appSecretSource: "stored",
        webhookVerifyTokenConfigured: true,
        webhookVerifyTokenSource: "stored",
        businessPhone: "+20 100 000 0000",
      },
      webhook: {
        localUrl: "http://127.0.0.1:28783/webhooks/whatsapp",
        publicUrl: "https://crm.example/webhooks/whatsapp",
      },
      manual: {
        phoneNumber: "201000000000",
        defaultMessage: "Hello, I would like to chat with you.",
      },
      businessProfile: {
        profilePictureFilename: "brand-logo.png",
        profilePictureUpdatedAt: iso(-1440),
      },
    },
    contacts: [
      {
        id: "contact-1",
        name: "Mona Ali",
        phone: "+20 100 111 2222",
        whatsappId: "201001112222",
        tags: ["pricing", "vip"],
        source: "Google Maps",
        optInStatus: "opted_in",
        leadStage: "Interested",
        lastMessageAt: iso(-12),
      },
      {
        id: "contact-2",
        name: "Karim Saleh",
        phone: "+20 111 333 4444",
        whatsappId: "201113334444",
        tags: ["demo"],
        source: "Facebook Page Search",
        optInStatus: "opted_in",
        leadStage: "Follow Up",
        lastMessageAt: iso(-45),
      },
      {
        id: "contact-3",
        name: "Sara Mohamed",
        phone: "+20 122 555 0199",
        whatsappId: "201225550199",
        tags: ["campaign"],
        source: "Manual import",
        optInStatus: "unknown",
        leadStage: "New",
        lastMessageAt: iso(-120),
      },
    ],
    conversations: [
      {
        id: "conv-1",
        contactId: "contact-1",
        contact: {
          name: "Mona Ali",
          optInStatus: "opted_in",
        },
        phone: "+20 100 111 2222",
        whatsappId: "201001112222",
        title: "Mona Ali",
        status: "open",
        leadStage: "Interested",
        assignedAgent: "Nour",
        tags: ["pricing", "vip"],
        unreadCount: 2,
        lastInboundAt: iso(-15),
        lastMessageAt: iso(-10),
        updatedAt: iso(-10),
        lastMessagePreview: "Can you send the pricing and a demo time?",
      },
      {
        id: "conv-2",
        contactId: "contact-2",
        contact: {
          name: "Karim Saleh",
          optInStatus: "opted_in",
        },
        phone: "+20 111 333 4444",
        whatsappId: "201113334444",
        title: "Karim Saleh",
        status: "open",
        leadStage: "Follow Up",
        assignedAgent: "Hany",
        tags: ["demo"],
        unreadCount: 0,
        lastInboundAt: iso(-45),
        lastMessageAt: iso(-22),
        updatedAt: iso(-22),
        lastMessagePreview: "Demo booked for Tuesday.",
      },
    ],
    messages: {
      "conv-1": [
        {
          id: "msg-1",
          conversationId: "conv-1",
          direction: "inbound",
          type: "text",
          body: "Hi, I need more leads for my clinic.",
          timestamp: iso(-20),
          status: "received",
        },
        {
          id: "msg-2",
          conversationId: "conv-1",
          direction: "outbound",
          type: "text",
          body: "We can help you find Google Maps leads, collect emails, and manage follow-up from one dashboard.",
          timestamp: iso(-18),
          status: "delivered",
        },
        {
          id: "msg-3",
          conversationId: "conv-1",
          direction: "inbound",
          type: "text",
          body: "Can you send the pricing and a demo time?",
          timestamp: iso(-10),
          status: "received",
        },
      ],
      "conv-2": [
        {
          id: "msg-4",
          conversationId: "conv-2",
          direction: "outbound",
          type: "text",
          body: "Thanks Karim. Your demo is confirmed for Tuesday.",
          timestamp: iso(-22),
          status: "read",
        },
      ],
    },
    notes: {
      "conv-1": [
        {
          id: "note-1",
          text: "Interested in monthly plan. Follow up today.",
          author: "Nour",
          createdAt: iso(-8),
        },
      ],
    },
    templates: [
      {
        id: "tpl-1",
        name: "lead_intro",
        language: "en_US",
        category: "marketing",
        status: "approved",
        localDraft: false,
        variables: ["name", "business"],
        body: "Hi {{1}}, we found your {{2}} listing and can help you reach more customers.",
      },
      {
        id: "tpl-2",
        name: "demo_followup",
        language: "en_US",
        category: "utility",
        status: "approved",
        localDraft: false,
        variables: ["name", "time"],
        body: "Hi {{1}}, your demo is scheduled for {{2}}.",
      },
    ],
    campaigns: [
      {
        id: "camp-1",
        name: "September local leads promo",
        templateName: "lead_intro",
        language: "en_US",
        status: "running",
        startAt: iso(-30),
        totals: { total: 120, sent: 83, failed: 2, skipped: 5, scheduled: 30 },
        recipients: [
          { id: "r1", name: "Mona Ali", phone: "+20 100 111 2222", status: "sent", sentAt: iso(-12) },
          { id: "r2", name: "Karim Saleh", phone: "+20 111 333 4444", status: "scheduled", scheduledAt: iso(20) },
        ],
      },
      {
        id: "camp-2",
        name: "Demo follow-up",
        templateName: "demo_followup",
        language: "en_US",
        status: "scheduled",
        startAt: iso(60),
        totals: { total: 35, sent: 0, failed: 0, skipped: 0, scheduled: 35 },
        recipients: [
          { id: "r3", name: "Sara Mohamed", phone: "+20 122 555 0199", status: "scheduled", scheduledAt: iso(60) },
        ],
      },
    ],
    automationRules: [
      {
        id: "rule-1",
        name: "Pricing keyword",
        type: "keyword",
        enabled: true,
        keywords: ["price", "pricing", "cost"],
        message: "Thanks for asking. Here is our latest pricing link.",
        minMinutesBetweenReplies: 60,
      },
      {
        id: "rule-2",
        name: "Away hours reply",
        type: "away_hours",
        enabled: true,
        startHour: 18,
        endHour: 9,
        message: "Thanks for your message. Our team will reply in the morning.",
        minMinutesBetweenReplies: 180,
      },
    ],
    analytics: {
      totalConversations: 86,
      openConversations: 19,
      unreadConversations: 7,
      newContacts: 42,
      messagesSent: 418,
      messagesReceived: 133,
      campaignsScheduled: 2,
      campaignsRunning: 1,
    },
    apiUsage: {
      status: "ok",
      days: 30,
      checkedAt: iso(-5),
      limits: {
        messagingLimit: "TIER_1K",
        limitScope: "business",
        last24HourUniqueRecipients: 31,
        estimatedRemaining24HourRecipients: 969,
        qualityRating: "High",
        phoneStatus: "Connected",
        throughput: "High",
        businessPhone: "+20 100 000 0000",
        verifiedName: "VeilMiner Demo",
        nameStatus: "Approved",
        platformType: "Cloud API",
        codeVerificationStatus: "Verified",
        searchVisibility: "Visible",
        accountMode: "Live",
      },
      account: {
        id: "123456789012345",
        name: "VeilMiner Demo WABA",
        status: "Verified",
        timezoneId: "Africa/Cairo",
      },
      localUsage: {
        outboundMessages: 418,
        templateMessages: 236,
        uniqueRecipients: 187,
        last24Hours: { outboundMessages: 44, uniqueRecipients: 31 },
        campaigns: { scheduled: 2 },
      },
      remoteUsage: {
        messaging: { sent: 418, delivered: 391, read: 249, failed: 7 },
        conversations: { total: 98, cost: 18.42 },
      },
      graphUsage: {
        hasHeaders: true,
        app: { call_count: 12, total_time: 4, total_cputime: 3 },
        business: { "123456789012345": { call_count: 21, total_time: 9 } },
        page: {},
      },
      requestErrors: [],
    },
  },
};

window.__PROMO_DEMO__ = demo;
window.alert = (message) => {
  window.__PROMO_ALERT__ = String(message || "");
};
window.confirm = () => true;
if (!navigator.clipboard) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async () => undefined },
    configurable: true,
  });
}

function listenerBag() {
  const listeners = new Map();
  const on = (name) => (callback) => {
    listeners.set(name, callback);
    return () => {
      if (listeners.get(name) === callback) listeners.delete(name);
    };
  };
  const emit = (name, ...args) => {
    const callback = listeners.get(name);
    if (callback) callback(...args);
  };
  return { on, emit };
}

function createMockElectronApi() {
  const events = listenerBag();

  return {
    getFilePath: (value) => value?.path || value?.name || "",
    notifyReady: () => undefined,
    startScraping: () => undefined,
    stopScraping: () => undefined,
    requestPartialResult: () => undefined,
    scrapeWebsites: async () => demo.websiteResults,
    scrapeReviews: async () => demo.reviewResults,
    openAnyFileDialog: async () => "C:\\Demo\\proposal.pdf",
    openMediaDialog: async () => ["C:\\Demo\\promo-image.png", "C:\\Demo\\catalog.pdf"],
    saveCredentials: async () => true,
    loadCredentials: async () => ({
      host: "smtp.gmail.com",
      port: 587,
      user: "sales@yourbusiness.com",
      pass: "demo-app-password",
      secure: false,
    }),
    startEmailCampaign: (payload = {}) => {
      const emails = payload.emails || ["mona@example.com", "karim@example.com", "sara@example.com"];
      emails.slice(0, 3).forEach((email, index) => {
        setTimeout(() => events.emit("emailProgress", null, {
          email,
          count: index + 1,
          status: "sent",
          success: true,
        }), 120 + index * 120);
      });
      setTimeout(() => events.emit("emailFinished", null, {
        total: emails.length,
        sent: emails.length,
        failed: 0,
      }), 650);
    },
    onEmailProgress: events.on("emailProgress"),
    onEmailFinished: events.on("emailFinished"),
    onEmailError: events.on("emailError"),
    startWhatsApp: (payload = {}) => {
      const numbers = payload.numbers || ["201001112222", "201113334444", "201225550199"];
      setTimeout(() => events.emit("whatsappProgress", null, { currentPhone: "Connected", count: 0, status: "connected", success: true }), 100);
      numbers.slice(0, 3).forEach((phone, index) => {
        setTimeout(() => events.emit("whatsappProgress", null, {
          currentPhone: phone,
          count: index + 1,
          status: "sent",
          success: true,
        }), 260 + index * 140);
      });
      setTimeout(() => events.emit("whatsappFinished", null, {
        total: numbers.length,
        sent: numbers.length,
        failed: 0,
        results: numbers.map((phone) => ({ phone, status: "sent", success: true })),
      }), 850);
    },
    onQRUpdate: events.on("whatsappQr"),
    onProgressUpdate: events.on("whatsappProgress"),
    onWhatsAppError: events.on("whatsappError"),
    onTaskFinished: events.on("whatsappFinished"),
    readLog: async () => ({
      path: "C:\\Users\\Office\\AppData\\Roaming\\Business Finder\\logs\\main.log",
      totalLines: 7,
      content: [
        "[info] VeilMiner desktop app ready",
        "[info] Google Maps scrape started: dental clinics Cairo",
        "[info] Saved 238 business rows",
        "[info] Website scraper found 161 emails and 294 social links",
        "[warn] Facebook session check requested",
        "[info] WhatsApp CRM webhook received 3 updates",
        "[info] Campaign export completed successfully",
      ].join("\n"),
    }),
    getLogPath: async () => "C:\\Users\\Office\\AppData\\Roaming\\Business Finder\\logs\\main.log",
    testLog: async () => "Demo log entry written",
    openLogFolder: async () => "C:\\Users\\Office\\AppData\\Roaming\\Business Finder\\logs",
    facebookCheckSession: async () => ({
      success: true,
      loggedIn: true,
      status: "saved_session",
      message: "Saved Facebook browser session is ready.",
    }),
    facebookLogin: async () => ({
      success: true,
      loggedIn: true,
      status: "logged_in",
      message: "Facebook session connected.",
    }),
    facebookOpen: async () => ({ success: true, loggedIn: true, status: "logged_in" }),
    facebookLogout: async () => ({ success: true, status: "not_logged_in" }),
    facebookStartPageSearch: (args = {}) => {
      setTimeout(() => events.emit("pageSearchProgress", {
        status: "collecting_page_urls",
        message: `Searching ${args.keyword || "business"} pages`,
        candidates: 12,
        scrolls: 4,
        maxScrolls: args.maxScrolls || 160,
        pageUrls: demo.facebookPages.map((page) => page.pageUrl),
      }), 120);
      setTimeout(() => events.emit("pageSearchProgress", {
        status: "result_saved",
        message: "Saving pages with contacts",
        candidates: 24,
        scrolls: 9,
        maxScrolls: args.maxScrolls || 160,
        pages: demo.facebookPages.slice(0, 2),
        latestPage: demo.facebookPages[2],
      }), 320);
      setTimeout(() => events.emit("pageSearchResult", {
        success: true,
        pages: demo.facebookPages,
        collectedPages: demo.facebookPages,
        stats: { candidates: 24, scrolls: 9, maxScrolls: args.maxScrolls || 160, errors: 0 },
      }), 520);
    },
    facebookStopPageSearch: async () => ({ success: true }),
    facebookExportPages: async () => ({ success: true, filePath: "C:\\Demo\\facebook-pages.csv", count: demo.facebookPages.length }),
    onFacebookPageSearchProgress: events.on("pageSearchProgress"),
    onFacebookPageSearchResult: events.on("pageSearchResult"),
    facebookStartCollection: (args = {}) => {
      setTimeout(() => events.emit("groupProgress", {
        status: "scraping",
        collected: 64,
        scrolls: 6,
        maxScrolls: args.maxScrolls || 160,
        visibleCandidates: 73,
        networkCandidates: 20,
      }), 120);
      setTimeout(() => events.emit("groupResult", {
        success: true,
        groupName: "Cairo Business Owners",
        groupUrl: args.groupUrl || "https://www.facebook.com/groups/cairo.business",
        collectedProfiles: demo.facebookProfiles,
        stats: { collected: 286, scrolls: 18 },
      }), 420);
    },
    facebookStopCollection: async () => ({ success: true }),
    facebookSendMessages: (args = {}) => {
      const profiles = args.profiles || demo.facebookProfiles;
      profiles.slice(0, 3).forEach((profile, index) => {
        setTimeout(() => events.emit("groupMessageProgress", {
          status: "sent",
          profile,
          profileStatus: "sent",
          completed: index + 1,
          total: profiles.length,
          sent: index + 1,
          failed: 0,
          skipped: 0,
        }), 140 + index * 150);
      });
      setTimeout(() => events.emit("groupMessageResult", {
        success: true,
        profiles: profiles.map((profile) => ({ ...profile, messageStatus: "sent" })),
        total: profiles.length,
        sent: profiles.length,
        failed: 0,
        skipped: 0,
      }), 720);
    },
    facebookStopMessaging: async () => ({ success: true }),
    facebookExportProfiles: async () => ({ success: true, filePath: "C:\\Demo\\facebook-profiles.xlsx", count: demo.facebookProfiles.length }),
    facebookOpenProfileImportDialog: async () => [],
    facebookImportProfiles: async () => ({ success: true, profiles: demo.facebookProfiles, imported: demo.facebookProfiles.length }),
    facebookOpenMediaDialog: async () => ["C:\\Demo\\facebook-ad.png"],
    onFacebookLoginStatus: events.on("facebookLoginStatus"),
    onFacebookCollectionProgress: events.on("groupProgress"),
    onFacebookCollectionResult: events.on("groupResult"),
    onFacebookMessageProgress: events.on("groupMessageProgress"),
    onFacebookMessageResult: events.on("groupMessageResult"),
    whatsappCrm: async (action, args = {}) => {
      const crm = demo.crm;
      switch (action) {
        case "getSettings":
        case "saveSettings":
        case "testConnection":
          return { success: true, settings: crm.settings };
        case "sendMessage":
        case "sendTemplate":
        case "updateConversation":
        case "addNote":
        case "saveContact":
        case "saveTemplate":
        case "saveAutomationRules":
        case "runCampaignNow":
        case "cancelCampaign":
          return { success: true, settings: crm.settings };
        case "getConversations":
          return { success: true, conversations: crm.conversations };
        case "getMessages":
          return {
            success: true,
            messages: crm.messages[args.conversationId] || crm.messages["conv-1"],
            notes: crm.notes[args.conversationId] || crm.notes["conv-1"] || [],
          };
        case "getContacts":
          return { success: true, contacts: crm.contacts };
        case "importContacts":
          return { success: true, imported: crm.contacts.length, invalid: 0 };
        case "exportContacts":
          return { success: true, count: crm.contacts.length, filePath: `C:\\Demo\\contacts.${args.format || "xlsx"}` };
        case "removeContacts":
          return { removed: Array.isArray(args.ids) ? args.ids.length : 0 };
        case "ensureConversation":
          return { success: true, conversation: crm.conversations[0] };
        case "getTemplates":
          return { success: true, templates: crm.templates };
        case "getCampaigns":
          return { success: true, campaigns: crm.campaigns };
        case "createCampaign":
          return { success: true, campaign: crm.campaigns[0] };
        case "getAutomationRules":
          return { success: true, rules: crm.automationRules };
        case "getAnalytics":
          return { success: true, analytics: crm.analytics };
        case "getApiUsage":
          return { success: true, apiUsage: crm.apiUsage };
        case "updateBusinessProfilePicture":
          return { success: true, settings: crm.settings };
        default:
          return { success: true };
      }
    },
    onWhatsAppCrmUpdate: events.on("whatsappCrmUpdate"),
    onWhatsAppCrmOpenConversation: events.on("whatsappCrmOpenConversation"),
    openExternal: async () => ({ success: true }),
  };
}

window.electronAPI = createMockElectronApi();

const HomeScene = defineComponent({
  name: "PromoHomeScene",
  setup() {
    const items = [
        { title: "Find Locations", text: "Google Maps discovery by keyword, country, state, and city." },
        { title: "Emails & Socials", text: "Extract website emails and social links into export-ready rows." },
        { title: "Reviews", text: "Collect Google reviews for research and reputation workflows." },
        { title: "Facebook Tools", text: "Search pages, collect members, and prepare personalized DMs." },
        { title: "Email Sender", text: "Send campaigns from Excel or manual recipient lists." },
        { title: "WhatsApp CRM", text: "Inbox, contacts, templates, automations, campaigns, and analytics." },
    ];

    return () => h("main", { class: "promo-home" }, [
      h("section", { class: "promo-hero" }, [
        h("div", [
          h("p", { class: "promo-kicker" }, "Business Finder Desktop App"),
          h("h1", "VeilMiner"),
          h("p", { class: "promo-subtitle" }, "Find local businesses, collect contact data, and manage outreach from one desktop workspace."),
        ]),
        h("img", { src: "/src/assets/images/veilminer.jpg", alt: "VeilMiner app artwork" }),
      ]),
      h("section", { class: "promo-actions" }, items.map((item) => h("article", { key: item.title }, [
        h("strong", item.title),
        h("span", item.text),
      ]))),
    ]);
  },
});

const OutroScene = defineComponent({
  name: "PromoOutroScene",
  setup() {
    const items = [
      ["Google Maps", "Business data and reviews"],
      ["Websites", "Emails and social links"],
      ["Outreach", "Email, WhatsApp, Facebook"],
      ["CRM", "Inbox, campaigns, analytics"],
    ];

    return () => h("main", { class: "promo-outro" }, [
      h("div", [
        h("p", { class: "promo-kicker" }, "One app. Complete lead workflow."),
        h("h1", "Find leads. Export data. Follow up faster."),
        h("p", "VeilMiner helps teams move from local business discovery to email, WhatsApp, and Facebook outreach without jumping between tools."),
      ]),
      h("section", items.map(([title, text]) => h("article", { key: title }, [
        h("strong", title),
        h("span", text),
      ]))),
    ]);
  },
});

const routesByScene = {
  find: () => import("/src/views/FindLocations.vue"),
  websites: () => import("/src/views/ScrapeWebsites.vue"),
  reviews: () => import("/src/views/ScrapeReviews.vue"),
  mapsResults: () => import("/src/views/ResultsView.vue"),
  websiteResults: () => import("/src/views/WebsitesResultsView.vue"),
  reviewResults: () => import("/src/views/ReviewsResultsView.vue"),
  pageSearch: () => import("/src/views/FacebookPageSearch.vue"),
  groups: () => import("/src/views/FacebookGroups.vue"),
  email: () => import("/src/views/SendEmails.vue"),
  whatsapp: () => import("/src/views/WsSend.vue"),
  crm: () => import("/src/views/WhatsAppCRM.vue"),
  logs: () => import("/src/views/LogViewer.vue"),
};

const customScenes = {
  home: HomeScene,
  outro: OutroScene,
};

async function loadSceneComponent() {
  if (customScenes[sceneName]) return customScenes[sceneName];
  const loader = routesByScene[sceneName] || routesByScene.find;
  const module = await loader();
  return module.default || module;
}

async function boot() {
  if (sceneName === "mapsResults") {
    window.history.replaceState({
      results: { allData: demo.locationResults, emailDone: true },
      time: "1m 42s",
    }, "", window.location.href);
  }
  if (sceneName === "websiteResults") {
    window.history.replaceState({ results: demo.websiteResults }, "", window.location.href);
  }

  const routeQuery = {};
  if (sceneName === "reviewResults") routeQuery.results = JSON.stringify(demo.reviewResults);

  const SceneComponent = await loadSceneComponent();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "PromoScene", component: SceneComponent },
      { path: "/home", name: "Home", component: HomeScene },
      { path: "/websites-results-view", name: "WebsitesResults", component: SceneComponent },
      { path: "/reviews-results-view", name: "ReviewsResults", component: SceneComponent },
      { path: "/results", name: "Results", component: SceneComponent },
    ],
  });

  await router.push({ path: "/", query: routeQuery });
  await router.isReady();

  const app = createApp({ render: () => h(RouterView) });
  app.use(router);
  app.mount("#promo-root");

  await document.fonts.ready;
  setTimeout(() => {
    window.__PROMO_READY = true;
  }, 250);
}

boot().catch((error) => {
  console.error(error);
  document.querySelector("#promo-root").innerHTML = `<pre class="promo-error">${error.stack || error.message}</pre>`;
  window.__PROMO_READY = true;
});

const style = document.createElement("style");
style.textContent = `
  html,
  body,
  #promo-root {
    min-height: 100%;
    margin: 0;
    color: #172033;
    background: #f3f7fb;
    font-family: Inter, "Segoe UI", Arial, sans-serif;
  }

  body {
    overflow-x: hidden;
  }

  .promo-loading,
  .promo-error {
    min-height: 100vh;
    display: grid;
    place-items: center;
    color: #334155;
  }

  .promo-error {
    white-space: pre-wrap;
    padding: 32px;
    color: #991b1b;
  }

  .promo-home {
    min-height: 100vh;
    padding: 54px;
    background:
      linear-gradient(145deg, #f7fbff 0%, #eef7f2 58%, #f7fafc 100%);
  }

  .promo-hero {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
    gap: 44px;
    align-items: center;
    max-width: 1180px;
    margin: 0 auto 40px;
  }

  .promo-kicker {
    margin: 0 0 12px;
    color: #11823b;
    font-size: 0.84rem;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .promo-hero h1,
  .promo-outro h1 {
    margin: 0;
    color: #102033;
    font-size: 4.8rem;
    line-height: 0.95;
    font-weight: 900;
    letter-spacing: 0;
  }

  .promo-subtitle,
  .promo-outro p {
    max-width: 680px;
    margin: 20px 0 0;
    color: #475569;
    font-size: 1.35rem;
    line-height: 1.55;
    font-weight: 600;
  }

  .promo-hero img {
    width: 100%;
    max-height: 420px;
    object-fit: cover;
    border-radius: 8px;
    box-shadow: 0 24px 60px rgba(15, 23, 42, 0.16);
  }

  .promo-actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
    max-width: 1180px;
    margin: 0 auto;
  }

  .promo-actions article,
  .promo-outro article {
    min-height: 126px;
    padding: 22px;
    border: 1px solid #dbe7ef;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.86);
    box-shadow: 0 12px 36px rgba(15, 23, 42, 0.08);
  }

  .promo-actions strong,
  .promo-outro strong {
    display: block;
    color: #132235;
    font-size: 1.12rem;
    font-weight: 900;
  }

  .promo-actions span,
  .promo-outro span {
    display: block;
    margin-top: 8px;
    color: #64748b;
    font-size: 0.94rem;
    line-height: 1.45;
    font-weight: 650;
  }

  .promo-outro {
    min-height: 100vh;
    display: grid;
    align-content: center;
    gap: 38px;
    padding: 70px;
    background:
      linear-gradient(135deg, rgba(17, 130, 59, 0.12), rgba(37, 99, 235, 0.08)),
      #f8fafc;
  }

  .promo-outro > div,
  .promo-outro > section {
    max-width: 1180px;
    width: 100%;
    margin: 0 auto;
  }

  .promo-outro > section {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 18px;
  }

  .back-icon,
  .back-link {
    opacity: 0.18;
  }
`;
document.head.appendChild(style);
