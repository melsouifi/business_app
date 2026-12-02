<template>
    <router-link to="/home" class="back-link" aria-label="Back to home">
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15.5 19 8.5 12l7-7" />
        </svg>
    </router-link>

    <main class="marketplace-shell">
        <header class="page-header">
            <span class="facebook-mark" aria-hidden="true">f</span>
            <h1>Facebook Marketplace</h1>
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
                <label class="field-label" for="marketplace-query">Keyword</label>
                <input id="marketplace-query" v-model.trim="query" class="text-input" type="text" autocomplete="off" :disabled="searching" />

                <div class="settings-grid">
                    <label>
                        <span>Location</span>
                        <input v-model.trim="location" class="text-input" type="text" autocomplete="off" placeholder="cairo or Marketplace URL" :disabled="searching" />
                    </label>
                    <label>
                        <span>Min price</span>
                        <input v-model.number="minPrice" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                    </label>
                    <label>
                        <span>Max price</span>
                        <input v-model.number="maxPrice" class="text-input" type="number" min="0" step="1" :disabled="searching" />
                    </label>
                    <label>
                        <span>Max listings</span>
                        <input v-model.number="maxListings" class="text-input" type="number" min="1" max="1000" :disabled="searching" />
                    </label>
                    <label>
                        <span>Max scrolls</span>
                        <input v-model.number="maxScrolls" class="text-input" type="number" min="1" max="1000" :disabled="searching" />
                    </label>
                </div>

                <div class="action-row">
                    <button type="button" class="primary-btn" :disabled="!canSearch" @click="startSearch">
                        Start Scrape
                    </button>
                    <button v-if="searching" type="button" class="danger-soft-btn" @click="stopSearch">
                        Stop
                    </button>
                    <button type="button" class="ghost-btn" :disabled="searching || !listings.length" @click="clearResults">
                        Clear
                    </button>
                </div>

                <div v-if="searching || progress.status" class="progress-box" :class="{ active: searching }">
                    <span v-if="searching" class="spinner"></span>
                    <div>
                        <strong>{{ progressTitle }}</strong>
                        <p v-if="progress.currentListing">{{ shortUrl(progress.currentListing) }}</p>
                    </div>
                    <div class="progress-metrics">
                        <span>URLs: {{ progress.candidates || listingUrls.length || 0 }}</span>
                        <span>Scroll: {{ progress.scrolls || 0 }}/{{ progress.maxScrolls || maxScrolls }}</span>
                        <span>Saved: {{ listings.length }}</span>
                        <span>Errors: {{ progress.errors || 0 }}</span>
                    </div>
                </div>
            </div>
        </section>

        <section class="panel results-panel">
            <div class="panel-heading">
                <span class="step-number">3</span>
                <h2>Results</h2>
                <span class="count-chip">{{ filteredListings.length }} / {{ dedupedListings.length }} rows</span>
            </div>

            <div v-if="dedupedListings.length" class="results-summary">
                <div class="summary-tile">
                    <span>Visible</span>
                    <strong>{{ filteredListings.length }}</strong>
                </div>
                <div class="summary-tile">
                    <span>With price</span>
                    <strong>{{ pricedCount }}</strong>
                </div>
                <div class="summary-tile">
                    <span>Top price</span>
                    <strong>{{ topPriceLabel }}</strong>
                </div>
                <div class="summary-tile">
                    <span>With images</span>
                    <strong>{{ imageReadyCount }}</strong>
                </div>
            </div>

            <div class="results-toolbar">
                <input v-model.trim="tableFilter" class="text-input results-search" type="search" placeholder="Filter listings" />
                <div class="sort-controls">
                    <label class="sort-field">
                        <span>Sort</span>
                        <select v-model="sortKey" class="text-input compact-select">
                            <option value="saved">Saved order</option>
                            <option value="price">Price</option>
                            <option value="title">Title</option>
                            <option value="location">Location</option>
                            <option value="seller">Seller</option>
                        </select>
                    </label>
                    <button type="button" class="ghost-btn sort-direction-btn" :disabled="sortKey === 'saved'" @click="toggleSortDirection">
                        {{ sortDirectionText }}
                    </button>
                </div>
                <div class="export-actions">
                    <button type="button" class="success-btn" :disabled="!sortedListings.length || searching" @click="exportListings('csv')">CSV</button>
                    <button type="button" class="success-btn" :disabled="!sortedListings.length || searching" @click="exportListings('xlsx')">XLSX</button>
                    <button type="button" class="success-btn" :disabled="!sortedListings.length || searching" @click="exportListings('json')">JSON</button>
                </div>
            </div>

            <div v-if="pagedListings.length" class="listings-table">
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('title')">
                                    Listing <span>{{ sortIndicator("title") }}</span>
                                </button>
                            </th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('price')">
                                    Price <span>{{ sortIndicator("price") }}</span>
                                </button>
                            </th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('location')">
                                    Location <span>{{ sortIndicator("location") }}</span>
                                </button>
                            </th>
                            <th>
                                <button type="button" class="sort-header" @click="setSort('seller')">
                                    Seller <span>{{ sortIndicator("seller") }}</span>
                                </button>
                            </th>
                            <th>Condition</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(listing, index) in pagedListings" :key="listing.id || listing.listingUrl || index">
                            <td>{{ rowNumber(index) }}</td>
                            <td>
                                <div class="listing-cell">
                                    <img
                                        v-if="listingImageUrl(listing)"
                                        class="listing-thumb"
                                        :src="listingImageUrl(listing)"
                                        alt=""
                                        loading="lazy"
                                        referrerpolicy="no-referrer"
                                        @error="markBrokenImage(listingImageUrl(listing))"
                                    />
                                    <span v-else class="listing-thumb-fallback">{{ listingInitials(listing) }}</span>
                                    <div>
                                        <strong>{{ listing.title || "Marketplace Listing" }}</strong>
                                        <button type="button" class="link-button" :disabled="!listing.listingUrl" @click="openUrl(listing.listingUrl)">
                                            {{ shortUrl(listing.listingUrl) }}
                                        </button>
                                    </div>
                                </div>
                            </td>
                            <td>
                                <span :class="['price-pill', listingPriceNumber(listing) === null ? 'missing' : 'present']">
                                    {{ listing.price || "-" }}
                                </span>
                            </td>
                            <td>{{ displayValue(listing.location) }}</td>
                            <td>
                                <button v-if="listing.sellerUrl" type="button" class="link-button" @click="openUrl(listing.sellerUrl)">
                                    {{ listing.sellerName || shortUrl(listing.sellerUrl) }}
                                </button>
                                <span v-else>{{ displayValue(listing.sellerName) }}</span>
                            </td>
                            <td>{{ displayValue(listing.condition) }}</td>
                            <td>
                                <span :class="['status-pill', detailStatusState(listing)]">{{ detailStatusLabel(listing) }}</span>
                                <small v-if="listing.detailError">{{ listing.detailError }}</small>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p v-else class="empty-state">No listings collected yet.</p>

            <div v-if="filteredListings.length > pageSize" class="table-footer">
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
const bridgeReady = computed(() => Boolean(api.facebookCheckSession && api.facebookLogin && api.facebookStartMarketplaceSearch && api.facebookExportMarketplaceListings));

const sessionStatus = ref("not_logged_in");
const sessionMessage = ref("Not logged in.");
const loginBusy = ref(false);

const query = ref("");
const location = ref("");
const minPrice = ref("");
const maxPrice = ref("");
const maxListings = ref(100);
const maxScrolls = ref(160);
const searching = ref(false);
const progress = ref({});
const listings = ref([]);
const listingUrls = ref([]);
const logs = ref([]);
const pageNotice = ref({ type: "info", message: "" });
const tableFilter = ref("");
const currentPage = ref(1);
const sortKey = ref("saved");
const sortDirection = ref("desc");
const brokenImages = ref(new Set());
const pageSize = 50;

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
const normalizedMaxListings = computed(() => clampNumber(maxListings.value, 100, 1, 1000));
const normalizedMaxScrolls = computed(() => clampNumber(maxScrolls.value, 160, 1, 1000));
const canSearch = computed(() => bridgeReady.value && isSessionReady.value && !searching.value && query.value.trim());
const progressTitle = computed(() => {
    const labels = {
        searching_marketplace: "Searching Marketplace",
        collecting_listing_urls: "Collecting listing URLs",
        collected_listing_urls: "Listing URLs collected",
        scraping_listing: "Scraping listing",
        result_saved: "Saved listing",
        done: "Done",
        error: "Error",
        stopped: "Stopped",
    };
    return labels[progress.value.status] || "Idle";
});

const dedupedListings = computed(() => dedupeListingRows(listings.value));
const filteredListings = computed(() => {
    const needle = tableFilter.value.toLowerCase();
    if (!needle) return dedupedListings.value;
    return dedupedListings.value.filter((listing) => {
        return [
            listing.title,
            listing.price,
            listing.location,
            listing.sellerName,
            listing.condition,
            listing.category,
            listing.description,
            listing.listingUrl,
        ]
            .join(" ")
            .toLowerCase()
            .includes(needle);
    });
});
const sortedListings = computed(() => sortListingRows(filteredListings.value, sortKey.value, sortDirection.value));
const totalPages = computed(() => Math.max(1, Math.ceil(sortedListings.value.length / pageSize)));
const pagedListings = computed(() => {
    const safePage = Math.min(currentPage.value, totalPages.value);
    const start = (safePage - 1) * pageSize;
    return sortedListings.value.slice(start, start + pageSize);
});
const pricedCount = computed(() => filteredListings.value.filter((listing) => listingPriceNumber(listing) !== null).length);
const imageReadyCount = computed(() => filteredListings.value.filter((listing) => listingImageUrl(listing)).length);
const topPriceLabel = computed(() => {
    const values = filteredListings.value.map(listingPriceNumber).filter((value) => value !== null);
    return values.length ? formatPrice(Math.max(...values)) : "-";
});
const sortDirectionText = computed(() => {
    if (sortKey.value === "saved") return "Saved";
    if (["title", "location", "seller"].includes(sortKey.value)) return sortDirection.value === "asc" ? "A-Z" : "Z-A";
    return sortDirection.value === "desc" ? "High first" : "Low first";
});

watch([tableFilter, sortKey, sortDirection], () => {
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

    api.onFacebookMarketplaceProgress?.((payload) => {
        progress.value = payload || {};
        if (Array.isArray(payload?.listingUrls)) listingUrls.value = payload.listingUrls;
        if (Array.isArray(payload?.listings)) listings.value = mergeListingRows(listings.value, payload.listings);
        if (payload?.latestListing) listings.value = mergeListingRows(listings.value, [payload.latestListing]);
        if (payload?.message) addLog(payload.message, payload.error ? "error" : payload.status === "done" ? "success" : "info");
        if (payload?.error) setNotice(payload.error, "error");
    });

    api.onFacebookMarketplaceResult?.((result) => {
        searching.value = false;
        const resultListings = resultListingsFrom(result);
        if (resultListings.length) listings.value = mergeListingRows(listings.value, resultListings);

        if (result?.success) {
            progress.value = { ...(result.stats || {}), status: result.stopped ? "stopped" : "done", message: result.stopped ? "Stopped" : "Done" };
            setNotice(doneMessage(result.stopped), "success");
        } else {
            const error = result?.error || "Marketplace scrape failed.";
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
    listings.value = [];
    listingUrls.value = [];
    logs.value = [];
    progress.value = {};
    clearNotice();
    searching.value = true;

    api.facebookStartMarketplaceSearch({
        query: query.value.trim(),
        location: location.value.trim(),
        minPrice: priceInputValue(minPrice.value),
        maxPrice: priceInputValue(maxPrice.value),
        maxListings: normalizedMaxListings.value,
        maxScrolls: normalizedMaxScrolls.value,
    });
}

async function stopSearch() {
    if (!api.facebookStopMarketplaceSearch) return;
    await api.facebookStopMarketplaceSearch();
    progress.value = { ...progress.value, status: "stopped", message: "Stopped" };
    addLog("Stop requested.", "warning");
}

function clearResults() {
    if (searching.value) return;
    if (listings.value.length && !confirm(`Clear ${listings.value.length} collected listings?`)) return;
    listings.value = [];
    listingUrls.value = [];
    logs.value = [];
    progress.value = {};
    tableFilter.value = "";
    currentPage.value = 1;
    setNotice("Marketplace data cleared.", "success");
}

async function exportListings(format) {
    if (!api.facebookExportMarketplaceListings || !sortedListings.value.length) return;
    try {
        const result = await api.facebookExportMarketplaceListings({
            listings: sortedListings.value.map(serializeListingRow),
            format,
        });
        if (result?.error) setNotice(result.error, "error");
        else if (result?.canceled) setNotice("Export canceled.", "info");
        else if (result?.success) setNotice(`Exported ${sortedListings.value.length} listings.`, "success");
    } catch (err) {
        setNotice(`Export failed: ${err.message}`, "error");
    }
}

function resultListingsFrom(result) {
    if (Array.isArray(result?.collectedListings)) return result.collectedListings;
    if (Array.isArray(result?.listings)) return result.listings;
    return [];
}

function doneMessage(stopped) {
    const total = dedupedListings.value.length;
    const visible = filteredListings.value.length;
    const status = stopped ? "Stopped" : "Done";
    if (visible !== total) return `${status}. Collected ${total} listings. ${visible} match filters.`;
    return `${status}. Collected ${total} listings.`;
}

function serializeListingRow(listing = {}) {
    return {
        id: String(listing.id || ""),
        title: String(listing.title || ""),
        listingUrl: String(listing.listingUrl || ""),
        listingId: String(listing.listingId || ""),
        price: String(listing.price || ""),
        priceNumber: listingPriceNumber(listing),
        currency: String(listing.currency || ""),
        location: String(listing.location || ""),
        sellerName: String(listing.sellerName || ""),
        sellerUrl: String(listing.sellerUrl || ""),
        condition: String(listing.condition || ""),
        category: String(listing.category || ""),
        availability: String(listing.availability || ""),
        description: String(listing.description || ""),
        mainImageUrl: String(listing.mainImageUrl || ""),
        imageUrls: Array.isArray(listing.imageUrls) ? listing.imageUrls : [],
        sourceSearchUrl: String(listing.sourceSearchUrl || ""),
        sourceUrl: String(listing.sourceUrl || listing.listingUrl || ""),
        searchQuery: String(listing.searchQuery || ""),
        searchLocation: String(listing.searchLocation || ""),
        detailStatus: String(listing.detailStatus || ""),
        detailError: String(listing.detailError || ""),
        scrapedAt: listing.scrapedAt || new Date().toISOString(),
    };
}

function mergeListingRows(existingRows, incomingRows) {
    return dedupeListingRows([...(existingRows || []), ...(incomingRows || [])]);
}

function dedupeListingRows(rows) {
    const output = [];
    const keyToIndex = new Map();
    for (const row of rows || []) {
        const listing = serializeListingRow(row);
        const keys = listingKeys(listing);
        if (!keys.length) continue;
        const matchIndex = keys.map((key) => keyToIndex.get(key)).find((index) => index !== undefined);
        if (matchIndex === undefined) {
            output.push(listing);
            listingKeys(listing).forEach((key) => keyToIndex.set(key, output.length - 1));
        } else {
            output[matchIndex] = mergeListing(output[matchIndex], listing);
            listingKeys(output[matchIndex]).forEach((key) => keyToIndex.set(key, matchIndex));
        }
    }
    return output;
}

function listingKeys(listing = {}) {
    const keys = [];
    if (listing.listingId) keys.push(`id:${listing.listingId}`);
    if (listing.listingUrl) keys.push(`url:${listing.listingUrl.toLowerCase().replace(/\/$/, "")}`);
    if (!keys.length && listing.title) {
        keys.push(`title:${listing.title.toLowerCase()}:${String(listing.priceNumber ?? listing.price).toLowerCase()}:${listing.location.toLowerCase()}`);
    }
    return keys;
}

function mergeListing(existing, incoming) {
    const images = uniqueList([...(existing.imageUrls || []), ...(incoming.imageUrls || [])]);
    return {
        ...existing,
        ...incoming,
        id: existing.id || incoming.id,
        title: incoming.title || existing.title,
        listingUrl: existing.listingUrl || incoming.listingUrl,
        listingId: existing.listingId || incoming.listingId,
        price: incoming.price || existing.price,
        priceNumber: incoming.priceNumber ?? existing.priceNumber,
        currency: incoming.currency || existing.currency,
        location: incoming.location || existing.location,
        sellerName: incoming.sellerName || existing.sellerName,
        sellerUrl: incoming.sellerUrl || existing.sellerUrl,
        condition: incoming.condition || existing.condition,
        category: incoming.category || existing.category,
        availability: incoming.availability || existing.availability,
        description: longerText(existing.description, incoming.description),
        mainImageUrl: incoming.mainImageUrl || existing.mainImageUrl || images[0] || "",
        imageUrls: images,
        sourceSearchUrl: incoming.sourceSearchUrl || existing.sourceSearchUrl,
        sourceUrl: incoming.sourceUrl || existing.sourceUrl,
        searchQuery: incoming.searchQuery || existing.searchQuery,
        searchLocation: incoming.searchLocation || existing.searchLocation,
        detailStatus: incoming.detailStatus || existing.detailStatus,
        detailError: incoming.detailError || existing.detailError,
        scrapedAt: incoming.scrapedAt || existing.scrapedAt,
    };
}

function sortListingRows(rows, key, direction) {
    if (key === "saved") return rows;
    const dir = direction === "asc" ? 1 : -1;
    return [...rows].sort((left, right) => {
        if (key === "price") {
            return compareNumbers(listingPriceNumber(left), listingPriceNumber(right), dir);
        }
        const leftValue = sortTextFor(left, key);
        const rightValue = sortTextFor(right, key);
        return leftValue.localeCompare(rightValue) * dir;
    });
}

function sortTextFor(listing, key) {
    if (key === "title") return String(listing.title || "").toLowerCase();
    if (key === "location") return String(listing.location || "").toLowerCase();
    if (key === "seller") return String(listing.sellerName || "").toLowerCase();
    return "";
}

function compareNumbers(left, right, dir) {
    const leftMissing = left === null;
    const rightMissing = right === null;
    if (leftMissing && rightMissing) return 0;
    if (leftMissing) return 1;
    if (rightMissing) return -1;
    return (left - right) * dir;
}

function setSort(key) {
    if (sortKey.value === key) {
        toggleSortDirection();
        return;
    }
    sortKey.value = key;
    sortDirection.value = key === "price" ? "desc" : "asc";
}

function toggleSortDirection() {
    if (sortKey.value === "saved") return;
    sortDirection.value = sortDirection.value === "asc" ? "desc" : "asc";
}

function sortIndicator(key) {
    if (sortKey.value !== key) return "";
    return sortDirection.value === "asc" ? "ASC" : "DESC";
}

function listingPriceNumber(listing = {}) {
    const number = Number(listing.priceNumber);
    if (Number.isFinite(number)) return number;
    const parsed = parsePriceNumber(listing.price);
    return parsed;
}

function parsePriceNumber(value) {
    const text = String(value || "").replace(/[^\d,.'`\s]/g, "").replace(/[\s'`]/g, "");
    if (!text || !/\d/.test(text)) return null;
    const commaIndex = text.lastIndexOf(",");
    const dotIndex = text.lastIndexOf(".");
    let normalized = text;
    if (commaIndex >= 0 && dotIndex >= 0) {
        const decimal = commaIndex > dotIndex ? "," : ".";
        const thousands = decimal === "," ? "." : ",";
        normalized = text.split(thousands).join("").replace(decimal, ".");
    } else if (commaIndex >= 0 || dotIndex >= 0) {
        const separator = commaIndex >= 0 ? "," : ".";
        const parts = text.split(separator);
        const last = parts[parts.length - 1] || "";
        normalized = parts.length === 2 && last.length <= 2 ? `${parts[0]}.${last}` : parts.join("");
    }
    const number = Number(normalized);
    return Number.isFinite(number) ? number : null;
}

function priceInputValue(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.floor(number) : "";
}

function formatPrice(value) {
    return Number(value).toLocaleString("en-US");
}

function listingImageUrl(listing = {}) {
    const urls = uniqueList([listing.mainImageUrl, ...(listing.imageUrls || [])]);
    return urls.find((url) => !brokenImages.value.has(url)) || "";
}

function markBrokenImage(url) {
    if (!url) return;
    const next = new Set(brokenImages.value);
    next.add(url);
    brokenImages.value = next;
}

function listingInitials(listing = {}) {
    const text = String(listing.title || "MP").trim();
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

function displayValue(value) {
    const text = String(value || "").trim();
    return text || "-";
}

function shortUrl(value) {
    const text = String(value || "").trim();
    if (!text) return "-";
    return text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

function detailStatusState(listing) {
    const status = String(listing.detailStatus || "").toLowerCase();
    if (status === "scraped") return "ok";
    if (status === "error") return "error";
    if (status === "unavailable") return "warn";
    return status ? "pending" : "neutral";
}

function detailStatusLabel(listing) {
    const status = String(listing.detailStatus || "").toLowerCase();
    if (status === "scraped") return "Scraped";
    if (status === "error") return "Error";
    if (status === "unavailable") return "Unavailable";
    if (status === "queued") return "Queued";
    return "Saved";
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

function longerText(left, right) {
    const a = String(left || "").trim();
    const b = String(right || "").trim();
    return b.length > a.length ? b : a;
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

.marketplace-shell {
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
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 16px;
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

.listings-table {
    max-height: 520px;
    margin: 0 20px 18px;
    overflow: auto;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #ffffff;
}

table {
    width: 100%;
    min-width: 1080px;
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
    color: #b42318;
    max-width: 220px;
    overflow-wrap: anywhere;
}

.listing-cell {
    display: grid;
    grid-template-columns: 46px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    min-width: 260px;
}

.listing-cell strong {
    display: block;
    color: #25313f;
    overflow-wrap: anywhere;
}

.listing-thumb,
.listing-thumb-fallback {
    width: 46px;
    height: 46px;
    border-radius: 8px;
    flex: 0 0 46px;
}

.listing-thumb {
    object-fit: cover;
}

.listing-thumb-fallback {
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

.price-pill,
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

.price-pill.present {
    color: #1e40af;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
}

.price-pill.missing {
    color: #94a3b8;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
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

.status-pill.neutral {
    color: #64748b;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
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

    .marketplace-shell {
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

    .listings-table {
        margin: 0 12px 16px;
    }

    .listings-table table {
        min-width: 1080px;
    }
}
</style>
