const { contextBridge, ipcRenderer, webUtils } = require("electron");

function replaceListener(channel, callback) {
    ipcRenderer.removeAllListeners(channel);
    const listener = (_event, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
}

function safeIpcValue(value, seen = new WeakSet()) {
    if (value === null) return null;
    if (value === undefined || typeof value === "function" || typeof value === "symbol") return undefined;
    if (typeof value === "bigint") return value.toString();
    if (typeof value !== "object") return value;
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : "";
    if (Buffer.isBuffer(value)) return value;
    if (ArrayBuffer.isView(value)) return Array.from(value);
    if (value instanceof ArrayBuffer) return Array.from(new Uint8Array(value));
    if (seen.has(value)) return null;
    seen.add(value);

    if (Array.isArray(value)) {
        const items = value.map((item) => {
            const next = safeIpcValue(item, seen);
            return next === undefined ? null : next;
        });
        seen.delete(value);
        return items;
    }

    if (value instanceof Set) {
        const items = Array.from(value, (item) => {
            const next = safeIpcValue(item, seen);
            return next === undefined ? null : next;
        });
        seen.delete(value);
        return items;
    }

    if (value instanceof Map) {
        const mapped = {};
        for (const [key, entry] of value.entries()) {
            const next = safeIpcValue(entry, seen);
            if (next !== undefined) mapped[String(key)] = next;
        }
        seen.delete(value);
        return mapped;
    }

    const output = {};
    for (const [key, entry] of Object.entries(value)) {
        const next = safeIpcValue(entry, seen);
        if (next !== undefined) output[key] = next;
    }
    seen.delete(value);
    return output;
}

contextBridge.exposeInMainWorld("electronAPI", {
  startScraping: (params) => ipcRenderer.send("start-scraping-optimized", params),
  onScrapingResult: (callback) => replaceListener("scraping-result", callback),
  onTrialLimitReached: (callback) => replaceListener("trial-limit-reached", callback),
  requestPartialResult: () => ipcRenderer.send("request-partial-result"),
 stopScraping: () => ipcRenderer.send("stop-scraping"),
  scrapeWebsites: (urls, options = {}) => ipcRenderer.invoke("scrape-websites", safeIpcValue({ rows: urls, ...options })),
   scrapeReviews: (urls) => ipcRenderer.invoke("scrape-reviews", urls),
   onScrapingProgress: (callback) => replaceListener("scraping-progress", callback),
  onCurrentData: (callback) =>
    replaceListener("current-data", callback),
    notifyReady: () => ipcRenderer.send("renderer-ready"),
    // Sending data to Main
getFilePath: (file) => {
        if (!file) return null;
        
        // This check prevents the 'is not defined' error if version is too old
        if (typeof webUtils !== 'undefined' && webUtils.getPathForFile) {
            return webUtils.getPathForFile(file);
        }
        
        // Fallback for older versions (only works if sandbox is disabled)
        console.warn("webUtils not found, falling back to file.path");
        return file.path || null;
    },
  startWhatsApp: (data) => ipcRenderer.send('start-whatsapp', safeIpcValue(data || {})),
    openMediaDialog: () => ipcRenderer.invoke('open-media-dialog'),
    whatsappLoadChats: (args) => ipcRenderer.invoke('whatsapp-load-chats', safeIpcValue(args || {})),
    whatsappDisconnect: () => ipcRenderer.invoke('whatsapp-disconnect'),

    // ✅ Remove old listener before adding new — prevents stacking across sends
    onQRUpdate: (cb) => {
        ipcRenderer.removeAllListeners('whatsapp-qr');
        ipcRenderer.on('whatsapp-qr', cb);
    },
    onWhatsAppLoading: (cb) => replaceListener('whatsapp-loading', cb),
    onWhatsAppChats: (cb) => replaceListener('whatsapp-chats', cb),
    onProgressUpdate: (cb) => {
        ipcRenderer.removeAllListeners('whatsapp-progress');
        ipcRenderer.on('whatsapp-progress', cb);
    },
    onTaskFinished: (cb) => {
        ipcRenderer.removeAllListeners('whatsapp-finished');
        ipcRenderer.on('whatsapp-finished', cb);
    },
    onError: (cb) => {
        ipcRenderer.removeAllListeners('whatsapp-error');
        ipcRenderer.on('whatsapp-error', cb);
    },
    onWhatsAppError: (cb) => {
    ipcRenderer.removeAllListeners('whatsapp-error');
    ipcRenderer.on('whatsapp-error', cb);
},

    saveCredentials: (creds) => ipcRenderer.invoke('save-email-credentials', creds),
loadCredentials: () => ipcRenderer.invoke('load-email-credentials'),
openAnyFileDialog: () => ipcRenderer.invoke('open-any-file-dialog'),
startEmailCampaign: (data) => ipcRenderer.send('start-email-campaign', data),
onEmailProgress: (cb) => {
    ipcRenderer.removeAllListeners('email-progress');
    ipcRenderer.on('email-progress', cb);
},
onEmailFinished: (cb) => {
    ipcRenderer.removeAllListeners('email-finished');
    ipcRenderer.on('email-finished', cb);
},
onEmailError: (cb) => {
    ipcRenderer.removeAllListeners('email-error');
    ipcRenderer.on('email-error', cb);
},

getLogPath: () => ipcRenderer.invoke('get-log-path'),
readLog: () => ipcRenderer.invoke('read-log'),
openLogFolder: () => ipcRenderer.invoke('open-log-folder'),
testLog: () => ipcRenderer.invoke('test-log'),

facebookCheckSession: (args) => ipcRenderer.invoke('facebook-check-session', args),
facebookLogin: (args) => ipcRenderer.invoke('facebook-login', args),
facebookOpenManualLogin: (args) => ipcRenderer.invoke('facebook-open-manual-login', safeIpcValue(args || {})),
facebookOpen: (url) => ipcRenderer.invoke('facebook-open', url),
facebookLogout: () => ipcRenderer.invoke('facebook-logout'),
facebookLoadProfiles: () => ipcRenderer.invoke('facebook-load-profiles'),
facebookSaveProfiles: (profiles) => ipcRenderer.invoke('facebook-save-profiles', profiles),
facebookRemoveProfiles: (ids) => ipcRenderer.invoke('facebook-remove-profiles', ids),
facebookOpenProfileImportDialog: () => ipcRenderer.invoke('facebook-open-profile-import-dialog'),
facebookOpenMediaDialog: () => ipcRenderer.invoke('facebook-open-media-dialog'),
facebookImportProfiles: (filePaths) => ipcRenderer.invoke('facebook-import-profiles', filePaths),
facebookExportProfiles: (args) => ipcRenderer.invoke('facebook-export-profiles', safeIpcValue(args || {})),
facebookExportPages: (args) => ipcRenderer.invoke('facebook-export-pages', safeIpcValue(args || {})),
facebookExportMarketplaceListings: (args) => ipcRenderer.invoke('facebook-export-marketplace-listings', safeIpcValue(args || {})),
facebookStartCollection: (args) => ipcRenderer.send('facebook-start-collection', safeIpcValue(args || {})),
facebookStopCollection: () => ipcRenderer.invoke('facebook-stop-collection'),
facebookStartPageSearch: (args) => ipcRenderer.send('facebook-start-page-search', safeIpcValue(args || {})),
facebookStopPageSearch: () => ipcRenderer.invoke('facebook-stop-page-search'),
facebookStartMarketplaceSearch: (args) => ipcRenderer.send('facebook-start-marketplace-search', safeIpcValue(args || {})),
facebookStopMarketplaceSearch: () => ipcRenderer.invoke('facebook-stop-marketplace-search'),
facebookSendMessages: (args) => ipcRenderer.send('facebook-send-messages', safeIpcValue(args || {})),
facebookStopMessaging: () => ipcRenderer.invoke('facebook-stop-messaging'),
onFacebookLoginStatus: (cb) => replaceListener('facebook-login-status', cb),
onFacebookCollectionProgress: (cb) => replaceListener('facebook-collection-progress', cb),
onFacebookCollectionResult: (cb) => replaceListener('facebook-collection-result', cb),
onFacebookPageSearchProgress: (cb) => replaceListener('facebook-page-search-progress', cb),
onFacebookPageSearchResult: (cb) => replaceListener('facebook-page-search-result', cb),
onFacebookMarketplaceProgress: (cb) => replaceListener('facebook-marketplace-progress', cb),
onFacebookMarketplaceResult: (cb) => replaceListener('facebook-marketplace-result', cb),
onFacebookMessageProgress: (cb) => replaceListener('facebook-message-progress', cb),
onFacebookMessageResult: (cb) => replaceListener('facebook-message-result', cb),
whatsappCrm: (action, args) => ipcRenderer.invoke('whatsapp-crm', safeIpcValue({ action, args })),
onWhatsAppCrmUpdate: (cb) => replaceListener('whatsapp-crm-update', cb),
onWhatsAppCrmOpenConversation: (cb) => replaceListener('whatsapp-crm-open-conversation', cb),
openExternal: (url) => ipcRenderer.invoke('open-external', url),
});

