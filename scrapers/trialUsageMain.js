const trialConfig = require("./trialConfig.json");

const DEFAULT_USAGE = Object.freeze({
  googleMapsLeads: 0,
  emailsSent: 0,
  facebookProfiles: 0,
  whatsappMessagesToday: 0,
  facebookMessagesToday: 0,
  lastMessageResetDate: "",
});
const TRIAL_EXPIRED_CODE = "TRIAL_EXPIRED";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function trialDurationMs() {
  const days = Number(trialConfig.trialDurationDays || 3);
  return Math.max(1, days) * MS_PER_DAY;
}

class TrialLimitError extends Error {
  constructor(feature, state = {}, message = "") {
    const meta = featureMeta(feature);
    const limit = Number(state.limit || trialConfig.limits?.[feature] || 0);
    const usage = Number(state.usage || 0);
    const label = meta.label || feature;
    super(message || `${label} free trial limit reached.`);
    this.name = "TrialLimitError";
    this.code = "TRIAL_LIMIT_REACHED";
    this.feature = feature;
    this.featureLabel = label;
    this.limit = limit;
    this.usage = usage;
    this.remaining = Math.max(0, limit - usage);
    this.limitType = meta.limitType || "lifetime";
    this.unit = meta.unit || "";
  }
}

class TrialExpiredError extends Error {
  constructor(state = {}) {
    const days = Number(trialConfig.trialDurationDays || 3);
    super(`Your ${days}-day free trial has expired.`);
    this.name = "TrialExpiredError";
    this.code = TRIAL_EXPIRED_CODE;
    this.feature = "trial";
    this.featureLabel = "Free Trial";
    this.limit = days;
    this.usage = days;
    this.remaining = 0;
    this.limitType = "time";
    this.unit = "days";
    this.trialExpired = true;
    this.trialExpiresAt = state.trialExpiresAt || "";
  }
}

function featureMeta(feature) {
  return trialConfig.features?.[feature] || {};
}

function todayKey(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: trialConfig.businessTimezone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

function toNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
}

function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  if (typeof value.toDate === "function") {
    const parsed = value.toDate();
    return Number.isFinite(parsed?.getTime?.()) ? parsed : null;
  }
  if (Number.isFinite(value.seconds)) {
    const parsed = new Date(value.seconds * 1000);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  return null;
}

function buildTrialWindow(data = {}, now = new Date()) {
  const startedAt = parseDateValue(data.trialStartedAt) || parseDateValue(data.createdAt) || now;
  const expiresAt = parseDateValue(data.trialExpiresAt) || new Date(startedAt.getTime() + trialDurationMs());
  const remainingMs = Math.max(0, expiresAt.getTime() - now.getTime());
  return {
    trialStartedAt: startedAt.toISOString(),
    trialExpiresAt: expiresAt.toISOString(),
    trialExpired: remainingMs <= 0,
    trialRemainingMs: remainingMs,
    trialDaysRemaining: Math.ceil(remainingMs / MS_PER_DAY),
  };
}

function isLifetimeUser(data = {}) {
  return Boolean(
    data.isLifetimeUser ||
    data.paid ||
    data.licenseActive ||
    data.licensed ||
    data.fullAccess ||
    data.fullAccessActive
  );
}

function defaultUsage() {
  return { ...DEFAULT_USAGE };
}

function normalizeUsage(data = {}, dateKey = todayKey()) {
  const source = data.trialUsage || {};
  const usage = {
    ...defaultUsage(),
    ...source,
  };

  for (const key of Object.keys(DEFAULT_USAGE)) {
    if (key === "lastMessageResetDate") continue;
    usage[key] = toNumber(usage[key]);
  }

  if (!usage.lastMessageResetDate) usage.lastMessageResetDate = dateKey;

  return usage;
}

function remainingForFeature(usage, feature) {
  const limit = Number(trialConfig.limits?.[feature] || 0);
  return Math.max(0, limit - toNumber(usage?.[feature]));
}

function firestoreValueToPlain(value) {
  if (!value || typeof value !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(value, "stringValue")) return value.stringValue;
  if (Object.prototype.hasOwnProperty.call(value, "booleanValue")) return Boolean(value.booleanValue);
  if (Object.prototype.hasOwnProperty.call(value, "integerValue")) return Number(value.integerValue || 0);
  if (Object.prototype.hasOwnProperty.call(value, "doubleValue")) return Number(value.doubleValue || 0);
  if (Object.prototype.hasOwnProperty.call(value, "timestampValue")) return value.timestampValue;
  if (Object.prototype.hasOwnProperty.call(value, "nullValue")) return null;
  if (value.arrayValue) {
    return (value.arrayValue.values || []).map(firestoreValueToPlain);
  }
  if (value.mapValue) {
    return firestoreFieldsToPlain(value.mapValue.fields || {});
  }
  return null;
}

function firestoreFieldsToPlain(fields = {}) {
  const output = {};
  for (const [key, value] of Object.entries(fields || {})) {
    output[key] = firestoreValueToPlain(value);
  }
  return output;
}

function plainToFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(plainToFirestoreValue) } };
  }
  if (typeof value === "object") {
    const fields = {};
    for (const [key, entry] of Object.entries(value)) {
      fields[key] = plainToFirestoreValue(entry);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function setNestedFirestoreField(fields, path, value) {
  const parts = String(path || "").split(".").filter(Boolean);
  if (!parts.length) return;

  let cursor = fields;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const isLeaf = index === parts.length - 1;
    if (isLeaf) {
      cursor[part] = plainToFirestoreValue(value);
      return;
    }

    if (!cursor[part]) cursor[part] = { mapValue: { fields: {} } };
    if (!cursor[part].mapValue) cursor[part].mapValue = { fields: {} };
    if (!cursor[part].mapValue.fields) cursor[part].mapValue.fields = {};
    cursor = cursor[part].mapValue.fields;
  }
}

function documentName(uid) {
  return `projects/${trialConfig.firebaseProjectId}/databases/(default)/documents/users/${String(uid || "").trim()}`;
}

function documentUrl(uid) {
  return `https://firestore.googleapis.com/v1/projects/${trialConfig.firebaseProjectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
}

function commitUrl() {
  return `https://firestore.googleapis.com/v1/projects/${trialConfig.firebaseProjectId}/databases/(default)/documents:commit`;
}

async function firestoreJson(url, options = {}) {
  if (typeof fetch !== "function") {
    throw new Error("Network fetch is unavailable in this Electron runtime.");
  }

  const response = await fetch(url, options);
  const text = await response.text();
  const body = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const err = new Error(body?.error?.message || response.statusText || "Firestore request failed.");
    err.status = response.status;
    err.firestoreCode = body?.error?.status || "";
    throw err;
  }
  return body;
}

function normalizeContext(context = {}) {
  const uid = String(context.uid || "").trim();
  const idToken = String(context.idToken || "").trim();
  if (!uid || !idToken) {
    throw new Error("Sign in before using this trial feature.");
  }
  return {
    uid,
    idToken,
    email: String(context.email || "").trim(),
  };
}

async function readUserSnapshot(context) {
  const safe = normalizeContext(context);
  try {
    const doc = await firestoreJson(documentUrl(safe.uid), {
      headers: { Authorization: `Bearer ${safe.idToken}` },
    });
    return {
      exists: true,
      name: doc.name || documentName(safe.uid),
      updateTime: doc.updateTime || "",
      data: firestoreFieldsToPlain(doc.fields || {}),
      context: safe,
    };
  } catch (err) {
    if (err.status === 404) {
      return {
        exists: false,
        name: documentName(safe.uid),
        updateTime: "",
        data: { email: safe.email },
        context: safe,
      };
    }
    throw err;
  }
}

async function writeUserFields(snapshot, updates = {}) {
  const fields = {};
  const fieldPaths = [];

  for (const [path, value] of Object.entries(updates)) {
    setNestedFirestoreField(fields, path, value);
    fieldPaths.push(path);
  }

  if (!snapshot.exists && snapshot.context.email) {
    fields.email = plainToFirestoreValue(snapshot.context.email);
    fieldPaths.push("email");
    fields.paid = plainToFirestoreValue(false);
    fieldPaths.push("paid");
    fields.isLifetimeUser = plainToFirestoreValue(false);
    fieldPaths.push("isLifetimeUser");
  }

  const write = {
    update: {
      name: snapshot.name,
      fields,
    },
    updateMask: {
      fieldPaths: Array.from(new Set(fieldPaths)),
    },
  };

  if (snapshot.exists && snapshot.updateTime) {
    write.currentDocument = { updateTime: snapshot.updateTime };
  }

  await firestoreJson(commitUrl(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${snapshot.context.idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ writes: [write] }),
  });
}

async function ensureTrialWindow(snapshot) {
  const data = snapshot.data || {};
  if (isLifetimeUser(data)) {
    return {
      data,
      trialState: {
        trialExpired: false,
        trialStartedAt: "",
        trialExpiresAt: "",
        trialRemainingMs: Number.POSITIVE_INFINITY,
        trialDaysRemaining: Number.POSITIVE_INFINITY,
      },
    };
  }

  const trialState = buildTrialWindow(data, new Date());
  const updates = {};
  if (!data.trialStartedAt) updates.trialStartedAt = trialState.trialStartedAt;
  if (!data.trialExpiresAt) updates.trialExpiresAt = trialState.trialExpiresAt;

  if (Object.keys(updates).length) {
    await writeUserFields(snapshot, updates);
    Object.assign(data, updates);
  }

  return { data, trialState: buildTrialWindow(data, new Date()) };
}

async function getUsage(context) {
  const snapshot = await readUserSnapshot(context);
  const { data, trialState } = await ensureTrialWindow(snapshot);
  const dateKey = todayKey();
  const usage = normalizeUsage(data, dateKey);
  const lifetime = isLifetimeUser(data);

  const remaining = {};
  for (const feature of Object.keys(trialConfig.limits || {})) {
    remaining[feature] = lifetime
      ? Number.POSITIVE_INFINITY
      : trialState.trialExpired
        ? 0
        : remainingForFeature(usage, feature);
  }

  return {
    uid: snapshot.context.uid,
    email: data.email || snapshot.context.email || "",
    isLifetimeUser: lifetime,
    ...trialState,
    usage,
    limits: { ...(trialConfig.limits || {}) },
    remaining,
    dateKey,
  };
}

function buildUpdatesForUsage(nextUsage, feature) {
  return {
    [`trialUsage.${feature}`]: nextUsage[feature],
    "trialUsage.lastMessageResetDate": nextUsage.lastMessageResetDate,
  };
}

async function mutateUsage(context, feature, amount, mode = "claim", options = {}) {
  const requestedAmount = Math.max(0, Math.floor(Number(amount || 0)));
  if (!requestedAmount) return { amount: 0, ...(await getUsage(context)) };

  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const snapshot = await readUserSnapshot(context);
    const { data, trialState } = await ensureTrialWindow(snapshot);
    const lifetime = isLifetimeUser(data);
    const usage = normalizeUsage(data);
    const limit = Number(trialConfig.limits?.[feature] || 0);

    if (lifetime) {
      return {
        amount: requestedAmount,
        isLifetimeUser: true,
        usage,
        limit,
        remaining: Number.POSITIVE_INFINITY,
      };
    }
    if (trialState.trialExpired) throw new TrialExpiredError(trialState);

    const current = toNumber(usage[feature]);
    const remaining = Math.max(0, limit - current);

    if (mode === "claim") {
      if (remaining <= 0) throw new TrialLimitError(feature, { limit, usage: current });
      const claimAmount = options.allowPartial ? Math.min(requestedAmount, remaining) : requestedAmount;
      if (claimAmount > remaining) throw new TrialLimitError(feature, { limit, usage: current });
      usage[feature] = current + claimAmount;

      try {
        await writeUserFields(snapshot, buildUpdatesForUsage(usage, feature));
        return {
          amount: claimAmount,
          isLifetimeUser: false,
          usage,
          limit,
          remaining: Math.max(0, limit - usage[feature]),
          reached: usage[feature] >= limit,
        };
      } catch (err) {
        lastError = err;
        if (err.firestoreCode !== "FAILED_PRECONDITION" && err.status !== 400) throw err;
      }
    } else {
      const releaseAmount = Math.min(requestedAmount, current);
      usage[feature] = Math.max(0, current - releaseAmount);

      try {
        await writeUserFields(snapshot, buildUpdatesForUsage(usage, feature));
        return {
          amount: releaseAmount,
          isLifetimeUser: false,
          usage,
          limit,
          remaining: Math.max(0, limit - usage[feature]),
        };
      } catch (err) {
        lastError = err;
        if (err.firestoreCode !== "FAILED_PRECONDITION" && err.status !== 400) throw err;
      }
    }
  }

  throw lastError || new Error("Could not update trial usage.");
}

async function claimUsage(context, feature, amount = 1, options = {}) {
  return mutateUsage(context, feature, amount, "claim", options);
}

async function releaseUsage(context, feature, amount = 1) {
  return mutateUsage(context, feature, amount, "release", { allowPartial: true });
}

async function getAllowance(context, feature) {
  const usageState = await getUsage(context);
  if (!usageState.isLifetimeUser && usageState.trialExpired) {
    throw new TrialExpiredError(usageState);
  }
  const current = toNumber(usageState.usage?.[feature]);
  const limit = Number(trialConfig.limits?.[feature] || 0);
  return {
    ...usageState,
    feature,
    limit,
    usage: current,
    remaining: usageState.isLifetimeUser ? Number.POSITIVE_INFINITY : Math.max(0, limit - current),
  };
}

function createUsageQuota(context, feature, { onLimitReached } = {}) {
  const safeContext = context;
  let queue = Promise.resolve();
  let lastAllowance = null;

  const runQueued = (task) => {
    queue = queue.catch(() => {}).then(task);
    return queue;
  };

  const notifyLimit = (err) => {
    if (err?.code === "TRIAL_LIMIT_REACHED") onLimitReached?.(err);
  };

  return {
    feature,
    async refresh() {
      lastAllowance = await getAllowance(safeContext, feature);
      return lastAllowance;
    },
    async assertAvailable() {
      const allowance = await this.refresh();
      if (!allowance.isLifetimeUser && allowance.remaining <= 0) {
        const err = new TrialLimitError(feature, { limit: allowance.limit, usage: allowance.usage });
        notifyLimit(err);
        throw err;
      }
      return allowance;
    },
    async remainingCount(max = Number.POSITIVE_INFINITY) {
      const allowance = lastAllowance || await this.refresh();
      if (allowance.isLifetimeUser) return max;
      return Math.max(0, Math.min(max, allowance.remaining));
    },
    async take(amount = 1, options = {}) {
      return runQueued(async () => {
        try {
          const result = await claimUsage(safeContext, feature, amount, {
            allowPartial: Boolean(options.allowPartial),
          });
          lastAllowance = {
            feature,
            limit: result.limit,
            usage: result.usage?.[feature] || 0,
            remaining: result.remaining,
            isLifetimeUser: result.isLifetimeUser,
          };
          if (!result.isLifetimeUser && result.reached) {
            notifyLimit(new TrialLimitError(feature, { limit: result.limit, usage: result.usage?.[feature] || result.limit }));
          }
          return { feature, amount: result.amount, isLifetimeUser: result.isLifetimeUser };
        } catch (err) {
          notifyLimit(err);
          throw err;
        }
      });
    },
    async refund(reservation) {
      const amount = typeof reservation === "number" ? reservation : Number(reservation?.amount || 0);
      if (!amount || reservation?.isLifetimeUser) return null;
      return runQueued(async () => releaseUsage(safeContext, feature, amount));
    },
  };
}

function isTrialLimitError(err) {
  return err?.code === "TRIAL_LIMIT_REACHED" || err?.code === TRIAL_EXPIRED_CODE || err instanceof TrialLimitError || err instanceof TrialExpiredError;
}

function serializeLimitError(err) {
  if (!isTrialLimitError(err)) return null;
  return {
    code: err.code || "TRIAL_LIMIT_REACHED",
    feature: err.feature,
    featureLabel: err.featureLabel,
    limit: err.limit,
    usage: err.usage,
    remaining: err.remaining,
    limitType: err.limitType,
    unit: err.unit,
    trialExpired: Boolean(err.trialExpired),
    trialExpiresAt: err.trialExpiresAt || "",
    message: err.message,
  };
}

module.exports = {
  DEFAULT_USAGE,
  TRIAL_EXPIRED_CODE,
  TrialExpiredError,
  TrialLimitError,
  buildTrialWindow,
  claimUsage,
  createUsageQuota,
  defaultUsage,
  featureMeta,
  getAllowance,
  getUsage,
  isLifetimeUser,
  isTrialLimitError,
  normalizeUsage,
  releaseUsage,
  remainingForFeature,
  serializeLimitError,
  todayKey,
  trialConfig,
};
