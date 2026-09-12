const createFacebookSession = require("./facebookSession");
const { collectMembers } = require("./facebookMembers");
const { collectFacebookPages } = require("./facebookPageSearch");
const { sendMessages } = require("./facebookMessaging");
const { dedupePages, exportPages } = require("./facebookPages");
const {
  dedupeProfiles,
  exportProfiles,
  importProfiles,
} = require("./facebookProfiles");

function createFacebookService({ userDataPath, chromePath, log }) {
  const session = createFacebookSession({ userDataPath, chromePath, log });

  const collectionState = {
    active: false,
    stopRequested: false,
  };

  const messagingState = {
    active: false,
    stopRequested: false,
  };

  const pageSearchState = {
    active: false,
    stopRequested: false,
  };

  async function startCollection(args, onProgress) {
    if (collectionState.active) {
      throw new Error("A Facebook member collection is already running.");
    }

    collectionState.active = true;
    collectionState.stopRequested = false;

    try {
      return await collectMembers({
        session,
        ...args,
        onProgress,
        shouldStop: () => collectionState.stopRequested,
        log,
      });
    } finally {
      collectionState.active = false;
    }
  }

  function stopCollection() {
    collectionState.stopRequested = true;
    log.info("Facebook member collection stop requested");
    return { success: true };
  }

  async function startMessaging(args, onProgress) {
    if (messagingState.active) {
      throw new Error("Facebook messaging is already running.");
    }

    messagingState.active = true;
    messagingState.stopRequested = false;

    try {
      return await sendMessages({
        session,
        ...args,
        onProgress,
        shouldStop: () => messagingState.stopRequested,
        log,
      });
    } finally {
      messagingState.active = false;
    }
  }

  function stopMessaging() {
    messagingState.stopRequested = true;
    log.info("Facebook messaging stop requested");
    return { success: true };
  }

  async function startPageSearch(args, onProgress) {
    if (pageSearchState.active) {
      throw new Error("A Facebook Page search is already running.");
    }

    pageSearchState.active = true;
    pageSearchState.stopRequested = false;

    try {
      return await collectFacebookPages({
        session,
        ...args,
        onProgress,
        shouldStop: () => pageSearchState.stopRequested,
        log,
      });
    } finally {
      pageSearchState.active = false;
    }
  }

  function stopPageSearch() {
    pageSearchState.stopRequested = true;
    log.info("Facebook Page search stop requested");
    return { success: true };
  }

  return {
    checkSession: (args) => session.checkSession(args),
    close: () => session.close(),
    exportPages: (filePath, pages, format) => exportPages(filePath, pages, format),
    exportProfiles: (filePath, profiles, format) => exportProfiles(filePath, profiles, format),
    importProfiles: (filePaths) => importProfiles(userDataPath, filePaths),
    login: (args) => session.login(args),
    logout: () => session.logout(),
    openFacebook: (url) => (url ? session.openUrl(url) : session.openFacebook()),
    readProfiles: () => [],
    removeProfiles: () => [],
    replaceProfiles: (profiles) => dedupeProfiles(profiles || []),
    startCollection,
    startPageSearch,
    startMessaging,
    stopCollection,
    stopPageSearch,
    stopMessaging,
    replacePages: (pages) => dedupePages(pages || []),
    upsertProfiles: (profiles) => {
      const normalized = dedupeProfiles(profiles || []);
      return { profiles: normalized, added: normalized.length, updated: 0, duplicates: 0 };
    },
  };
}

module.exports = createFacebookService;
