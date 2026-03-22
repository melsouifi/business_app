const delay = require("../helpers/delay");

const mapsLang = async(page)=>{
    try {
      await delay(3)
        await page.click('div[role="search"] button');
      } catch (e) {
        console.log("⚠️ Error selecting search language:", e);
      }

      await delay(3);
      await page.click('button[jsaction="settings.languages"]');
      await delay(3);

      await page.evaluate(() => {
        document.querySelectorAll("a")[11].classList.add("english");
      });

      await page.click("a.english");
      await delay(3);

}
module.exports = mapsLang