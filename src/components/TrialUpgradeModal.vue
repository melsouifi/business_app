<template>
  <teleport to="body">
    <div v-if="visible" class="upgrade-overlay" @click.self="close">
      <section class="upgrade-modal" role="dialog" aria-modal="true" aria-labelledby="trial-upgrade-title">
        <button type="button" class="close-btn" aria-label="Close" @click="close">x</button>

        <p class="eyebrow">{{ eyebrowLabel }}</p>
        <h2 id="trial-upgrade-title">{{ title }}</h2>
        <p class="message">{{ message }}</p>

        <div class="price-box">
          <span>Lifetime Access</span>
          <strong>{{ config.pricing.label }}</strong>
          <small>{{ config.pricing.description }}</small>
        </div>

        <div class="offer-box" :class="{ expired: !offerActive }">
          <strong>{{ offerActive ? "LIMITED-TIME OFFER" : "ONE-TIME PAYMENT" }}</strong>
          <span v-if="offerActive">Ends {{ config.offerDeadlineLabel }}</span>
          <span v-else>Pay once for lifetime access and future updates.</span>
          <small v-if="offerActive && countdown">{{ countdown }}</small>
        </div>

        <div class="payment-grid">
          <article class="payment-method jompay">
            <span>{{ config.paymentMethods.jompay.label }}</span>
            <strong>{{ config.paymentMethods.jompay.amountLabel }}</strong>
            <p>Biller Code: <b>{{ config.paymentMethods.jompay.billerCode }}</b></p>
            <p>Reference No.: <b>{{ config.paymentMethods.jompay.referenceNo }}</b></p>
          </article>

          <article class="payment-method patreon">
            <span>{{ config.paymentMethods.patreon.label }}</span>
            <strong>{{ config.paymentMethods.patreon.amountLabel }}</strong>
            <p>{{ config.paymentMethods.patreon.description }}</p>
            <button type="button" :disabled="!patreonUrl" @click="openPatreon">
              {{ patreonUrl ? "Pay with Patreon" : "Patreon link not configured" }}
            </button>
          </article>
        </div>

        <div class="modal-actions">
          <button type="button" class="primary" @click="goToPayment">Get Lifetime Access</button>
          <button type="button" class="secondary" @click="refreshLicense">Already purchased? Refresh License</button>
          <button type="button" class="ghost" @click="goHome">Back to Home</button>
        </div>
      </section>
    </div>
  </teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import {
  getUsage,
  formatMalaysiaDateTime,
  notifyTrialLimitReached,
  onTrialLimitReached,
  paymentMethodUrl,
  TRIAL_CONFIG,
} from "../services/trialUsageService";

const router = useRouter();
const visible = ref(false);
const payload = ref({});
const now = ref(Date.now());
let timer = null;
let removeLocalListener = null;
let removeIpcListener = null;

const config = TRIAL_CONFIG;
const patreonUrl = computed(() => paymentMethodUrl("patreon"));
const deadline = computed(() => new Date(config.offerDeadline));
const offerActive = computed(() => Number.isFinite(deadline.value.getTime()) && now.value <= deadline.value.getTime());
const isTrialExpired = computed(() => payload.value.code === "TRIAL_EXPIRED" || payload.value.trialExpired);
const eyebrowLabel = computed(() => isTrialExpired.value ? "Free Trial Expired" : "Free Trial Limit Reached");
const title = computed(() => {
  if (isTrialExpired.value) return "Your Free Trial Has Ended";
  const label = payload.value.featureLabel || "Trial";
  return `${label} Limit Reached`;
});

const message = computed(() => {
  if (isTrialExpired.value) {
    const ended = formatMalaysiaDateTime(payload.value.trialExpiresAt);
    return ended
      ? `Your ${config.trialDurationDays || 3}-day free trial ended on ${ended} Malaysia time. Upgrade to Lifetime Access to continue using the app.`
      : `Your ${config.trialDurationDays || 3}-day free trial has ended. Upgrade to Lifetime Access to continue using the app.`;
  }
  const label = payload.value.featureLabel || "this feature";
  const limit = Number(payload.value.limit || 0).toLocaleString();
  const unit = payload.value.unit || "uses";
  return `You have reached the ${limit} ${label} ${unit} limit. Upgrade to Lifetime Access to continue without trial restrictions.`;
});

const countdown = computed(() => {
  const remaining = deadline.value.getTime() - now.value;
  if (!offerActive.value || remaining <= 0) return "";
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m remaining`;
  return `${hours}h ${minutes}m remaining`;
});

function show(nextPayload = {}) {
  payload.value = nextPayload;
  visible.value = true;
}

function close() {
  visible.value = false;
}

function goToPayment() {
  close();
  router.push("/payment");
}

function goHome() {
  close();
  router.push("/home");
}

async function refreshLicense() {
  const state = await getUsage().catch(() => null);
  if (state?.isLifetimeUser) close();
}

function openPatreon() {
  const url = patreonUrl.value;
  if (!url) return;
  if (window.electronAPI?.openExternal) window.electronAPI.openExternal(url);
  else window.open(url, "_blank", "noopener");
}

onMounted(() => {
  removeLocalListener = onTrialLimitReached(show);
  if (window.electronAPI?.onTrialLimitReached) {
    removeIpcListener = window.electronAPI.onTrialLimitReached((data) => {
      notifyTrialLimitReached(data || {});
    });
  }
  timer = setInterval(() => {
    now.value = Date.now();
  }, 30000);
});

onBeforeUnmount(() => {
  removeLocalListener?.();
  removeIpcListener?.();
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.upgrade-overlay {
  position: fixed;
  inset: 0;
  z-index: 5000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.48);
}

.upgrade-modal {
  position: relative;
  width: min(620px, 100%);
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  border-radius: 8px;
  background: #ffffff;
  padding: 28px;
  color: #15243a;
  box-shadow: 0 28px 80px rgba(15, 23, 42, 0.28);
  font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.close-btn {
  position: absolute;
  right: 14px;
  top: 14px;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: #eef3f8;
  color: #52627a;
  cursor: pointer;
  font-weight: 800;
}

.eyebrow {
  margin: 0 0 8px;
  color: #126bd8;
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h2 {
  margin: 0;
  font-size: 1.55rem;
  line-height: 1.2;
}

.message {
  margin: 12px 0 18px;
  color: #52627a;
  line-height: 1.5;
}

.price-box,
.offer-box {
  display: grid;
  gap: 4px;
  margin-bottom: 14px;
  border: 1px solid #dbe7f4;
  border-radius: 8px;
  padding: 14px;
  background: #f8fbff;
}

.price-box strong {
  color: #126bd8;
  font-size: 1.9rem;
  line-height: 1;
}

.price-box span,
.offer-box strong {
  font-size: 0.78rem;
  font-weight: 900;
  color: #52627a;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.price-box small,
.offer-box small {
  color: #607086;
}

.offer-box {
  border-color: #f7d58a;
  background: #fffbeb;
}

.offer-box.expired {
  border-color: #e5e7eb;
  background: #f8fafc;
}

.payment-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}

.payment-method {
  border: 1px solid #dbe7f4;
  border-radius: 8px;
  padding: 14px;
  background: #ffffff;
}

.payment-method span {
  display: block;
  color: #52627a;
  font-size: 0.75rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.payment-method strong {
  display: block;
  margin: 6px 0 8px;
  font-size: 1.4rem;
  color: #15243a;
}

.payment-method p {
  margin: 4px 0;
  color: #607086;
  font-size: 0.88rem;
}

.payment-method button {
  width: 100%;
  margin-top: 10px;
  border: 0;
  border-radius: 6px;
  background: #ff4560;
  color: #fff;
  padding: 10px 12px;
  font-weight: 800;
  cursor: pointer;
}

.payment-method button:disabled {
  cursor: not-allowed;
  background: #e5e7eb;
  color: #64748b;
}

.modal-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.modal-actions button {
  min-height: 42px;
  border-radius: 6px;
  padding: 10px 14px;
  font-weight: 900;
  cursor: pointer;
}

.modal-actions .primary {
  border: 0;
  background: #126bd8;
  color: #fff;
}

.modal-actions .secondary {
  border: 1px solid #cbd8e6;
  background: #fff;
  color: #24364f;
}

.modal-actions .ghost {
  grid-column: 1 / -1;
  border: 1px solid transparent;
  background: #eef3f8;
  color: #52627a;
}

@media (max-width: 640px) {
  .payment-grid,
  .modal-actions {
    grid-template-columns: 1fr;
  }
}
</style>
