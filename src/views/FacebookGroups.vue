<template>
    <router-link to="/home" class="back-link" aria-label="Back to home">
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15.5 19 8.5 12l7-7" />
        </svg>
    </router-link>

    <main class="facebook-shell">
        <header class="sender-header">
            <span class="facebook-mark" aria-hidden="true">f</span>
            <h1>Facebook Group Sender</h1>
            <p>Scrape group members and send them a DM automatically</p>
        </header>

        <section v-if="!bridgeReady" class="notice-banner error">
            Facebook tools are available only in the desktop app.
        </section>

        <section v-if="pageNotice.message" :class="['notice-banner', pageNotice.type]">
            <span>{{ pageNotice.message }}</span>
            <button type="button" class="ghost-btn" @click="clearNotice">Dismiss</button>
        </section>

        <section class="wizard-card">
            <div class="step-heading">
                <span class="step-number">1</span>
                <h2>Facebook Login</h2>
                <span :class="['step-state', sessionMeta.className]">{{ sessionMeta.label }}</span>
            </div>

            <div v-if="isSessionReady" class="account-panel">
                <span class="account-dot"></span>
                <div>
                    <strong>Facebook Account</strong>
                    <p>{{ sessionMessage }}</p>
                </div>
                <button type="button" class="danger-soft-btn" :disabled="!bridgeReady || loginBusy" @click="logoutFacebook">
                    Logout
                </button>
            </div>

            <div v-else class="login-form">
                <p class="inline-note">Open Facebook in a normal Chrome window, log in once, and this app will save the session.</p>

                <button type="button" class="primary-btn full-width" :disabled="!bridgeReady || loginBusy" @click="loginFacebook">
                    {{ loginButtonText }}
                </button>
            </div>

            <div v-if="isSessionReady" class="sub-actions">
                <button type="button" class="ghost-btn" :disabled="!bridgeReady || loginBusy" @click="openFacebook">Open Facebook</button>
                <button type="button" class="ghost-btn" :disabled="!bridgeReady || loginBusy" @click="checkSession(true)">Check Session</button>
            </div>
        </section>

        <section class="wizard-card members-card">
            <div class="step-heading">
                <span class="step-number">2</span>
                <h2>Group Members</h2>
            </div>

            <div class="mode-tabs" role="tablist" aria-label="Member source">
                <button
                    type="button"
                    :class="{ active: memberSourceMode === 'scrape' }"
                    @click="memberSourceMode = 'scrape'"
                >
                    Scrape from Group
                </button>
                <button
                    type="button"
                    :class="{ active: memberSourceMode === 'import' }"
                    @click="memberSourceMode = 'import'"
                >
                    Import from Excel
                </button>
            </div>

            <div v-if="memberSourceMode === 'scrape'" class="source-panel">
                <label class="field-label" for="group-url">Facebook Group URL</label>
                <input
                    id="group-url"
                    v-model.trim="groupUrl"
                    class="text-input"
                    type="url"
                    placeholder="https://www.facebook.com/groups/yourgroup"
                    :disabled="collecting"
                    @blur="normalizeGroupUrl"
                />
                <p v-if="groupUrl && !isValidGroupUrl" class="field-error">
                    Enter a Facebook group URL such as https://www.facebook.com/groups/example.
                </p>

                <div class="settings-grid">
                    <label>
                        <span>Max members</span>
                        <input v-model.number="maxProfiles" class="text-input" type="number" min="1" max="5000" :disabled="collecting" />
                    </label>
                    <label>
                        <span>Max scrolls</span>
                        <input v-model.number="maxScrolls" class="text-input" type="number" min="1" max="1000" :disabled="collecting" />
                    </label>
                    <label>
                        <span>Scroll pause (ms)</span>
                        <input v-model.number="scrollDelayMs" class="text-input" type="number" min="750" step="250" :disabled="collecting" />
                    </label>
                </div>

                <button type="button" class="primary-btn full-width scrape-btn" :disabled="!canCollect" @click="startCollection">
                    {{ profiles.length ? `Re-Scrape (${profiles.length} found)` : "Scrape Members" }}
                </button>

                <button v-if="collecting" type="button" class="danger-soft-btn full-width" @click="stopCollection">
                    Stop Scraping
                </button>

                <div v-if="collecting || collectionProgress.status" class="scrape-status" :class="{ active: collecting }">
                    <span v-if="collecting" class="spinner"></span>
                    <strong>{{ collecting ? `Scraping... ${collectionProgress.collected || 0} members found` : collectionStatusText }}</strong>
                    <span>Members found: {{ collectionProgress.collected || profiles.length || 0 }}</span>
                    <span v-if="collectionProgress.scrolls" class="scrape-detail">
                        Scroll {{ collectionProgress.scrolls }} / {{ collectionProgress.maxScrolls || maxScrolls }}
                    </span>
                    <span v-if="collectionProgress.visibleCandidates || collectionProgress.networkCandidates" class="scrape-detail">
                        Page candidates: {{ collectionProgress.visibleCandidates || 0 }} | Network candidates:
                        {{ collectionProgress.networkCandidates || 0 }}
                    </span>
                    <p v-if="collectionProgress.error" class="field-error">{{ collectionProgress.error }}</p>
                </div>
            </div>

            <div v-else class="source-panel">
                <p class="upload-help">Upload an Excel file with <code>Name</code> and <code>Profile URL</code> columns.</p>
                <button
                    type="button"
                    class="drop-zone"
                    :class="{ dragging: dragging }"
                    :disabled="!bridgeReady"
                    @dragover.prevent="dragging = true"
                    @dragleave.prevent="dragging = false"
                    @drop.prevent="handleDrop"
                    @click="browseImport"
                >
                    <strong>Drag & Drop or click to upload</strong>
                </button>

                <div v-if="importSummary" class="import-result">
                    <span>{{ importSummary.imported || 0 }} members loaded</span>
                    <span v-if="importSummary.duplicates">Duplicates: {{ importSummary.duplicates }}</span>
                    <span v-if="importSummary.invalid">Invalid: {{ importSummary.invalid }}</span>
                </div>
            </div>

            <div v-if="profiles.length" class="member-summary">
                <span class="count-chip">{{ profiles.length }} members</span>
                <button type="button" class="success-btn" :disabled="!bridgeReady" @click="exportExcel">Export Excel</button>
            </div>

            <div v-if="profiles.length" class="range-box">
                <h3>Select Range to Message</h3>
                <label>
                    <span>Start</span>
                    <input v-model.number="messageRangeStart" class="text-input" type="number" min="1" :max="messageRangeLimit || 1" />
                </label>
                <label>
                    <span>End</span>
                    <input v-model.number="messageRangeEnd" class="text-input" type="number" min="1" :max="messageRangeLimit || 1" />
                </label>
                <div class="will-message">
                    <span>Will Message</span>
                    <strong>{{ messageTargetProfiles.length }}</strong>
                </div>
            </div>

            <div v-if="profiles.length" class="members-table">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Name</th>
                            <th>Profile URL</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(profile, index) in pagedProfiles" :key="profile.id">
                            <td>{{ profileRowNumber(index) }}</td>
                            <td>
                                <div class="name-cell">
                                    <img v-if="profile.profilePictureUrl" :src="profile.profilePictureUrl" alt="" loading="lazy" />
                                    <span v-else class="avatar-fallback">{{ initialsFor(profile.name) }}</span>
                                    <span>{{ profile.name || "Unknown" }}</span>
                                </div>
                            </td>
                            <td>
                                <button type="button" class="link-button" :disabled="!profile.profileUrl || !bridgeReady" @click="openProfile(profile)">
                                    {{ shortUrl(profile.profileUrl) }}
                                </button>
                            </td>
                            <td>
                                <span :class="['status-pill', statusClass(profile.messageStatus)]">
                                    {{ messageStatusLabel(profile.messageStatus) }}
                                </span>
                                <small v-if="profile.messageError" class="status-error">{{ profile.messageError }}</small>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div v-if="profiles.length" class="table-footer">
                <button type="button" class="ghost-btn" :disabled="currentPage === 1" @click="currentPage -= 1">Previous</button>
                <span>Page {{ currentPage }} of {{ totalPages }}</span>
                <button type="button" class="ghost-btn" :disabled="currentPage === totalPages" @click="currentPage += 1">Next</button>
                <button type="button" class="ghost-btn" @click="removeDuplicates">Remove Duplicates</button>
            </div>

            <p v-if="!profiles.length && !collecting && collectionProgress.status" class="empty-state">
                No members found. Make sure you are a member of the group.
            </p>
        </section>

        <section class="wizard-card message-card">
            <div class="step-heading">
                <span class="step-number">3</span>
                <h2>Message & Media</h2>
            </div>

            <div class="message-body">
                <label class="field-label" for="message-template">Message Text (optional if sending media)</label>
                <textarea
                    id="message-template"
                    v-model="messageTemplate"
                    class="message-input"
                    rows="5"
                    placeholder="If you're interested, you can get the app..."
                ></textarea>

                <div class="variables-row">
                    <span>Use</span>
                    <button type="button" class="variable-chip" @click="insertVariable('{name}')">{name}</button>
                    <button type="button" class="variable-chip" @click="insertVariable('{first_name}')">{first_name}</button>
                    <span>to personalize.</span>
                </div>

                <div class="media-box">
                    <div>
                        <strong>Attach Images / Videos (optional)</strong>
                        <button type="button" class="primary-btn small" :disabled="!bridgeReady" @click="browseMediaFiles">Add Files</button>
                    </div>
                    <p v-if="!mediaFiles.length">No media selected. Supports jpg, png, gif, mp4, mov, etc.</p>
                    <ul v-else class="media-list">
                        <li v-for="filePath in mediaFiles" :key="filePath">
                            <span>{{ fileName(filePath) }}</span>
                            <button type="button" class="ghost-btn" @click="removeMediaFile(filePath)">Remove</button>
                        </li>
                    </ul>
                </div>

                <div class="delay-box">
                    <h3>Delay Between Messages</h3>
                    <label>
                        <span>Min (seconds)</span>
                        <input v-model.number="delayMinSeconds" class="text-input" type="number" min="5" />
                    </label>
                    <label>
                        <span>Max (seconds)</span>
                        <input v-model.number="delayMaxSeconds" class="text-input" type="number" min="5" />
                    </label>
                    <p>Random delay mimics human behaviour and reduces block risk.</p>
                </div>

                <label class="checkbox-line">
                    <input v-model="skipAlreadyMessaged" type="checkbox" />
                    <span>Skip profiles already marked as sent</span>
                </label>

                <div v-if="previewText" class="preview-box">{{ previewText }}</div>

                <div class="message-actions">
                    <button type="button" class="ghost-btn" :disabled="!messageTargetProfiles.length || !messageTemplate.trim()" @click="showPreview">
                        Preview
                    </button>
                    <button type="button" class="primary-btn full-width" :disabled="!canMessage" @click="sendMessages">
                        Send Messages
                    </button>
                    <button v-if="messaging" type="button" class="danger-soft-btn full-width" @click="stopMessaging">
                        Stop Sending
                    </button>
                </div>

                <div v-if="messaging || messageProgress.status" class="message-progress">
                    <div class="progress-title">
                        <h3>{{ messageStatusText }}</h3>
                        <span>{{ messageProgress.completed || 0 }} / {{ messageProgress.total || messageTargetProfiles.length }}</span>
                    </div>
                    <p v-if="messageProgress.profile" class="progress-profile">
                        Current: {{ messageProgress.profile.name || shortUrl(messageProgress.profile.profileUrl) || messageProgress.profile.profileId }}
                    </p>
                    <dl>
                        <div>
                            <dt>Sent</dt>
                            <dd>{{ messageProgress.sent || 0 }}</dd>
                        </div>
                        <div>
                            <dt>Failed</dt>
                            <dd>{{ messageProgress.failed || 0 }}</dd>
                        </div>
                        <div>
                            <dt>Skipped</dt>
                            <dd>{{ messageProgress.skipped || 0 }}</dd>
                        </div>
                        <div>
                            <dt>Waiting</dt>
                            <dd>{{ formatElapsed(messageProgress.waitMs || 0) }}</dd>
                        </div>
                    </dl>
                    <p v-if="messageProgress.error" class="field-error">{{ messageProgress.error }}</p>
                </div>
            </div>
        </section>
    </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { canUseFeature, getTrialContext, showLimitReached } from "../services/trialUsageService";

const api = window.electronAPI || {};
const bridgeReady = computed(() => Boolean(api.facebookCheckSession && api.facebookLogin && api.facebookStartCollection && api.facebookSendMessages));

const sessionStatus = ref("not_logged_in");
const sessionMessage = ref("Not logged in.");
const loginBusy = ref(false);

const groupUrl = ref("");
const maxProfiles = ref(500);
const maxScrolls = ref(160);
const scrollDelayMs = ref(1800);
const collecting = ref(false);
const collectionProgress = ref({});
const memberSourceMode = ref("scrape");

const profiles = ref([]);
const selectedIds = ref(new Set());
const searchText = ref("");
const statusFilter = ref("");
const sortKey = ref("collectedAt");
const sortDir = ref("asc");
const exportFormat = ref("xlsx");
const dragging = ref(false);
const importSummary = ref(null);
const currentPage = ref(1);
const pageSize = 100;

const messageTemplate = ref("");
const messageRangeStart = ref(1);
const messageRangeEnd = ref(0);
const mediaFiles = ref([]);
const delayMinSeconds = ref(15);
const delayMaxSeconds = ref(30);
const skipAlreadyMessaged = ref(true);
const previewText = ref("");
const messaging = ref(false);
const messageProgress = ref({});

const pageNotice = ref({ type: "info", message: "" });

const ICON_PATHS = {
    profiles:
        "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8",
    selected: "M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    collected: "M12 5v14 M5 12h14 M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
    failed: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z M12 9v4 M12 17h.01",
    sent: "m22 2-7 20-4-9-9-4Z M22 2 11 13",
};

const sessionMeta = computed(() => {
    const meta = {
        not_logged_in: { label: "Not logged in", className: "warn" },
        saved_session: { label: "Saved session", className: "ok" },
        opening_facebook: { label: "Opening Facebook", className: "busy" },
        typing_login: { label: "Typing Login", className: "busy" },
        submitted_login: { label: "Submitted", className: "busy" },
        waiting_for_login: { label: "Waiting for login", className: "busy" },
        waiting_for_verification: { label: "Waiting for verification", className: "busy" },
        manual_browser_login: { label: "Browser login", className: "busy" },
        logged_in: { label: "Connected", className: "ok" },
        session_expired: { label: "Session expired", className: "warn" },
        login_error: { label: "Login error", className: "error" },
        unknown: { label: "Needs check", className: "warn" },
    };
    return meta[sessionStatus.value] || meta.not_logged_in;
});

const isSessionReady = computed(() => {
    return ["logged_in", "saved_session"].includes(sessionStatus.value);
});
const loginButtonText = computed(() => {
    if (loginBusy.value) return "Waiting for Login...";
    if (sessionStatus.value === "manual_browser_login") return "Check Login";
    return "Login to Facebook";
});

const isValidGroupUrl = computed(() => {
    return validateGroupUrl(groupUrl.value);
});

const canCollect = computed(() => {
    return bridgeReady.value && isSessionReady.value && !collecting.value && isValidGroupUrl.value;
});

const filteredProfiles = computed(() => {
    const query = searchText.value.toLowerCase();
    let rows = profiles.value.filter((profile) => {
        const matchesStatus = !statusFilter.value || normalizedMessageStatus(profile.messageStatus) === statusFilter.value;
        const haystack = [
            profile.name,
            profile.profileUrl,
            profile.profileId,
            profile.groupName,
            profile.notes,
            profile.messageStatus,
        ]
            .join(" ")
            .toLowerCase();
        return matchesStatus && (!query || haystack.includes(query));
    });

    rows = [...rows].sort((a, b) => {
        const leftRaw = a[sortKey.value] || "";
        const rightRaw = b[sortKey.value] || "";
        const left = sortKey.value === "collectedAt" ? new Date(leftRaw).getTime() || 0 : String(leftRaw).toLowerCase();
        const right = sortKey.value === "collectedAt" ? new Date(rightRaw).getTime() || 0 : String(rightRaw).toLowerCase();
        const result = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
        return sortDir.value === "asc" ? result : -result;
    });

    return rows;
});

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProfiles.value.length / pageSize)));

const pagedProfiles = computed(() => {
    const safePage = Math.min(currentPage.value, totalPages.value);
    const start = (safePage - 1) * pageSize;
    return filteredProfiles.value.slice(start, start + pageSize);
});

const selectedProfiles = computed(() => {
    return profiles.value.filter((profile) => selectedIds.value.has(profile.id));
});

const exportableProfiles = computed(() => {
    return selectedProfiles.value.length ? selectedProfiles.value : filteredProfiles.value;
});

const messageRangeLimit = computed(() => filteredProfiles.value.length);

const messageTargetProfiles = computed(() => {
    const rows = filteredProfiles.value;
    if (!rows.length) return [];
    const start = clampNumber(messageRangeStart.value, 1, 1, rows.length);
    const end = clampNumber(messageRangeEnd.value || rows.length, rows.length, 1, rows.length);
    const from = Math.min(start, end);
    const to = Math.max(start, end);
    return rows.slice(from - 1, to);
});

const allVisibleSelected = computed(() => {
    return filteredProfiles.value.length > 0 && filteredProfiles.value.every((profile) => selectedIds.value.has(profile.id));
});

const canMessage = computed(() => {
    const hasContent = messageTemplate.value.trim().length > 0 || mediaFiles.value.length > 0;
    return bridgeReady.value && isSessionReady.value && !messaging.value && messageTargetProfiles.value.length > 0 && hasContent;
});

const statCards = computed(() => {
    const sentCount = profiles.value.filter((profile) => normalizedMessageStatus(profile.messageStatus) === "sent").length;
    const failedCount = profiles.value.filter((profile) => normalizedMessageStatus(profile.messageStatus) === "failed").length;
    const unsentCount = profiles.value.filter((profile) => normalizedMessageStatus(profile.messageStatus) === "not_sent").length;

    return [
        { label: "Profiles", value: profiles.value.length, path: ICON_PATHS.profiles, tone: "blue" },
        { label: "Selected", value: selectedProfiles.value.length, path: ICON_PATHS.selected, tone: "indigo" },
        { label: "Unsent", value: unsentCount, path: ICON_PATHS.collected, tone: "green" },
        { label: "Failed", value: failedCount, path: ICON_PATHS.failed, tone: failedCount ? "red" : "slate" },
        { label: "Sent", value: sentCount, path: ICON_PATHS.sent, tone: "teal" },
    ];
});

const collectionStatusText = computed(() => {
    const status = collectionProgress.value.status || "idle";
    const labels = {
        idle: "Not started",
        opening_group: "Opening group",
        opening_members: "Opening members",
        collecting: "Collecting",
        stopped: "Stopped",
        completed: "Completed",
        error: "Error",
    };
    return labels[status] || status;
});

const messageStatusText = computed(() => {
    const status = messageProgress.value.status || "idle";
    const labels = {
        idle: "Not started",
        queued: "Queued",
        sending: "Sending",
        sent: "Sent",
        failed: "Failed",
        skipped: "Skipped",
        waiting: "Waiting",
        stopped: "Stopped",
        completed: "Completed",
    };
    return labels[status] || status;
});

watch([searchText, statusFilter], () => {
    currentPage.value = 1;
});

watch(totalPages, (pages) => {
    if (currentPage.value > pages) currentPage.value = pages;
});

watch(
    profiles,
    () => {
        const validIds = new Set(profiles.value.map((profile) => profile.id));
        selectedIds.value = new Set(Array.from(selectedIds.value).filter((id) => validIds.has(id)));
    },
    { deep: true }
);

watch(
    () => messageRangeLimit.value,
    (count) => {
        if (!count) {
            messageRangeStart.value = 1;
            messageRangeEnd.value = 0;
            return;
        }

        if (!messageRangeEnd.value || messageRangeEnd.value > count) {
            messageRangeEnd.value = count;
        }
        if (messageRangeStart.value > count) {
            messageRangeStart.value = 1;
        }
    },
    { immediate: true }
);

onMounted(async () => {
    profiles.value = [];
    await checkSession(false);

    api.onFacebookLoginStatus?.((payload) => {
        sessionStatus.value = payload?.status || "waiting_for_login";
        sessionMessage.value = payload?.message || statusMessageFor(sessionStatus.value);
    });

    api.onFacebookCollectionProgress?.((payload) => {
        collectionProgress.value = payload || {};
        if (payload?.error) setNotice(payload.error, "error");
        if (payload?.error && /session expired|log in again/i.test(payload.error)) {
            sessionStatus.value = "session_expired";
            sessionMessage.value = payload.error;
        }
    });

    api.onFacebookCollectionResult?.((result) => {
        collecting.value = false;
        const collectedProfiles = resultProfiles(result);
        if (collectedProfiles.length) {
            profiles.value = mergeSessionProfiles(profiles.value, collectedProfiles);
        }

        if (result?.success) {
            collectionProgress.value = {
                ...collectionProgress.value,
                ...(result.stats || {}),
                groupName: result.groupName,
                groupUrl: result.groupUrl,
                status: result.stopped ? "stopped" : "completed",
            };
            setNotice(
                result.stopped
                    ? `Collection stopped. Collected ${result.stats?.collected || 0} profiles from this run.`
                    : `Collection complete. Collected ${result.stats?.collected || 0} profiles from this run.`,
                result.stopped ? "warning" : "success"
            );
        } else {
            const error = result?.error || "Collection failed.";
            collectionProgress.value = {
                ...collectionProgress.value,
                ...(result?.stats || {}),
                status: "error",
                error,
            };
            setNotice(error, "error");
        }
    });

    api.onFacebookMessageProgress?.((payload) => {
        messageProgress.value = payload || {};
        updateProfileFromMessageProgress(payload);
    });

    api.onFacebookMessageResult?.((result) => {
        messaging.value = false;

        if (result?.success) {
            if (Array.isArray(result.profiles) && result.profiles.length) {
                profiles.value = mergeSessionProfiles(profiles.value, result.profiles);
            }
            messageProgress.value = {
                ...messageProgress.value,
                ...result,
                status: result.stopped ? "stopped" : "completed",
            };
            setNotice(
                result.stopped
                    ? `Messaging stopped. Sent ${result.sent || 0}, failed ${result.failed || 0}, skipped ${result.skipped || 0}.`
                    : `Messaging complete. Sent ${result.sent || 0}, failed ${result.failed || 0}, skipped ${result.skipped || 0}.`,
                result.stopped ? "warning" : "success"
            );
        } else {
            const error = result?.error || "Messaging failed.";
            messageProgress.value = { ...messageProgress.value, status: "failed", error };
            setNotice(error, "error");
            if (/session expired|log in again/i.test(error)) {
                sessionStatus.value = "session_expired";
                sessionMessage.value = error;
            }
        }
    });
});

onBeforeUnmount(() => {
    dragging.value = false;
});

async function checkSession(verify) {
    if (!api.facebookCheckSession) return;
    try {
        const result = await api.facebookCheckSession({ verify });
        if (!result) return;
        sessionStatus.value = result.status || (result.loggedIn ? "logged_in" : "not_logged_in");
        sessionMessage.value = result.message || result.error || statusMessageFor(sessionStatus.value);
    } catch (err) {
        sessionStatus.value = "login_error";
        sessionMessage.value = err.message;
        setNotice(err.message, "error");
    }
}

async function loginFacebook() {
    if (!api.facebookLogin) return;
    loginBusy.value = true;
    sessionStatus.value = "opening_facebook";
    sessionMessage.value = "Opening Facebook. Complete login in the browser; the session saves automatically.";

    try {
        const result = await api.facebookLogin();
        sessionStatus.value = result?.status || (result?.success ? "logged_in" : "login_error");
        sessionMessage.value = result?.message || result?.error || statusMessageFor(sessionStatus.value);
        const noticeType = result?.success ? "success" : result?.manualLoginOpened ? "info" : "error";
        setNotice(result?.success ? "Facebook session connected and saved." : sessionMessage.value, noticeType);
    } catch (err) {
        sessionStatus.value = "login_error";
        sessionMessage.value = err.message;
        setNotice(err.message, "error");
    } finally {
        loginBusy.value = false;
    }
}

async function openFacebook() {
    if (!api.facebookOpen) return;
    sessionStatus.value = "opening_facebook";
    sessionMessage.value = "Opening Facebook.";

    try {
        const result = await api.facebookOpen();
        if (result?.success) {
            await checkSession(true);
        } else {
            sessionStatus.value = "login_error";
            sessionMessage.value = result?.error || "Could not open Facebook.";
            setNotice(sessionMessage.value, "error");
        }
    } catch (err) {
        sessionStatus.value = "login_error";
        sessionMessage.value = err.message;
        setNotice(err.message, "error");
    }
}

async function logoutFacebook() {
    if (!api.facebookLogout) return;
    try {
        const result = await api.facebookLogout();
        sessionStatus.value = result?.status || "not_logged_in";
        sessionMessage.value = "Logged out from the app's Facebook browser session.";
        setNotice("Facebook session removed from this app.", "success");
    } catch (err) {
        setNotice(err.message, "error");
    }
}

function statusMessageFor(status) {
    const messages = {
        not_logged_in: "Not logged in.",
        saved_session: "Saved browser session found.",
        logged_in: "Facebook session is connected.",
        opening_facebook: "Opening Facebook.",
        typing_login: "Typing Facebook login details.",
        submitted_login: "Facebook login submitted.",
        waiting_for_login: "Waiting for manual Facebook login.",
        waiting_for_verification: "Waiting for Facebook verification.",
        manual_browser_login: "Secure Chrome login window is open. Finish login there, close it, then click Login to Facebook again.",
        session_expired: "Facebook session expired. Please log in again.",
        login_error: "Facebook login error.",
        unknown: "Facebook opened, but the login state could not be confirmed.",
    };
    return messages[status] || "Facebook status updated.";
}

async function startCollection() {
    if (!canCollect.value) return;
    normalizeGroupUrl();

    const settings = normalizedCollectionSettings();
    const allowance = await canUseFeature("facebookProfiles", settings.maxProfiles);
    if (!allowance.ok) {
        await showLimitReached("facebookProfiles");
        return;
    }
    settings.maxProfiles = Math.max(1, allowance.allowed);
    collecting.value = true;
    clearNotice();
    maxProfiles.value = settings.maxProfiles;
    maxScrolls.value = settings.maxScrolls;
    scrollDelayMs.value = settings.scrollDelayMs;

    collectionProgress.value = {
        status: "opening_group",
        collected: 0,
        duplicates: 0,
        errors: 0,
        scrolls: 0,
        elapsedMs: 0,
    };

    api.facebookStartCollection({
        groupUrl: groupUrl.value,
        ...settings,
        trialContext: await getTrialContext(),
    });
}

async function stopCollection() {
    if (!api.facebookStopCollection) return;
    await api.facebookStopCollection();
    collectionProgress.value = {
        ...collectionProgress.value,
        status: "stopped",
    };
}

async function browseImport() {
    if (!api.facebookOpenProfileImportDialog) return;
    const filePaths = (await api.facebookOpenProfileImportDialog()) || [];
    await importPaths(filePaths);
}

async function handleDrop(event) {
    dragging.value = false;
    if (!api.getFilePath) {
        setNotice("Drag-and-drop import is only available in the desktop app.", "error");
        return;
    }

    const droppedFiles = Array.from(event.dataTransfer?.files || []);
    const filePaths = droppedFiles.map((file) => api.getFilePath(file)).filter(Boolean);
    await importPaths(filePaths);
}

async function importPaths(filePaths) {
    if (!filePaths.length || !api.facebookImportProfiles) return;

    try {
        const result = await api.facebookImportProfiles(filePaths);
        const importedProfiles = Array.isArray(result?.profiles) ? result.profiles : [];
        importSummary.value = {
            ...result,
            imported: importedProfiles.length,
        };
        if (importedProfiles.length) {
            profiles.value = mergeSessionProfiles(profiles.value, importedProfiles);
        }

        if (result?.error) {
            setNotice(result.error, "error");
        } else {
            setNotice(`Imported ${importedProfiles.length} profiles.`, "success");
        }
    } catch (err) {
        setNotice(`Import failed: ${err.message}`, "error");
    }
}

async function exportProfiles() {
    if (!api.facebookExportProfiles || !exportableProfiles.value.length) return;

    try {
        const result = await api.facebookExportProfiles({
            profiles: serializeProfiles(exportableProfiles.value),
            format: exportFormat.value,
        });

        if (result?.error) setNotice(result.error, "error");
        else if (result?.success) setNotice(`Exported ${exportableProfiles.value.length} profiles.`, "success");
    } catch (err) {
        setNotice(`Export failed: ${err.message}`, "error");
    }
}

async function exportExcel() {
    exportFormat.value = "xlsx";
    await exportProfiles();
}

async function browseMediaFiles() {
    const selected = api.facebookOpenMediaDialog ? await api.facebookOpenMediaDialog() : await api.openMediaDialog?.();
    const filePaths = Array.isArray(selected) ? selected : selected ? [selected] : [];
    if (!filePaths.length) return;

    const next = new Set(mediaFiles.value);
    filePaths.forEach((filePath) => next.add(filePath));
    mediaFiles.value = Array.from(next);
}

function removeMediaFile(filePath) {
    mediaFiles.value = mediaFiles.value.filter((item) => item !== filePath);
}

function fileName(filePath) {
    return String(filePath || "").split(/[\\/]/).filter(Boolean).pop() || "Selected file";
}

async function removeSelected() {
    if (!selectedProfiles.value.length) return;
    if (!confirm(`Remove ${selectedProfiles.value.length} selected profiles?`)) return;

    const ids = new Set(selectedIds.value);
    profiles.value = profiles.value.filter((profile) => !ids.has(profile.id));
    selectedIds.value = new Set();
    setNotice("Selected profiles removed.", "success");
}

async function removeDuplicates() {
    if (!profiles.value.length) return;

    const seen = new Set();
    const unique = [];
    for (const profile of profiles.value) {
        const key = (profile.profileId || profile.profileUrl || profile.id || "").toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        unique.push(profile);
    }

    if (unique.length === profiles.value.length) {
        setNotice("No duplicate profiles found.", "info");
        return;
    }

    const removedCount = profiles.value.length - unique.length;
    profiles.value = unique;
    selectedIds.value = new Set(Array.from(selectedIds.value).filter((id) => profiles.value.some((profile) => profile.id === id)));
    setNotice(`Removed ${removedCount} duplicate profiles.`, "success");
}

function toggleSelectVisible() {
    const next = new Set(selectedIds.value);
    if (allVisibleSelected.value) {
        filteredProfiles.value.forEach((profile) => next.delete(profile.id));
    } else {
        filteredProfiles.value.forEach((profile) => next.add(profile.id));
    }
    selectedIds.value = next;
}

function selectByStatus(status) {
    selectedIds.value = new Set(
        profiles.value.filter((profile) => normalizedMessageStatus(profile.messageStatus) === status).map((profile) => profile.id)
    );
}

function toggleProfile(id) {
    const next = new Set(selectedIds.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedIds.value = next;
}

function setSort(key) {
    if (sortKey.value === key) {
        sortDir.value = sortDir.value === "asc" ? "desc" : "asc";
    } else {
        sortKey.value = key;
        sortDir.value = key === "collectedAt" ? "desc" : "asc";
    }
}

function sortIndicator(key) {
    if (sortKey.value !== key) return "";
    return sortDir.value === "asc" ? "^" : "v";
}

function profileRowNumber(index) {
    return (currentPage.value - 1) * pageSize + index + 1;
}

function showPreview() {
    const profile = messageTargetProfiles.value[0];
    if (!profile) return;
    previewText.value = personalize(messageTemplate.value, profile);
}

function insertVariable(variable) {
    messageTemplate.value = `${messageTemplate.value}${messageTemplate.value.endsWith(" ") || !messageTemplate.value ? "" : " "}${variable}`;
}

function personalize(template, profile) {
    const fullName = (profile.name || "").trim();
    const firstName = fullName.split(/\s+/).filter(Boolean)[0] || fullName || "there";
    return String(template || "")
        .replace(/\{first_name\}/gi, firstName)
        .replace(/\{full_name\}/gi, fullName || "there")
        .replace(/\{name\}/gi, firstName);
}

async function sendMessages() {
    if (!canMessage.value) return;
    let targets = serializeProfiles(messageTargetProfiles.value);
    const count = targets.length;
    if (!count) {
        setNotice("No valid Facebook profiles are available to message.", "error");
        return;
    }
    const allowance = await canUseFeature("facebookMessagesToday", count);
    if (!allowance.ok) {
        await showLimitReached("facebookMessagesToday");
        return;
    }
    if (allowance.allowed < count) {
        targets = targets.slice(0, allowance.allowed);
    }
    const settings = normalizedDelaySettings();
    delayMinSeconds.value = settings.delayMinSeconds;
    delayMaxSeconds.value = settings.delayMaxSeconds;

    if (!confirm(`Send this message to ${targets.length} selected profile${targets.length > 1 ? "s" : ""}?`)) return;

    messaging.value = true;
    clearNotice();
    messageProgress.value = {
        status: "queued",
        total: targets.length,
        completed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        waitMs: 0,
        elapsedMs: 0,
    };

    api.facebookSendMessages({
        profiles: targets,
        message: messageTemplate.value,
        attachments: mediaFiles.value.map((filePath) => String(filePath || "")).filter(Boolean),
        delayMinMs: settings.delayMinSeconds * 1000,
        delayMaxMs: settings.delayMaxSeconds * 1000,
        skipAlreadyMessaged: skipAlreadyMessaged.value,
        trialContext: await getTrialContext(),
    });
}

async function stopMessaging() {
    if (!api.facebookStopMessaging) return;
    await api.facebookStopMessaging();
    messageProgress.value = {
        ...messageProgress.value,
        status: "stopped",
    };
}

function updateProfileFromMessageProgress(payload) {
    if (!payload?.profile) return;
    const status = normalizedMessageStatus(payload.status);
    if (!["queued", "sending", "sent", "failed", "skipped"].includes(status)) return;
    const profileStatus = normalizedMessageStatus(payload.profileStatus || payload.profile.messageStatus || status);

    const target = payload.profile;
    profiles.value = profiles.value.map((profile) => {
        if (!sameProfile(profile, target)) return profile;
        return {
            ...profile,
            messageStatus: profileStatus,
            messageError: profileStatus === "sent" ? "" : payload.error || "",
            lastMessageAt: profileStatus === "sent" ? new Date().toISOString() : profile.lastMessageAt,
        };
    });
}

function openProfile(profile) {
    if (profile.profileUrl) api.openExternal?.(profile.profileUrl);
}

function shortUrl(url) {
    if (!url) return "-";
    return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function initialsFor(name) {
    const parts = String(name || "Unknown")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2);

    return parts.map((part) => part[0]).join("").toUpperCase() || "?";
}

function messageStatusLabel(status) {
    const labels = {
        not_sent: "Not Sent",
        queued: "Queued",
        sending: "Sending",
        sent: "Sent",
        failed: "Failed",
        skipped: "Skipped",
    };
    return labels[normalizedMessageStatus(status)] || "Not Sent";
}

function normalizedMessageStatus(status) {
    const safeStatus = String(status || "not_sent").toLowerCase();
    return ["not_sent", "queued", "sending", "sent", "failed", "skipped"].includes(safeStatus) ? safeStatus : "not_sent";
}

function statusClass(status) {
    return {
        sent: "ok",
        sending: "busy",
        queued: "busy",
        failed: "error",
        skipped: "warn",
    }[normalizedMessageStatus(status)] || "neutral";
}

function formatDate(value) {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString();
}

function formatElapsed(ms) {
    const totalSeconds = Math.floor(Number(ms || 0) / 1000);
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
}

function normalizeGroupUrl() {
    const value = groupUrl.value.trim();
    if (!value) return;
    try {
        const url = new URL(value, "https://www.facebook.com");
        if (/(^|\.)facebook\.com$/i.test(url.hostname)) {
            url.hostname = "www.facebook.com";
            url.hash = "";
            groupUrl.value = url.toString().replace(/\/$/, "");
        }
    } catch (_) {}
}

function validateGroupUrl(value) {
    try {
        const url = new URL(String(value || "").trim(), "https://www.facebook.com");
        const parts = url.pathname.split("/").filter(Boolean);
        return /(^|\.)facebook\.com$/i.test(url.hostname) && parts[0] === "groups" && Boolean(parts[1]);
    } catch (_) {
        return false;
    }
}

function normalizedCollectionSettings() {
    return {
        maxProfiles: clampNumber(maxProfiles.value, 500, 1, 5000),
        maxScrolls: clampNumber(maxScrolls.value, 160, 1, 1000),
        scrollDelayMs: clampNumber(scrollDelayMs.value, 1800, 750, 10000),
    };
}

function normalizedDelaySettings() {
    const min = clampNumber(delayMinSeconds.value, 15, 5, 120);
    const max = Math.max(min, clampNumber(delayMaxSeconds.value, 30, 5, 120));
    return { delayMinSeconds: min, delayMaxSeconds: max };
}

function clampNumber(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(number)));
}

function resultProfiles(result) {
    if (Array.isArray(result?.collectedProfiles)) return result.collectedProfiles;
    if (Array.isArray(result?.profiles)) return result.profiles;
    return [];
}

function profileKey(profile = {}) {
    const profileId = String(profile.profileId || "").trim().toLowerCase();
    if (profileId) return `id:${profileId}`;

    const profileUrl = String(profile.profileUrl || "").trim().toLowerCase().replace(/\/$/, "");
    if (profileUrl) return `url:${profileUrl}`;

    const id = String(profile.id || "").trim().toLowerCase();
    return id ? `row:${id}` : "";
}

function mergeProfile(existing = {}, incoming = {}) {
    const next = serializeProfile(incoming);
    return {
        ...existing,
        ...next,
        id: existing.id || next.id,
        name: next.name || existing.name || "",
        profileUrl: next.profileUrl || existing.profileUrl || "",
        profileId: next.profileId || existing.profileId || "",
        profilePictureUrl: next.profilePictureUrl || existing.profilePictureUrl || "",
        avatar: next.avatar || next.profilePictureUrl || existing.avatar || existing.profilePictureUrl || "",
        groupName: next.groupName || existing.groupName || "",
        groupUrl: next.groupUrl || existing.groupUrl || "",
        status: next.status || existing.status || "new",
        messageStatus: normalizedMessageStatus(next.messageStatus || existing.messageStatus),
        lastMessageAt: next.lastMessageAt || existing.lastMessageAt || null,
        messageError: Object.prototype.hasOwnProperty.call(next, "messageError") ? next.messageError : existing.messageError || "",
        notes: next.notes || existing.notes || "",
        collectedAt: existing.collectedAt || next.collectedAt || new Date().toISOString(),
        source: next.source || existing.source || "facebook_group",
    };
}

function mergeSessionProfiles(existingProfiles, incomingProfiles) {
    const byKey = new Map();
    for (const profile of [...(existingProfiles || []), ...(incomingProfiles || [])]) {
        const plain = serializeProfile(profile);
        const key = profileKey(plain);
        if (!key) continue;
        byKey.set(key, byKey.has(key) ? mergeProfile(byKey.get(key), plain) : plain);
    }
    return Array.from(byKey.values());
}

function serializeProfiles(rows) {
    return (rows || []).map(serializeProfile).filter((profile) => profileKey(profile));
}

function serializeProfile(profile = {}) {
    const profilePictureUrl = String(profile.profilePictureUrl || profile.avatar || profile.avatarUrl || "").trim();
    return {
        id: String(profile.id || ""),
        name: String(profile.name || "").trim(),
        profileUrl: String(profile.profileUrl || profile.url || "").trim(),
        profileId: String(profile.profileId || profile.profile_id || "").trim(),
        profilePictureUrl,
        avatar: profilePictureUrl,
        groupName: String(profile.groupName || profile.group_name || "").trim(),
        groupUrl: String(profile.groupUrl || profile.group_url || "").trim(),
        status: String(profile.status || "new").toLowerCase(),
        messageStatus: normalizedMessageStatus(profile.messageStatus || profile.message_status),
        lastMessageAt: profile.lastMessageAt || profile.last_message_at || null,
        messageError: String(profile.messageError || profile.message_error || ""),
        notes: String(profile.notes || ""),
        collectedAt: profile.collectedAt || profile.collected_at || new Date().toISOString(),
        source: String(profile.source || "facebook_group"),
    };
}

function sameProfile(left, right) {
    if (left.id && right.id && left.id === right.id) return true;
    if (left.profileId && right.profileId && left.profileId === right.profileId) return true;
    if (left.profileUrl && right.profileUrl && left.profileUrl.toLowerCase() === right.profileUrl.toLowerCase()) return true;
    return false;
}

function setNotice(message, type = "info") {
    pageNotice.value = { message, type };
}

function clearNotice() {
    pageNotice.value = { type: "info", message: "" };
}
</script>

<style scoped>
.back-link {
    position: fixed;
    left: 32px;
    top: 78px;
    z-index: 20;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #ffffff;
    background: #1b74e4;
    border: 0;
    box-shadow: 0 8px 18px rgba(24, 119, 242, 0.24);
}

.back-link svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
}

.facebook-shell {
    width: min(640px, calc(100vw - 32px));
    margin: 0 auto 72px;
    color: #25313f;
    font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.sender-header {
    text-align: center;
    padding: 4px 0 22px;
}

.facebook-mark {
    width: 42px;
    height: 42px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #ffffff;
    background: #2f6fdf;
    font-family: Arial, sans-serif;
    font-size: 1.9rem;
    font-weight: 900;
    line-height: 1;
}

.sender-header h1 {
    margin: 10px 0 4px;
    color: #1f2937;
    font-size: 1.75rem;
    line-height: 1.1;
    font-weight: 850;
}

.sender-header p {
    margin: 0;
    color: #8a95a3;
    font-size: 0.88rem;
}

.wizard-card,
.notice-banner {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 12px 26px rgba(15, 23, 42, 0.06);
}

.wizard-card {
    margin-bottom: 22px;
    overflow: hidden;
}

.step-heading {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 56px;
    padding: 0 20px;
    border-bottom: 1px solid #eef0f3;
}

.step-number {
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #ffffff;
    background: #2f6fdf;
    font-size: 0.78rem;
    font-weight: 850;
}

.step-heading h2 {
    margin: 0;
    color: #2c3644;
    font-size: 1.08rem;
    font-weight: 850;
}

.step-state {
    margin-left: auto;
    min-height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    padding: 0 12px;
    font-size: 0.76rem;
    font-weight: 850;
}

.step-state.ok {
    color: #159447;
    background: #e9fbef;
    border: 1px solid #c8f3d4;
}

.step-state.warn,
.step-state.busy {
    color: #a16207;
    background: #fff7df;
    border: 1px solid #f4dfa2;
}

.step-state.error {
    color: #b42318;
    background: #fef0f0;
    border: 1px solid #fac5c5;
}

.login-form,
.source-panel,
.message-body {
    padding: 18px 20px 22px;
}

.account-panel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
    margin: 20px;
    padding: 18px;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    background: #effdf4;
}

.account-dot {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: #dcfce7;
}

.account-panel strong {
    display: block;
    color: #243044;
    font-size: 1rem;
}

.account-panel p,
.inline-note,
.upload-help,
.empty-state,
.media-box p,
.delay-box p {
    margin: 4px 0 0;
    color: #8a95a3;
    font-size: 0.82rem;
    line-height: 1.45;
}

.sub-actions {
    display: flex;
    gap: 8px;
    padding: 0 20px 20px;
}

.field-label,
.settings-grid span,
.range-box span,
.delay-box span {
    display: block;
    margin: 12px 0 6px;
    color: #4b5563;
    font-size: 0.79rem;
    font-weight: 800;
}

.text-input,
.message-input {
    width: 100%;
    min-height: 42px;
    border: 1px solid #d8dde5;
    border-radius: 8px;
    background: #ffffff;
    color: #111827;
    padding: 10px 12px;
    outline: none;
    font: inherit;
    transition: border 0.18s ease, box-shadow 0.18s ease;
}

.text-input:focus,
.message-input:focus {
    border-color: #1b74e4;
    box-shadow: 0 0 0 3px rgba(27, 116, 228, 0.16);
}

.message-input {
    min-height: 96px;
    resize: vertical;
    line-height: 1.5;
}

.inline-note {
    margin: 12px 0;
    padding: 10px 12px;
    color: #285ea8;
    background: #edf5ff;
    border: 1px solid #cfe4ff;
    border-radius: 8px;
}

button {
    min-height: 38px;
    border-radius: 8px;
    border: 0;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font: inherit;
    font-size: 0.86rem;
    font-weight: 850;
    cursor: pointer;
    transition: transform 0.18s ease, opacity 0.18s ease, background 0.18s ease;
}

button:not(:disabled):hover {
    transform: translateY(-1px);
}

button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
}

.primary-btn {
    color: #ffffff;
    background: #2f6fdf;
    box-shadow: 0 10px 20px rgba(47, 111, 223, 0.2);
}

.primary-btn:not(:disabled):hover {
    background: #245ec7;
}

.primary-btn.small {
    min-height: 34px;
    padding: 0 12px;
}

.ghost-btn {
    color: #475569;
    background: #ffffff;
    border: 1px solid #e5e7eb;
}

.danger-soft-btn {
    color: #dc2626;
    background: #fff7f7;
    border: 1px solid #f7c8c8;
}

.success-btn {
    color: #12843e;
    background: #ebfff2;
    border: 1px solid #bff0cf;
}

.full-width {
    width: 100%;
}

.notice-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
    padding: 12px 14px;
    color: #334155;
    font-weight: 750;
}

.notice-banner.success {
    color: #166534;
    background: #f0fdf4;
    border-color: #bbf7d0;
}

.notice-banner.warning {
    color: #92400e;
    background: #fffbeb;
    border-color: #fde68a;
}

.notice-banner.error {
    color: #991b1b;
    background: #fef2f2;
    border-color: #fecaca;
}

.mode-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 20px 20px 0;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    overflow: hidden;
}

.mode-tabs button {
    border-radius: 0;
    color: #4b5563;
    background: #ffffff;
}

.mode-tabs button.active {
    color: #ffffff;
    background: #2f6fdf;
}

.settings-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
}

.settings-grid.two {
    grid-template-columns: repeat(2, minmax(0, 1fr));
}

.scrape-btn {
    margin-top: 14px;
    min-height: 44px;
}

.scrape-status,
.import-result,
.preview-box,
.message-progress {
    margin-top: 14px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f8fafc;
    padding: 14px;
}

.scrape-status {
    display: grid;
    justify-items: center;
    gap: 8px;
    color: #394455;
}

.scrape-detail {
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 750;
}

.scrape-status.active {
    background: rgba(255, 255, 255, 0.88);
}

.spinner {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 5px solid #e5e7eb;
    border-top-color: #2f6fdf;
    animation: spin 0.8s linear infinite;
}

.drop-zone {
    width: 100%;
    min-height: 88px;
    margin-top: 12px;
    color: #ffffff;
    background: #5895ec;
    border: 1px dashed #2f6fdf;
}

.drop-zone.dragging,
.drop-zone:not(:disabled):hover {
    background: #2f6fdf;
}

.import-result {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    color: #12843e;
    background: #effdf4;
    border-color: #bbf7d0;
    font-weight: 750;
}

.member-summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin: 0 20px 12px;
}

.count-chip {
    min-height: 38px;
    display: inline-flex;
    align-items: center;
    border-radius: 8px;
    padding: 0 20px;
    color: #4730b9;
    background: #f2f0ff;
    border: 1px solid #d8d3ff;
    font-weight: 850;
}

.range-box {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(140px, 0.9fr);
    gap: 16px;
    align-items: end;
    margin: 12px 20px;
    padding: 16px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
}

.range-box h3 {
    grid-column: 1 / -1;
    margin: 0;
    color: #4b5563;
    font-size: 0.82rem;
    font-weight: 900;
    text-transform: uppercase;
}

.will-message {
    min-height: 62px;
    display: grid;
    place-items: center;
    border: 1px solid #cfe4ff;
    border-radius: 8px;
    background: #eef7ff;
}

.will-message span {
    margin: 0;
    color: #2f6fdf;
    font-size: 0.76rem;
}

.will-message strong {
    color: #2f6fdf;
    font-size: 1.85rem;
    line-height: 1;
}

.members-table {
    max-height: 278px;
    margin: 12px 20px;
    overflow: auto;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
}

table {
    width: 100%;
    min-width: 640px;
    border-collapse: collapse;
}

thead {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #f8fafc;
}

th,
td {
    padding: 11px 14px;
    border-bottom: 1px solid #eef0f3;
    text-align: left;
    vertical-align: middle;
}

th {
    color: #64748b;
    font-size: 0.73rem;
    font-weight: 900;
    text-transform: uppercase;
}

td {
    color: #334155;
    font-size: 0.82rem;
}

.name-cell {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 180px;
    font-weight: 850;
}

.name-cell img,
.avatar-fallback {
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
    border-radius: 50%;
}

.name-cell img {
    object-fit: cover;
}

.avatar-fallback {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    background: #2f6fdf;
    font-size: 0.72rem;
    font-weight: 850;
}

.link-button {
    max-width: 300px;
    min-height: 0;
    overflow: hidden;
    padding: 0;
    color: #245ec7;
    background: none;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 0.75rem;
}

.status-pill {
    min-height: 24px;
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 0 9px;
    font-size: 0.7rem;
    font-weight: 900;
    white-space: nowrap;
}

.status-pill.ok {
    color: #16713a;
    background: #e8f9ee;
    border: 1px solid #bfebcd;
}

.status-pill.busy {
    color: #245ec7;
    background: #edf5ff;
    border: 1px solid #cfe4ff;
}

.status-pill.error {
    color: #b42318;
    background: #fff1f1;
    border: 1px solid #fac5c5;
}

.status-pill.warn {
    color: #9a6700;
    background: #fff8df;
    border: 1px solid #f4dfa2;
}

.status-pill.neutral {
    color: #64748b;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
}

.status-error {
    display: block;
    max-width: 180px;
    margin-top: 4px;
    color: #b42318;
    font-size: 0.68rem;
    line-height: 1.3;
}

.table-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    flex-wrap: wrap;
    margin: 0 20px 20px;
    color: #64748b;
    font-size: 0.82rem;
    font-weight: 800;
}

.empty-state {
    margin: 0 20px 20px;
    padding: 14px;
    border: 1px solid #eef0f3;
    border-radius: 8px;
    background: #fffef8;
}

.variables-row {
    display: flex;
    gap: 7px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 10px;
    color: #8a95a3;
    font-size: 0.78rem;
}

.variable-chip {
    min-height: 26px;
    padding: 0 7px;
    color: #687080;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 0.75rem;
}

.media-box,
.delay-box {
    margin-top: 18px;
    padding: 14px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
}

.media-box > div:first-child {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
}

.media-box strong,
.delay-box h3 {
    color: #3f4957;
    font-size: 0.92rem;
    font-weight: 850;
}

.media-list {
    display: grid;
    gap: 8px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
}

.media-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
    color: #334155;
}

.media-list span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.delay-box {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    background: #fbfbfc;
}

.delay-box h3,
.delay-box p {
    grid-column: 1 / -1;
}

.delay-box h3 {
    margin: 0;
    text-transform: uppercase;
}

.checkbox-line {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: 14px;
    color: #4b5563;
    font-size: 0.84rem;
    font-weight: 750;
}

.checkbox-line input {
    width: 16px;
    height: 16px;
    accent-color: #2f6fdf;
}

.preview-box {
    white-space: pre-wrap;
    color: #334155;
    line-height: 1.5;
}

.message-actions {
    display: grid;
    gap: 10px;
    margin-top: 20px;
}

.message-actions .ghost-btn {
    justify-self: start;
}

.message-progress dl {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin: 0;
}

.progress-title {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    margin-bottom: 12px;
}

.progress-profile {
    margin: -4px 0 12px;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 750;
    overflow-wrap: anywhere;
}

.progress-title h3 {
    margin: 0;
    color: #25313f;
    font-size: 0.98rem;
}

.progress-title span,
.message-progress dt {
    color: #64748b;
    font-size: 0.74rem;
    font-weight: 850;
    text-transform: uppercase;
}

.message-progress dd {
    margin: 3px 0 0;
    color: #25313f;
    font-weight: 900;
}

.field-error {
    margin: 8px 0 0;
    color: #b42318;
    font-size: 0.82rem;
    font-weight: 750;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}

@media (max-width: 760px) {
    .back-link {
        left: 18px;
        top: 72px;
    }

    .facebook-shell {
        width: calc(100vw - 22px);
    }

    .account-panel,
    .range-box,
    .delay-box,
    .settings-grid,
    .settings-grid.two {
        grid-template-columns: 1fr;
    }

    .account-panel {
        align-items: start;
    }

    .member-summary,
    .media-box > div:first-child,
    .notice-banner {
        align-items: stretch;
        flex-direction: column;
    }

    .success-btn,
    .sub-actions button {
        width: 100%;
    }

    .sub-actions {
        flex-direction: column;
    }

    .message-progress dl {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .members-table table {
        min-width: 0;
        table-layout: fixed;
    }

    .members-table th:first-child,
    .members-table td:first-child {
        width: 36px;
    }

    .members-table th:nth-child(2),
    .members-table td:nth-child(2) {
        width: 132px;
    }

    .members-table th:nth-child(4),
    .members-table td:nth-child(4) {
        width: 92px;
    }

    .members-table th,
    .members-table td {
        padding: 10px 8px;
    }

    .name-cell {
        min-width: 0;
    }

    .name-cell span:last-child {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .link-button {
        max-width: 100%;
        white-space: normal;
        word-break: break-all;
        font-size: 0.68rem;
    }
}
</style>
