const http = require("http");
const { URL } = require("url");

const MAX_BODY_BYTES = 5 * 1024 * 1024;

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, X-Hub-Signature-256",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(String(text || ""));
}

function sendBuffer(res, statusCode, data, headers = {}) {
  res.writeHead(statusCode, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Disposition, Content-Length, Content-Range, X-Contact-Count",
    ...headers,
  });
  res.end(data);
}

function parseByteRange(rangeHeader, size) {
  const header = String(rangeHeader || "").trim();
  const total = Number(size || 0);
  if (!header || !total) return null;

  const match = header.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;

  let start = match[1] === "" ? null : Number(match[1]);
  let end = match[2] === "" ? null : Number(match[2]);

  if (start === null && end === null) return null;
  if (start === null) {
    const suffixLength = end;
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return { unsatisfiable: true };
    start = Math.max(total - suffixLength, 0);
    end = total - 1;
  } else {
    if (!Number.isFinite(start) || start < 0) return { unsatisfiable: true };
    if (end === null) end = total - 1;
    if (!Number.isFinite(end) || end < start) return { unsatisfiable: true };
    end = Math.min(end, total - 1);
  }

  if (start >= total) return { unsatisfiable: true };
  return { start, end };
}

function sendMediaFile(req, res, result) {
  const data = Buffer.isBuffer(result.data) ? result.data : Buffer.from(result.data || "");
  const totalLength = data.length;
  const filename = String(result.filename || "media").replace(/"/g, "");
  const baseHeaders = {
    "Content-Type": result.mimeType,
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${filename}"`,
  };
  const range = parseByteRange(req.headers.range, totalLength);

  if (range?.unsatisfiable) {
    res.writeHead(416, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Accept-Ranges, Content-Disposition, Content-Length, Content-Range, X-Contact-Count",
      ...baseHeaders,
      "Content-Range": `bytes */${totalLength}`,
      "Content-Length": "0",
    });
    res.end();
    return;
  }

  if (range) {
    const chunk = data.subarray(range.start, range.end + 1);
    return sendBuffer(res, 206, req.method === "HEAD" ? Buffer.alloc(0) : chunk, {
      ...baseHeaders,
      "Content-Range": `bytes ${range.start}-${range.end}/${totalLength}`,
      "Content-Length": String(chunk.length),
    });
  }

  return sendBuffer(res, 200, req.method === "HEAD" ? Buffer.alloc(0) : data, {
    ...baseHeaders,
    "Content-Length": String(totalLength),
  });
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    req.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const raw = await readRequestBody(req);
  if (!raw) return {};
  return JSON.parse(raw);
}

function pathParts(urlPath) {
  return urlPath.split("/").filter(Boolean).map(decodeURIComponent);
}

function isWhatsAppWebhookPath(pathname) {
  return pathname === "/webhooks/whatsapp" || pathname === "/";
}

async function routeApi({ service, req, res, parsedUrl }) {
  const parts = pathParts(parsedUrl.pathname);
  const method = req.method;

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/settings") {
    return sendJson(res, 200, { success: true, settings: service.sanitizedSettings() });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/settings") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, settings: service.saveSettings(body) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/test-connection") {
    const result = await service.testConnection();
    return sendJson(res, result.success ? 200 : 400, result);
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/send-message") {
    const body = await readJsonBody(req);
    const result = await service.sendMessage(body);
    return sendJson(res, 200, result);
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/send-template") {
    const body = await readJsonBody(req);
    const result = await service.sendTemplate(body);
    return sendJson(res, 200, result);
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/api-usage") {
    const result = await service.getApiUsage(Object.fromEntries(parsedUrl.searchParams.entries()));
    return sendJson(res, 200, { success: true, apiUsage: result });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/business-profile/photo") {
    const body = await readJsonBody(req);
    const result = await service.updateBusinessProfilePicture(body);
    return sendJson(res, 200, result);
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/webhook-health") {
    return sendJson(res, 200, { success: true, webhookHealth: service.webhookHealth() });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/delivery-diagnostics") {
    return sendJson(res, 200, { success: true, deliveryDiagnostics: service.getDeliveryDiagnostics(Object.fromEntries(parsedUrl.searchParams.entries())) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/webhook-check") {
    const result = await service.checkWebhookReachability();
    return sendJson(res, 200, result);
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/webhook-test-message") {
    const body = await readJsonBody(req);
    const result = await service.sendWebhookTestMessage(body);
    return sendJson(res, 200, result);
  }

  if ((method === "GET" || method === "HEAD") && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "media" && parts[3]) {
    const result = await service.getMediaFile(parts[3]);
    return sendMediaFile(req, res, result);
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/conversations") {
    return sendJson(res, 200, {
      success: true,
      conversations: service.listConversations(Object.fromEntries(parsedUrl.searchParams.entries())),
    });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/conversations") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.ensureConversation(body) });
  }

  if (method === "GET" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "conversations" && parts[4] === "messages") {
    return sendJson(res, 200, {
      success: true,
      messages: service.getMessages(parts[3]),
      notes: service.getNotes(parts[3]),
    });
  }

  if (method === "PUT" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "conversations" && parts[3]) {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, conversation: service.updateConversation(parts[3], body) });
  }

  if (method === "DELETE" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "conversations" && parts[3]) {
    return sendJson(res, 200, { success: true, ...service.removeConversations([parts[3]]) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/conversations/delete") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.removeConversations(body.ids || body.id || []) });
  }

  if (method === "POST" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "conversations" && parts[4] === "notes") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, note: service.addNote(parts[3], body) });
  }

  if (method === "GET" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "conversations" && parts[4] === "notes") {
    return sendJson(res, 200, { success: true, notes: service.getNotes(parts[3]) });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/contacts") {
    return sendJson(res, 200, {
      success: true,
      contacts: service.listContacts(Object.fromEntries(parsedUrl.searchParams.entries())),
    });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/contacts") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.saveContact(body) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/contacts/import") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.importContactsRows(body.rows || []) });
  }

  if (method === "PUT" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "contacts" && parts[3]) {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.saveContact({ ...body, id: parts[3] }) });
  }

  if (method === "DELETE" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "contacts" && parts[3]) {
    return sendJson(res, 200, { success: true, ...service.removeContacts([parts[3]]) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/contacts/delete") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, ...service.removeContacts(body.ids || body.id || []) });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/contacts/export") {
    const body = await readJsonBody(req);
    const result = service.exportContacts(body);
    if (result.format === "xlsx") {
      return sendBuffer(res, 200, result.data, {
        "Content-Type": result.mimeType,
        "Content-Length": String(result.data.length),
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "X-Contact-Count": String(result.count),
      });
    }
    const data = Buffer.from(result.data, "utf8");
    return sendBuffer(res, 200, data, {
      "Content-Type": result.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "X-Contact-Count": String(result.count),
    });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/templates") {
    return sendJson(res, 200, { success: true, templates: service.listTemplates() });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/templates/sync") {
    return sendJson(res, 200, await service.syncTemplatesFromMeta());
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/templates/submit") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, await service.submitTemplateToMeta(body));
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/templates") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, template: service.saveTemplate(body) });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/campaigns") {
    return sendJson(res, 200, {
      success: true,
      campaigns: service.listCampaigns(Object.fromEntries(parsedUrl.searchParams.entries())),
    });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/campaigns") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, campaign: service.createCampaign(body) });
  }

  if (method === "POST" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "campaigns" && parts[4] === "run-now") {
    const result = await service.runCampaignNow(parts[3]);
    return sendJson(res, 200, result);
  }

  if (method === "POST" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "campaigns" && parts[4] === "cancel") {
    return sendJson(res, 200, { success: true, campaign: service.cancelCampaign(parts[3]) });
  }

  if (method === "DELETE" && parts[0] === "api" && parts[1] === "whatsapp" && parts[2] === "campaigns" && parts[3]) {
    return sendJson(res, 200, { success: true, ...service.removeCampaign(parts[3]) });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/automation-rules") {
    return sendJson(res, 200, { success: true, rules: service.listAutomationRules() });
  }

  if (method === "PUT" && parsedUrl.pathname === "/api/whatsapp/automation-rules") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, rules: service.saveAutomationRules(body.rules || body) });
  }

  if (method === "GET" && parsedUrl.pathname === "/api/whatsapp/analytics") {
    return sendJson(res, 200, {
      success: true,
      analytics: service.analytics(Object.fromEntries(parsedUrl.searchParams.entries())),
    });
  }

  if (method === "POST" && parsedUrl.pathname === "/api/whatsapp/manual-chat-link") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, { success: true, url: service.manualChatLink(body) });
  }

  return false;
}

function tryListen(server, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

async function startWhatsAppCrmHttpServer({ service, log = console, host = process.env.WHATSAPP_CRM_HOST || "127.0.0.1", port = Number(process.env.WHATSAPP_CRM_PORT || 28783) } = {}) {
  if (!service) throw new Error("WhatsApp CRM service is required.");

  const handler = async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type, X-Hub-Signature-256",
          "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
        });
        res.end();
        return;
      }

      const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

      if (req.method === "GET" && isWhatsAppWebhookPath(parsedUrl.pathname)) {
        const result = service.verifyWebhook(Object.fromEntries(parsedUrl.searchParams.entries()));
        if (result.success) return sendText(res, 200, result.challenge);
        return sendJson(res, result.status || 403, result);
      }

      if (req.method === "POST" && isWhatsAppWebhookPath(parsedUrl.pathname)) {
        const rawBody = await readRequestBody(req);
        const result = await service.handleWebhookHttp(rawBody, req.headers);
        return sendJson(res, result.success ? 200 : result.status || 400, result);
      }

      if (parsedUrl.pathname.startsWith("/api/whatsapp")) {
        const routed = await routeApi({ service, req, res, parsedUrl });
        if (routed !== false) return;
      }

      sendJson(res, 404, { success: false, error: "Not found." });
    } catch (err) {
      const status = err.status || err.statusCode || 500;
      const message = status >= 500 ? "WhatsApp CRM server error." : err.message;
      log.error?.("WhatsApp CRM HTTP route failed:", err.message);
      sendJson(res, status, {
        success: false,
        error: message,
        requiresTemplate: Boolean(err.requiresTemplate),
        reason: err.reason || null,
        help: err.help || null,
      });
    }
  };

  let activeServer = null;
  let activePort = port;
  const basePort = Number.isFinite(port) && port > 0 ? port : 28783;

  for (let offset = 0; offset < 20; offset += 1) {
    const candidatePort = basePort + offset;
    const server = http.createServer(handler);
    try {
      await tryListen(server, host, candidatePort);
      activeServer = server;
      activePort = candidatePort;
      break;
    } catch (err) {
      if (err.code !== "EADDRINUSE") throw err;
    }
  }

  if (!activeServer) throw new Error("Could not start WhatsApp CRM local server.");

  const publicHost = host === "0.0.0.0" ? "localhost" : host;
  const localUrl = `http://${publicHost}:${activePort}/webhooks/whatsapp`;
  service.setLocalWebhookUrl(localUrl);
  log.info?.(`WhatsApp CRM local API listening at http://${publicHost}:${activePort}`);

  return {
    server: activeServer,
    host,
    port: activePort,
    localUrl,
    close: () => new Promise((resolve) => activeServer.close(resolve)),
  };
}

module.exports = {
  isWhatsAppWebhookPath,
  startWhatsAppCrmHttpServer,
};
