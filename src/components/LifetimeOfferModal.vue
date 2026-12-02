<template>
  <teleport to="body">
    <div v-if="visible" class="offer-overlay" @click.self="close">
      <section class="offer-modal" role="dialog" aria-modal="true" aria-labelledby="lifetime-offer-title">
        <div class="offer-accent" aria-hidden="true"></div>
        <button type="button" class="offer-close" aria-label="Close" @click="close">x</button>

        <div class="offer-heading">
          <div class="offer-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M6 2h12" />
              <path d="M6 22h12" />
              <path d="M8 2v5c0 1.2.6 2.3 1.6 3l2.4 2 2.4-2c1-.7 1.6-1.8 1.6-3V2" />
              <path d="M8 22v-5c0-1.2.6-2.3 1.6-3l2.4-2 2.4 2c1 .7 1.6 1.8 1.6 3v5" />
            </svg>
          </div>

          <div class="offer-copy">
            <span class="offer-badge">{{ urgencyLabel }}</span>
            <h2 id="lifetime-offer-title">Lifetime Access Offer Ends Soon</h2>
            <p>
              Get VeilMiner Pro lifetime access with a one-time payment of
              <strong>{{ config.paymentMethods.jompay.amountLabel }}</strong> in Malaysia or
              <strong>{{ config.paymentMethods.patreon.amountLabel }}</strong> outside Malaysia. This promo ends on
              <strong>{{ config.offerDeadlineLabel }}</strong>.
            </p>
          </div>
        </div>

        <div class="deadline-row">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          <strong>Ends {{ config.offerDeadlineLabel }}</strong>
        </div>

        <div class="countdown-grid" aria-label="Offer countdown">
          <article v-for="item in countdownItems" :key="item.label">
            <strong>{{ item.value }}</strong>
            <span>{{ item.label }}</span>
          </article>
        </div>

        <div class="offer-actions">
          <button type="button" class="primary-action" @click="goToPayment">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="5" y="10" width="14" height="10" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 7.5-2" />
              <path d="M12 14v2" />
            </svg>
            <span>Get Lifetime Access</span>
          </button>
          <button type="button" class="later-action" @click="close">Maybe Later</button>
        </div>
      </section>
    </div>
  </teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getUsage, offerIsActive, TRIAL_CONFIG } from "../services/trialUsageService";

const config = TRIAL_CONFIG;
const route = useRoute();
const router = useRouter();
const visible = ref(false);
const dismissed = ref(false);
const now = ref(Date.now());
const sessionKey = `veilminer-lifetime-offer-seen:${config.offerDeadline}`;
let timer = null;

const deadline = computed(() => new Date(config.offerDeadline));
const remainingMs = computed(() => Math.max(0, deadline.value.getTime() - now.value));
const isActive = computed(() => offerIsActive(new Date(now.value)));
const suppressedRoute = computed(() => ["/login", "/payment", "/current-data-view"].includes(route.path));
const urgencyLabel = computed(() => {
  const days = Math.max(1, Math.ceil(remainingMs.value / 86400000));
  return `Final ${days} day${days === 1 ? "" : "s"}`;
});
const countdownItems = computed(() => {
  const totalSeconds = Math.max(0, Math.floor(remainingMs.value / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    { label: "Days", value: pad(days) },
    { label: "Hours", value: pad(hours) },
    { label: "Minutes", value: pad(minutes) },
    { label: "Seconds", value: pad(seconds) },
  ];
});

function pad(value) {
  return String(value).padStart(2, "0");
}

function hasSeenOffer() {
  try {
    return window.sessionStorage?.getItem(sessionKey) === "1";
  } catch (_) {
    return false;
  }
}

function markSeen() {
  try {
    window.sessionStorage?.setItem(sessionKey, "1");
  } catch (_) {}
}

async function maybeShow() {
  if (visible.value || dismissed.value || suppressedRoute.value || !isActive.value || hasSeenOffer()) return;

  const state = await getUsage().catch(() => null);
  if (!state || state.isLifetimeUser || suppressedRoute.value || !isActive.value || hasSeenOffer()) return;
  visible.value = true;
}

function close() {
  dismissed.value = true;
  visible.value = false;
  markSeen();
}

function goToPayment() {
  close();
  router.push("/payment");
}

watch(() => route.path, () => {
  window.setTimeout(maybeShow, 0);
});

onMounted(() => {
  maybeShow();
  timer = window.setInterval(() => {
    now.value = Date.now();
    if (visible.value && !isActive.value) close();
  }, 1000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
});
</script>

<style scoped>
.offer-overlay {
  position: fixed;
  inset: 0;
  z-index: 6000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(9, 18, 31, 0.74);
  font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.offer-modal {
  position: relative;
  width: min(720px, 100%);
  overflow: hidden;
  border: 1px solid #d9e5f2;
  border-radius: 6px;
  background: linear-gradient(135deg, #ffffff 0%, #f7fbff 68%, #fff8e6 100%);
  box-shadow: 0 26px 80px rgba(5, 15, 30, 0.36);
  color: #102037;
  padding: 34px;
}

.offer-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 7px;
  background: linear-gradient(90deg, #ffbf00 0%, #38bdf8 58%, #16a34a 100%);
}

.offer-close {
  position: absolute;
  top: 18px;
  right: 20px;
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: #5f7088;
  font-size: 1.85rem;
  line-height: 1;
  cursor: pointer;
}

.offer-heading {
  display: grid;
  grid-template-columns: 66px minmax(0, 1fr);
  gap: 18px;
  padding-right: 26px;
}

.offer-icon {
  display: grid;
  place-items: center;
  width: 66px;
  height: 66px;
  border: 1px solid #f2d58a;
  border-radius: 8px;
  background: #f8fbff;
  color: #ff9500;
  font-size: 2rem;
}

.offer-icon svg,
.deadline-row svg,
.primary-action svg {
  width: 1.25em;
  height: 1.25em;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.offer-icon svg {
  width: 36px;
  height: 36px;
}

.offer-copy {
  display: block;
}

.offer-badge {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  margin-bottom: 12px;
  border: 1px solid #f2d58a;
  border-radius: 5px;
  background: #fff1ba;
  color: #61410a;
  padding: 3px 13px;
  font-size: 0.88rem;
  font-weight: 700;
}

.offer-copy h2 {
  margin: 0;
  max-width: 520px;
  color: #102037;
  font-size: clamp(2rem, 4vw, 2.55rem);
  line-height: 1.08;
  letter-spacing: 0;
}

.offer-copy p {
  margin: 16px 0 0;
  max-width: 585px;
  color: #45566f;
  font-size: 1.06rem;
  line-height: 1.65;
}

.offer-copy strong {
  color: #102037;
  font-weight: 900;
}

.deadline-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 24px;
  border: 1px solid #d6e4f3;
  border-radius: 8px;
  background: #f8fbff;
  padding: 14px 16px;
  color: #3e5069;
}

.deadline-row svg {
  flex: 0 0 auto;
  color: #2b82e6;
}

.deadline-row strong {
  font-size: 0.98rem;
}

.countdown-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 18px;
}

.countdown-grid article {
  display: grid;
  justify-items: center;
  gap: 5px;
  min-height: 98px;
  border-radius: 7px;
  background: #102037;
  color: #ffffff;
  padding: 16px 10px 13px;
}

.countdown-grid strong {
  font-size: clamp(2rem, 4.4vw, 2.7rem);
  line-height: 1;
  font-weight: 900;
}

.countdown-grid span {
  color: #d6dae2;
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.offer-actions {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-top: 26px;
}

.primary-action,
.later-action {
  min-height: 54px;
  border: 0;
  border-radius: 8px;
  padding: 0 20px;
  cursor: pointer;
  font-size: 1rem;
  font-weight: 900;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.primary-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 11px;
  background: #ffbf00;
  color: #020617;
  box-shadow: 0 16px 32px rgba(255, 191, 0, 0.23);
}

.primary-action:hover {
  background: #f4ad00;
}

.later-action {
  background: transparent;
  color: #52627a;
}

.later-action:hover {
  color: #102037;
}

@media (max-width: 680px) {
  .offer-overlay {
    align-items: flex-start;
    padding: 16px;
    overflow-y: auto;
  }

  .offer-modal {
    padding: 28px 18px 22px;
  }

  .offer-heading {
    grid-template-columns: 1fr;
    gap: 14px;
    padding-right: 24px;
  }

  .offer-icon {
    width: 58px;
    height: 58px;
    font-size: 1.7rem;
  }

  .offer-copy h2 {
    font-size: 1.85rem;
  }

  .countdown-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .offer-actions {
    align-items: stretch;
    flex-direction: column;
    gap: 10px;
  }
}
</style>
