/**
 * facebookScraper.js
 *
 * Fixes applied (all double-message sources resolved):
 *  Fix 1 — insertText fallback: removed inputEl.click() before execCommand (was re-triggering events)
 *  Fix 2 — sendMessages: removed redundant outer inputEl.click() before insertText (insertText handles focus)
 *  Fix 3 — insertText: re-queries a fresh element handle to avoid stale handle sending to wrong element
 *  Fix 4 — sendMessages: polls textbox for actual content BEFORE pressing Enter (prevents Enter mid-Lexical-commit)
 */

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const fs   = require('fs');
const path = require('path');

let browser    = null;
let page       = null;
let sessionDir = null;

const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const sleep   = ms => new Promise(r => setTimeout(r, ms));

// ── Chrome path detection ──────────────────────────────────────────────────────
function getChromePath() {
    if (process.platform === 'win32') {
        const c = [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
        ];
        return c.find(p => fs.existsSync(p)) || null;
    }
    if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(p => fs.existsSync(p)) || null;
}

// ── Session check ──────────────────────────────────────────────────────────────
function checkSession(userDataDir) {
    try {
        sessionDir = userDataDir;

        // If user explicitly logged out, show login form
        const marker = path.join(userDataDir, '.logged_out');
        if (fs.existsSync(marker)) return { loggedIn: false };

        const cookiePaths = [
            path.join(userDataDir, 'Default', 'Cookies'),
            path.join(userDataDir, 'Default', 'Network', 'Cookies'),
            path.join(userDataDir, 'Cookies'),
        ];
        for (const p of cookiePaths) {
            if (fs.existsSync(p) && fs.statSync(p).size > 20000) return { loggedIn: true };
        }
        return { loggedIn: false };
    } catch (_) { return { loggedIn: false }; }
}

// ── Launch browser ─────────────────────────────────────────────────────────────
async function launchBrowser(userDataDir) {
    if (browser) return;
    const chromePath = getChromePath();
    if (!chromePath) throw new Error('Google Chrome not found.');
    if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
    sessionDir = userDataDir;

    browser = await puppeteer.launch({
        executablePath: chromePath,
        headless: false,
        userDataDir,
        args: [
            '--start-maximized',
            '--disable-notifications',
            '--disable-blink-features=AutomationControlled',
            '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ],
        defaultViewport: null,
        ignoreDefaultArgs: ['--enable-automation'],
    });

    const pages = await browser.pages();
    page = pages[0] || await browser.newPage();
}

// ── Stealth (used for freshly opened pages) ────────────────────────────────────
async function applyStealthToPage(p) {
    await p.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
        Object.defineProperty(navigator, 'plugins',   { get: () => [1, 2, 3, 4, 5] });
        window.chrome = { runtime: {} };
    });
}

async function openFreshPage() {
    const fresh = await browser.newPage();
    await applyStealthToPage(fresh);
    return fresh;
}

// ── Ensure session ─────────────────────────────────────────────────────────────
async function ensureSession() {
    console.log('[FB] ensureSession | sessionDir:', sessionDir, '| browser:', !!browser);
    if (!sessionDir) throw new Error('No session. Please login first.');

    if (!browser) {
        console.log('[FB] Launching browser with saved session...');
        await launchBrowser(sessionDir);
        try {
            await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
        } catch (e) { console.log('[FB] goto warning:', e.message.slice(0, 80)); }

        await sleep(2000);

        // Check session by DOM — NOT by URL.
        // facebook.com is the same URL whether logged in or not.
        // Logged in = no email input + navigation bar present.
        for (let i = 0; i < 10; i++) {
            const ok = await page.evaluate(() => {
                const hasLoginForm = !!(document.querySelector('#email') ||
                                        document.querySelector('input[name="email"]') ||
                                        document.querySelector('input[type="email"]'));
                const hasNav = !!(document.querySelector('[role="navigation"]') ||
                                   document.querySelector('[data-pagelet="LeftRail"]') ||
                                   document.querySelector('[aria-label="Facebook"]'));
                return !hasLoginForm && hasNav;
            }).catch(() => false);

            console.log(`[FB] Session check ${i+1}/10: ${ok}`);
            if (ok) { console.log('[FB] Session confirmed'); return; }
            await sleep(2000);
        }
        throw new Error('Session expired. Please logout and login again.');
    }
    console.log('[FB] Browser already running — OK');
}

// ── Login ──────────────────────────────────────────────────────────────────────
async function login({ email, password, userDataDir }) {
    try {
        await launchBrowser(userDataDir);
        await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded', timeout: 30000 });
        await sleep(2000);

        // Check if actually logged in — NOT just by URL.
        const isAlreadyLoggedIn = await page.evaluate(() => {
            const hasLoginForm = !!(document.querySelector('#email') ||
                                    document.querySelector('input[name="email"]') ||
                                    document.querySelector('input[type="email"]'));
            return !hasLoginForm;
        }).catch(() => false);

        if (isAlreadyLoggedIn) {
            console.log('[FB] Already logged in — skipping login form');
            return { success: true };
        }
        console.log('[FB] Login form detected — proceeding to fill credentials');

        // Dismiss cookie banner if present
        try {
            for (const sel of ['[data-cookiebanner="accept_button"]', '[title="Accept all"]',
                'div[aria-label="Allow all cookies"] div[role="button"]']) {
                const btn = await page.$(sel).catch(() => null);
                if (btn) { await btn.click(); await sleep(1000); break; }
            }
        } catch (_) {}

        await page.bringToFront();
        await sleep(2000);

        // Wait for email field
        let emailSel = null;
        for (const sel of ['#email', 'input[name="email"]', 'input[type="email"]', 'input[autocomplete="username"]']) {
            try { await page.waitForSelector(sel, { timeout: 8000 }); emailSel = sel; break; } catch (_) {}
        }
        if (!emailSel) throw new Error('Email input not found.');

        // Type into a field using real mouse click + per-character keyboard input
        const typeInField = async (selector, value) => {
            const box = await page.$eval(selector, el => {
                const r = el.getBoundingClientRect();
                return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
            });
            await page.mouse.click(box.x, box.y);
            await sleep(400);
            await page.keyboard.down('Control');
            await page.keyboard.press('a');
            await page.keyboard.up('Control');
            await sleep(100);
            await page.keyboard.press('Delete');
            await sleep(200);
            for (const char of value) {
                await page.keyboard.type(char, { delay: randInt(80, 140) });
            }
            await sleep(400);
        };

        await typeInField(emailSel, email);

        let passSel = null;
        for (const sel of ['#pass', 'input[name="pass"]', 'input[type="password"]']) {
            try { await page.waitForSelector(sel, { timeout: 4000 }); passSel = sel; break; } catch (_) {}
        }
        if (!passSel) throw new Error('Password input not found.');

        await typeInField(passSel, password);

        // Submit via evaluate to avoid "not clickable" Puppeteer errors
        await sleep(500);
        const submitted = await page.evaluate(() => {
            const byName = document.querySelector('[name="login"]');
            if (byName) { byName.click(); return 'name=login'; }

            const bySubmit = document.querySelector('button[type="submit"]');
            if (bySubmit) { bySubmit.click(); return 'button[type=submit]'; }

            const byInput = document.querySelector('input[type="submit"]');
            if (byInput) { byInput.click(); return 'input[type=submit]'; }

            const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
            for (const b of btns) {
                const t = (b.innerText || b.textContent || '').trim().toLowerCase();
                if (t === 'log in' || t === 'login') { b.click(); return 'text:' + t; }
            }
            return null;
        }).catch(() => null);
        console.log('[FB] Submit result:', submitted);

        await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
        await sleep(2000);

        const deadline = Date.now() + 5 * 60 * 1000;
        while (Date.now() < deadline) {
            const loggedIn = await page.evaluate(() => {
                const hasLoginForm = !!(document.querySelector('#email') ||
                                        document.querySelector('input[name="email"]') ||
                                        document.querySelector('input[type="email"]'));
                const hasHomeNav   = !!(document.querySelector('[aria-label="Facebook"]') ||
                                        document.querySelector('[data-pagelet="LeftRail"]') ||
                                        document.querySelector('[role="navigation"]'));
                return !hasLoginForm && hasHomeNav;
            }).catch(() => false);

            if (loggedIn) {
                try {
                    const marker = path.join(sessionDir || '', '.logged_out');
                    if (fs.existsSync(marker)) fs.unlinkSync(marker);
                } catch (_) {}
                return { success: true };
            }
            await sleep(2500);
        }
        return { success: false, error: 'Login timed out.' };
    } catch (err) {
        return { success: false, error: String(err.message) };
    }
}

// ── Logout ─────────────────────────────────────────────────────────────────────
async function logout() {
    if (browser && page) {
        try {
            await page.goto('https://www.facebook.com/logout.php', {
                waitUntil: 'domcontentloaded', timeout: 8000,
            });
            await sleep(1000);
        } catch (_) {}
    }
    try { if (browser) { await browser.close(); browser = null; page = null; } } catch (_) {}

    if (sessionDir) {
        try {
            const marker = path.join(sessionDir, '.logged_out');
            require('fs').writeFileSync(marker, '1');
        } catch (_) {}
    }

    sessionDir = null;
    return { success: true };
}

// ── Scrape members ─────────────────────────────────────────────────────────────
async function scrapeMembers({ groupUrl, maxMembers, scrollPause, onProgress }) {
    await ensureSession();
    const membersUrl = groupUrl.replace(/\/$/, '').replace(/\/members.*$/, '') + '/members';
    const members    = new Map();

    const onResponse = async (response) => {
        try {
            if (!response.url().includes('facebook.com/api/graphql')) return;
            if (response.status() !== 200) return;
            const text = await response.text().catch(() => '');
            for (const line of text.split('\n')) {
                const t = line.replace(/^for\s*\(;;\);/, '').trim();
                if (t.startsWith('{')) { try { extractUsersFromJson(JSON.parse(t), members); } catch (_) {} }
            }
        } catch (_) {}
    };

    page.on('response', onResponse);
    try {
        await page.goto(membersUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    } catch (_) {
        await page.goto(membersUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    }
    await sleep(4000);
    try { await page.keyboard.press('Escape'); } catch (_) {}
    onProgress(members.size);

    let stale = 0;
    while (members.size < maxMembers && stale < 15) {
        const before = members.size;
        await page.evaluate(() => window.scrollBy(0, 800));
        await sleep(scrollPause + randInt(500, 1500));
        onProgress(members.size);
        stale = members.size === before ? stale + 1 : 0;
    }
    page.off('response', onResponse);

    return Array.from(members.values()).slice(0, maxMembers).map(m => ({
        name:       String(m.name || 'Unknown'),
        profileUrl: String(m.profileUrl || ''),
        avatar:     String(m.avatar || ''),
        id:         String(m.id || ''),
    }));
}

// ── Extract users from FB GraphQL JSON ────────────────────────────────────────
function extractUsersFromJson(obj, members, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 20) return;
    if ((obj.__typename === 'User' || obj.__typename === 'GroupMember') &&
        typeof obj.id === 'string' && /^\d{5,}$/.test(obj.id) &&
        typeof obj.name === 'string' && obj.name.length >= 2 && obj.name.length <= 100) {
        if (!members.has(obj.id)) {
            members.set(obj.id, {
                id:         obj.id,
                name:       obj.name,
                profileUrl: `https://www.facebook.com/profile.php?id=${obj.id}`,
                avatar:     obj.profile_picture?.uri || obj.profilePicture?.uri || '',
            });
        }
        return;
    }
    if (obj.node && typeof obj.node === 'object') extractUsersFromJson(obj.node, members, depth + 1);
    if (Array.isArray(obj)) {
        for (const i of obj) extractUsersFromJson(i, members, depth + 1);
    } else {
        for (const k of Object.keys(obj)) {
            const v = obj[k];
            if (v && typeof v === 'object') extractUsersFromJson(v, members, depth + 1);
        }
    }
}

// ── Find message input ─────────────────────────────────────────────────────────
// NO random mouse clicks — they can hit link preview cards and open URLs
async function findMessageInput(pg) {
    const selectors = [
        'div[role="textbox"][contenteditable="true"]',
        'div[aria-label="Message"]',
        'div[aria-label="Aa"]',
        '.lexical-rich-text-input div',
    ];
    for (let attempt = 0; attempt < 10; attempt++) {
        for (const sel of selectors) {
            const el = await pg.$(sel).catch(() => null);
            if (el) {
                const isVisible = await el.evaluate(e => e.offsetHeight > 0).catch(() => false);
                if (isVisible) return el;
            }
        }
        await sleep(1000);
        console.log(`[FB] findMessageInput attempt ${attempt + 1}: not ready yet...`);
    }
    return null;
}

// ── Handle "Continue" popup (end-to-end encryption screen) ────────────────────
async function handleMessengerPopups(pg) {
    await sleep(1000);
    const coords = await pg.evaluate(() => {
        const elements = Array.from(document.querySelectorAll('div[role="button"], span'));
        const btn = elements.find(el =>
            el.innerText && el.innerText.includes('Continue') && el.offsetWidth > 0
        );
        if (btn) {
            const rect = btn.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
        return null;
    }).catch(() => null);

    if (coords && coords.x && coords.y) {
        console.log(`[FB] Clicking Continue at ${Math.round(coords.x)}, ${Math.round(coords.y)}`);
        await pg.mouse.click(coords.x, coords.y);
        await sleep(1500);
    }
}

// ── Insert text into Facebook's Lexical editor ────────────────────────────────
//
//  FIX 1: Removed inputEl.click() inside the execCommand fallback.
//          The element is already focused from the click above it — re-clicking
//          was dispatching extra focus/blur events that confused Lexical and
//          caused the paste to fire again.
//
//  FIX 3: Re-queries a fresh element handle at the start of every call.
//          The handle returned by findMessageInput() can go stale if FB
//          re-renders the editor between navigation and typing. A stale handle
//          silently targets the wrong node, and Puppeteer may pick up a second
//          textbox — sending text twice.
//
async function insertText(pg, inputEl, text) {
    if (!text) return;

    // FIX 3 — Always re-query to avoid stale element handle
    const freshEl = await pg.$('div[role="textbox"][contenteditable="true"]').catch(() => null) || inputEl;

    await freshEl.click();
    await pg.evaluate(el => el.focus(), freshEl);
    await sleep(300);

    // Dispatch a ClipboardEvent paste — correct approach for Lexical/React editors.
    await pg.evaluate((txt) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.setData('text/plain', txt);
        const event = new ClipboardEvent('paste', {
            clipboardData: dataTransfer,
            bubbles:       true,
            cancelable:    true,
        });
        document.activeElement.dispatchEvent(event);
    }, text);

    // Give React/Lexical time to commit the paste into the DOM
    // before we read back the content to validate it arrived.
    await sleep(1000);

    const content = await freshEl.evaluate(e => e.innerText || e.textContent || '').catch(() => '');
    console.log('[FB] Content after paste:', content.slice(0, 80));

    if (!content.trim()) {
        // FIX 1 — No inputEl.click() here. Element is already focused.
        //          Calling click() again was triggering extra Lexical events
        //          and causing the paste to also go through execCommand → double text.
        console.log('[FB] Paste empty — trying execCommand fallback...');
        await pg.evaluate((txt) => {
            document.execCommand('insertText', false, txt);
        }, text).catch(() => {});
        await sleep(500);
    }
}

// ── Send media via uploadFile on hidden input (no dialog) ─────────────────────
async function sendMediaFiles(pg, mediaPaths) {
    if (!mediaPaths || mediaPaths.length === 0) return;

    const valid = mediaPaths.filter(p => {
        const exists = fs.existsSync(p);
        if (!exists) console.log('[FB] Media not found:', p);
        return exists;
    });
    if (valid.length === 0) return;

    console.log('[FB] Sending media:', valid.map(p => path.basename(p)));

    // Reveal ALL file inputs so Puppeteer can interact with them
    await pg.evaluate(() => {
        document.querySelectorAll('input[type="file"]').forEach(inp => {
            inp.style.cssText = 'display:block!important;visibility:visible!important;opacity:1!important;' +
                                'position:fixed!important;top:0;left:0;width:1px;height:1px;z-index:99999;';
        });
    });
    await sleep(200);

    // Find the PHOTO/VIDEO input specifically (not the generic file input).
    // Messenger has two inputs — using the wrong one causes "sent an attachment"
    // instead of "sent a photo". The correct one accepts image/* or video/*.
    const fileInput = await pg.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
        inputs.forEach((inp, i) => console.log(`[FB-DOM] input[${i}] accept="${inp.accept}"`));

        const mediaInput = inputs.find(inp => {
            const acc = (inp.accept || '').toLowerCase();
            return acc.includes('image') || acc.includes('video') || acc.includes('gif');
        });
        if (mediaInput) return inputs.indexOf(mediaInput);
        return inputs.length > 0 ? 0 : -1;
    }).catch(() => -1);

    let inputEl = null;
    if (fileInput >= 0) {
        const all  = await pg.$$('input[type="file"]').catch(() => []);
        inputEl    = all[fileInput] || null;
    }

    if (!inputEl) {
        console.log('[FB] No file input found — skipping media');
        return;
    }

    console.log(`[FB] Using file input index ${fileInput}`);
    try {
        await inputEl.uploadFile(...valid);
        console.log('[FB] uploadFile completed');
    } catch (e) {
        console.log('[FB] uploadFile error:', e.message);
        return;
    }

    const hasVideo = valid.some(p => /\.(mp4|mov|avi|mkv|webm|flv)$/i.test(p));

    if (hasVideo) {
        console.log('[FB] Video — waiting for upload progress...');
        for (let i = 0; i < 20; i++) {
            await sleep(500);
            const started = await pg.evaluate(() => !!(
                document.querySelector('[role="progressbar"]') ||
                document.querySelector('[aria-label*="Uploading" i]')
            )).catch(() => false);
            if (started) { console.log('[FB] Upload started'); break; }
        }
        for (let i = 0; i < 240; i++) {
            await sleep(500);
            const still = await pg.evaluate(() => !!(
                document.querySelector('[role="progressbar"]') ||
                document.querySelector('[aria-label*="Uploading" i]')
            )).catch(() => false);
            if (!still) { console.log(`[FB] Upload done after ~${(i + 1) * 0.5}s`); break; }
            if (i % 20 === 19) console.log(`[FB] Still uploading... ${Math.round((i + 1) * 0.5)}s`);
        }
        await sleep(1000);
    } else {
        console.log('[FB] Image — waiting for preview thumbnail...');
        let previewReady = false;
        for (let i = 0; i < 20; i++) {
            await sleep(500);
            previewReady = await pg.evaluate(() => !!(
                document.querySelector('img[src^="blob:"]') ||
                document.querySelector('canvas') ||
                document.querySelector('[aria-label*="emove" i]') ||
                document.querySelector('[aria-label="Remove"]')
            )).catch(() => false);
            if (previewReady) { console.log(`[FB] Image preview ready after ${(i + 1) * 0.5}s`); break; }
        }
        if (!previewReady) {
            console.log('[FB] No preview detected — waiting extra 3s');
            await sleep(3000);
        } else {
            await sleep(500);
        }
    }

    await pg.keyboard.press('Enter');
    await sleep(2000);
    console.log('[FB] Media sent');
}

// ── Send messages ──────────────────────────────────────────────────────────────
//
//  FIX 2: Removed the redundant `inputEl.click()` + sleep(400) that sat
//          immediately before `insertText()`. insertText() already calls
//          freshEl.click() and freshEl.focus() internally — the extra outer
//          click was generating a second focus event that Lexical interpreted
//          as a new interaction, occasionally flushing the editor state and
//          making the paste appear twice.
//
//  FIX 4: After insertText() returns, we now poll the textbox until it
//          actually contains text before pressing Enter. Without this guard,
//          Enter could fire while Lexical was still asynchronously reconciling
//          the paste, causing it to submit a partial commit — then the full
//          text would appear as a second message.
//
async function sendMessages({ members, message, mediaPaths = [], delayMin, delayMax, onProgress }) {
    console.log(`[FB] sendMessages — ${members.length} members | media: ${mediaPaths.length} files`);

    try {
        await ensureSession();
    } catch (err) {
        console.error('[FB] Session error:', err.message);
        for (let i = 0; i < members.length; i++) {
            onProgress({ count: i + 1, name: String(members[i]?.name || ''), status: 'Login required', success: false });
        }
        return;
    }

    const sp = await openFreshPage();

    try {
        for (let i = 0; i < members.length; i++) {
            const member   = members[i];
            let statusText = 'Sent';
            let isSuccess  = false;

            console.log(`\n[FB] [${i + 1}/${members.length}] ${member.name} (id: ${member.id})`);

            try {
                const messengerUrl = `https://www.facebook.com/messages/t/${member.id}/`;
                console.log(`[FB] Opening: ${messengerUrl}`);
                await sp.goto(messengerUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
                await sleep(2000);

                await handleMessengerPopups(sp);

                const inputEl = await findMessageInput(sp);
                if (!inputEl) throw new Error('Message input not visible');

                // FIX 2 — No outer click here.
                // insertText() handles click + focus internally.
                // A second click before it was causing Lexical to treat it as
                // a new interaction and fire the paste event a second time.

                if (message) {
                    const firstName = (member.name || 'there').split(' ')[0];
                    const finalMsg  = message.replace(/\{name\}/gi, firstName);

                    console.log(`[FB] Inserting message for ${member.name}...`);
                    await insertText(sp, inputEl, finalMsg);

                    // FIX 4 — Poll until the textbox has content before pressing Enter.
                    // Lexical reconciles asynchronously; pressing Enter mid-reconcile
                    // sends a blank or duplicate message.
                    let contentReady = false;
                    for (let j = 0; j < 15; j++) {
                        contentReady = await sp.$eval(
                            'div[role="textbox"][contenteditable="true"]',
                            el => (el.innerText || el.textContent || '').trim().length > 0
                        ).catch(() => false);
                        if (contentReady) break;
                        console.log(`[FB] Waiting for textbox content... attempt ${j + 1}`);
                        await sleep(200);
                    }

                    if (!contentReady) {
                        console.log('[FB] ⚠️  Textbox still empty after polling — sending anyway');
                    }

                    await sp.keyboard.press('Enter');
                    await sleep(1200);
                    console.log(`[FB] Text sent to ${member.name}`);
                }

                if (mediaPaths.length > 0) {
                    if (message) await sleep(1500);
                    await sendMediaFiles(sp, mediaPaths);
                }

                isSuccess  = true;
                statusText = 'Sent';
                console.log(`[FB] ✅ Done: ${member.name}`);

            } catch (err) {
                console.error(`[FB] ❌ ${member.name}:`, err.message);
                isSuccess  = false;
                statusText = err.message.slice(0, 55);
            }

            onProgress({
                count:   i + 1,
                name:    String(member.name || ''),
                status:  statusText,
                success: isSuccess,
            });

            if (i < members.length - 1) {
                const waitMs = delayMin + Math.random() * (delayMax - delayMin);
                console.log(`[FB] Waiting ${Math.round(waitMs / 1000)}s...`);
                await sleep(waitMs);
            }
        }
    } finally {
        try { await sp.close(); } catch (_) {}
        console.log('[FB] Send page closed');
    }

    console.log('[FB] sendMessages COMPLETE');
}

// ── Util ───────────────────────────────────────────────────────────────────────
function extractIdFromUrl(profileUrl) {
    try {
        const url = new URL(profileUrl);
        if (url.pathname === '/profile.php') return url.searchParams.get('id');
        return url.pathname.split('/').filter(Boolean)[0] || null;
    } catch (_) { return null; }
}

module.exports = { login, logout, checkSession, scrapeMembers, sendMessages };