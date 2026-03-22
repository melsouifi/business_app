const  removeDuplicateUrls = (data)=> {
  const seen = new Set(); // store all seen URLs globally

  const cleaned = data
    .map(obj => {
      // make sure allUrls exists and is an array
      if (!Array.isArray(obj.allUrls)) return obj;

      // remove duplicates inside the same object first
      const uniqueInside = [...new Set(obj.allUrls)];

      // now filter out global duplicates
      const uniqueGlobal = uniqueInside.filter(url => {
        if (seen.has(url)) return false;
        seen.add(url);
        return true;
      });

      // return new object with cleaned URLs
      return { ...obj, allUrls: uniqueGlobal };
    })
    // finally, remove any object that has no URLs left
    .filter(obj => obj.allUrls && obj.allUrls.length > 0);

  return cleaned;
}

module.exports = removeDuplicateUrls;