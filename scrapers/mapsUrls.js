// this should take all country => states => cities and search term and return all maps urls 
const puppeteer = require("puppeteer-core");
const selectors = require("./selectors");
const delay = require("../helpers/delay");

const mapsUrl = async(page, searchQuery)=>{
    await page.evaluate((selector) => {
  document.querySelector(selector).value = "";
}, selectors.searchInput);

      // ✅ Start search
        await page.type(selectors.searchInput, searchQuery);
        await page.keyboard.press('Enter');

        // await page.click(selectors.searchButton);
        await delay(3);
     

        const mapsUrl = page.url();
     //   console.log(mapsUrl)

        return mapsUrl


}

module.exports = mapsUrl