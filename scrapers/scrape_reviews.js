const puppeteer = require("puppeteer-core");
const autoScroll = require("../helpers/autoScroll2");
const delay = require('../helpers/delay');
const { withQuietChromiumArgs } = require("../helpers/chromiumFlags");
const fs = require('fs')
const path = require('path')

function getChromePath() {
  const platform = process.platform;

  if (platform === "win32") {
    const windowsPaths = [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      path.join(
        process.env.LOCALAPPDATA || "",
        "Google\\Chrome\\Application\\chrome.exe"
      ),
    ];
    return windowsPaths.find((p) => fs.existsSync(p)) || null;
  }

  if (platform === "darwin") {
    const macPaths = [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta",
      "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    ];
    return macPaths.find((p) => fs.existsSync(p)) || null;
  }

  return null; // Linux user — fallback to bundled Chromium
}

const chromePath = getChromePath();

// -------- Browser Launcher (Unified) -------- //

async function launchBrowser({ headless }) {
  if (chromePath) {
    console.log("Using system Chrome:", chromePath);
    return await puppeteer.launch({
      executablePath: chromePath,
      headless,
      args: withQuietChromiumArgs(["--no-sandbox", "--disable-setuid-sandbox"]),
    });
  }

  console.log("⚠ No Chrome detected — using bundled Chromium.");

  return await puppeteer.launch({
    headless,
    args: withQuietChromiumArgs(["--no-sandbox", "--disable-setuid-sandbox"]),
  });
}

module.exports = getAllReviews = async (urls) => {
    const allData = [];
  try {
    const browser =  await launchBrowser({ headless: 'new' });
    const page = await browser.newPage();
    await page.goto("https://www.google.com/maps");
    await delay(5);

    //choose english language
    try {
      await page.click('div[role="search"] button');
    } catch (e) {
      console.log('error here ');
    }

    await delay(3);
    await page.click('button[jsaction="settings.languages"]');
    await delay(3);
    await page.evaluate(() => {
      document.querySelectorAll("a")[11].classList.add("english");
    });
    await page.click("a.english");

    await delay(3);

    for(let i = 0; i < urls.length; i++){
      console.log('url', urls[i])

    await page.goto(urls[i]);
    await delay(5)
    // reviews button
    await page.evaluate(() => {
      document
        .querySelectorAll('.hh2c6[role="tab"]')[1]
        .classList.add("reviews-button");
    });
    await page.click(".reviews-button");
    await delay(2);
    await autoScroll(
      page,
      'div.m6QErb.WNBkOb[role="main"] .m6QErb.DxyBCb.kA9KIf.dS8AEf'
    );

    const allReviews = await page.evaluate(async () => {
      const boxSelector = document.querySelector(
        'div.m6QErb.WNBkOb[role="main"] .m6QErb.DxyBCb.kA9KIf.dS8AEf'
      );
      const allReviewsData = [];
      const reviewContainers = document.querySelectorAll(
        ".jftiEf.fontBodyMedium"
      );

      for (let i = 0; i < reviewContainers.length; i++) {
        let userName;
        try {
          userName = reviewContainers[i]
            .querySelector("button.al6Kxe")
            .querySelector(".d4r55")
            .textContent.trim();
        } catch (e) {
          userName = "";
        }

        let userProfileLink;
        try {
          userProfileLink =
            reviewContainers[i].querySelector("button.al6Kxe").dataset.href;
        } catch (e) {
          userProfileLink = "";
        }

        let userRating;
        try {
          userRating = reviewContainers[i]
            .querySelector(".kvMYJc")
            .attributes["aria-label"].value.trim();
        } catch (e) {
          userRating = "";
        }

        let reviewDate;
        try {
          reviewDate = reviewContainers[i]
            .querySelector(".rsqaWe")
            .textContent.trim();
        } catch (e) {
          reviewDate = "";
        }

        let reviewContent;
        try {
          reviewContent = reviewContainers[i]
            .querySelector(".wiI7pd")
            .textContent.trim();
        } catch (e) {
          reviewContent = "";
        }

        allReviewsData.push({
          ["User Name"]: userName,
          ["User Rating"]: userRating,
          ["Profile Link"]: userProfileLink,
          ["Review Date"]: reviewDate,
          ["Review Content"]: reviewContent,
        });
      }

      while (
        boxSelector.offsetHeight + boxSelector.scrollTop <
        boxSelector.scrollHeight
      ) {
        boxSelector.scroll({
          top: boxSelector.scrollHeight + 50,
        });
      }
      return allReviewsData;
    });

    await autoScroll(
      page,
      'div.m6QErb.WNBkOb[role="main"] .m6QErb.DxyBCb.kA9KIf.dS8AEf'
    );
    await delay(3);
 

    allData.push({
        map_url: urls[i],
        reviews:allReviews
    });

    }
    return allData;
  } catch (e) {
    console.error("Error while scraping:", e);
    return [];
  }
};

/*

  'https://www.google.com/maps/place/Five+Guys,+253+W+42nd+St,+New+York,+NY+10036,+United+States/data=!4m2!3m1!1s0x89c25854a455ae87:0xfe858f6fb775e8ac?utm_source=mstt_1&entry=gps&coh=192189&g_ep=CAESBzI1LjM1LjAYACCIJyqZASw5NDI1OTU1MCw5NDI2NzcyNyw5NDI4NDUxMSw5NDIyMzI5OSw5NDIxNjQxMyw5NDI4MDU3Niw5NDIxMjQ5Niw5NDI2MDAzNiw5NDIwNzM5NCw5NDIwNzUwNiw5NDIwODUwNiw5NDIxNzUyMyw5NDIxODY1Myw5NDIyOTgzOSw0NzA4NDM5Myw5NDIxMzIwMCw5NDI1ODMyNUICUEs%3D&skid=f2e888eb-d2a8-48ea-9ccc-89f5b84edde7&hl=en'
*/
