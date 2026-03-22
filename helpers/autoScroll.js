module.exports = async (page, selector) => {
  await page.evaluate(async (selector) => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    await delay(3)
    const box = document.querySelector(selector);
    if (!box) {
      console.log('no box');
      return;
    }

    let lastHeight = 0;
    let stableCount = 0;

    // Try up to 40 scroll cycles (tweak this if needed)
    for (let i = 0; i < 40; i++) {
      console.log(i)
      box.scrollTo(0, box.scrollHeight + 1000);
      await delay(2000 + Math.random() * 1000); // random human-like delay

      const newHeight = box.scrollHeight;

      // Check if height changed (new results loaded)
      if (newHeight === lastHeight) {
        stableCount++;
      } else {
        stableCount = 0;
        lastHeight = newHeight;
      }

      // Stop if no new results appeared for 3 consecutive cycles
      if (stableCount >= 3) {
        break;
      }
    }

  }, selector);
};
