const assert = require("node:assert/strict");
const test = require("node:test");

const {
  TrialExpiredError,
  buildTrialWindow,
  isTrialLimitError,
  normalizeUsage,
  serializeLimitError,
  trialConfig,
} = require("../scrapers/trialUsageMain");

test("message trial usage is cumulative instead of daily reset", () => {
  const usage = normalizeUsage({
    trialUsage: {
      whatsappMessagesToday: 42,
      facebookMessagesToday: 75,
      lastMessageResetDate: "2026-09-15",
    },
  }, "2026-09-16");

  assert.equal(usage.whatsappMessagesToday, 42);
  assert.equal(usage.facebookMessagesToday, 75);
  assert.equal(usage.emailsSent, 0);
  assert.equal(usage.lastMessageResetDate, "2026-09-15");
  assert.equal(trialConfig.features.emailsSent.counterPath, "trialUsage.emailsSent");
  assert.equal(trialConfig.features.whatsappMessagesToday.limitType, "lifetime");
  assert.equal(trialConfig.features.facebookMessagesToday.limitType, "lifetime");
});

test("trial window expires after configured three-day duration", () => {
  const state = buildTrialWindow(
    { trialStartedAt: "2026-09-27T00:00:00.000Z" },
    new Date("2026-09-30T00:00:01.000Z")
  );

  assert.equal(trialConfig.trialDurationDays, 3);
  assert.equal(state.trialExpiresAt, "2026-09-30T00:00:00.000Z");
  assert.equal(state.trialExpired, true);

  const err = new TrialExpiredError(state);
  assert.equal(isTrialLimitError(err), true);
  assert.deepEqual(serializeLimitError(err), {
    code: "TRIAL_EXPIRED",
    feature: "trial",
    featureLabel: "Free Trial",
    limit: 3,
    usage: 3,
    remaining: 0,
    limitType: "time",
    unit: "days",
    trialExpired: true,
    trialExpiresAt: "2026-09-30T00:00:00.000Z",
    message: "Your 3-day free trial has expired.",
  });
});
