<template>
  <section v-if="state.signedIn" class="trial-panel" :class="{ lifetime: state.isLifetimeUser, expired: state.trialExpired }">
    <div class="trial-panel-head">
      <span>{{ panelLabel }}</span>
      <button v-if="!state.isLifetimeUser" type="button" @click="goToPayment">Upgrade</button>
    </div>

    <p v-if="state.isLifetimeUser" class="lifetime-copy">
      Unlimited usage is active for this account.
    </p>

    <p v-else-if="state.trialExpired" class="expired-copy">
      Trial ended {{ trialEndsLabel }} Malaysia time.
    </p>

    <div v-else class="usage-list">
      <p class="trial-window">
        {{ state.trialDaysRemaining }} day{{ state.trialDaysRemaining === 1 ? "" : "s" }} left
      </p>
      <div v-for="row in rows" :key="row.feature" class="usage-row">
        <div>
          <strong>{{ row.label }}</strong>
          <span>{{ row.used.toLocaleString() }} / {{ row.limit.toLocaleString() }} {{ row.unit }}</span>
        </div>
        <div class="bar" aria-hidden="true">
          <span :style="{ width: `${row.percent}%` }"></span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive } from "vue";
import { useRouter } from "vue-router";
import { formatMalaysiaDateTime, onTrialUsage, TRIAL_CONFIG } from "../services/trialUsageService";

const router = useRouter();
const state = reactive({
  signedIn: false,
  isLifetimeUser: false,
  trialExpired: false,
  trialExpiresAt: "",
  trialRemainingMs: 0,
  trialDaysRemaining: 0,
  usage: {},
  limits: {},
});

const unsubscribe = onTrialUsage((next) => {
  Object.assign(state, next || {});
});

onBeforeUnmount(() => unsubscribe?.());

const order = [
  "googleMapsLeads",
  "emailsSent",
  "whatsappMessagesToday",
  "facebookProfiles",
  "facebookMessagesToday",
];

const rows = computed(() => order.map((feature) => {
  const limit = Number(state.limits?.[feature] || 0);
  const used = Number(state.usage?.[feature] || 0);
  return {
    feature,
    label: TRIAL_CONFIG.features?.[feature]?.label || feature,
    unit: TRIAL_CONFIG.features?.[feature]?.unit || "",
    used,
    limit,
    percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : 0,
  };
}));

const panelLabel = computed(() => {
  if (state.isLifetimeUser) return "LIFETIME ACCESS";
  if (state.trialExpired) return "FREE TRIAL EXPIRED";
  return "FREE TRIAL";
});

const trialEndsLabel = computed(() => formatMalaysiaDateTime(state.trialExpiresAt) || "recently");

function goToPayment() {
  router.push("/payment");
}
</script>

<style scoped>
.trial-panel {
  width: min(360px, calc(100vw - 32px));
  margin: 0 auto 18px;
  padding: 14px;
  border: 1px solid #d8e5f3;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 10px 28px rgba(18, 37, 63, 0.08);
  color: #14243a;
  font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.trial-panel.lifetime {
  border-color: #bbf7d0;
  background: #f0fdf4;
}

.trial-panel.expired {
  border-color: #fecdd3;
  background: #fff1f2;
}

.trial-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.trial-panel-head span {
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #52627a;
}

.trial-panel-head button {
  border: 0;
  border-radius: 6px;
  background: #126bd8;
  color: #fff;
  padding: 6px 10px;
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
}

.usage-list {
  display: grid;
  gap: 10px;
}

.trial-window {
  margin: 0;
  color: #475569;
  font-size: 0.82rem;
  font-weight: 800;
}

.usage-row {
  display: grid;
  gap: 5px;
}

.usage-row > div:first-child {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.usage-row strong {
  font-size: 0.82rem;
}

.usage-row span {
  font-size: 0.78rem;
  color: #607086;
  white-space: nowrap;
}

.bar {
  height: 6px;
  border-radius: 999px;
  background: #e7eef7;
  overflow: hidden;
}

.bar span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #16a34a, #2563eb);
}

.lifetime-copy {
  margin: 0;
  color: #166534;
  font-size: 0.88rem;
  font-weight: 700;
}

.expired-copy {
  margin: 0;
  color: #be123c;
  font-size: 0.88rem;
  font-weight: 800;
}
</style>
