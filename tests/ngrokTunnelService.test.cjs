const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { createNgrokTunnelService } = require("../scrapers/whatsapp/ngrokTunnelService");

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ngrok-tunnel-service-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fakeSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(`encrypted:${value}`),
    decryptString: (buffer) => buffer.toString("utf8").replace(/^encrypted:/, ""),
  };
}

test("ngrok tunnel starts against the local webhook base URL", async (t) => {
  const userDataPath = makeTempDir(t);
  let capturedConfig = null;
  let closed = false;
  const service = createNgrokTunnelService({
    userDataPath,
    safeStorage: fakeSafeStorage(),
    log: { info: () => {}, error: () => {} },
    ngrokFactory: () => ({
      forward: async (config) => {
        capturedConfig = config;
        return {
          url: () => "https://demo.ngrok.app",
          close: async () => {
            closed = true;
          },
        };
      },
    }),
  });

  const status = await service.start({
    localUrl: "http://127.0.0.1:28783/webhooks/whatsapp",
    authtoken: "secret-token",
    domain: "https://reserved.ngrok.app/ignored",
    region: "eu",
  });

  assert.equal(capturedConfig.addr, "http://127.0.0.1:28783");
  assert.equal(capturedConfig.authtoken, "secret-token");
  assert.equal(capturedConfig.domain, "reserved.ngrok.app");
  assert.equal(capturedConfig.region, "eu");
  assert.equal(status.status, "running");
  assert.equal(status.webhookUrl, "https://demo.ngrok.app/webhooks/whatsapp");
  assert.equal(status.authtokenConfigured, true);
  assert.equal(status.authtokenSource, "stored");

  const stopped = await service.stop();

  assert.equal(closed, true);
  assert.equal(stopped.status, "stopped");
  assert.equal(stopped.publicUrl, "");
  assert.equal(stopped.lastWebhookUrl, "https://demo.ngrok.app/webhooks/whatsapp");
});

test("ngrok tunnel requires an auth token", async (t) => {
  const userDataPath = makeTempDir(t);
  const service = createNgrokTunnelService({
    userDataPath,
    log: { info: () => {}, error: () => {} },
    ngrokFactory: () => ({
      forward: async () => {
        throw new Error("forward should not run without a token");
      },
    }),
  });

  await assert.rejects(
    service.start({ localUrl: "http://127.0.0.1:28783/webhooks/whatsapp" }),
    /ngrok auth token/
  );
});
