const puppeteer = require("puppeteer-core");
// const { v4: uuidv4 } = require("uuid");
const selectors = require("./selectors");
const delay = require("../helpers/delay");
const autoScroll = require("../helpers/autoScroll");

const scrapeManyCities = async (page, data) => {
  

  try {
    //console.log('from scrape many cities' , data)
    // await page.goto("https://www.google.com/maps");
    //await delay(2);

    // // ✅ Choose English language
    // try {
    //   await page.click('div[role="search"] button');
    // } catch (e) {
    //   console.log("⚠️ Language select error:", e.message);
    // }

    // await delay(3);
    // await page.click('button[jsaction="settings.languages"]');
    // await delay(3);

    // await page.evaluate(() => {
    //   document.querySelectorAll("a")[11].classList.add("english");
    // });

    // await page.click("a.english");
    // await delay(3);

    // // ✅ Start search
    // await page.type(selectors.searchInput, searchQuery);
    // await page.click(selectors.searchButton);
    // await delay(3);

    // ✅ Scroll results
    await page.goto(data.mapUrl)
    await delay(4)
   await autoScroll(page, selectors.resultsBox);
   await delay(2)
    let allUrls = [];

    const manyResults = await page.evaluate(() => {
      return document.querySelectorAll("a.hfpxzc").length > 0;
    });

    if (manyResults) {
      allUrls = await page.evaluate(() => {
        const urls = Array.from(document.querySelectorAll("a.hfpxzc"));
        return urls.map((url) => url.href);
      });
    }
    data.allUrls = allUrls

    // ✅ Loop through all results
    // for (let j = 0; j < allUrls.length; j++) {
    //   await page.goto(allUrls[j], { waitUntil: "domcontentloaded" });
    //   await delay(2);

    //   let placeName = "";
    //   let mainImage = "";
    //   let category = "";
    //   let rating = "";
    //   let reviewsNumber = "";
    //   let fullAddress = "";
    //   let website = "";
    //   let phoneNumber = "";

    //   try {
    //     placeName = await page.$eval(selectors.placeName, (el) =>
    //       el.textContent.trim()
    //     );
    //   } catch {}

    //   try {
    //     mainImage = await page.$eval(selectors.mainImage, (el) =>
    //       el.src.trim()
    //     );
    //   } catch {}

    //   try {
    //     category = await page.$eval(".DkEaL", (el) => el.textContent.trim());
    //   } catch {}

    //   try {
    //     rating = await page.$eval(selectors.ratingsNumber, (el) =>
    //       el.textContent.trim().slice(0, 3)
    //     );
    //   } catch {}

    //   try {
    //     reviewsNumber = await page.$eval(selectors.ratingsNumber, (el) =>
    //       el.textContent.trim().match(/\(([^)]+)\)/)?.[1] || ""
    //     );
    //   } catch {}

    //   try {
    //     fullAddress = await page.$eval(selectors.fullAddress, (el) =>
    //       el.textContent.trim().replace(/^[^a-zA-Z0-9]+/, "")
    //     );
    //   } catch {}

    //   try {
    //     website = await page.$eval(selectors.website, (el) => el.href);
    //     if (website.includes("business.google.com")) website = "";
    //   } catch {}

    //   try {
    //     phoneNumber = await page.evaluate(() => {
    //       const sections = document.querySelectorAll("button.CsEnBe");
    //       for (const section of sections) {
    //         if (section.dataset.itemId?.includes("phone")) {
    //           return section.textContent.trim().replace(/^[^a-zA-Z0-9]+/, "");
    //         }
    //       }
    //       return "";
    //     });
    //   } catch {}

    //   const ldata = {
    //     ["Map Url"]: allUrls[j],
    //     ["Place Name"]: placeName,
    //     ["Category"]: category,
    //     ["Rating"]: rating,
    //     ["Number Of Reviews"]: reviewsNumber,
    //     ["Website"]: website,
    //     ["Phone Number"]: phoneNumber,
    //     ["Address"]: fullAddress,
    //     ["Main Image"]: mainImage,
    //     // ["Country"]: country || "",
    //     // ["State"]: state || "",
    //     // ["City"]: city || "",
    //     // ["_id"]: uuidv4(),
    //   };

    //   data.results.push(ldata);
    // }

    //await browser.close();
    //return allData;
  } catch (e) {
    //await browser.close();
    console.log("❌ scrapeManyCities error:", e);
   // return allData;
  }
};

module.exports = scrapeManyCities;
