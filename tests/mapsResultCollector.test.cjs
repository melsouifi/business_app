const test = require("node:test");
const assert = require("node:assert/strict");

const { collectMapResultUrls } = require("../scrapers/mapsResultCollector");

test("Maps result collector accumulates place URLs across scroll passes", async () => {
  const urls = [
    "https://www.google.com/maps/place/Alpha/@30.1,31.1,17z",
    "https://www.google.com/maps/place/Bravo/@30.2,31.2,17z",
    "https://www.google.com/maps/place/Charlie/@30.3,31.3,17z",
    "https://www.google.com/maps/place/Delta/@30.4,31.4,17z",
  ];
  const visibleUrlBatches = urls.map((url) => [url]);
  const progress = [];
  let urlReads = 0;
  let scrollCalls = 0;

  const fakePage = {
    evaluate: async (fn, arg) => {
      if (arg && typeof arg === "object" && arg.resultsBox) {
        if (!fn.toString().includes("resultsRoot")) return true;

        const batch = visibleUrlBatches[Math.min(urlReads, visibleUrlBatches.length - 1)];
        urlReads += 1;
        return batch;
      }

      if (typeof arg === "string") {
        scrollCalls += 1;
        return {
          missing: false,
          previousTop: (scrollCalls - 1) * 1000,
          previousHeight: 12000,
          top: scrollCalls * 1000,
          height: 12000,
          clientHeight: 900,
          resultCount: 1,
          atBottom: false,
          endMarker: false,
        };
      }

      return null;
    },
  };

  const result = await collectMapResultUrls(fakePage, {
    maxScrolls: 3,
    stableLimit: 8,
    initialWaitMs: 0,
    finalWaitMs: 0,
    scrollDelayMinMs: 100,
    scrollDelayMaxMs: 100,
    onScroll: (snapshot) => progress.push(snapshot),
  });

  assert.deepEqual(result.urls, urls);
  assert.equal(scrollCalls, 3);
  assert.equal(progress[progress.length - 1].urlCount, urls.length);
});
