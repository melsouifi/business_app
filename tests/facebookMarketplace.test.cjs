const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  dedupeMarketplaceListings,
  exportMarketplaceListings,
  marketplaceListingExportRow,
  normalizeMarketplaceListing,
  normalizeMarketplaceListingUrl,
  parseMarketplacePrice,
} = require("../scrapers/facebook/facebookMarketplace");
const { __private } = require("../scrapers/facebook/facebookMarketplaceSearch");

test("Marketplace URL normalizer accepts item URLs and strips tracking", () => {
  assert.equal(
    normalizeMarketplaceListingUrl("https://m.facebook.com/marketplace/cairo/item/123456789012345/?ref=search&__tn__=abc"),
    "https://www.facebook.com/marketplace/item/123456789012345"
  );
  assert.equal(
    normalizeMarketplaceListingUrl("/marketplace/item/998877665544332/?referral_code=null"),
    "https://www.facebook.com/marketplace/item/998877665544332"
  );
  assert.equal(normalizeMarketplaceListingUrl("https://www.facebook.com/marketplace/search/?query=bike"), "");
});

test("Marketplace prices parse display, number, and currency", () => {
  assert.deepEqual(parseMarketplacePrice("EGP 12,500"), {
    price: "EGP 12,500",
    priceNumber: 12500,
    currency: "EGP",
  });
  assert.deepEqual(parseMarketplacePrice("$1,200"), {
    price: "$1,200",
    priceNumber: 1200,
    currency: "USD",
  });
  assert.deepEqual(parseMarketplacePrice("Free"), {
    price: "Free",
    priceNumber: 0,
    currency: "",
  });
});

test("Marketplace search candidate collection deduplicates listing URLs", () => {
  const rows = __private.collectMarketplaceCandidates(
    [
      {
        href: "https://www.facebook.com/marketplace/item/123456789012345/?ref=search",
        text: "Vintage Sofa\nEGP 12,500\nListed 2 days ago in Cairo, Egypt",
        containerText: "Vintage Sofa\nEGP 12,500\nListed 2 days ago in Cairo, Egypt",
        images: [{ src: "https://scontent.fcai1-1.fna.fbcdn.net/sofa.jpg" }],
      },
      {
        href: "https://m.facebook.com/marketplace/cairo/item/123456789012345/",
        text: "Duplicate sofa",
        containerText: "Duplicate sofa",
        images: [],
      },
      {
        href: "https://www.facebook.com/marketplace/search/?query=sofa",
        text: "Search",
        containerText: "Search",
        images: [],
      },
    ],
    { query: "sofa", location: "cairo", sourceSearchUrl: "https://www.facebook.com/marketplace/search/?query=sofa" }
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].listingUrl, "https://www.facebook.com/marketplace/item/123456789012345");
  assert.equal(rows[0].title, "Vintage Sofa");
  assert.equal(rows[0].priceNumber, 12500);
  assert.equal(rows[0].location, "Cairo, Egypt");
});

test("Marketplace snapshot parser extracts public listing fields", () => {
  const snapshot = {
    url: "https://www.facebook.com/marketplace/item/123456789012345",
    title: "Vintage Sofa | Facebook Marketplace",
    h1: "Vintage Sofa",
    metaTitle: "Vintage Sofa | Facebook Marketplace",
    metaDescription: "Solid wood frame with new fabric.",
    metaImage: "https://scontent.fcai1-1.fna.fbcdn.net/sofa-og.jpg",
    visibleText: "",
    lines: [
      "Vintage Sofa",
      "EGP 12,500",
      "Listed 2 days ago in Cairo, Egypt",
      "Details",
      "Condition",
      "Used - Good",
      "Category",
      "Furniture",
      "Description",
      "Solid wood frame with new fabric.",
      "Seller information",
      "Jane Doe",
    ],
    anchors: [
      { href: "https://www.facebook.com/jane.doe?ref=marketplace", text: "Jane Doe", label: "" },
    ],
    images: [
      { src: "https://scontent.fcai1-1.fna.fbcdn.net/sofa.jpg", alt: "Vintage Sofa", width: 640, height: 480 },
    ],
  };

  const listing = __private.parseMarketplaceSnapshot(
    snapshot,
    { listingUrl: "https://www.facebook.com/marketplace/item/123456789012345" },
    { query: "sofa", location: "cairo" }
  );

  assert.equal(listing.title, "Vintage Sofa");
  assert.equal(listing.listingId, "123456789012345");
  assert.equal(listing.price, "EGP 12,500");
  assert.equal(listing.priceNumber, 12500);
  assert.equal(listing.location, "Cairo, Egypt");
  assert.equal(listing.sellerName, "Jane Doe");
  assert.equal(listing.sellerUrl, "https://www.facebook.com/jane.doe");
  assert.equal(listing.condition, "Used - Good");
  assert.equal(listing.category, "Furniture");
  assert.equal(listing.description, "Solid wood frame with new fabric.");
  assert.equal(listing.mainImageUrl, "https://scontent.fcai1-1.fna.fbcdn.net/sofa-og.jpg");
});

test("Marketplace dedupe merges duplicate listings without losing fields", () => {
  const rows = dedupeMarketplaceListings([
    {
      title: "Vintage Sofa",
      listingUrl: "https://www.facebook.com/marketplace/item/123456789012345",
      price: "EGP 12,500",
    },
    {
      title: "Vintage Sofa - Excellent",
      listingUrl: "https://m.facebook.com/marketplace/cairo/item/123456789012345/",
      sellerName: "Jane Doe",
    },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, "Vintage Sofa - Excellent");
  assert.equal(rows[0].price, "EGP 12,500");
  assert.equal(rows[0].sellerName, "Jane Doe");
});

test("Marketplace CSV and JSON exports write normalized listing data", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-marketplace-"));
  const jsonPath = path.join(dir, "listings.json");
  const csvPath = path.join(dir, "listings.csv");
  const listings = [
    normalizeMarketplaceListing({
      title: "Vintage Sofa",
      listingUrl: "https://www.facebook.com/marketplace/item/123456789012345",
      price: "EGP 12,500",
      sellerName: "Jane Doe",
    }),
  ];

  exportMarketplaceListings(jsonPath, listings, "json");
  exportMarketplaceListings(csvPath, listings, "csv");

  const json = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const csv = fs.readFileSync(csvPath, "utf8");
  assert.equal(json[0].title, "Vintage Sofa");
  assert.match(csv, /title,facebook_marketplace_url/);
  assert.equal(marketplaceListingExportRow(listings[0]).price_number, 12500);
});
