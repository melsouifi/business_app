<template>
  <main class="payment-page">
    <section class="payment-card">
      <router-link to="/home" class="back-home">Back to Home</router-link>

      <div class="card-head">
        <p class="eyebrow">Get Lifetime Access</p>
        <h1>Lifetime Access</h1>
        <p>{{ config.pricing.label }}. {{ config.pricing.description }}</p>
      </div>

      <p v-if="trialExpiredNotice" class="trial-expired-note">
        Your free trial has ended. Upgrade to continue using the app.
      </p>

      <div class="offer" :class="{ expired: !offerActive }">
        <strong>{{ offerActive ? "Limited-time offer" : "One-time payment" }}</strong>
        <span v-if="offerActive">Ends {{ config.offerDeadlineLabel }}</span>
        <span v-else>Pay once for lifetime access and future updates.</span>
      </div>

      <div class="methods">
        <article class="method">
          <span>Malaysia</span>
          <h2>Pay with JomPay</h2>
          <p class="amount">{{ jompay.amountLabel }}</p>
          <dl>
            <div>
              <dt>Biller Code</dt>
              <dd>
                {{ jompay.billerCode }}
                <button type="button" @click="copy(jompay.billerCode)">Copy</button>
              </dd>
            </div>
            <div>
              <dt>Reference No.</dt>
              <dd>
                {{ jompay.referenceNo }}
                <button type="button" @click="copy(jompay.referenceNo)">Copy</button>
              </dd>
            </div>
          </dl>
        </article>

        <article class="method patreon">
          <span>Outside Malaysia</span>
          <h2>Pay with Patreon</h2>
          <p class="amount">{{ config.paymentMethods.patreon.amountLabel }}</p>
          <p class="method-note">Use the configured Patreon payment link for outside Malaysia payments.</p>
          <button type="button" class="pay-btn" :disabled="!patreonUrl" @click="openPatreon">
            {{ patreonUrl ? "Get Lifetime Access on Patreon" : "Patreon link not configured" }}
          </button>
        </article>
      </div>

      <div class="activation">
        <p>Already purchased? Ask the app owner to activate your account, then refresh your license.</p>
        <button type="button" @click="refreshLicense">Refresh Lifetime Access</button>
        <span v-if="status" :class="statusType">{{ status }}</span>
      </div>
    </section>
  </main>
</template>

<script setup>
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getUsage, offerIsActive, paymentMethodUrl, TRIAL_CONFIG } from "../services/trialUsageService";

const router = useRouter();
const route = useRoute();
const config = TRIAL_CONFIG;
const jompay = config.paymentMethods.jompay;
const patreonUrl = computed(() => paymentMethodUrl("patreon"));
const offerActive = computed(() => offerIsActive());
const trialExpiredNotice = computed(() => route.query.trial === "expired");
const status = ref("");
const statusType = ref("info");

async function copy(value) {
  try {
    await navigator.clipboard.writeText(String(value || ""));
    status.value = "Copied.";
    statusType.value = "success";
  } catch (_) {
    status.value = "Copy failed. Select the value manually.";
    statusType.value = "error";
  }
}

function openPatreon() {
  const url = patreonUrl.value;
  if (!url) return;
  if (window.electronAPI?.openExternal) window.electronAPI.openExternal(url);
  else window.open(url, "_blank", "noopener");
}

async function refreshLicense() {
  status.value = "Checking license...";
  statusType.value = "info";
  const state = await getUsage().catch((err) => {
    status.value = err.message || "Could not refresh license.";
    statusType.value = "error";
    return null;
  });
  if (!state) return;
  if (state.isLifetimeUser) {
    status.value = "Lifetime access is active.";
    statusType.value = "success";
    router.push("/home");
  } else {
    status.value = "Lifetime access is not active yet.";
    statusType.value = "error";
  }
}
</script>

<style scoped>
.payment-page {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 48px 20px;
  background: #f3f7fb;
  color: #15243a;
  font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.payment-card {
  width: min(860px, 100%);
  border: 1px solid #d7e4f2;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.12);
  padding: 28px;
}

.back-home {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 18px;
  border: 1px solid #cbd8e6;
  border-radius: 6px;
  background: #fff;
  color: #24364f;
  padding: 9px 12px;
  font-size: 0.88rem;
  font-weight: 800;
  text-decoration: none;
}

.back-home:hover {
  border-color: #126bd8;
  color: #126bd8;
}

.card-head {
  text-align: center;
  margin-bottom: 20px;
}

.eyebrow {
  margin: 0 0 6px;
  color: #126bd8;
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  font-size: 2rem;
  line-height: 1.15;
}

.card-head p:last-child {
  color: #5f7088;
}

.offer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid #f2d58a;
  border-radius: 8px;
  background: #fffbeb;
  color: #8a5b00;
  font-weight: 800;
}

.trial-expired-note {
  margin: 0 0 18px;
  border: 1px solid #fecdd3;
  border-radius: 8px;
  background: #fff1f2;
  color: #be123c;
  padding: 12px 14px;
  font-weight: 800;
  text-align: center;
}

.offer.expired {
  border-color: #e5e7eb;
  background: #f8fafc;
  color: #64748b;
}

.methods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.method {
  border: 1px solid #dbe7f4;
  border-radius: 8px;
  padding: 18px;
  background: #fbfdff;
}

.method span {
  display: block;
  color: #5f7088;
  font-size: 0.74rem;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.method h2 {
  margin: 8px 0;
  font-size: 1.2rem;
}

.amount {
  margin: 0 0 14px;
  color: #126bd8;
  font-size: 1.8rem;
  font-weight: 900;
}

dl {
  display: grid;
  gap: 10px;
  margin: 0;
}

dt {
  color: #6a7a91;
  font-size: 0.78rem;
  font-weight: 800;
}

dd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 3px 0 0;
  border: 1px solid #dbe7f4;
  border-radius: 6px;
  background: #fff;
  padding: 10px;
  font-size: 1.1rem;
  font-weight: 900;
}

button {
  border: 0;
  border-radius: 6px;
  padding: 9px 12px;
  font-weight: 800;
  cursor: pointer;
}

dd button {
  background: #eef5ff;
  color: #126bd8;
}

.pay-btn {
  width: 100%;
  background: #ff4560;
  color: #fff;
}

.pay-btn:disabled {
  cursor: not-allowed;
  background: #e5e7eb;
  color: #64748b;
}

.method-note {
  min-height: 44px;
  color: #607086;
}

.activation {
  display: grid;
  gap: 10px;
  margin-top: 18px;
  border-top: 1px solid #e5edf6;
  padding-top: 18px;
  text-align: center;
}

.activation p {
  margin: 0;
  color: #607086;
}

.activation button {
  justify-self: center;
  background: #126bd8;
  color: #fff;
}

.activation span {
  font-weight: 800;
}

.activation span.success {
  color: #15803d;
}

.activation span.error {
  color: #be123c;
}

.activation span.info {
  color: #475569;
}

@media (max-width: 760px) {
  .methods {
    grid-template-columns: 1fr;
  }

  .offer {
    flex-direction: column;
  }
}
</style>
