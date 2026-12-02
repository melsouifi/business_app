const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  dedupePages,
  exportPages,
  normalizeExternalUrl,
  normalizeFacebookPageUrl,
  normalizePage,
  pageExportRow,
  parseMetricCount,
} = require("../scrapers/facebook/facebookPages");
const { __private } = require("../scrapers/facebook/facebookPageSearch");

test("normalizers decode Facebook redirects and block internal routes", () => {
  assert.equal(
    normalizeExternalUrl("https://l.facebook.com/l.php?u=https%3A%2F%2Facme.example%2Fcontact%3Futm_source%3Dfb%26fbclid%3Dabc"),
    "https://acme.example/contact"
  );
  assert.equal(normalizeFacebookPageUrl("https://www.facebook.com/api/graphql"), "");
  assert.equal(normalizeFacebookPageUrl("https://www.facebook.com/groups/example"), "");
  assert.equal(normalizeFacebookPageUrl("https://www.facebook.com/people/Jane-Doe/1000123456789"), "");
  assert.equal(normalizeFacebookPageUrl("https://www.facebook.com/AcmeDentalCairo/about"), "https://www.facebook.com/AcmeDentalCairo");
});

test("search anchor collection deduplicates Page URLs", () => {
  const rows = __private.collectPageUrlCandidates(
    [
      { href: "https://www.facebook.com/AcmeDentalCairo/about", text: "Acme Dental Clinic" },
      { href: "https://m.facebook.com/AcmeDentalCairo/posts/123", text: "Acme Dental Clinic" },
      { href: "https://www.facebook.com/search/pages/?q=acme", text: "Search" },
      { href: "https://www.facebook.com/groups/cairo", text: "Group" },
    ],
    { keyword: "dentist", country: "Egypt", city: "Cairo", sourceSearchUrl: "https://www.facebook.com/search/pages/?q=dentist" }
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].pageUrl, "https://www.facebook.com/AcmeDentalCairo");
  assert.equal(rows[0].pageName, "Acme Dental Clinic");
});

test("search URL collector continues through slow-loading stale scrolls", async () => {
  const firstPage = { href: "https://www.facebook.com/AcmeDentalCairo", text: "Acme Dental Clinic" };
  const laterPage = { href: "https://www.facebook.com/LaterClinic", text: "Later Clinic" };
  const anchorBatches = [
    [firstPage],
    [firstPage],
    [firstPage],
    [firstPage],
    [firstPage],
    [firstPage, laterPage],
  ];
  let anchorReads = 0;
  let scrollCalls = 0;

  const fakePage = {
    url: () => "https://www.facebook.com/search/pages/?q=dentist",
    evaluate: async (fn) => {
      const source = fn.toString();
      if (source.includes('querySelectorAll("a[href]")')) {
        const index = Math.min(anchorReads, anchorBatches.length - 1);
        anchorReads += 1;
        return anchorBatches[index];
      }
      if (source.includes("querySelectorAll('div[role=\"button\"]")) return false;
      if (source.includes('querySelectorAll(\'[role="feed"]')) {
        scrollCalls += 1;
        return {
          top: scrollCalls * 1000,
          height: 12000,
          viewport: 800,
          moved: true,
          atBottom: false,
          targets: [],
        };
      }
      return null;
    },
  };

  const rows = await __private.collectSearchPageUrls(
    fakePage,
    { keyword: "dentist", country: "Egypt", city: "Cairo" },
    { maxResults: 2, maxScrolls: 8, delayMs: 0 }
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[1].pageUrl, "https://www.facebook.com/LaterClinic");
  assert.ok(scrollCalls >= 5);
});

test("visible page snapshot extracts requested public business fields", () => {
  const snapshot = {
    url: "https://www.facebook.com/AcmeDentalCairo/about_contact_and_basic_info",
    title: "Acme Dental Clinic | Facebook",
    h1: "Acme Dental Clinic",
    metaTitle: "Acme Dental Clinic | Facebook",
    metaDescription: "Dental implants and family dentistry in Cairo.",
    visibleText: "",
    lines: [
      "Acme Dental Clinic",
      "Dentist",
      "4,500 followers",
      "3,000 likes",
      "About",
      "Dental implants and family dentistry in Cairo.",
      "Website",
      "https://acme.example/contact?fbclid=abc",
      "Email",
      "hello@acme.example",
      "Phone",
      "+20 100 123 4567",
      "Address",
      "12 Nile Street, Cairo, Egypt",
    ],
    anchors: [
      { href: "mailto:hello@acme.example", text: "Email", label: "" },
      { href: "tel:+201001234567", text: "Call", label: "" },
      { href: "https://l.facebook.com/l.php?u=https%3A%2F%2Facme.example%2Fcontact%3Ffbclid%3Dabc", text: "Website", label: "" },
    ],
    images: [
      { src: "https://scontent.fcai1-1.fna.fbcdn.net/profile.jpg", alt: "Acme Dental Clinic profile picture", width: 180, height: 180 },
    ],
  };

  const page = __private.parseSnapshots(
    [snapshot],
    { pageUrl: "https://www.facebook.com/AcmeDentalCairo", pageName: "Acme Dental Clinic" },
    { keyword: "dentist", country: "Egypt", city: "Cairo" }
  );

  assert.equal(page.pageName, "Acme Dental Clinic");
  assert.equal(page.pageUrl, "https://www.facebook.com/AcmeDentalCairo");
  assert.equal(page.category, "Dentist");
  assert.equal(page.description, "Dental implants and family dentistry in Cairo.");
  assert.equal(page.website, "https://acme.example/contact");
  assert.equal(page.email, "hello@acme.example");
  assert.equal(page.phoneNumber, "+20 100 123 4567");
  assert.equal(page.fullAddress, "12 Nile Street, Cairo, Egypt");
  assert.equal(page.city, "Cairo");
  assert.equal(page.country, "Egypt");
  assert.equal(page.followersCount, "4,500 followers");
  assert.equal(page.likesCount, "3,000 likes");
  assert.equal(page.profileImageUrl, "https://scontent.fcai1-1.fna.fbcdn.net/profile.jpg");
});

test("detail parser handles label-value rows and localized public contact fields", () => {
  const rows = __private.detailRowsFromLines([
    "Website: www.acme.example",
    "\u0627\u0644\u0639\u0646\u0648\u0627\u0646: \u0661\u0662 \u0634\u0627\u0631\u0639 \u0627\u0644\u0646\u064a\u0644\u060c \u0627\u0644\u0642\u0627\u0647\u0631\u0629\u060c \u0645\u0635\u0631",
    "WhatsApp - https://wa.me/201001234567",
  ]);

  assert.equal(rows.find((row) => row.key === "website")?.value, "www.acme.example");
  assert.equal(
    rows.find((row) => row.key === "address")?.value,
    "\u0661\u0662 \u0634\u0627\u0631\u0639 \u0627\u0644\u0646\u064a\u0644\u060c \u0627\u0644\u0642\u0627\u0647\u0631\u0629\u060c \u0645\u0635\u0631"
  );
  assert.equal(rows.find((row) => row.key === "whatsapp")?.value, "https://wa.me/201001234567");
});

test("visible text links are captured while Facebook internal links stay out of contacts", () => {
  const snapshot = {
    url: "https://www.facebook.com/AcmeDentalCairo/about",
    title: "Acme Dental Clinic | Facebook",
    h1: "Acme Dental Clinic",
    metaTitle: "Acme Dental Clinic | Facebook",
    metaDescription: "",
    metaImage: "https://scontent.fcai1-1.fna.fbcdn.net/og-profile.jpg",
    visibleText: [
      "Acme Dental Clinic",
      "Dental clinic",
      "Website: www.acme.example",
      "WhatsApp - https://wa.me/201001234567",
      "Rated 4.8 out of 5",
      "25 reviews",
    ].join("\n"),
    lines: [
      "Acme Dental Clinic",
      "Dental clinic",
      "Website: www.acme.example",
      "WhatsApp - https://wa.me/201001234567",
      "Rated 4.8 out of 5",
      "25 reviews",
    ],
    anchors: [
      { href: "https://www.facebook.com/AcmeDentalCairo/about", text: "About", label: "" },
      { href: "https://l.facebook.com/l.php?u=https%3A%2F%2Fbooking.acme.example%2F", text: "Book", label: "" },
    ],
    images: [],
  };

  const page = __private.parseSnapshots(
    [snapshot],
    { pageUrl: "https://www.facebook.com/AcmeDentalCairo", pageName: "Acme Dental Clinic" },
    { keyword: "dentist", country: "Egypt", city: "Cairo" }
  );

  assert.equal(page.website, "https://www.acme.example");
  assert.equal(page.phoneNumber, "201001234567");
  assert.equal(page.whatsapp, "https://wa.me/201001234567");
  assert.equal(page.rating, "4.8");
  assert.equal(page.profileImageUrl, "https://scontent.fcai1-1.fna.fbcdn.net/og-profile.jpg");
  assert.ok(page.contactLinks.includes("https://booking.acme.example"));
  assert.ok(!page.contactLinks.some((link) => /facebook\.com\/AcmeDentalCairo/i.test(link)));
});

test("localized page metrics are normalized to readable and numeric counts", () => {
  const snapshot = {
    url: "https://www.facebook.com/AcmeDentalCairo/about_contact_and_basic_info",
    title: "Acme Dental Clinic | Facebook",
    h1: "Acme Dental Clinic",
    metaTitle: "Acme Dental Clinic | Facebook",
    metaDescription: "",
    visibleText: "",
    lines: [
      "Acme Dental Clinic",
      "Dentist",
      "\u0664\u066b\u0665 \u0623\u0644\u0641 \u0645\u062a\u0627\u0628\u0639",
      "\u0663\u066c\u0660\u0660\u0660 \u062a\u0633\u062c\u064a\u0644 \u0625\u0639\u062c\u0627\u0628",
    ],
    anchors: [],
    images: [],
  };

  const page = __private.parseSnapshots(
    [snapshot],
    { pageUrl: "https://www.facebook.com/AcmeDentalCairo", pageName: "Acme Dental Clinic" },
    { keyword: "dentist", country: "Egypt", city: "Cairo" }
  );

  assert.equal(page.followersCount, "4,500 followers");
  assert.equal(page.followersNumber, 4500);
  assert.equal(page.likesCount, "3,000 likes");
  assert.equal(page.likesNumber, 3000);
  assert.equal(parseMetricCount("\u0661\u066b\u0662 \u0645\u0644\u064a\u0648\u0646 \u0645\u062a\u0627\u0628\u0639"), 1200000);
});

test("missing optional fields are handled gracefully", () => {
  const page = normalizePage({
    pageName: "Sparse Page",
    pageUrl: "https://www.facebook.com/SparsePage",
  });

  assert.equal(page.email, "");
  assert.equal(page.website, "");
  assert.equal(page.phoneNumber, "");
  assert.deepEqual(page.extractedFields, {
    pageName: "Sparse Page",
    category: null,
    aboutText: null,
    websiteUrl: null,
    emailAddress: null,
    phoneNumber: null,
    physicalAddress: null,
    followersCount: null,
    likesCount: null,
    followerLikeCount: null,
  });
});

test("Page dedupe merges repeated URLs without losing contact fields", () => {
  const rows = dedupePages([
    { pageName: "Acme", pageUrl: "https://www.facebook.com/AcmeDentalCairo", email: "hello@acme.example" },
    { pageName: "Acme Dental Clinic", pageUrl: "https://www.facebook.com/AcmeDentalCairo/about", phoneNumber: "+20 100 123 4567" },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, "hello@acme.example");
  assert.equal(rows[0].phoneNumber, "+20 100 123 4567");
  assert.equal(rows[0].pageName, "Acme Dental Clinic");
});

test("detail URLs include main and About contact pages", () => {
  assert.deepEqual(__private.detailUrlsFor("https://www.facebook.com/AcmeDentalCairo"), [
    "https://www.facebook.com/AcmeDentalCairo",
    "https://www.facebook.com/AcmeDentalCairo/about_contact_and_basic_info",
    "https://www.facebook.com/AcmeDentalCairo/about",
  ]);
});

test("CSV and JSON exports write normalized page data", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-pages-"));
  const jsonPath = path.join(dir, "pages.json");
  const csvPath = path.join(dir, "pages.csv");
  const pages = [
    {
      pageName: "Acme Dental Clinic",
      pageUrl: "https://www.facebook.com/AcmeDentalCairo",
      email: "hello@acme.example",
      website: "https://acme.example",
      followersCount: "4,500 followers",
      likesCount: "3,000 likes",
    },
  ];

  exportPages(jsonPath, pages, "json");
  exportPages(csvPath, pages, "csv");

  const json = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const csv = fs.readFileSync(csvPath, "utf8");
  assert.equal(json[0].pageName, "Acme Dental Clinic");
  assert.match(csv, /page_name,facebook_page_url/);
  assert.match(csv, /followers_count,followers_number/);
  assert.equal(pageExportRow(pages[0]).website, "https://acme.example");
  assert.equal(pageExportRow(pages[0]).followers_number, 4500);
  assert.equal(pageExportRow(pages[0]).likes_number, 3000);
});
