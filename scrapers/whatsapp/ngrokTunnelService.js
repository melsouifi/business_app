const fs = require("fs");
const path = require("path");

const DEFAULT_WEBHOOK_PATH = "/webhooks/whatsapp";
const VALID_REGIONS = new Set(["", "us", "eu", "ap", "au", "sa", "jp", "in"]);

function nowIso() {
  return new Date().toISOString();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return clone(fallback);
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : clone(fallback);
  } catch (_) {
    return clone(fallback);
  }
}

function writeJsonFile(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function canUseSafeStorage(safeStorage) {
  try {
    return Boolean(safeStorage?.isEncryptionAvailable?.());
  } catch (_) {
    return false;
  }
}

function encryptSecret(value, safeStorage) {
  const text = String(value || "");
  if (!text) return null;
  if (canUseSafeStorage(safeStorage)) {
    return {
      type: "electron_safe_storage",
      value: safeStorage.encryptString(text).toString("base64"),
      updatedAt: nowIso(),
    };
  }
  return { type: "plain_backend_file", value: text, updatedAt: nowIso() };
}

function decryptSecret(entry, safeStorage) {
  if (!entry || !entry.value) return "";
  try {
    if (entry.type === "electron_safe_storage" && safeStorage?.decryptString) {
      return safeStorage.decryptString(Buffer.from(entry.value, "base64"));
    }
    if (entry.type === "plain_backend_file") return String(entry.value || "");
  } catch (_) {
    return "";
  }
  return "";
}

function sourceLabel(envValue, storedValue) {
  if (envValue) return "env";
  if (storedValue) return "stored";
  return "";
}

function defaultSettings() {
  return {
    region: "",
    domain: "",
    lastPublicUrl: "",
    lastWebhookUrl: "",
    lastStartedAt: null,
    lastStoppedAt: null,
    lastError: "",
    updatedAt: null,
  };
}

function defaultSecrets() {
  return {
    authtoken: null,
  };
}

function normalizeRegion(value) {
  const region = cleanText(value).toLowerCase();
  return VALID_REGIONS.has(region) ? region : "";
}

function normalizeDomain(value) {
  const text = cleanText(value);
  if (!text) return "";

  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    return cleanText(url.hostname).toLowerCase();
  } catch (_) {
    return text.replace(/^https?:\/\//i, "").split(/[/?#\s]/)[0].toLowerCase();
  }
}

function appendPath(baseUrl, nextPath = DEFAULT_WEBHOOK_PATH) {
  const url = new URL(baseUrl);
  const pathText = cleanText(nextPath) || DEFAULT_WEBHOOK_PATH;
  url.pathname = pathText.startsWith("/") ? pathText : `/${pathText}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

function targetBaseUrl(localWebhookUrl) {
  const localUrl = cleanText(localWebhookUrl);
  if (!localUrl) return "";
  const parsed = new URL(localUrl);
  return `${parsed.protocol}//${parsed.host}`;
}

function targetPath(localWebhookUrl) {
  try {
    const parsed = new URL(cleanText(localWebhookUrl));
    return parsed.pathname || DEFAULT_WEBHOOK_PATH;
  } catch (_) {
    return DEFAULT_WEBHOOK_PATH;
  }
}

function createNgrokTunnelService({
  userDataPath,
  safeStorage,
  log = console,
  ngrokFactory = () => require("@ngrok/ngrok"),
} = {}) {
  const dataDir = path.join(userDataPath || process.cwd(), "whatsapp_crm");
  const settingsPath = path.join(dataDir, "ngrok_tunnel.json");
  const secretsPath = path.join(dataDir, "ngrok_secrets.json");
  let listener = null;
  let startPromise = null;
  let runtime = {
    status: "stopped",
    publicUrl: "",
    webhookUrl: "",
    localUrl: "",
    startedAt: null,
    error: "",
  };

  function readSettings() {
    return {
      ...defaultSettings(),
      ...readJsonFile(settingsPath, defaultSettings()),
    };
  }

  function writeSettings(settings) {
    writeJsonFile(settingsPath, {
      ...defaultSettings(),
      ...(settings || {}),
      region: normalizeRegion(settings?.region),
      domain: normalizeDomain(settings?.domain),
    });
  }

  function readSecrets() {
    return {
      ...defaultSecrets(),
      ...readJsonFile(secretsPath, defaultSecrets()),
    };
  }

  function writeSecrets(secrets) {
    writeJsonFile(secretsPath, {
      ...defaultSecrets(),
      ...(secrets || {}),
    });
  }

  function resolveAuthToken() {
    const secrets = readSecrets();
    const envToken = cleanText(process.env.NGROK_AUTHTOKEN);
    const storedToken = decryptSecret(secrets.authtoken, safeStorage);
    return {
      value: envToken || storedToken,
      source: sourceLabel(envToken, storedToken),
      configured: Boolean(envToken || storedToken),
    };
  }

  function saveSettings(input = {}) {
    const current = readSettings();
    const next = {
      ...current,
      updatedAt: nowIso(),
    };
    const secrets = readSecrets();

    if (Object.prototype.hasOwnProperty.call(input, "region") && input.region !== undefined) {
      next.region = normalizeRegion(input.region);
    }
    if (Object.prototype.hasOwnProperty.call(input, "domain") && input.domain !== undefined) {
      next.domain = normalizeDomain(input.domain);
    }
    if (cleanText(input.authtoken)) {
      secrets.authtoken = encryptSecret(input.authtoken, safeStorage);
    }
    if (input.clearAuthtoken === true) {
      secrets.authtoken = null;
    }

    writeSecrets(secrets);
    writeSettings(next);
    return status();
  }

  function status() {
    const settings = readSettings();
    const auth = resolveAuthToken();
    const running = runtime.status === "running";
    return {
      provider: "ngrok",
      status: runtime.status,
      running,
      starting: runtime.status === "starting",
      configured: auth.configured,
      authtokenConfigured: auth.configured,
      authtokenSource: auth.source,
      region: settings.region,
      domain: settings.domain,
      publicUrl: running ? runtime.publicUrl : "",
      webhookUrl: running ? runtime.webhookUrl : "",
      localUrl: runtime.localUrl || "",
      startedAt: running ? runtime.startedAt : null,
      error: runtime.error || settings.lastError || "",
      lastPublicUrl: settings.lastPublicUrl || "",
      lastWebhookUrl: settings.lastWebhookUrl || "",
      lastStartedAt: settings.lastStartedAt || null,
      lastStoppedAt: settings.lastStoppedAt || null,
      secretsEncrypted: canUseSafeStorage(safeStorage),
    };
  }

  async function closeListener() {
    if (!listener) return;
    const current = listener;
    listener = null;
    if (typeof current.close === "function") {
      await current.close();
      return;
    }
    const ngrok = ngrokFactory();
    if (typeof ngrok.disconnect === "function") {
      await ngrok.disconnect();
    }
  }

  async function stop() {
    await closeListener();
    const settings = readSettings();
    runtime = {
      ...runtime,
      status: "stopped",
      publicUrl: "",
      webhookUrl: "",
      startedAt: null,
      error: "",
    };
    writeSettings({
      ...settings,
      lastStoppedAt: nowIso(),
      updatedAt: nowIso(),
    });
    return status();
  }

  async function start(input = {}) {
    if (startPromise) return startPromise;
    if (runtime.status === "running" && listener) return status();

    startPromise = (async () => {
      const localUrl = cleanText(input.localUrl);
      const addr = cleanText(input.addr) || targetBaseUrl(localUrl);
      if (!addr) throw new Error("The local WhatsApp webhook listener is not running.");

      saveSettings({
        authtoken: input.authtoken,
        region: input.region,
        domain: input.domain,
      });
      const auth = resolveAuthToken();
      if (!auth.value) throw new Error("Add an ngrok auth token before starting the tunnel.");

      await closeListener();
      runtime = {
        status: "starting",
        publicUrl: "",
        webhookUrl: "",
        localUrl: localUrl || addr,
        startedAt: null,
        error: "",
      };

      try {
        const settings = readSettings();
        const ngrok = ngrokFactory();
        const config = {
          addr,
          authtoken: auth.value,
          metadata: "Business Finder WhatsApp CRM webhook",
        };
        if (settings.region) config.region = settings.region;
        if (settings.domain) config.domain = settings.domain;

        listener = await ngrok.forward(config);
        const publicUrl = cleanText(typeof listener.url === "function" ? listener.url() : listener.url);
        if (!publicUrl) throw new Error("ngrok started but did not return a public URL.");

        const webhookPath = cleanText(input.webhookPath) || targetPath(localUrl);
        const webhookUrl = appendPath(publicUrl, webhookPath);
        const startedAt = nowIso();
        runtime = {
          status: "running",
          publicUrl,
          webhookUrl,
          localUrl: localUrl || addr,
          startedAt,
          error: "",
        };
        writeSettings({
          ...settings,
          lastPublicUrl: publicUrl,
          lastWebhookUrl: webhookUrl,
          lastStartedAt: startedAt,
          lastError: "",
          updatedAt: startedAt,
        });
        log.info?.("ngrok tunnel started:", { publicUrl, webhookUrl, addr });
        return status();
      } catch (err) {
        listener = null;
        const message = cleanText(err.message) || "ngrok tunnel failed to start.";
        runtime = {
          status: "error",
          publicUrl: "",
          webhookUrl: "",
          localUrl: localUrl || addr,
          startedAt: null,
          error: message,
        };
        writeSettings({
          ...readSettings(),
          lastError: message,
          updatedAt: nowIso(),
        });
        log.error?.("ngrok tunnel failed:", message);
        throw err;
      }
    })();

    try {
      return await startPromise;
    } finally {
      startPromise = null;
    }
  }

  return {
    saveSettings,
    start,
    status,
    stop,
  };
}

module.exports = {
  appendPath,
  createNgrokTunnelService,
  normalizeDomain,
  normalizeRegion,
  targetBaseUrl,
  targetPath,
};
