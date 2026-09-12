async function readMapResultUrls(page, selectors) {
  return page.evaluate((sel) => {
    const resultsRoot = document.querySelector(sel.resultsBox);
    const sourceRoot = resultsRoot || document;
    const hrefs = Array.from(
      sourceRoot.querySelectorAll(
        [
          "a.hfpxzc[href]",
          'a[href*="/maps/place/"]',
          'a[href*="google.com/maps/place/"]',
          'a[href*="maps?cid="]',
          'a[href*="!1s"]',
          'a[href*="!16s"]',
        ].join(",")
      )
    )
      .map((anchor) => anchor.href)
      .filter(Boolean)
      .filter((href) => /\/maps\/place\/|[?&]cid=|!1s|!16s/i.test(href));

    if (!resultsRoot && document.querySelector(sel.placeName) && /\/maps\/place\//i.test(location.href)) {
      hrefs.push(location.href);
    }

    return Array.from(new Set(hrefs));
  }, selectors);
}

module.exports = {
  readMapResultUrls,
};
