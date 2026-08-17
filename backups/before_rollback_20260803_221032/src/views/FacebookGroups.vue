<template>
    <div class="facebook-page">
        <header class="page-header">
            <router-link to="/home" class="back-link">Back</router-link>
            <div>
                <h1>Facebook Groups</h1>
                <p>{{ sessionText }}</p>
            </div>
        </header>

        <main class="workspace">
            <section class="panel session-panel">
                <div class="panel-heading">
                    <h2>Facebook Session</h2>
                    <span :class="['status-pill', loggedIn ? 'status-ok' : 'status-warn']">
                        {{ loggedIn ? "Logged in" : "Login required" }}
                    </span>
                </div>

                <div v-if="!loggedIn" class="form-grid">
                    <label>
                        Email
                        <input v-model.trim="email" type="email" autocomplete="username" :disabled="loginLoading" />
                    </label>
                    <label>
                        Password
                        <input v-model="password" type="password" autocomplete="current-password" :disabled="loginLoading" />
                    </label>
                    <button class="primary-btn" :disabled="!bridgeReady || loginLoading || !email || !password" @click="login">
                        <i class="fas fa-sign-in-alt"></i>
                        {{ loginLoading ? "Opening Facebook..." : "Login" }}
                    </button>
                </div>

                <div v-else class="session-actions">
                    <button class="secondary-btn" :disabled="loginLoading" @click="checkSession">Check Session</button>
                    <button class="danger-btn" :disabled="loginLoading" @click="logout">Logout</button>
                </div>

                <p v-if="statusMessage" :class="['status-line', errorMessage ? 'error-text' : '']">
                    {{ statusMessage }}
                </p>
            </section>

            <section class="panel">
                <div class="panel-heading">
                    <h2>Scrape Group</h2>
                    <span class="status-pill">{{ members.length }} members</span>
                </div>

                <div class="form-grid scrape-grid">
                    <label class="wide">
                        Group URL
                        <input v-model.trim="groupUrl" type="url" placeholder="https://www.facebook.com/groups/example" :disabled="scraping" />
                    </label>
                    <label>
                        Max Members
                        <input v-model.number="maxMembers" type="number" min="1" max="5000" :disabled="scraping" />
                    </label>
                    <label>
                        Scroll Pause (ms)
                        <input v-model.number="scrollPause" type="number" min="500" step="250" :disabled="scraping" />
                    </label>
                    <button class="primary-btn" :disabled="!canScrape" @click="scrapeMembers">
                        <i class="fas fa-users"></i>
                        {{ scraping ? "Scraping..." : "Scrape Members" }}
                    </button>
                </div>

                <p v-if="scrapeStatus" class="status-line">{{ scrapeStatus }}</p>
            </section>

            <section class="panel">
                <div class="panel-heading">
                    <h2>Send Messages</h2>
                    <span class="status-pill">{{ selectedMembers.length }} selected</span>
                </div>

                <div class="send-layout">
                    <label class="message-box">
                        Message
                        <textarea v-model="message" rows="7" placeholder="Hi {name}," :disabled="sending"></textarea>
                    </label>

                    <div class="send-controls">
                        <button class="secondary-btn" :disabled="sending" @click="pickMedia">
                            <i class="fas fa-paperclip"></i>
                            Add Media
                        </button>

                        <div v-if="mediaPaths.length" class="media-list">
                            <div v-for="path in mediaPaths" :key="path" class="media-item">
                                <span>{{ fileName(path) }}</span>
                                <button type="button" class="icon-btn" :disabled="sending" @click="removeMedia(path)">x</button>
                            </div>
                        </div>

                        <div class="delay-row">
                            <label>
                                Min Delay (sec)
                                <input v-model.number="delayMinSeconds" type="number" min="1" :disabled="sending" />
                            </label>
                            <label>
                                Max Delay (sec)
                                <input v-model.number="delayMaxSeconds" type="number" min="1" :disabled="sending" />
                            </label>
                        </div>

                        <button class="primary-btn send-btn" :disabled="!canSend" @click="sendMessages">
                            <i class="fas fa-paper-plane"></i>
                            {{ sending ? `Sending ${sentCount}/${selectedMembers.length}` : "Send Messages" }}
                        </button>
                    </div>
                </div>

                <p v-if="sendStatus" :class="['status-line', sendError ? 'error-text' : '']">
                    {{ sendStatus }}
                </p>
            </section>

            <section class="panel table-panel">
                <div class="panel-heading">
                    <h2>Members</h2>
                    <div class="table-actions">
                        <button class="secondary-btn compact" :disabled="!members.length || sending" @click="selectAll">Select All</button>
                        <button class="secondary-btn compact" :disabled="!members.length || sending" @click="clearSelection">Clear</button>
                        <button class="secondary-btn compact" :disabled="!members.length" @click="exportCsv">Export CSV</button>
                    </div>
                </div>

                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th class="select-col"></th>
                                <th>Name</th>
                                <th>Profile</th>
                                <th>Send Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="member in members" :key="member.id || member.profileUrl">
                                <td class="select-col">
                                    <input
                                        type="checkbox"
                                        :checked="selectedIds.has(member.id)"
                                        :disabled="sending"
                                        @change="toggleMember(member.id, $event.target.checked)"
                                    />
                                </td>
                                <td>{{ member.name }}</td>
                                <td>
                                    <button class="link-btn" @click="openProfile(member.profileUrl)">
                                        {{ member.id }}
                                    </button>
                                </td>
                                <td>
                                    <span :class="['row-status', sendResults[member.id]?.success ? 'sent' : sendResults[member.id] ? 'failed' : '']">
                                        {{ sendResults[member.id]?.status || "Pending" }}
                                    </span>
                                </td>
                            </tr>
                            <tr v-if="!members.length">
                                <td colspan="4" class="empty-row">No members scraped yet.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>
        </main>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";

const api = window.electronAPI;

const email = ref("");
const password = ref("");
const loggedIn = ref(false);
const loginLoading = ref(false);
const statusMessage = ref("");
const errorMessage = ref(false);

const groupUrl = ref("");
const maxMembers = ref(100);
const scrollPause = ref(2500);
const scraping = ref(false);
const scrapeStatus = ref("");

const members = ref([]);
const selectedIds = ref(new Set());
const message = ref("");
const mediaPaths = ref([]);
const delayMinSeconds = ref(8);
const delayMaxSeconds = ref(15);
const sending = ref(false);
const sentCount = ref(0);
const sendStatus = ref("");
const sendError = ref(false);
const sendResults = ref({});
const bridgeReady = ref(Boolean(api?.facebookCheckSession));

const sessionText = computed(() => (loggedIn.value ? "Facebook session is ready." : "Sign in before scraping or sending."));
const selectedMembers = computed(() => members.value.filter((member) => selectedIds.value.has(member.id)));
const canScrape = computed(() => bridgeReady.value && loggedIn.value && !scraping.value && groupUrl.value.includes("facebook.com") && maxMembers.value > 0);
const canSend = computed(() => {
    const hasPayload = message.value.trim().length > 0 || mediaPaths.value.length > 0;
    return bridgeReady.value && loggedIn.value && !sending.value && selectedMembers.value.length > 0 && hasPayload;
});

onMounted(() => {
    if (!bridgeReady.value) {
        errorMessage.value = true;
        statusMessage.value = "Electron bridge unavailable.";
        return;
    }

    checkSession();

    api.onFacebookScrapeProgress((data) => {
        const count = Number(data?.count || 0);
        scrapeStatus.value = `Found ${count} members...`;
    });

    api.onFacebookProgress((data) => {
        if (!data) return;
        const count = Number(data.count || sentCount.value);
        const memberId = selectedMembers.value[count - 1]?.id || memberIdByName(data.name);
        sentCount.value = count;
        sendResults.value = {
            ...sendResults.value,
            [memberId]: {
                status: data.status || "Done",
                success: Boolean(data.success),
            },
        };
        sendStatus.value = `${data.name}: ${data.status}`;
    });

    api.onFacebookFinished(() => {
        sending.value = false;
        sendStatus.value = "Finished sending messages.";
        sendError.value = false;
    });

    api.onFacebookError((data) => {
        sending.value = false;
        sendStatus.value = data?.message || "Facebook send failed.";
        sendError.value = true;
    });
});

async function checkSession() {
    statusMessage.value = "Checking Facebook session...";
    errorMessage.value = false;

    try {
        const result = await api.facebookCheckSession();
        loggedIn.value = Boolean(result?.loggedIn);
        statusMessage.value = loggedIn.value ? "Session found." : "No active Facebook session.";
    } catch (err) {
        loggedIn.value = false;
        errorMessage.value = true;
        statusMessage.value = err.message || "Session check failed.";
    }
}

async function login() {
    loginLoading.value = true;
    errorMessage.value = false;
    statusMessage.value = "Opening Facebook login...";

    try {
        const result = await api.facebookLogin({
            email: email.value,
            password: password.value,
        });

        loggedIn.value = Boolean(result?.success);
        errorMessage.value = !loggedIn.value;
        statusMessage.value = loggedIn.value ? "Facebook login saved." : result?.error || "Facebook login failed.";
        if (loggedIn.value) password.value = "";
    } catch (err) {
        loggedIn.value = false;
        errorMessage.value = true;
        statusMessage.value = err.message || "Facebook login failed.";
    } finally {
        loginLoading.value = false;
    }
}

async function logout() {
    loginLoading.value = true;
    statusMessage.value = "Logging out...";
    errorMessage.value = false;

    try {
        await api.facebookLogout();
        loggedIn.value = false;
        statusMessage.value = "Logged out.";
    } catch (err) {
        errorMessage.value = true;
        statusMessage.value = err.message || "Logout failed.";
    } finally {
        loginLoading.value = false;
    }
}

async function scrapeMembers() {
    scraping.value = true;
    scrapeStatus.value = "Starting scrape...";

    try {
        const result = await api.facebookScrapeMembers({
            groupUrl: groupUrl.value,
            maxMembers: Number(maxMembers.value || 100),
            scrollPause: Number(scrollPause.value || 2500),
        });

        if (!result?.success) throw new Error(result?.error || "Scrape failed.");
        members.value = Array.isArray(result.members) ? result.members.filter((member) => member.id) : [];
        selectedIds.value = new Set(members.value.map((member) => member.id));
        sendResults.value = {};
        scrapeStatus.value = `Scraped ${members.value.length} members.`;
    } catch (err) {
        scrapeStatus.value = err.message || "Scrape failed.";
    } finally {
        scraping.value = false;
    }
}

async function pickMedia() {
    const paths = await api.facebookOpenMediaDialog();
    if (!Array.isArray(paths)) return;
    mediaPaths.value = Array.from(new Set([...mediaPaths.value, ...paths]));
}

function removeMedia(path) {
    mediaPaths.value = mediaPaths.value.filter((item) => item !== path);
}

function fileName(path) {
    return String(path).split(/[\\/]/).pop();
}

function selectAll() {
    selectedIds.value = new Set(members.value.map((member) => member.id));
}

function clearSelection() {
    selectedIds.value = new Set();
}

function toggleMember(id, checked) {
    const next = new Set(selectedIds.value);
    if (checked) next.add(id);
    else next.delete(id);
    selectedIds.value = next;
}

function memberIdByName(name) {
    const found = members.value.find((member) => member.name === name);
    return found?.id || name;
}

function sendMessages() {
    sending.value = true;
    sentCount.value = 0;
    sendError.value = false;
    sendStatus.value = "Starting message send...";
    sendResults.value = {};

    const minMs = Math.max(1000, Number(delayMinSeconds.value || 8) * 1000);
    const maxMs = Math.max(minMs, Number(delayMaxSeconds.value || delayMinSeconds.value || 15) * 1000);

    api.facebookSendMessages({
        members: selectedMembers.value,
        message: message.value.trim(),
        mediaPaths: mediaPaths.value,
        delayMin: minMs,
        delayMax: maxMs,
    });
}

function openProfile(url) {
    if (url) api.openExternal(url);
}

function exportCsv() {
    const rows = [["Name", "Profile URL", "Facebook ID"], ...members.value.map((member) => [member.name, member.profileUrl, member.id])];
    const csv = rows
        .map((row) => row.map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "facebook-group-members.csv";
    link.click();
    URL.revokeObjectURL(url);
}
</script>

<style scoped>
.facebook-page {
    min-height: 100vh;
    padding: 28px;
    color: #1f2937;
    font-family: "Inter", "Segoe UI", sans-serif;
}

.page-header {
    display: flex;
    align-items: center;
    gap: 18px;
    max-width: 1180px;
    margin: 0 auto 24px;
}

.page-header h1 {
    margin: 0;
    font-size: 2rem;
    font-weight: 800;
}

.page-header p {
    margin: 4px 0 0;
    color: #5f6b7a;
}

.back-link {
    color: #1f6f43;
    text-decoration: none;
    font-weight: 700;
}

.workspace {
    display: grid;
    gap: 18px;
    max-width: 1180px;
    margin: 0 auto;
}

.panel {
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid #d9e6df;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 8px 24px rgba(31, 41, 55, 0.08);
}

.panel-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
}

.panel-heading h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 800;
}

.status-pill {
    display: inline-flex;
    align-items: center;
    min-height: 28px;
    padding: 4px 10px;
    border-radius: 999px;
    background: #eef2f7;
    color: #344054;
    font-size: 0.82rem;
    font-weight: 700;
    white-space: nowrap;
}

.status-ok {
    background: #e7f8ed;
    color: #166534;
}

.status-warn {
    background: #fff7ed;
    color: #9a3412;
}

.form-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    align-items: end;
}

.scrape-grid {
    grid-template-columns: 2fr 150px 170px 170px;
}

.wide {
    min-width: 0;
}

label {
    display: grid;
    gap: 7px;
    color: #344054;
    font-size: 0.88rem;
    font-weight: 700;
}

input,
textarea {
    width: 100%;
    min-width: 0;
    border: 1px solid #cdd8d2;
    border-radius: 8px;
    padding: 11px 12px;
    color: #1f2937;
    background: #fff;
    font: inherit;
    outline: none;
}

textarea {
    resize: vertical;
    min-height: 170px;
}

input:focus,
textarea:focus {
    border-color: #23824f;
    box-shadow: 0 0 0 3px rgba(35, 130, 79, 0.14);
}

button {
    border: none;
    border-radius: 8px;
    min-height: 42px;
    padding: 0 16px;
    font-weight: 800;
    cursor: pointer;
}

button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
}

.primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    background: #23824f;
    color: #fff;
}

.primary-btn:hover:not(:disabled) {
    background: #1a6f42;
}

.secondary-btn {
    background: #edf6f1;
    color: #1f6f43;
    border: 1px solid #c9dfd2;
}

.danger-btn {
    background: #fee2e2;
    color: #991b1b;
    border: 1px solid #fecaca;
}

.compact {
    min-height: 34px;
    padding: 0 12px;
    font-size: 0.82rem;
}

.session-actions,
.table-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
}

.status-line {
    margin: 14px 0 0;
    color: #456154;
    font-weight: 700;
}

.error-text {
    color: #b42318;
}

.send-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
    gap: 18px;
}

.send-controls {
    display: grid;
    gap: 14px;
    align-content: start;
}

.delay-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.send-btn {
    width: 100%;
}

.media-list {
    display: grid;
    gap: 8px;
}

.media-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 38px;
    padding: 8px 10px;
    border: 1px solid #d7e3dc;
    border-radius: 8px;
    background: #f8fbf9;
}

.media-item span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.icon-btn {
    min-width: 30px;
    min-height: 30px;
    padding: 0;
    background: #eef2f7;
    color: #344054;
}

.table-panel {
    overflow: hidden;
}

.table-wrap {
    overflow: auto;
    border: 1px solid #dbe7df;
    border-radius: 8px;
}

table {
    width: 100%;
    border-collapse: collapse;
    background: #fff;
    min-width: 720px;
}

th,
td {
    padding: 11px 12px;
    text-align: left;
    border-bottom: 1px solid #eef2f0;
    vertical-align: middle;
}

th {
    background: #f4f8f6;
    color: #475467;
    font-size: 0.78rem;
    text-transform: uppercase;
}

.select-col {
    width: 44px;
}

.link-btn {
    min-height: 0;
    padding: 0;
    background: transparent;
    color: #1769aa;
    font-weight: 700;
}

.row-status {
    color: #667085;
    font-weight: 700;
}

.row-status.sent {
    color: #166534;
}

.row-status.failed {
    color: #b42318;
}

.empty-row {
    text-align: center;
    color: #667085;
    padding: 26px;
}

@media (max-width: 900px) {
    .facebook-page {
        padding: 18px;
    }

    .page-header {
        align-items: flex-start;
    }

    .form-grid,
    .scrape-grid,
    .send-layout,
    .delay-row {
        grid-template-columns: 1fr;
    }

    .panel-heading {
        align-items: flex-start;
        flex-direction: column;
    }
}
</style>
