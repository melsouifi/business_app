import trialConfig from "../../scrapers/trialConfig.json";
import {
  auth,
  authReady,
  db,
  doc,
  getDoc,
  onAuthStateChanged,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  serverTimestamp,
} from "../firebase";

export const TRIAL_CONFIG = trialConfig;
export const TRIAL_LIMITS = Object.freeze({ ...(trialConfig.limits || {}) });

const DEFAULT_USAGE = Object.freeze({
  googleMapsLeads: 0,
  emailsSent: 0,
  facebookProfiles: 0,
  whatsappMessagesToday: 0,
  facebookMessagesToday: 0,
  lastMessageResetDate: "",
});

const LIMIT_EVENT_NAME = "trial-limit-reached";
const TRIAL_EXPIRED_CODE = "TRIAL_EXPIRED";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function trialDurationMs() {
  const days = Number(trialConfig.trialDurationDays || 3);
  return Math.max(1, days) * MS_PER_DAY;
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

function trialExpiredPayload(state = {}) {
  return {
    code: TRIAL_EXPIRED_CODE,
    feature: "trial",
    featureLabel: "Free Trial",
    limit: Number(trialConfig.trialDurationDays || 3),
    usage: Number(trialConfig.trialDurationDays || 3),
    remaining: 0,
    limitType: "time",
    unit: "days",
    trialExpired: true,
    trialExpiresAt: state.trialExpiresAt || "",
    message: `Your ${trialConfig.trialDurationDays || 3}-day free trial has expired.`,
  };
}

function createTrialExpiredError(state = {}) {
  const err = new Error(trialExpiredPayload(state).message);
  Object.assign(err, trialExpiredPayload(state));
  return err;
}

export function isTrialExpired(data = {}, now = new Date()) {
  if (isLifetimeUser(data)) return false;
  return buildTrialWindow(data, now).trialExpired;
}

export function formatMalaysiaDateTime(value) {
  const date = parseDateValue(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: trialConfig.businessTimezone || "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function isLifetimeUser(data = {}) {
  return Boolean(
    data.isLifetimeUser ||
    data.paid ||
    data.licenseActive ||
    data.licensed ||
    data.fullAccess ||
    data.fullAccessActive
  );
}

export function defaultTrialUsage() {
  return { ...DEFAULT_USAGE, lastMessageResetDate: todayKey() };
}

export function normalizeTrialUsage(data = {}, dateKey = todayKey()) {
  const source = data.trialUsage || {};
  const usage = { ...DEFAULT_USAGE, ...source };

  Object.keys(DEFAULT_USAGE).forEach((key) => {
    if (key !== "lastMessageResetDate") usage[key] = toNumber(usage[key]);
  });

  if (!usage.lastMessageResetDate) usage.lastMessageResetDate = dateKey;

  return usage;
}

function userRef(uid) {
  return doc(db, "users", uid);
}

async function currentUserRequired() {
  await authReady;
  const user = auth.currentUser;
  if (!user) throw new Error("Please log in to use the free trial.");
  return user;
}

export async function ensureTrialUserDoc(user = auth.currentUser) {
  if (!user) return null;
  const ref = userRef(user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const trialWindow = buildTrialWindow({}, new Date());
    await setDoc(ref, {
      email: user.email || "",
      createdAt: serverTimestamp(),
      trialStartedAt: trialWindow.trialStartedAt,
      trialExpiresAt: trialWindow.trialExpiresAt,
      trialUsage: defaultTrialUsage(),
      paid: false,
      isLifetimeUser: false,
    });
    return {
      email: user.email || "",
      trialUsage: defaultTrialUsage(),
      paid: false,
      isLifetimeUser: false,
      ...trialWindow,
    };
  }

  const data = snap.data() || {};
  const updates = {};
  const trialWindow = buildTrialWindow(data, new Date());
  if (!data.trialUsage) updates.trialUsage = defaultTrialUsage();
  if (data.email !== user.email && user.email) updates.email = user.email;
  if (!isLifetimeUser(data)) {
    if (!data.trialStartedAt) updates.trialStartedAt = trialWindow.trialStartedAt;
    if (!data.trialExpiresAt) updates.trialExpiresAt = trialWindow.trialExpiresAt;
  }
  if (Object.keys(updates).length) await setDoc(ref, updates, { merge: true });
  return { ...data, ...updates, ...(isLifetimeUser(data) ? {} : trialWindow) };
}

async function loadTrialUsageSnapshot() {
  const user = await currentUserRequired();
  const ref = userRef(user.uid);
  const snap = await getDoc(ref);
  const data = snap.exists() ? snap.data() || {} : await ensureTrialUserDoc(user);
  if (isLifetimeUser(data)) return normalizeTrialUsage(data);

  const usage = normalizeTrialUsage(data);
  if (!data?.trialUsage?.lastMessageResetDate) {
    await updateDoc(ref, {
      "trialUsage.lastMessageResetDate": usage.lastMessageResetDate,
    });
  }
  return usage;
}

export async function getUsage() {
  const user = await currentUserRequired();
  const data = await ensureTrialUserDoc(user);
  const usage = await loadTrialUsageSnapshot();
  const lifetime = isLifetimeUser(data);
  const trialState = lifetime
    ? { trialExpired: false, trialStartedAt: "", trialExpiresAt: "", trialRemainingMs: Number.POSITIVE_INFINITY, trialDaysRemaining: Number.POSITIVE_INFINITY }
    : buildTrialWindow(data, new Date());
  const remaining = {};

  for (const feature of Object.keys(TRIAL_LIMITS)) {
    remaining[feature] = lifetime
      ? Number.POSITIVE_INFINITY
      : trialState.trialExpired
        ? 0
        : Math.max(0, TRIAL_LIMITS[feature] - toNumber(usage[feature]));
  }

  return {
    uid: user.uid,
    email: user.email || data?.email || "",
    isLifetimeUser: lifetime,
    ...trialState,
    usage,
    limits: TRIAL_LIMITS,
    remaining,
    dateKey: usage.lastMessageResetDate,
  };
}

export async function getRemainingUsage(feature) {
  const state = await getUsage();
  return state.remaining[feature] ?? 0;
}

export async function isLimitReached(feature) {
  const remaining = await getRemainingUsage(feature);
  return remaining !== Number.POSITIVE_INFINITY && remaining <= 0;
}

export async function canUseFeature(feature, requested = 1) {
  const state = await getUsage();
  if (state.isLifetimeUser) return { ok: true, allowed: requested, ...state };
  if (state.trialExpired) {
    notifyTrialLimitReached(trialExpiredPayload(state));
    return {
      ok: false,
      allowed: 0,
      reason: TRIAL_EXPIRED_CODE,
      trialLimit: trialExpiredPayload(state),
      ...state,
    };
  }
  const remaining = state.remaining[feature] ?? 0;
  return {
    ok: remaining > 0,
    allowed: Math.max(0, Math.min(Number(requested || 1), remaining)),
    ...state,
  };
}

export async function incrementUsage(feature, amount = 1) {
  const user = await currentUserRequired();
  const requested = Math.max(0, Math.floor(Number(amount || 0)));
  if (!requested) return getUsage();

  const ref = userRef(user.uid);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    const data = snap.exists() ? snap.data() || {} : {
      email: user.email || "",
      paid: false,
      isLifetimeUser: false,
      trialUsage: defaultTrialUsage(),
    };
    if (isLifetimeUser(data)) return;
    const trialState = buildTrialWindow(data, new Date());
    if (trialState.trialExpired) throw createTrialExpiredError(trialState);

    const usage = normalizeTrialUsage(data);
    const limit = TRIAL_LIMITS[feature] || 0;
    const current = toNumber(usage[feature]);
    if (current + requested > limit) {
      const err = new Error(`${trialConfig.features?.[feature]?.label || feature} free trial limit reached.`);
      err.code = "TRIAL_LIMIT_REACHED";
      err.feature = feature;
      err.limit = limit;
      err.usage = current;
      throw err;
    }

    usage[feature] = current + requested;
    transaction.set(ref, {
      email: user.email || data.email || "",
      paid: Boolean(data.paid),
      isLifetimeUser: Boolean(data.isLifetimeUser),
      trialStartedAt: data.trialStartedAt || trialState.trialStartedAt,
      trialExpiresAt: data.trialExpiresAt || trialState.trialExpiresAt,
      trialUsage: usage,
    }, { merge: true });
  });

  const state = await getUsage();
  if (!state.isLifetimeUser && state.remaining[feature] <= 0) {
    notifyTrialLimitReached({ feature, ...state });
  }
  return state;
}

export async function getTrialContext() {
  const user = await currentUserRequired();
  const data = await ensureTrialUserDoc(user);
  if (!isLifetimeUser(data)) {
    const trialState = buildTrialWindow(data, new Date());
    if (trialState.trialExpired) {
      const payload = trialExpiredPayload(trialState);
      notifyTrialLimitReached(payload);
      throw createTrialExpiredError(trialState);
    }
  }
  return {
    uid: user.uid,
    email: user.email || "",
    idToken: await user.getIdToken(true),
  };
}

export function limitPayloadForFeature(feature, state = {}) {
  const usage = state.usage || {};
  const limit = TRIAL_LIMITS[feature] || 0;
  return {
    code: "TRIAL_LIMIT_REACHED",
    feature,
    featureLabel: trialConfig.features?.[feature]?.label || feature,
    limit,
    usage: toNumber(usage[feature] ?? state.usageCount),
    remaining: state.isLifetimeUser ? Number.POSITIVE_INFINITY : Math.max(0, limit - toNumber(usage[feature] ?? state.usageCount)),
    limitType: trialConfig.features?.[feature]?.limitType || "lifetime",
    unit: trialConfig.features?.[feature]?.unit || "",
    message: `${trialConfig.features?.[feature]?.label || feature} free trial limit reached.`,
  };
}

export function notifyTrialLimitReached(payload = {}) {
  const detail = payload.feature ? { ...limitPayloadForFeature(payload.feature, payload), ...payload } : payload;
  window.dispatchEvent(new CustomEvent(LIMIT_EVENT_NAME, { detail }));
}

export async function showLimitReached(feature) {
  const state = await getUsage().catch(() => ({}));
  if (state.trialExpired) {
    notifyTrialLimitReached(trialExpiredPayload(state));
    return;
  }
  notifyTrialLimitReached({ feature, ...state });
}

export function onTrialLimitReached(callback) {
  const handler = (event) => callback(event.detail || {});
  window.addEventListener(LIMIT_EVENT_NAME, handler);
  return () => window.removeEventListener(LIMIT_EVENT_NAME, handler);
}

export function onTrialUsage(callback) {
  let unsubscribeDoc = null;
  const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
    if (unsubscribeDoc) {
      unsubscribeDoc();
      unsubscribeDoc = null;
    }

    if (!user) {
      callback({ signedIn: false, isLifetimeUser: false, usage: defaultTrialUsage(), limits: TRIAL_LIMITS, remaining: {} });
      return;
    }

    await ensureTrialUserDoc(user).catch(() => {});
    unsubscribeDoc = onSnapshot(userRef(user.uid), (snap) => {
      const data = snap.exists() ? snap.data() || {} : {};
      const usage = normalizeTrialUsage(data);
      const lifetime = isLifetimeUser(data);
      const trialState = lifetime
        ? { trialExpired: false, trialStartedAt: "", trialExpiresAt: "", trialRemainingMs: Number.POSITIVE_INFINITY, trialDaysRemaining: Number.POSITIVE_INFINITY }
        : buildTrialWindow(data, new Date());
      const remaining = {};
      Object.keys(TRIAL_LIMITS).forEach((feature) => {
        remaining[feature] = lifetime
          ? Number.POSITIVE_INFINITY
          : trialState.trialExpired
            ? 0
            : Math.max(0, TRIAL_LIMITS[feature] - toNumber(usage[feature]));
      });
      callback({
        signedIn: true,
        uid: user.uid,
        email: user.email || data.email || "",
        isLifetimeUser: lifetime,
        ...trialState,
        usage,
        limits: TRIAL_LIMITS,
        remaining,
      });
    });
  });

  return () => {
    unsubscribeAuth();
    if (unsubscribeDoc) unsubscribeDoc();
  };
}

export function paymentMethodUrl(methodKey) {
  const method = trialConfig.paymentMethods?.[methodKey] || {};
  if (methodKey === "patreon") {
    return import.meta.env.VITE_PATREON_PAYMENT_URL || method.url || "";
  }
  return method.url || "";
}

export function offerIsActive(now = new Date()) {
  const deadline = new Date(trialConfig.offerDeadline);
  return Number.isFinite(deadline.getTime()) && now.getTime() <= deadline.getTime();
}

export { LIMIT_EVENT_NAME, TRIAL_EXPIRED_CODE };
