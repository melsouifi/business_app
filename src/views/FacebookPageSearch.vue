<template>
    <router-link to="/home" class="back-link" aria-label="Back to home">
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15.5 19 8.5 12l7-7" />
        </svg>
    </router-link>

    <main class="page-search-shell">
        <header class="page-header">
            <span class="facebook-mark" aria-hidden="true">f</span>
            <h1>Facebook Page Search</h1>
        </header>

        <section v-if="!bridgeReady" class="notice-banner error">
            Facebook tools are available only in the desktop app.
        </section>

        <section v-if="pageNotice.message" :class="['notice-banner', pageNotice.type]">
            <span>{{ pageNotice.message }}</span>
            <button type="button" class="ghost-btn small" @click="clearNotice">Dismiss</button>
        </section>

        <section class="panel">
            <div class="panel-heading">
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
                <button type="button" class="danger-soft-btn" :disabled="!bridgeReady || loginBusy || searching" @click="logoutFacebook">
                    Logout
                </button>
            </div>

            <div v-else class="login-form">
                <p class="inline-note">Open Facebook in a normal Chrome window, log in once, and this app will save the session.</p>

                <button type="button" class="primary-btn full-width login-btn" :disabled="!bridgeReady || loginBusy || searching" @click="loginFacebook">
                    {{ loginButtonText }}
                </button>
            </div>

            <div v-if="isSessionReady" class="sub-actions">
                <button type="button" class="ghost-btn" :disabled="!bridgeReady || loginBusy || searching" @click="openFacebook">Open Facebook</button>
                <button type="button" class="ghost-btn" :disabled="!bridgeReady || loginBusy || searching" @click="checkSession(true)">Check Session</button>
            </div>
        </section>

        <section class="panel">
            <div class="panel-heading">
                <span class="step-number">2</span>
                <h2>Search</h2>
            </div>

            <div class="search-form">
                <label class="field-label" for="page-keyword">Keyword</label>
                <input id="page-keyword" v-model.trim="keyword" class="text-input" type="text" autocomplete="off" :disabled="searching" />

                <div class="settings-grid">
                    <label>
                        <span>Country</span>
                        <input v-model.trim="country" class="text-input" type="text" autocomplete="off" :disabled="searching" />
                    </label>
                    <label>
                        <span>City</span>
                        <input v-model.trim="city" class="text-input" type="text" autocomplete="off" :disabled="searching" />
                    </label>
                    <label>
                        <span>Max results</span>
                        <input v-model.number="maxResults" class="text-input" type="number" min="1" max="1000" :disabled="searching" />
                    </label>
                    <label>
                        <span>Max scrolls</span>
                        <input v-model.number="maxScrolls" class="text-input" type="number" min="1" max="1000" :disabled="searching" />
                    </label>
                </div>

                <div class="filters-card">
                    <div class="filters-heading">
                        <strong>Filters</strong>
                        <button type="button" class="ghost-btn small" :disabled="!hasActiveFilters" @click="resetFilters">Reset</button>
                    </div>
                    <div class="settings-grid filters-grid">
                        <label>
                            <span>Min followers</span>
                            <input v-model.number="minFollowers" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                        </label>
                        <label>
                            <span>Max followers</span>
                            <input v-model.number="maxFollowers" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                        </label>
                        <label>
                            <span>Min likes</span>
                            <input v-model.number="minLikes" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                        </label>
                        <label>
                            <span>Max likes</span>
                            <input v-model.number="maxLikes" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                        </label>
                        <label>
                            <span>Category contains</span>
                            <input v-model.trim="categoryFilter" class="text-input" type="text" autocomplete="off" :disabled="searching" />
                        </label>
                        <label>
                            <span>Contact</span>
                            <select v-model="contactFilter" class="text-input" :disabled="searching">
                                <option value="any">Any</option>
                                <option value="email">Has email</option>
                                <option value="phone">Has phone</option>
                                <option value="website">Has website</option>
                                <option value="contact">Has any contact</option>
                            </select>
                        </label>
                    </div>
                </div>

                <div class="action-row">
                    <button type="button" class="primary-btn" :disabled="!canSearch" @click="startSearch">
                        Start Search
                    </button>
                    <button v-if="searching" type="button" class="danger-soft-btn" @click="stopSearch">
                        Stop
                    </button>
                    <button type="button" class="ghost-btn" :disabled="searching || !pages.length" @click="clearResults">
                        Clear
                    </button>
                </div>

                <div v-if="searching || progress.status" class="progress-box" :class="{ active: searching }">
                    <span v-if="searching" class="spinner"></span>
                    <div>
                        <strong>{{ progressTitle }}</strong>
                        <p v-if="progress.currentPage">{{ progress.currentPage }}</p>
                    </div>
                    <div class="progress-metrics">
                        <span>URLs: {{ progress.candidates || pageUrls.length || 0 }}</span>
                        <span>Scroll: {{ progress.scrolls || 0 }}/{{ progress.maxScrolls || maxScrolls }}</span>
                        <span>Saved: {{ pages.length }}</span>
                        <span>Errors: {{ progress.errors || 0 }}</span>
                    </div>
                </div>
            </div>
        </section>

        <section class="panel results-panel">
            <div class="panel-heading">
                <span class="step-number">3</span>
                <h2>Results</h2>
                <span class="count-chip">{{ filteredPages.length }} / {{ dedupedPages.length }} rows</span>
            </div>

            <div v-if="dedupedPages.length" class="results-summary">
                <div class="summary-tile">
                    <span>Visible</span>
                    <strong>{{ filteredPages.length }}</strong>
                </div>
                <div class="summary-tile">
                    <span>With contact</span>
                    <strong>{{ contactReadyCount }}</strong>
                </div>
                <div class="summary-tile">
                    <span>With followers</span>
                    <strong>{{ followersReadyCount }}</strong>
                </div>
                <div class="summary-tile">
                    <span>Top followers</span>
                    <strong>{{ topFollowersLabel }}</strong>
                </div>
            </div>

            <div class="results-toolbar">
                <input v-model.trim="tableFilter" class="text-input results-search" type="search" placeholder="Filter pages" />
                <div class="sort-controls">
                    <label class="sort-field">
                        <span>Sort</span>
                        <select v-model="sortKey" class="text-input compact-select">
                            <option v-for="option in sortOptions" :key="option.value" :value="option.value">
                                {{ option.label }}
                            </option>
                        </select>
                    </label>
                    <button type="button" class="ghost-btn sort-direction-btn" :disabled="sortKey === 'saved'" @click="toggleSortDirection">
                        {{ sortDirectionText }}
                    </button>
                </div>
                <div class="export-actions">
                    <button type="button" class="success-btn" :disabled="!sortedPages.length || searching" @click="exportPages('csv')">CSV</button>
                    <button type="button" class="success-btn" :disabled="!sortedPages.length || searching" @click="exportPages('xlsx')">XLSX</button>
                    <button type="button" class="success-btn" :disabled="!sortedPages.length || searching" @click="exportPages('json')">JSON</button>
                </div>
            </div>

            <div v-if="pagedPages.length" class="pages-table">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('name')">
                                    Page <span>{{ sortIndicator("name") }}</span>
                                </button>
                            </th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Website</th>
                            <th>Location</th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('category')">
                                    Category <span>{{ sortIndicator("category") }}</span>
                                </button>
                            </th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('followers')">
                                    Followers <span>{{ sortIndicator("followers") }}</span>
                                </button>
                            </th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('likes')">
                                    Likes <span>{{ sortIndicator("likes") }}</span>
                                </button>
                            </th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(page, index) in pagedPages" :key="page.id || page.pageUrl || index">
                            <td>{{ rowNumber(index) }}</td>
                            <td>
                                <div class="page-cell">
                                    <img
                                        v-if="pageImageUrl(page)"
                                        class="page-thumb"
                                        :src="pageImageUrl(page)"
                                        alt=""
                                        loading="lazy"
                                        referrerpolicy="no-referrer"
                                        @error="markBrokenImage(pageImageUrl(page))"
                                    />
                                    <span v-else class="page-thumb-fallback">{{ pageInitials(page) }}</span>
                                    <div>
                                        <strong>{{ page.pageName || "Unknown Page" }}</strong>
                                        <button type="button" class="link-button" :disabled="!page.pageUrl" @click="openUrl(page.pageUrl)">
                                            {{ shortUrl(page.pageUrl) }}
                                        </button>
                                    </div>
                                </div>
                            </td>
                            <td class="contact-cell">
                                <div v-if="contactEmails(page).length" class="contact-list">
                                    <span v-for="email in contactEmails(page)" :key="email" class="contact-value email">{{ email }}</span>
                                </div>
                                <span v-else class="contact-missing">No email</span>
                            </td>
                            <td class="contact-cell">
                                <div v-if="contactPhones(page).length" class="contact-list">
                                    <span v-for="phone in contactPhones(page)" :key="phone" class="contact-value phone">{{ phone }}</span>
                                </div>
                                <span v-else class="contact-missing">No phone</span>
                            </td>
                            <td>
                                <button v-if="page.website" type="button" class="link-button" @click="openUrl(page.website)">
                                    {{ shortUrl(page.website) }}
                                </button>
                                <span v-else class="contact-pill missing">-</span>
                            </td>
                            <td>
                                <span>{{ displayValue(page.fullAddress || page.location || page.address) }}</span>
                                <small v-if="[page.city, page.country].filter(Boolean).length">{{ [page.city, page.country].filter(Boolean).join(", ") }}</small>
                            </td>
                            <td>{{ displayValue(page.category) }}</td>
                            <td>
                                <span :class="['metric-pill', metricState(page.followersCount, page.followersNumber)]">{{ metricDisplay(page.followersCount, page.followersNumber) }}</span>
                            </td>
                            <td>
                                <span :class="['metric-pill', metricState(page.likesCount, page.likesNumber)]">{{ metricDisplay(page.likesCount, page.likesNumber) }}</span>
                            </td>
                            <td>
                                <span :class="['status-pill', detailStatusState(page)]">{{ detailStatusLabel(page) }}</span>
                                <small v-if="page.detailError">{{ page.detailError }}</small>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p v-else class="empty-state">No pages collected yet.</p>

            <div v-if="filteredPages.length > pageSize" class="table-footer">
                <button type="button" class="ghost-btn" :disabled="currentPage === 1" @click="currentPage -= 1">Previous</button>
                <span>Page {{ currentPage }} of {{ totalPages }}</span>
                <button type="button" class="ghost-btn" :disabled="currentPage === totalPages" @click="currentPage += 1">Next</button>
            </div>
        </section>

        <section class="panel log-panel">
            <div class="panel-heading">
                <span class="step-number">4</span>
                <h2>Logs</h2>
                <button type="button" class="ghost-btn small" :disabled="!logs.length" @click="logs = []">Clear Logs</button>
            </div>
            <div v-if="logs.length" class="log-list">
                <div v-for="(entry, index) in logs" :key="index" :class="['log-row', entry.type]">
                    <span>{{ entry.time }}</span>
                    <p>{{ entry.message }}</p>
                </div>
            </div>
            <p v-else class="empty-state">No logs yet.</p>
        </section>
    </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";

const api = window.electronAPI || {};
const bridgeReady = computed(() => Boolean(api.facebookCheckSession && api.facebookLogin && api.facebookStartPageSearch && api.facebookExportPages));

const sessionStatus = ref("not_logged_in");
const sessionMessage = ref("Not logged in.");
const loginBusy = ref(false);

const keyword = ref("");
const country = ref("");
const city = ref("");
const maxResults = ref(100);
const maxScrolls = ref(160);
const minFollowers = ref("");
const maxFollowers = ref("");
const minLikes = ref("");
const maxLikes = ref("");
const categoryFilter = ref("");
const contactFilter = ref("any");
const searching = ref(false);
const progress = ref({});
const pages = ref([]);
const pageUrls = ref([]);
const logs = ref([]);
const pageNotice = ref({ type: "info", message: "" });
const tableFilter = ref("");
const currentPage = ref(1);
const brokenImages = ref(new Set());
const sortKey = ref("saved");
const sortDirection = ref("desc");
const pageSize = 50;
const sortOptions = [
    { value: "saved", label: "Saved order" },
    { value: "followers", label: "Followers" },
    { value: "likes", label: "Likes" },
    { value: "contact", label: "Has contact" },
    { value: "name", label: "Page name" },
    { value: "category", label: "Category" },
    { value: "city", label: "City" },
    { value: "country", label: "Country" },
];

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

const isSessionReady = computed(() => ["logged_in", "saved_session"].includes(sessionStatus.value));
const loginButtonText = computed(() => {
    if (loginBusy.value) return "Waiting for Login...";
    if (sessionStatus.value === "manual_browser_login") return "Check Login";
    return "Login to Facebook";
});
const searchQueryText = computed(() => [keyword.value, country.value, city.value].map((item) => String(item || "").trim()).filter(Boolean).join(" "));
const normalizedMaxResults = computed(() => clampNumber(maxResults.value, 100, 1, 1000));
const normalizedMaxScrolls = computed(() => clampNumber(maxScrolls.value, 160, 1, 1000));
const resultFilters = computed(() => ({
    minFollowers: optionalNumber(minFollowers.value),
    maxFollowers: optionalNumber(maxFollowers.value),
    minLikes: optionalNumber(minLikes.value),
    maxLikes: optionalNumber(maxLikes.value),
    category: categoryFilter.value.trim().toLowerCase(),
    contact: contactFilter.value,
}));
const hasActiveFilters = computed(() => {
    const filters = resultFilters.value;
    return (
        filters.minFollowers !== null ||
        filters.maxFollowers !== null ||
        filters.minLikes !== null ||
        filters.maxLikes !== null ||
        Boolean(filters.category) ||
        filters.contact !== "any"
    );
});
const canSearch = computed(() => bridgeReady.value && isSessionReady.value && !searching.value && searchQueryText.value.length > 0);
const progressTitle = computed(() => {
    if (progress.value.message) return progress.value.message;
    const labels = {
        searching_pages: "Searching pages",
        collecting_page_urls: `Collected ${progress.value.candidates || 0} page URLs`,
        collected_page_urls: `Collected ${progress.value.candidates || 0} page URLs`,
        scraping_page: "Scraping page",
        result_saved: "Saved result",
        done: "Done",
        error: "Error",
        stopped: "Stopped",
    };
    return labels[progress.value.status] || "Idle";
});

const dedupedPages = computed(() => dedupePageRows(pages.value));
const filteredPages = computed(() => {
    const rows = dedupedPages.value;
    const query = tableFilter.value.toLowerCase();
    const filters = resultFilters.value;
    return rows.filter((page) => matchesTableQuery(page, query) && matchesResultFilters(page, filters));
});
const sortedPages = computed(() => sortPageRows(filteredPages.value, sortKey.value, sortDirection.value));
const totalPages = computed(() => Math.max(1, Math.ceil(sortedPages.value.length / pageSize)));
const pagedPages = computed(() => {
    const safePage = Math.min(currentPage.value, totalPages.value);
    const start = (safePage - 1) * pageSize;
    return sortedPages.value.slice(start, start + pageSize);
});
const contactReadyCount = computed(() => filteredPages.value.filter(hasAnyContact).length);
const followersReadyCount = computed(() => filteredPages.value.filter((page) => pageMetricNumber(page, "followers") !== null).length);
const topFollowersLabel = computed(() => {
    const counts = filteredPages.value.map((page) => pageMetricNumber(page, "followers")).filter((count) => count !== null);
    return counts.length ? formatCount(Math.max(...counts)) : "-";
});
const sortDirectionText = computed(() => {
    if (sortKey.value === "saved") return "Saved";
    if (["name", "category", "city", "country"].includes(sortKey.value)) return sortDirection.value === "asc" ? "A-Z" : "Z-A";
    return sortDirection.value === "desc" ? "High first" : "Low first";
});

watch([tableFilter, minFollowers, maxFollowers, minLikes, maxLikes, categoryFilter, contactFilter, sortKey, sortDirection], () => {
    currentPage.value = 1;
});

watch(totalPages, (count) => {
    if (currentPage.value > count) currentPage.value = count;
});

onMounted(async () => {
    await checkSession(false);

    api.onFacebookLoginStatus?.((payload) => {
        sessionStatus.value = payload?.status || "waiting_for_login";
        sessionMessage.value = payload?.message || statusMessageFor(sessionStatus.value);
    });

    api.onFacebookPageSearchProgress?.((payload) => {
        progress.value = payload || {};
        if (Array.isArray(payload?.pageUrls)) pageUrls.value = payload.pageUrls;
        if (Array.isArray(payload?.pages)) pages.value = mergePageRows(pages.value, payload.pages);
        if (payload?.latestPage) pages.value = mergePageRows(pages.value, [payload.latestPage]);
        if (payload?.message) addLog(payload.message, payload.error ? "error" : payload.status === "done" ? "success" : "info");
        if (payload?.error) setNotice(payload.error, "error");
    });

    api.onFacebookPageSearchResult?.((result) => {
        searching.value = false;
        const resultPages = resultPagesFrom(result);
        if (resultPages.length) pages.value = mergePageRows(pages.value, resultPages);

        if (result?.success) {
            progress.value = { ...(result.stats || {}), status: result.stopped ? "stopped" : "done", message: result.stopped ? "Stopped" : "Done" };
            setNotice(doneMessage(result.stopped), "success");
        } else {
            const error = result?.error || "Page search failed.";
            progress.value = { ...(result?.stats || {}), status: "error", message: error, error };
            setNotice(error, "error");
            addLog(error, "error");
            if (/session expired|log in|captcha|verification/i.test(error)) {
                sessionStatus.value = "session_expired";
                sessionMessage.value = error;
            }
        }
    });
});

async function checkSession(verify) {
    if (!api.facebookCheckSession) return;
    try {
        const result = await api.facebookCheckSession({ verify });
        sessionStatus.value = result?.status || (result?.loggedIn ? "logged_in" : "not_logged_in");
        sessionMessage.value = result?.message || result?.error || statusMessageFor(sessionStatus.value);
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
        if (result?.loggedIn || typeof result === "string") {
            await checkSession(true);
            return;
        }
        sessionStatus.value = result?.status || "unknown";
        sessionMessage.value = result?.error || statusMessageFor(sessionStatus.value);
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
        sessionMessage.value = "Logged out from this app's Facebook browser session.";
        setNotice("Facebook session removed.", "success");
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

function startSearch() {
    if (!canSearch.value) return;
    pages.value = [];
    pageUrls.value = [];
    logs.value = [];
    progress.value = {};
    clearNotice();
    searching.value = true;

    api.facebookStartPageSearch({
        keyword: keyword.value.trim(),
        country: country.value.trim(),
        city: city.value.trim(),
        maxResults: normalizedMaxResults.value,
        maxScrolls: normalizedMaxScrolls.value,
    });
}

async function stopSearch() {
    if (!api.facebookStopPageSearch) return;
    await api.facebookStopPageSearch();
    progress.value = { ...progress.value, status: "stopped", message: "Stopped" };
    addLog("Stop requested.", "warning");
}

function clearResults() {
    if (searching.value) return;
    if (pages.value.length && !confirm(`Clear ${pages.value.length} collected pages?`)) return;
    pages.value = [];
    pageUrls.value = [];
    logs.value = [];
    progress.value = {};
    tableFilter.value = "";
    resetFilters();
    currentPage.value = 1;
    setNotice("Page Search data cleared.", "success");
}

async function exportPages(format) {
    if (!api.facebookExportPages || !sortedPages.value.length) return;
    try {
        const result = await api.facebookExportPages({
            pages: sortedPages.value.map(serializePageRow),
            format,
        });
        if (result?.error) setNotice(result.error, "error");
        else if (result?.canceled) setNotice("Export canceled.", "info");
        else if (result?.success) setNotice(`Exported ${sortedPages.value.length} pages.`, "success");
    } catch (err) {
        setNotice(`Export failed: ${err.message}`, "error");
    }
}

function resultPagesFrom(result) {
    if (Array.isArray(result?.collectedPages)) return result.collectedPages;
    if (Array.isArray(result?.pages)) return result.pages;
    return [];
}

function doneMessage(stopped) {
    const total = dedupedPages.value.length;
    const visible = filteredPages.value.length;
    const status = stopped ? "Stopped" : "Done";
    if (visible !== total) return `${status}. Collected ${total} pages. ${visible} match filters.`;
    return `${status}. Collected ${total} pages.`;
}

function serializePageRow(page = {}) {
    const followersCount = String(page.followersCount || page.followers || "").trim();
    const likesCount = String(page.likesCount || page.likes || "").trim();
    const reviewsCount = String(page.reviewsCount || page.reviews || "").trim();
    const emailAddresses = contactEmails(page);
    const contactNumbers = contactPhones(page);

    return {
        id: String(page.id || page.pageId || page.pageUrl || emailAddresses[0] || contactNumbers[0] || ""),
        pageName: String(page.pageName || page.name || "").trim(),
        pageUrl: String(page.pageUrl || page.url || "").trim(),
        pageId: String(page.pageId || page.page_id || "").trim(),
        email: emailAddresses[0] || "",
        emailAddresses,
        website: String(page.website || "").trim(),
        contactLinks: listFrom(page.contactLinks || page.contact_links),
        phoneNumber: contactNumbers[0] || "",
        contactNumbers,
        fullAddress: String(page.fullAddress || page.address || page.location || "").trim(),
        address: String(page.address || page.fullAddress || "").trim(),
        location: String(page.location || page.fullAddress || "").trim(),
        city: String(page.city || "").trim(),
        country: String(page.country || "").trim(),
        category: String(page.category || "").trim(),
        followersCount,
        followersNumber: firstMetricNumber(page.followersNumber, page.followers_number, followersCount),
        likesCount,
        likesNumber: firstMetricNumber(page.likesNumber, page.likes_number, likesCount),
        profileImageUrl: String(page.profileImageUrl || page.mainImageUrl || page.imageUrl || "").trim(),
        mainImageUrl: String(page.mainImageUrl || page.profileImageUrl || page.imageUrl || "").trim(),
        imageUrls: listFrom(page.imageUrls || page.images),
        description: String(page.description || "").trim(),
        whatsapp: String(page.whatsapp || "").trim(),
        messengerLink: String(page.messengerLink || "").trim(),
        mapLocationLink: String(page.mapLocationLink || "").trim(),
        rating: String(page.rating || "").trim(),
        reviewsCount,
        reviewsNumber: firstMetricNumber(page.reviewsNumber, page.reviews_number, reviewsCount),
        openingHours: String(page.openingHours || "").trim(),
        priceRange: String(page.priceRange || "").trim(),
        servicesText: String(page.servicesText || "").trim(),
        productsText: String(page.productsText || "").trim(),
        sourceSearchUrl: String(page.sourceSearchUrl || "").trim(),
        sourceUrl: String(page.sourceUrl || page.pageUrl || "").trim(),
        detailStatus: String(page.detailStatus || "").trim(),
        detailError: String(page.detailError || "").trim(),
        scrapedAt: page.scrapedAt || new Date().toISOString(),
    };
}

function mergePageRows(existingRows, incomingRows) {
    const byKey = new Map();
    for (const row of [...(existingRows || []), ...(incomingRows || [])]) {
        const page = serializePageRow(row);
        const key = pageKey(page);
        if (!key) continue;
        byKey.set(key, byKey.has(key) ? mergePage(byKey.get(key), page) : page);
    }
    return Array.from(byKey.values());
}

function dedupePageRows(rows) {
    return mergePageRows([], rows);
}

function pageKey(page = {}) {
    const emails = contactEmails(page);
    const phones = contactPhones(page);
    if (page.pageId) return `id:${page.pageId}`;
    if (page.pageUrl) return `url:${page.pageUrl.toLowerCase().replace(/\/$/, "")}`;
    if (emails[0]) return `email:${emails[0].toLowerCase()}`;
    if (phones[0]) return `phone:${phoneContactKey(phones[0])}`;
    return page.id ? `row:${String(page.id).toLowerCase()}` : "";
}

function mergePage(existing, incoming) {
    const arrays = ["emailAddresses", "contactLinks", "contactNumbers", "imageUrls"];
    const merged = { ...existing, ...incoming };
    for (const key of arrays) merged[key] = uniqueList([...(existing[key] || []), ...(incoming[key] || [])]);
    merged.id = existing.id || incoming.id;
    merged.pageName = incoming.pageName || existing.pageName;
    merged.pageUrl = existing.pageUrl || incoming.pageUrl;
    merged.email = incoming.email || existing.email || merged.emailAddresses[0] || "";
    merged.phoneNumber = incoming.phoneNumber || existing.phoneNumber || merged.contactNumbers[0] || "";
    merged.website = incoming.website || existing.website;
    merged.fullAddress = longerText(existing.fullAddress, incoming.fullAddress);
    merged.location = longerText(existing.location, incoming.location);
    merged.description = longerText(existing.description, incoming.description);
    merged.followersCount = incoming.followersCount || existing.followersCount;
    merged.followersNumber = firstMetricNumber(incoming.followersNumber, existing.followersNumber, merged.followersCount);
    merged.likesCount = incoming.likesCount || existing.likesCount;
    merged.likesNumber = firstMetricNumber(incoming.likesNumber, existing.likesNumber, merged.likesCount);
    merged.reviewsCount = incoming.reviewsCount || existing.reviewsCount;
    merged.reviewsNumber = firstMetricNumber(incoming.reviewsNumber, existing.reviewsNumber, merged.reviewsCount);
    merged.profileImageUrl = incoming.profileImageUrl || existing.profileImageUrl || merged.imageUrls[0] || "";
    merged.mainImageUrl = incoming.mainImageUrl || existing.mainImageUrl || merged.profileImageUrl;
    return merged;
}

function longerText(left, right) {
    const a = String(left || "").trim();
    const b = String(right || "").trim();
    return b.length > a.length ? b : a;
}

function listFrom(value) {
    if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
    if (value === undefined || value === null) return [];
    return String(value)
        .split(/\r?\n|\s*\|\s*/)
        .map((item) => item.trim())
        .filter(Boolean);
}

function uniqueList(values) {
    const seen = new Set();
    const rows = [];
    for (const value of values || []) {
        const text = String(value || "").trim();
        if (!text) continue;
        const key = text.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push(text);
    }
    return rows;
}

function uniqueContacts(values, keyForValue) {
    const seen = new Set();
    const rows = [];
    for (const value of values || []) {
        const text = String(value || "").trim();
        if (!text) continue;
        const key = keyForValue(text);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        rows.push(text);
    }
    return rows;
}

function contactEmails(page = {}) {
    const values = [
        ...listFrom(page.email),
        ...listFrom(page.emailAddress),
        ...listFrom(page.email_address),
        ...listFrom(page.emailAddresses),
        ...listFrom(page.emails),
        ...listFrom(page.allEmails),
        ...listFrom(page.all_emails),
        ...listFrom(page.contactLinks || page.contact_links).map(emailFromContactLink),
    ];
    return uniqueContacts(values.map(emailDisplayValue), (value) => value.toLowerCase());
}

function contactPhones(page = {}) {
    const values = [
        ...listFrom(page.phoneNumber),
        ...listFrom(page.phone_number),
        ...listFrom(page.phone),
        ...listFrom(page.telephone),
        ...listFrom(page.mobile),
        ...listFrom(page.contactNumbers),
        ...listFrom(page.contact_numbers),
        ...listFrom(page.phoneNumbers),
        ...listFrom(page.allPhoneNumbers),
        ...listFrom(page.all_phone_numbers),
        ...listFrom(page.contactLinks || page.contact_links).map(phoneFromContactLink),
        phoneFromContactLink(page.whatsapp),
    ];
    return uniqueContacts(values.map(phoneDisplayValue), phoneContactKey);
}

function emailDisplayValue(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const decoded = /^mailto:/i.test(text) ? decodeContactPart(text.replace(/^mailto:/i, "").split("?")[0]) : text;
    const match = decoded.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    return match ? match[0].toLowerCase() : "";
}

function emailFromContactLink(value) {
    return emailDisplayValue(value);
}

function phoneDisplayValue(value) {
    let text = normalizeContactDigits(value);
    if (!text) return "";
    if (/^tel:/i.test(text)) text = decodeContactPart(text.replace(/^tel:/i, "").split("?")[0]);
    text = text.trim();
    const digits = text.replace(/[^\d]/g, "");
    return digits.length >= 7 && digits.length <= 20 ? text : "";
}

function phoneFromContactLink(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    if (/^tel:/i.test(text)) return phoneDisplayValue(text);

    try {
        const url = new URL(text);
        const host = url.hostname.toLowerCase();
        if (host === "wa.me") return phoneDisplayValue(url.pathname.replace(/\//g, ""));
        if (host.endsWith("whatsapp.com")) {
            const phone = url.searchParams.get("phone") || url.pathname.split("/").filter(Boolean).pop() || "";
            return phoneDisplayValue(phone);
        }
    } catch (_) {}

    return "";
}

function normalizeContactDigits(value) {
    return String(value || "")
        .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
        .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function decodeContactPart(value) {
    try {
        return decodeURIComponent(String(value || ""));
    } catch (_) {
        return String(value || "");
    }
}

function phoneContactKey(value) {
    const digits = normalizeContactDigits(value).replace(/[^\d]/g, "");
    return digits.length >= 7 ? digits : String(value || "").toLowerCase();
}

function sortPageRows(rows, key, direction) {
    if (key === "saved") return rows;

    const sortDirectionMultiplier = direction === "asc" ? 1 : -1;
    return rows
        .map((row, index) => ({ row, index }))
        .sort((left, right) => {
            const leftValue = sortValue(left.row, key);
            const rightValue = sortValue(right.row, key);
            const missingComparison = compareMissingSortValues(leftValue, rightValue);
            if (missingComparison !== 0) return missingComparison;
            const comparison = compareSortValues(leftValue, rightValue);
            return comparison === 0 ? left.index - right.index : comparison * sortDirectionMultiplier;
        })
        .map((item) => item.row);
}

function sortValue(page, key) {
    if (key === "followers") return pageMetricNumber(page, "followers");
    if (key === "likes") return pageMetricNumber(page, "likes");
    if (key === "contact") return hasAnyContact(page) ? 1 : 0;
    if (key === "name") return String(page.pageName || "").trim().toLowerCase();
    if (key === "category") return String(page.category || "").trim().toLowerCase();
    if (key === "city") return String(page.city || "").trim().toLowerCase();
    if (key === "country") return String(page.country || "").trim().toLowerCase();
    return "";
}

function compareSortValues(left, right) {
    if (typeof left === "number" && typeof right === "number") return left - right;
    return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });
}

function compareMissingSortValues(left, right) {
    const leftMissing = left === null || left === undefined || left === "";
    const rightMissing = right === null || right === undefined || right === "";
    if (leftMissing && rightMissing) return 0;
    if (leftMissing) return 1;
    if (rightMissing) return -1;
    return 0;
}

function defaultSortDirection(key) {
    return ["name", "category", "city", "country"].includes(key) ? "asc" : "desc";
}

function setSort(key) {
    if (sortKey.value === key) {
        toggleSortDirection();
        return;
    }
    sortKey.value = key;
    sortDirection.value = defaultSortDirection(key);
}

function toggleSortDirection() {
    if (sortKey.value === "saved") return;
    sortDirection.value = sortDirection.value === "asc" ? "desc" : "asc";
}

function sortIndicator(key) {
    if (sortKey.value !== key) return "";
    return sortDirection.value === "asc" ? "Asc" : "Desc";
}

function hasAnyContact(page) {
    return (
        contactEmails(page).length > 0 ||
        contactPhones(page).length > 0 ||
        hasText(page.website) ||
        listFrom(page.contactLinks).length > 0
    );
}

function pageMetricNumber(page, key) {
    if (key === "followers") return firstMetricNumber(page.followersNumber, page.followers_number, page.followersCount, page.followers);
    if (key === "likes") return firstMetricNumber(page.likesNumber, page.likes_number, page.likesCount, page.likes);
    if (key === "reviews") return firstMetricNumber(page.reviewsNumber, page.reviews_number, page.reviewsCount, page.reviews);
    return null;
}

function firstMetricNumber(...values) {
    for (const value of values || []) {
        const count = metricNumberFromValue(value);
        if (count !== null) return count;
    }
    return null;
}

function metricNumberFromValue(value) {
    if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.round(value));
    return parseMetricCount(value);
}

function metricState(...values) {
    return firstMetricNumber(...values) === null ? "missing" : "present";
}

function metricDisplay(value, numericValue) {
    const text = String(value || "").trim();
    if (text) return text;
    const count = metricNumberFromValue(numericValue);
    return count === null ? "-" : formatCount(count);
}

function detailStatusLabel(page = {}) {
    const status = String(page.detailStatus || "").trim().toLowerCase();
    if (status === "scraped") return "Scraped";
    if (status === "error") return "Needs review";
    if (status === "unavailable") return "Unavailable";
    return "Collected";
}

function detailStatusState(page = {}) {
    const status = String(page.detailStatus || "").trim().toLowerCase();
    if (status === "scraped") return "ok";
    if (status === "error") return "error";
    if (status === "unavailable") return "warn";
    return "pending";
}

function formatCount(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number.toLocaleString("en-US") : "-";
}

function extraListCount(value) {
    return Math.max(0, listFrom(value).length - 1);
}

function resetFilters() {
    minFollowers.value = "";
    maxFollowers.value = "";
    minLikes.value = "";
    maxLikes.value = "";
    categoryFilter.value = "";
    contactFilter.value = "any";
    currentPage.value = 1;
}

function optionalNumber(value) {
    if (value === "" || value === null || value === undefined) return null;
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return Math.max(0, Math.floor(number));
}

function matchesTableQuery(page, query) {
    if (!query) return true;
    return [
        page.pageName,
        page.pageUrl,
        page.email,
        contactEmails(page),
        page.website,
        page.phoneNumber,
        contactPhones(page),
        page.fullAddress,
        page.location,
        page.city,
        page.country,
        page.category,
        page.followersCount,
        page.followersNumber,
        page.likesCount,
        page.likesNumber,
        page.contactLinks,
    ]
        .join(" ")
        .toLowerCase()
        .includes(query);
}

function matchesResultFilters(page, filters) {
    if (!metricPasses([page.followersNumber, page.followers_count, page.followersCount, page.followers], filters.minFollowers, filters.maxFollowers)) return false;
    if (!metricPasses([page.likesNumber, page.likes_number, page.likesCount, page.likes], filters.minLikes, filters.maxLikes)) return false;
    if (filters.category && !String(page.category || "").toLowerCase().includes(filters.category)) return false;

    if (filters.contact === "email") return contactEmails(page).length > 0;
    if (filters.contact === "phone") return contactPhones(page).length > 0;
    if (filters.contact === "website") return hasText(page.website);
    if (filters.contact === "contact") {
        return (
            contactEmails(page).length > 0 ||
            contactPhones(page).length > 0 ||
            hasText(page.website) ||
            listFrom(page.contactLinks).length > 0
        );
    }

    return true;
}

function metricPasses(value, min, max) {
    if (min === null && max === null) return true;
    const values = Array.isArray(value) ? value : [value];
    const number = firstMetricNumber(...values);
    if (number === null) return false;
    if (min !== null && number < min) return false;
    if (max !== null && number > max) return false;
    return true;
}

function parseMetricCount(value) {
    const text = normalizeMetricText(value).toLowerCase();
    if (!text) return null;

    const match = text.match(
        /(\d[\d\s,.'`]*)(?:\s*(k|m|b|thousand|million|billion|\u0623\u0644\u0641|\u0627\u0644\u0641|\u0622\u0644\u0627\u0641|\u0627\u0644\u0627\u0641|\u0645\u0644\u064a\u0648\u0646|\u0645\u0644\u0627\u064a\u064a\u0646|\u0645\u0644\u064a\u0627\u0631|\u0645\u0644\u064a\u0627\u0631\u0627\u062a))?/i
    );
    if (!match) return null;

    const multiplier = metricMultiplier(match[2]);
    const number = parseFlexibleNumber(match[1], multiplier > 1);
    return number === null ? null : Math.round(number * multiplier);
}

function normalizeMetricText(value) {
    return String(value || "")
        .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
        .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
        .replace(/\u066b/g, ".")
        .replace(/[\u066c\u060c]/g, ",");
}

function parseFlexibleNumber(value, hasSuffix) {
    let text = String(value || "").replace(/[\s'`]/g, "");
    if (!text || !/\d/.test(text)) return null;

    const commaIndex = text.lastIndexOf(",");
    const dotIndex = text.lastIndexOf(".");
    if (commaIndex >= 0 && dotIndex >= 0) {
        const decimalSeparator = commaIndex > dotIndex ? "," : ".";
        const thousandsSeparator = decimalSeparator === "," ? "." : ",";
        text = text.split(thousandsSeparator).join("").replace(decimalSeparator, ".");
    } else if (commaIndex >= 0 || dotIndex >= 0) {
        const separator = commaIndex >= 0 ? "," : ".";
        const parts = text.split(separator);
        const lastPart = parts[parts.length - 1] || "";
        const decimalLikely = hasSuffix || lastPart.length <= 2;
        if (parts.length === 2 && decimalLikely && lastPart.length > 0 && lastPart.length <= 2) {
            text = `${parts[0]}.${lastPart}`;
        } else {
            text = parts.join("");
        }
    }

    const number = Number(text);
    return Number.isFinite(number) ? number : null;
}

function metricMultiplier(value) {
    const suffix = String(value || "").toLowerCase();
    if (!suffix) return 1;
    if (/^(k|thousand|\u0623\u0644\u0641|\u0627\u0644\u0641|\u0622\u0644\u0627\u0641|\u0627\u0644\u0627\u0641)$/.test(suffix)) return 1000;
    if (/^(m|million|\u0645\u0644\u064a\u0648\u0646|\u0645\u0644\u0627\u064a\u064a\u0646)$/.test(suffix)) return 1000000;
    if (/^(b|billion|\u0645\u0644\u064a\u0627\u0631|\u0645\u0644\u064a\u0627\u0631\u0627\u062a)$/.test(suffix)) return 1000000000;
    return 1;
}

function hasText(value) {
    return Boolean(String(value || "").trim());
}

function displayValue(value) {
    const text = String(value || "").trim();
    return text || "-";
}

function shortUrl(value) {
    const text = String(value || "").trim();
    if (!text) return "-";
    return text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function pageImageUrl(page) {
    const urls = uniqueList([page.profileImageUrl, page.mainImageUrl, ...(page.imageUrls || [])]);
    return urls.find((url) => !brokenImages.value.has(url)) || "";
}

function markBrokenImage(url) {
    if (!url) return;
    const next = new Set(brokenImages.value);
    next.add(url);
    brokenImages.value = next;
}

function pageInitials(page) {
    const text = String(page.pageName || "FB").trim();
    return text
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();
}

function rowNumber(index) {
    return (currentPage.value - 1) * pageSize + index + 1;
}

async function openUrl(url) {
    if (!url) return;
    if (/facebook\.com/i.test(url) && api.facebookOpen) {
        await api.facebookOpen(url);
        return;
    }
    if (api.openExternal) await api.openExternal(url);
}

function addLog(message, type = "info") {
    if (!message) return;
    logs.value.unshift({
        time: new Date().toLocaleTimeString(),
        message,
        type,
    });
    logs.value = logs.value.slice(0, 200);
}

function setNotice(message, type = "info") {
    pageNotice.value = { message, type };
}

function clearNotice() {
    pageNotice.value = { type: "info", message: "" };
}

function clampNumber(value, fallback, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(number)));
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

.page-search-shell {
    width: min(1120px, calc(100vw - 32px));
    margin: 0 auto 72px;
    color: #25313f;
    font-family: Inter, "Segoe UI", Arial, sans-serif;
}

.page-header {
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

.page-header h1 {
    margin: 10px 0 0;
    color: #1f2937;
    font-size: 1.75rem;
    line-height: 1.1;
    font-weight: 850;
}

.panel,
.notice-banner {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
    box-shadow: 0 12px 26px rgba(15, 23, 42, 0.06);
}

.panel {
    margin-bottom: 22px;
    overflow: hidden;
}

.panel-heading {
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

.panel-heading h2 {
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
.empty-state,
.progress-box p {
    margin: 4px 0 0;
    color: #8a95a3;
    font-size: 0.82rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
}

.inline-note {
    margin: 0 0 14px;
    padding: 10px 12px;
    color: #285ea8;
    background: #edf5ff;
    border: 1px solid #cfe4ff;
    border-radius: 8px;
}

.login-form,
.search-form {
    padding: 18px 20px 22px;
}

.sub-actions,
.action-row,
.results-toolbar,
.export-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
}

.sub-actions {
    padding: 0 20px 20px;
}

.field-label,
.settings-grid span {
    display: block;
    margin: 12px 0 6px;
    color: #4b5563;
    font-size: 0.79rem;
    font-weight: 800;
}

.text-input {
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

.text-input:focus {
    border-color: #1b74e4;
    box-shadow: 0 0 0 3px rgba(27, 116, 228, 0.16);
}

.settings-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
}

.filters-card {
    margin-top: 16px;
    padding: 14px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f8fafc;
}

.filters-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
}

.filters-heading strong {
    color: #2c3644;
    font-size: 0.9rem;
    font-weight: 850;
}

.filters-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
}

.filters-card .settings-grid span {
    margin-top: 0;
}

.action-row {
    margin-top: 18px;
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

.small {
    min-height: 32px;
    padding: 0 10px;
    font-size: 0.78rem;
}

.full-width {
    width: 100%;
}

.login-btn {
    margin-top: 14px;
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

.progress-box {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 14px;
    align-items: center;
    margin-top: 16px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f8fafc;
    padding: 14px;
}

.progress-box.active {
    background: #ffffff;
}

.spinner {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 4px solid #e5e7eb;
    border-top-color: #2f6fdf;
    animation: spin 0.8s linear infinite;
}

.progress-metrics {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: flex-end;
}

.progress-metrics span,
.count-chip {
    min-height: 30px;
    display: inline-flex;
    align-items: center;
    border-radius: 8px;
    padding: 0 10px;
    font-size: 0.76rem;
    font-weight: 850;
}

.progress-metrics span {
    color: #475569;
    background: #eef2f7;
}

.count-chip {
    margin-left: auto;
    color: #4730b9;
    background: #f2f0ff;
    border: 1px solid #d8d3ff;
}

.results-summary {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-bottom: 1px solid #eef0f3;
    background: #f8fafc;
}

.summary-tile {
    min-width: 0;
    padding: 13px 20px;
    border-right: 1px solid #eef0f3;
}

.summary-tile:last-child {
    border-right: 0;
}

.summary-tile span {
    display: block;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 900;
    text-transform: uppercase;
}

.summary-tile strong {
    display: block;
    margin-top: 4px;
    color: #1f2937;
    font-size: 1.06rem;
    font-weight: 900;
    overflow-wrap: anywhere;
}

.results-toolbar {
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
}

.results-search {
    width: min(420px, 100%);
}

.sort-controls {
    display: flex;
    align-items: end;
    gap: 8px;
    flex-wrap: wrap;
}

.sort-field {
    min-width: 164px;
}

.sort-field span {
    display: block;
    margin-bottom: 5px;
    color: #64748b;
    font-size: 0.72rem;
    font-weight: 900;
    text-transform: uppercase;
}

.compact-select {
    min-height: 38px;
    padding-top: 7px;
    padding-bottom: 7px;
}

.sort-direction-btn {
    min-width: 88px;
}

.pages-table {
    max-height: 520px;
    margin: 0 20px 18px;
    overflow: auto;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
}

table {
    width: 100%;
    min-width: 1380px;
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
    padding: 11px 12px;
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

th:nth-child(3),
td:nth-child(3) {
    min-width: 250px;
}

th:nth-child(4),
td:nth-child(4) {
    min-width: 220px;
}

.sort-header {
    min-height: 0;
    justify-content: flex-start;
    padding: 0;
    color: inherit;
    background: none;
    border-radius: 0;
    text-align: left;
    text-transform: uppercase;
    box-shadow: none;
}

.sort-header:not(:disabled):hover {
    transform: none;
    color: #245ec7;
}

.sort-header span {
    color: #245ec7;
    font-size: 0.68rem;
    font-weight: 900;
}

td {
    color: #334155;
    font-size: 0.82rem;
}

tbody tr:hover {
    background: #f8fafc;
}

td small {
    display: block;
    margin-top: 4px;
    color: #8a95a3;
}

.page-cell {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    min-width: 220px;
}

.page-cell strong {
    display: block;
    color: #25313f;
    overflow-wrap: anywhere;
}

.page-thumb,
.page-thumb-fallback {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    flex: 0 0 38px;
}

.page-thumb {
    object-fit: cover;
}

.page-thumb-fallback {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    background: #2f6fdf;
    font-size: 0.72rem;
    font-weight: 850;
}

.link-button {
    max-width: 260px;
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

.contact-pill,
.metric-pill,
.status-pill {
    min-height: 28px;
    display: inline-flex;
    align-items: center;
    max-width: 220px;
    border-radius: 8px;
    padding: 4px 8px;
    font-size: 0.78rem;
    font-weight: 850;
    line-height: 1.3;
    overflow-wrap: anywhere;
}

.contact-cell {
    vertical-align: top;
}

.contact-list {
    display: grid;
    gap: 6px;
    min-width: 0;
}

.contact-value,
.contact-missing {
    min-height: 30px;
    border-radius: 8px;
    padding: 5px 8px;
    font-size: 0.78rem;
    font-weight: 850;
    line-height: 1.35;
}

.contact-value {
    display: block;
    width: 100%;
    max-width: 300px;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    overflow-wrap: anywhere;
    word-break: break-word;
    white-space: normal;
}

.contact-value.email {
    color: #0f766e;
    background: #ecfdf5;
    border: 1px solid #99f6e4;
}

.contact-value.phone {
    color: #1d4ed8;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
}

.contact-missing {
    display: inline-flex;
    align-items: center;
    color: #94a3b8;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
}

.contact-pill.present {
    color: #166534;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
}

.contact-pill.missing,
.metric-pill.missing {
    color: #94a3b8;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
}

.metric-pill.present {
    color: #1e40af;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
}

.status-pill.ok {
    color: #166534;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
}

.status-pill.warn,
.status-pill.pending {
    color: #92400e;
    background: #fffbeb;
    border: 1px solid #fde68a;
}

.status-pill.error {
    color: #991b1b;
    background: #fef2f2;
    border: 1px solid #fecaca;
}

.empty-state {
    margin: 0 20px 20px;
    padding: 14px;
    border: 1px solid #eef0f3;
    border-radius: 8px;
    background: #fffef8;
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

.log-list {
    display: grid;
    gap: 8px;
    padding: 16px 20px 20px;
}

.log-row {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    gap: 10px;
    padding: 9px 10px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f8fafc;
}

.log-row span {
    color: #64748b;
    font-size: 0.73rem;
    font-weight: 850;
}

.log-row p {
    margin: 0;
    color: #334155;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
}

.log-row.success {
    border-color: #bbf7d0;
    background: #f0fdf4;
}

.log-row.error {
    border-color: #fecaca;
    background: #fef2f2;
}

.log-row.warning {
    border-color: #fde68a;
    background: #fffbeb;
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

    .page-search-shell {
        width: calc(100vw - 22px);
    }

    .settings-grid,
    .account-panel,
    .progress-box {
        grid-template-columns: 1fr;
    }

    .notice-banner,
    .sub-actions,
    .action-row,
    .results-toolbar,
    .sort-controls,
    .export-actions {
        align-items: stretch;
        flex-direction: column;
    }

    .sub-actions button,
    .action-row button,
    .export-actions button {
        width: 100%;
    }

    .progress-metrics {
        justify-content: flex-start;
    }

    .results-summary {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .summary-tile:nth-child(2n) {
        border-right: 0;
    }

    .sort-field,
    .sort-direction-btn,
    .results-search {
        width: 100%;
    }

    .pages-table {
        margin: 0 12px 16px;
    }

    .pages-table table {
        min-width: 1380px;
    }
}
</style>
