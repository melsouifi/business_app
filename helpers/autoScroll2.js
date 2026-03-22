module.exports = async (page, selector) => {
  await page.evaluate(async (selector) => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    await delay(500);

    const box = document.querySelector(selector);
    if (!box) {
      console.log("❌ Scroll container not found");
      return;
    }

    let lastHeight = 0;
    let stableCycles = 0;

    // Scroll until Google Maps stops loading new results
    while (true) {

      // Scroll down
      box.scrollTo(0, box.scrollHeight);
      await delay(1500 + Math.random() * 800); // human-like delay

      const newHeight = box.scrollHeight;

      // Check end-of-results indicators used by Google Maps
      const end1 = document.querySelector('[role="status"]'); // sometimes shows "You've reached the end"
      const end2 = [...document.querySelectorAll("span")].find(el => 
        el.innerText.includes("You've reached the end") ||
        el.innerText.includes("end of results")
      );

      if (end1 || end2) {
        console.log("✔️ reached end marker");
        break;
      }

      // No change in height = no more results
      if (newHeight === lastHeight) {
        stableCycles++;
      } else {
        stableCycles = 0;
        lastHeight = newHeight;
      }

      // If stable for 5 cycles → assume no more content
      if (stableCycles >= 5) {
        console.log("✔️ No more results after multiple stable cycles");
        break;
      }
    }
  }, selector);
};
