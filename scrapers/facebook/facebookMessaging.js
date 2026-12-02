const fs = require("fs");
const { normalizeProfile } = require("./facebookProfiles");
const {
  extractProfileId,
  isLikelySessionExpiredText,
  normalizeProfileUrl,
  normalizeUrl,
  personalizeMessage,
  sleep,
} = require("./facebookUtils");

function clampDelay(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(120000, Math.max(5000, Math.floor(number)));
}

async function bodyText(page) {
  return page.evaluate(() => document.body?.innerText || "").catch(() => "");
}

async function findVisibleTextbox(page) {
  const selectors = [
    'div[role="textbox"][contenteditable="true"]',
    'div[data-lexical-editor="true"][contenteditable="true"]',
    '[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"][aria-label*="message" i]',
    '[contenteditable="true"][aria-placeholder*="message" i]',
    'div[aria-label="Message"][contenteditable="true"]',
    'div[aria-label="Aa"][contenteditable="true"]',
    'div[aria-label*="Message" i][contenteditable="true"]',
    'div[aria-label*="Aa" i][contenteditable="true"]',
  ];

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const handles = [];
    for (const selector of selectors) {
      handles.push(...(await page.$$(selector).catch(() => [])));
    }

    const candidates = [];
    for (const handle of handles) {
      const info = await handle
        .evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          const labels = [];
          let node = el;
          for (let depth = 0; node && depth < 5; depth += 1) {
            labels.push(node.getAttribute?.("aria-label") || "");
            labels.push(node.getAttribute?.("aria-placeholder") || "");
            labels.push(node.getAttribute?.("placeholder") || "");
            labels.push(node.getAttribute?.("data-placeholder") || "");
            labels.push(node.getAttribute?.("data-lexical-editor") || "");
            node = node.parentElement;
          }
          const labelText = labels.join(" ").toLowerCase();
          const onMessengerRoute = /\/messages\/|messenger\.com/i.test(location.href);
          const visible =
            rect.width > 30 &&
            rect.height > 10 &&
            style.visibility !== "hidden" &&
            style.display !== "none" &&
            style.pointerEvents !== "none";

          if (!visible) {
            return { visible: false, score: 0 };
          }

          if (
            el.closest('[role="search"], form[role="search"], [aria-label*="Search" i]') ||
            labelText.includes("search") ||
            labelText.includes("comment") ||
            labelText.includes("what's on your mind") ||
            labelText.includes("write a post")
          ) {
            return { visible: false, score: 0 };
          }

          const messageLike =
            onMessengerRoute ||
            labelText.includes("message") ||
            labelText.includes("messenger") ||
            labelText.includes("type a message") ||
            labelText.includes("write a message") ||
            /\baa\b/.test(labelText);

          if (!messageLike) {
            return { visible: false, score: 0 };
          }

          let score = rect.top + rect.height;
          if (labelText.includes("message") || /\baa\b/.test(labelText)) score += 5000;
          if (onMessengerRoute) score += 2500;
          if (el.closest('[role="main"]')) score += 1000;
          if (el.closest('[aria-label*="Message" i], [aria-label*="Conversation" i]')) score += 1500;
          return { visible: true, score };
        })
        .catch(() => ({ visible: false, score: 0 }));

      if (info.visible) candidates.push({ handle, score: info.score });
    }

    candidates.sort((a, b) => b.score - a.score);
    const winner = candidates[0]?.handle || null;

    for (const handle of handles) {
      if (handle !== winner) await handle.dispose().catch(() => {});
    }

    if (winner) return winner;
    await sleep(700);
  }

  return null;
}

async function clickButtonByText(page, patterns) {
  const coords = await page
    .evaluate((buttonPatterns) => {
      const regexes = buttonPatterns.map((pattern) => new RegExp(pattern, "i"));
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          style.pointerEvents !== "none"
        );
      };

      const candidates = Array.from(document.querySelectorAll('div[role="button"], a[role="button"], button, a[href]'));
      const matches = [];
      for (const candidate of candidates) {
        const ariaLabel = candidate.getAttribute("aria-label") || "";
        const title = candidate.getAttribute("title") || "";
        const textParts = [candidate.innerText, candidate.textContent, ariaLabel, title]
          .map((part) => String(part || "").replace(/\s+/g, " ").trim())
          .filter(Boolean);
        const text = Array.from(new Set(textParts)).join(" ");
        if (!text || !regexes.some((regex) => regex.test(text))) continue;
        if (!visible(candidate)) continue;
        const disabled = candidate.getAttribute("aria-disabled") === "true" || candidate.disabled;
        if (disabled) continue;
        const rect = candidate.getBoundingClientRect();
        let score = rect.top + rect.height;
        if (/^message$/i.test(text) || /^message$/i.test(ariaLabel)) score += 10000;
        if (/^message\b/i.test(text) || /^message\b/i.test(ariaLabel)) score += 7000;
        if (/\/messages\/|messenger\.com/i.test(candidate.href || "")) score += 4000;
        if (candidate.closest('[role="main"]')) score += 1000;
        matches.push({
          x: Math.round(rect.left + rect.width / 2),
          y: Math.round(rect.top + rect.height / 2),
          score,
        });
      }

      matches.sort((a, b) => b.score - a.score);
      return matches[0] || null;
    }, patterns)
    .catch(() => null);

  if (!coords) return false;
  await page.mouse.click(coords.x, coords.y);
  return true;
}

async function clickProfileMessageButton(page) {
  if (await clickButtonByText(page, ["^message$", "^message\\b", "send message"])) {
    return true;
  }

  const openedMenu = await clickButtonByText(page, [
    "^more$",
    "more options",
    "see options",
    "^\\.\\.\\.$",
    "^\\.\\s*\\.\\s*\\.$",
  ]);

  if (!openedMenu) return false;
  await sleep(800);
  return clickButtonByText(page, ["^message$", "^message\\b", "send message"]);
}

async function handleMessengerPrompts(page) {
  await sleep(800);
  await clickButtonByText(page, ["^continue$", "continue to messenger", "^ok$", "^not now$", "^accept$"]).catch(() => false);
  await sleep(1000);
}

function numericProfileId(value) {
  const id = String(value || "").trim();
  return /^\d{3,}$/.test(id) ? id : "";
}

function groupMemberProfileUrl(profile) {
  const profileId = numericProfileId(profile.profileId) || extractProfileId(profile.profileUrl);
  if (!profileId) return "";

  const groupUrl = normalizeUrl(profile.groupUrl);
  if (!groupUrl) return "";

  try {
    const url = new URL(groupUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] !== "groups" || !parts[1]) return "";
    return `https://www.facebook.com/groups/${encodeURIComponent(parts[1])}/user/${profileId}`;
  } catch (_) {
    return "";
  }
}

function messengerThreadTargets(profile) {
  const targets = [];
  const add = (profileId) => {
    const safeId = numericProfileId(profileId);
    if (!safeId) return;
    const target = `https://www.facebook.com/messages/t/${safeId}/`;
    if (!targets.includes(target)) targets.push(target);
  };

  add(profile.profileId);
  add(extractProfileId(profile.profileUrl));
  return targets;
}

function profilePageTargets(profile) {
  const targets = [];
  const add = (value) => {
    const normalized = normalizeProfileUrl(value);
    if (!normalized || targets.includes(normalized)) return;
    targets.push(normalized);
  };

  const rawProfileUrl = normalizeUrl(profile.profileUrl);
  if (rawProfileUrl) {
    try {
      const url = new URL(rawProfileUrl);
      const parts = url.pathname.split("/").filter(Boolean);
      const userIndex = parts.findIndex((part) => part === "user");
      const groupUserId = userIndex >= 0 ? parts[userIndex + 1] : "";
      if (parts[0] === "groups" && /^\d{3,}$/.test(groupUserId || "")) {
        add(rawProfileUrl);
      }
    } catch (_) {}
  }

  add(groupMemberProfileUrl(profile));
  add(profile.profileUrl);

  const profileId = numericProfileId(profile.profileId) || extractProfileId(profile.profileUrl);
  if (profileId) add(`https://www.facebook.com/profile.php?id=${profileId}`);

  return targets;
}

async function openComposer(page, profile, log) {
  const messengerTargets = messengerThreadTargets(profile);
  const profileTargets = profilePageTargets(profile);

  for (const targetUrl of messengerTargets) {
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await sleep(2500);
    await handleMessengerPrompts(page);

    const text = await bodyText(page);
    if (isLikelySessionExpiredText(text)) {
      const err = new Error("Facebook session expired. Please log in again.");
      err.code = "FACEBOOK_SESSION_EXPIRED";
      throw err;
    }

    const textbox = await findVisibleTextbox(page);
    if (textbox) return textbox;

    log?.warn("Message box was not available on Messenger route:", {
      profile: profile.profileUrl || profile.profileId,
      url: page.url(),
    });
  }

  for (const targetUrl of profileTargets) {
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await sleep(2500);

    const text = await bodyText(page);
    if (isLikelySessionExpiredText(text)) {
      const err = new Error("Facebook session expired. Please log in again.");
      err.code = "FACEBOOK_SESSION_EXPIRED";
      throw err;
    }

    const clicked = await clickProfileMessageButton(page);
    if (!clicked) {
      log?.warn("Message button was not available on profile route:", {
        profile: profile.profileUrl || profile.profileId,
        url: page.url(),
      });
      continue;
    }

    await sleep(2500);
    await handleMessengerPrompts(page);

    const textbox = await findVisibleTextbox(page);
    if (textbox) return textbox;

    log?.warn("Message box was not available after opening profile route:", {
      profile: profile.profileUrl || profile.profileId,
      url: page.url(),
    });
  }

  if (!profileTargets.length) {
    throw new Error("Missing profile URL.");
  }
  throw new Error("Message button was not available for this profile.");
}

async function composerText(page, textbox = null) {
  const target = textbox || (await findVisibleTextbox(page));
  if (target) {
    const text = await target.evaluate((el) => (el.innerText || el.textContent || "").trim()).catch(() => "");
    if (text) return text;
  }

  return page
    .evaluate(() => {
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        const label = [
          el.getAttribute?.("aria-label") || "",
          el.getAttribute?.("aria-placeholder") || "",
          el.getAttribute?.("data-placeholder") || "",
          el.closest?.("[aria-label]")?.getAttribute?.("aria-label") || "",
        ]
          .join(" ")
          .toLowerCase();
        return (
          rect.width > 30 &&
          rect.height > 10 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          style.pointerEvents !== "none" &&
          !label.includes("search") &&
          !label.includes("comment")
        );
      };

      const boxes = Array.from(document.querySelectorAll('div[role="textbox"][contenteditable="true"], div[data-lexical-editor="true"][contenteditable="true"]'));
      const visibleBoxes = boxes.filter(visible);
      const el = visibleBoxes[visibleBoxes.length - 1] || boxes[boxes.length - 1];
      return (el?.innerText || el?.textContent || "").trim();
    })
    .catch(() => "");
}

async function waitForComposerText(page, textbox = null, timeoutMs = 4500) {
  const deadline = Date.now() + timeoutMs;
  let text = "";

  while (Date.now() < deadline) {
    text = await composerText(page, textbox);
    if (text.trim()) return true;
    await sleep(200);
  }

  return Boolean(text.trim());
}

async function insertMessage(page, textbox, message) {
  const text = String(message || "");
  if (!text.trim()) return textbox;

  const target = (await findVisibleTextbox(page)) || textbox;
  await target.click();
  await page.evaluate((el) => el.focus(), target).catch(() => {});
  await sleep(300);
  await page.keyboard.down("Control").catch(() => {});
  await page.keyboard.press("A").catch(() => {});
  await page.keyboard.up("Control").catch(() => {});
  await page.keyboard.press("Backspace").catch(() => {});
  await sleep(150);

  await page
    .evaluate(
      (el, textValue) => {
        el.focus();
        const active = document.activeElement || el;
        const transfer = new DataTransfer();
        transfer.setData("text/plain", textValue);
        const pasteEvent = new ClipboardEvent("paste", {
          clipboardData: transfer,
          bubbles: true,
          cancelable: true,
        });
        active.dispatchEvent(pasteEvent);
      },
      target,
      text
    )
    .catch(async () => {
      await page.keyboard.type(text.replace(/\r?\n/g, " "), { delay: 12 });
    });

  let hasText = await waitForComposerText(page, target);

  if (!hasText) {
    await page.evaluate((textValue) => document.execCommand("insertText", false, textValue), text).catch(async () => {
      await page.keyboard.type(text.replace(/\r?\n/g, " "), { delay: 12 });
    });
    hasText = await waitForComposerText(page, target, 2500);
  }

  if (!hasText) throw new Error("Message text did not appear in the Messenger composer.");
  return (await findVisibleTextbox(page)) || target;
}

function normalizeAttachmentPaths(attachments) {
  return (Array.isArray(attachments) ? attachments : [])
    .map((filePath) => String(filePath || "").trim())
    .filter((filePath) => {
      try {
        return filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile();
      } catch (_) {
        return false;
      }
    });
}

async function attachFiles(page, attachmentPaths) {
  if (!attachmentPaths.length) return;

  await page
    .evaluate(() => {
      document.querySelectorAll('input[type="file"]').forEach((input) => {
        input.style.cssText = [
          "display:block!important",
          "visibility:visible!important",
          "opacity:1!important",
          "position:fixed!important",
          "top:0",
          "left:0",
          "width:1px",
          "height:1px",
          "z-index:99999",
        ].join(";");
      });
    })
    .catch(() => {});

  let inputs = await page.$$('input[type="file"]').catch(() => []);
  if (!inputs.length) {
    await clickButtonByText(page, ["attach", "photo", "image", "video", "file"]).catch(() => false);
    await sleep(700);
    inputs = await page.$$('input[type="file"]').catch(() => []);
  }

  const fileInputIndex = await page
    .evaluate(() => {
      const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
      if (!inputs.length) return -1;

      const scored = inputs.map((input, index) => {
        const accept = (input.accept || "").toLowerCase();
        let score = 0;
        if (accept.includes("image") || accept.includes("video") || accept.includes("gif")) score += 100;
        if (!accept || accept.includes("*")) score += 20;
        return { index, score };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored[0].index;
    })
    .catch(() => -1);

  const fileInput = inputs[fileInputIndex] || inputs[0] || null;
  if (!fileInput) {
    throw new Error("Media upload control was not available.");
  }

  await fileInput.uploadFile(...attachmentPaths);
  await waitForAttachmentsReady(page, attachmentPaths);
}

async function attachmentPreviewState(page) {
  return page
    .evaluate(() => {
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };

      const textboxes = Array.from(document.querySelectorAll('div[role="textbox"][contenteditable="true"], div[data-lexical-editor="true"][contenteditable="true"]'));
      const composer = textboxes
        .filter((el) => {
          const label = [
            el.getAttribute?.("aria-label") || "",
            el.getAttribute?.("aria-placeholder") || "",
            el.getAttribute?.("data-placeholder") || "",
            el.closest?.("[aria-label]")?.getAttribute?.("aria-label") || "",
          ]
            .join(" ")
            .toLowerCase();
          return visible(el) && !label.includes("search") && !label.includes("comment");
        })
        .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];

      const scopes = [];
      let node = composer;
      for (let depth = 0; node && depth < 10; depth += 1) {
        if (node === document.body || node === document.documentElement) break;
        scopes.push(node);
        node = node.parentElement;
      }
      if (!scopes.length) scopes.push(document.body);

      const uploading = Array.from(document.querySelectorAll('[role="progressbar"], [aria-label], span, div')).some((el) => {
        const label = `${el.getAttribute?.("aria-label") || ""} ${el.textContent || ""}`.toLowerCase();
        return visible(el) && /uploading|processing|preparing/.test(label);
      });

      const preview = scopes.some((scope) =>
        Array.from(scope.querySelectorAll('img[src^="blob:"], video, canvas, [aria-label]')).some((el) => {
          const label = (el.getAttribute?.("aria-label") || "").toLowerCase();
          return visible(el) && (el.matches('img[src^="blob:"], video, canvas') || label.includes("remove attachment") || label === "remove");
        })
      );

      return { uploading, preview };
    })
    .catch(() => ({ uploading: false, preview: false }));
}

async function waitForAttachmentsReady(page, attachmentPaths) {
  const hasVideo = attachmentPaths.some((filePath) => /\.(mp4|mov|m4v|webm|avi|mkv|flv)$/i.test(filePath));
  const deadline = Date.now() + (hasVideo ? 150000 : 35000);
  let sawPreview = false;

  while (Date.now() < deadline) {
    const state = await attachmentPreviewState(page);

    sawPreview = sawPreview || state.preview;
    if (sawPreview && !state.uploading) {
      await sleep(700);
      return;
    }

    await sleep(500);
  }

  throw new Error("Media did not finish uploading in Messenger.");
}

async function clickSendButton(page) {
  const coords = await page
    .evaluate(() => {
      const visible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };

      const candidates = Array.from(document.querySelectorAll('div[role="button"], button, [aria-label]')).filter((el) => {
        const label = (el.getAttribute("aria-label") || el.innerText || el.textContent || "").trim();
        const disabled = el.getAttribute("aria-disabled") === "true" || el.disabled;
        return visible(el) && !disabled && /^(send|press enter to send)$|send message/i.test(label);
      });

      const target = candidates[candidates.length - 1];
      if (!target) return null;

      const rect = target.getBoundingClientRect();
      return {
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
      };
    })
    .catch(() => null);

  if (!coords) return false;
  await page.mouse.click(coords.x, coords.y);
  return true;
}

async function sendComposer(page, textbox) {
  await sleep(300);
  if (await clickSendButton(page)) return;

  const target = (await findVisibleTextbox(page)) || textbox;
  await target.click().catch(() => {});
  await page.keyboard.press("Enter");
}

async function waitForSendToSettle(page, { requireTextClear = false, requireAttachmentClear = false } = {}) {
  await sleep(1200);
  const deadline = Date.now() + 10000;
  let lastState = { text: "", uploading: false, preview: false };

  while (Date.now() < deadline) {
    const [text, attachments] = await Promise.all([composerText(page), attachmentPreviewState(page)]);
    const state = { text, uploading: attachments.uploading, preview: attachments.preview };

    lastState = state;
    if (!state.text && !state.uploading && (!requireAttachmentClear || !state.preview)) return;
    await sleep(300);
  }

  if (requireTextClear && lastState.text) {
    throw new Error("Messenger did not send the message. The text remained in the composer.");
  }
  if (requireAttachmentClear && lastState.preview) {
    throw new Error("Messenger did not send the media. The attachment preview remained in the composer.");
  }
  if (lastState.uploading) {
    throw new Error("Messenger media upload did not finish.");
  }
}

async function sleepInterruptibly(ms, shouldStop) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (shouldStop?.()) return true;
    await sleep(Math.min(500, deadline - Date.now()));
  }
  return Boolean(shouldStop?.());
}

function normalizedMessageStatus(status) {
  const safeStatus = String(status || "not_sent").toLowerCase();
  return ["not_sent", "queued", "sending", "sent", "failed", "skipped"].includes(safeStatus) ? safeStatus : "not_sent";
}

function patchProfile(profile, patch) {
  return normalizeProfile({
    ...profile,
    ...patch,
    id: profile.id,
  });
}

async function sendMessages({
  session,
  profiles,
  message,
  attachments = [],
  delayMinMs = 15000,
  delayMaxMs = 30000,
  skipAlreadyMessaged = true,
  messageLimiter = null,
  onProgress,
  shouldStop,
  log,
}) {
  const selected = (profiles || []).map(normalizeProfile).filter(Boolean);
  const workingProfiles = selected.map((profile) => ({ ...profile }));
  const attachmentPaths = normalizeAttachmentPaths(attachments);
  const hasMessage = String(message || "").trim().length > 0;
  if (!workingProfiles.length) throw new Error("No profiles selected.");
  if (!hasMessage && !attachmentPaths.length) throw new Error("Enter a message or attach media before sending.");

  await session.ensureLoggedIn();

  const minDelay = clampDelay(delayMinMs, 15000);
  const maxDelay = Math.max(minDelay, clampDelay(delayMaxMs, 30000));
  const page = await session.newPage();
  const startedAt = Date.now();
  const summary = {
    total: workingProfiles.length,
    completed: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    stopped: false,
  };

  const emit = (payload) => {
    onProgress?.({
      ...summary,
      elapsedMs: Date.now() - startedAt,
      ...payload,
    });
  };

  try {
    log.info("Facebook messaging started:", { total: workingProfiles.length });
    for (let index = 0; index < workingProfiles.length; index += 1) {
      const profile = workingProfiles[index];
      if (skipAlreadyMessaged && normalizedMessageStatus(profile.messageStatus) === "sent") continue;
      workingProfiles[index] = patchProfile(profile, {
        messageStatus: "queued",
        messageError: "",
      });
    }
    emit({ status: "queued" });

    for (let index = 0; index < workingProfiles.length; index += 1) {
      let profile = workingProfiles[index];

      if (shouldStop?.()) {
        summary.stopped = true;
        summary.completed += workingProfiles.length - index;
        summary.skipped += workingProfiles.length - index;
        for (let rest = index; rest < workingProfiles.length; rest += 1) {
          workingProfiles[rest] = patchProfile(workingProfiles[rest], {
            messageStatus: "skipped",
            messageError: "Stopped by user.",
          });
        }
        emit({ status: "stopped", profile: workingProfiles[index] });
        break;
      }

      if (!profile.profileUrl && !profile.profileId) {
        summary.completed += 1;
        summary.skipped += 1;
        profile = patchProfile(profile, {
          messageStatus: "skipped",
          messageError: "Missing profile URL.",
        });
        workingProfiles[index] = profile;
        emit({ status: "skipped", profile, error: "Missing profile URL." });
        continue;
      }

      if (skipAlreadyMessaged && normalizedMessageStatus(profile.messageStatus) === "sent") {
        summary.completed += 1;
        summary.skipped += 1;
        emit({ status: "skipped", profile, profileStatus: "sent", error: "Already messaged." });
        continue;
      }

      profile = patchProfile(profile, {
        messageStatus: "sending",
        messageError: "",
      });
      workingProfiles[index] = profile;
      emit({ status: "sending", profile });

      let messageReservation = null;
      try {
        if (messageLimiter && typeof messageLimiter.take === "function") {
          messageReservation = await messageLimiter.take(1);
        }
        const finalMessage = personalizeMessage(message, profile);
        let textbox = await openComposer(page, profile, log);
        if (hasMessage) {
          textbox = await insertMessage(page, textbox, finalMessage);
          await sendComposer(page, textbox);
          await waitForSendToSettle(page, { requireTextClear: true });
        }

        if (attachmentPaths.length) {
          if (hasMessage) await sleep(1500);
          textbox = (await findVisibleTextbox(page)) || textbox;
          await attachFiles(page, attachmentPaths);
          await sendComposer(page, textbox);
          await waitForSendToSettle(page, { requireAttachmentClear: true });
        }

        summary.completed += 1;
        summary.sent += 1;
        profile = patchProfile(profile, {
          status: "messaged",
          messageStatus: "sent",
          lastMessageAt: new Date().toISOString(),
          messageError: "",
        });
        workingProfiles[index] = profile;
        log.info("Facebook message sent:", profile.profileUrl || profile.profileId);
        emit({ status: "sent", profile });
      } catch (err) {
        if (messageReservation && typeof messageLimiter?.refund === "function") {
          await messageLimiter.refund(messageReservation);
          messageReservation = null;
        }
        summary.completed += 1;
        summary.failed += 1;
        profile = patchProfile(profile, {
          messageStatus: "failed",
          messageError: err.message,
        });
        workingProfiles[index] = profile;
        log.warn("Facebook message failed:", {
          profile: profile.profileUrl || profile.profileId,
          error: err.message,
        });
        emit({ status: "failed", profile, error: err.message });

        if (err?.code === "TRIAL_LIMIT_REACHED") {
          summary.stopped = true;
          const remainingCount = workingProfiles.length - index - 1;
          summary.completed += remainingCount;
          summary.skipped += remainingCount;
          for (let rest = index + 1; rest < workingProfiles.length; rest += 1) {
            workingProfiles[rest] = patchProfile(workingProfiles[rest], {
              messageStatus: "skipped",
              messageError: "Facebook messaging trial limit reached.",
            });
          }
          break;
        }

        if (err.code === "FACEBOOK_SESSION_EXPIRED" || /session expired|log in again/i.test(err.message)) {
          throw err;
        }
      }

      if (index < workingProfiles.length - 1 && !shouldStop?.()) {
        const waitMs = minDelay + Math.random() * (maxDelay - minDelay);
        emit({ status: "waiting", waitMs: Math.round(waitMs) });
        await sleepInterruptibly(waitMs, shouldStop);
      }
    }

    log.info(summary.stopped ? "Facebook messaging stopped" : "Facebook messaging completed", summary);
    return {
      success: true,
      ...summary,
      profiles: workingProfiles,
    };
  } finally {
    try {
      await page.close();
    } catch (_) {}
  }
}

module.exports = {
  sendMessages,
};
