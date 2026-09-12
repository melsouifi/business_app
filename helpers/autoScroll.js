const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readLimit(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function stopError() {
  return new Error("Scraping stopped by user.");
}

async function sleepInterruptibly(ms, shouldStop) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (shouldStop?.()) throw stopError();
    await sleep(Math.min(250, deadline - Date.now()));
  }
}

module.exports = async (page, selector, options = {}) => {
  const maxScrolls = readLimit(options.maxScrolls, 40, 1, 500);
  const stableLimit = readLimit(options.stableLimit, 2, 1, 20);
  const delayMinMs = readLimit(options.delayMinMs, 450, 100, 10000);
  const delayMaxMs = readLimit(options.delayMaxMs, 850, delayMinMs, 15000);
  const shouldStop = typeof options.shouldStop === "function" ? options.shouldStop : () => false;

  let lastHeight = 0;
  let lastTop = 0;
  let lastResultCount = 0;
  let stableCount = 0;
  let scrolls = 0;

  for (; scrolls < maxScrolls; scrolls += 1) {
    if (shouldStop()) throw stopError();

    const metrics = await page
      .evaluate((targetSelector) => {
        const box = document.querySelector(targetSelector);
        if (!box) return { missing: true };

        const previousTop = box.scrollTop;
        const previousHeight = box.scrollHeight;
        box.scrollBy(0, Math.max(box.clientHeight * 1.8, 1200));
        const resultCount = document.querySelectorAll(
          'a.hfpxzc[href], a[href*="/maps/place/"], a[href*="google.com/maps/place/"]'
        ).length;

        const endMarker = Array.from(document.querySelectorAll('[role="status"], span, div'))
          .slice(0, 800)
          .some((el) => /you'?ve reached the end|end of results|no more results/i.test(el.innerText || el.textContent || ""));

        return {
          missing: false,
          previousTop,
          previousHeight,
          top: box.scrollTop,
          height: box.scrollHeight,
          clientHeight: box.clientHeight,
          resultCount,
          atBottom: box.scrollTop + box.clientHeight >= box.scrollHeight - 16,
          endMarker,
        };
      }, selector)
      .catch(() => ({ missing: true }));

    if (metrics.missing) {
      return { missing: true, scrolls, stableCount };
    }

    const moved = metrics.top !== lastTop;
    const grew = metrics.height !== lastHeight;
    const foundMoreResults = metrics.resultCount !== lastResultCount;
    if (!moved && !grew && !foundMoreResults) stableCount += 1;
    else stableCount = 0;

    lastTop = metrics.top;
    lastHeight = metrics.height;
    lastResultCount = metrics.resultCount;

    options.onScroll?.({ ...metrics, scrolls: scrolls + 1, stableCount });

    if (metrics.endMarker || (metrics.atBottom && stableCount >= stableLimit)) break;

    const waitMs = delayMinMs + Math.random() * (delayMaxMs - delayMinMs);
    await sleepInterruptibly(waitMs, shouldStop);
  }

  return { missing: false, scrolls, stableCount };
};
