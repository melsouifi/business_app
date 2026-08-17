const { contextBridge, ipcRenderer, webUtils } = require("electron");

function replaceListener(channel, callback) {
    ipcRenderer.removeAllListeners(channel);
    ipcRenderer.on(channel, (_event, data) => callback(data));
}

contextBridge.exposeInMainWorld("electronAPI", {
  startScraping: (params) => ipcRenderer.send("start-scraping", params),
  onScrapingResult: (callback) => ipcRenderer.on("scraping-result", (_, data) => callback(data)),
  requestPartialResult: () => ipcRenderer.send("request-partial-result"),
 stopScraping: () => ipcRenderer.send("stop-scraping"),
  scrapeWebsites: (urls) => ipcRenderer.invoke("scrape-websites", urls),
   scrapeReviews: (urls) => ipcRenderer.invoke("scrape-reviews", urls),
   onScrapingProgress: (callback) => ipcRenderer.on("scraping-progress", (_, progress) => callback(progress)),
     onCurrentData: (callback) =>
    ipcRenderer.on("current-data", (_, data) => callback(data)),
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
  startWhatsApp: (data) => ipcRenderer.send('start-whatsapp', data),
    openMediaDialog: () => ipcRenderer.invoke('open-media-dialog'),

    // ✅ Remove old listener before adding new — prevents stacking across sends
    onQRUpdate: (cb) => {
        ipcRenderer.removeAllListeners('whatsapp-qr');
        ipcRenderer.on('whatsapp-qr', cb);
    },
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
facebookOpen: (url) => ipcRenderer.invoke('facebook-open', url),
facebookLogout: () => ipcRenderer.invoke('facebook-logout'),
facebookLoadProfiles: () => ipcRenderer.invoke('facebook-load-profiles'),
facebookSaveProfiles: (profiles) => ipcRenderer.invoke('facebook-save-profiles', profiles),
facebookRemoveProfiles: (ids) => ipcRenderer.invoke('facebook-remove-profiles', ids),
facebookOpenProfileImportDialog: () => ipcRenderer.invoke('facebook-open-profile-import-dialog'),
facebookOpenMediaDialog: () => ipcRenderer.invoke('facebook-open-media-dialog'),
facebookImportProfiles: (filePaths) => ipcRenderer.invoke('facebook-import-profiles', filePaths),
facebookExportProfiles: (args) => ipcRenderer.invoke('facebook-export-profiles', args),
facebookStartCollection: (args) => ipcRenderer.send('facebook-start-collection', args),
facebookStopCollection: () => ipcRenderer.invoke('facebook-stop-collection'),
facebookSendMessages: (args) => ipcRenderer.send('facebook-send-messages', args),
facebookStopMessaging: () => ipcRenderer.invoke('facebook-stop-messaging'),
onFacebookLoginStatus: (cb) => replaceListener('facebook-login-status', cb),
onFacebookCollectionProgress: (cb) => replaceListener('facebook-collection-progress', cb),
onFacebookCollectionResult: (cb) => replaceListener('facebook-collection-result', cb),
onFacebookMessageProgress: (cb) => replaceListener('facebook-message-progress', cb),
onFacebookMessageResult: (cb) => replaceListener('facebook-message-result', cb),
openExternal: (url) => ipcRenderer.invoke('open-external', url),
});

