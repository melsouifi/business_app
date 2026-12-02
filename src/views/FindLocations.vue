<template>
    <router-link to="/home">
        <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#fff"
            style="position: absolute; left: 50px; top: 50px" class="back-icon">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div class="container mx-auto flex flex-col justify-center items-center gap-3 relative">
        <!-- Form -->
        <form @submit.prevent="handleSubmit">
            <!-- Search input -->
            <div class="mb-5">
                <input v-model="search" type="text" id="search" placeholder="Search" @change="syncLocationIntoSearch"
                    class="w-96 border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400 mb-2" />
            </div>

            <div class="flex flex-col items-center">
                <!-- Language checkbox -->
                <div class="flex items-center gap-4 flex-row mb-5 w-full">
                    <input v-model="lang_eng" type="checkbox" id="lang-eng" />
                    <label for="lang-eng" class="text-gray-700">
                        English
                        <span class="text-xs text-gray-400">(Default is your local)</span>
                    </label>
                </div>

                <!-- Display window checkbox -->
                <div class="flex items-center gap-4 flex-row mb-5 w-full">
                    <input v-model="displayWindow" type="checkbox" id="scraping-window-check" />
                    <label for="scraping-window-check" class="text-gray-700">
                        Display scraping window
                    </label>
                    <!-- Display window checkbox -->
                </div>
                <div class="flex items-center gap-4 flex-row mb-5 w-full">
                    <input v-model="scrapeEmails" type="checkbox" id="scrape-emails-check" />
                    <label for="scrape-emails-check" class="text-gray-700">
                        Scrape with emails and socials
                    </label>
                </div>

                <!-- Search by country -->
                <div class="flex flex-row items-center gap-4 mb-5 w-96">
                    <input v-model="searchByCountry" type="checkbox" id="search-by-country-checkbox" />
                    <select v-model="selectedCountry" id="country-select"
                        class="border border-gray-300 rounded-md px-2 py-1 disabled:opacity-50"
                        :disabled="!searchByCountry">
                        <option disabled value="">-- Select Country --</option>
                        <option v-for="country in countries" :key="country.id" :value="country">
                            {{ country.countryName }}
                        </option>
                    </select>
                </div>

                <!-- Multi select for states -->
                <div v-if="selectedCountry" class="relative flex flex-col w-96 max-w-md">
                    <!-- Dropdown Button -->
                    <div id="dropdown-btn"
                        class="w-full bg-white border border-gray-300 rounded-md px-3 py-2 flex justify-between items-center cursor-pointer"
                        @click="toggleDropdown">
                        <span>{{
                            selectedStates.length
                                ? selectedStates.length + " selected"
                                : "Select States"
                        }}</span>
                        <svg xmlns="http://www.w3.org/2000/svg"
                            class="h-5 w-5 text-gray-600 transition-transform inline"
                            :class="{ 'rotate-180': dropdownOpen }" viewBox="0 0 20 20" fill="currentColor">
                            <path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 
                111.414 1.414l-4 4a1 1 0 
                01-1.414 0l-4-4a1 1 0 
                010-1.414z" clip-rule="evenodd" />
                        </svg>
                    </div>

                    <!-- Dropdown -->
                    <div v-show="dropdownOpen"
                        class="states-dropdown absolute w-full bg-white border border-gray-300 rounded-md mt-2 shadow-xl z-50">
                        <!-- Select All -->
                        <div class="flex items-center gap-2 px-3 py-2 border-b bg-gray-50 sticky top-0 z-10">
                            <input type="checkbox" id="select-all-states" v-model="selectAllStates"
                                @change="toggleAllStates" />
                            <label for="select-all-states" class="font-medium text-gray-700">Select All States</label>
                        </div>

                        <!-- States list -->
                        <ul class="max-h-52 overflow-y-auto p-2 space-y-1">
                            <li v-for="state in availableStates" :key="state.iso2"
                                class="flex items-center gap-2 hover:bg-gray-100 rounded px-2 py-1">
                                <input type="checkbox" :value="state" v-model="selectedStates" class="w-4 h-4" />
                                <label>{{ state.stateName }}</label>
                            </li>
                        </ul>
                    </div>

                    <!-- States Action -->
                    <div class="flex items-center justify-between mt-3">
                        <i id="states-submit_btn"
                            class="fa-solid fa-magnifying-glass-location cursor-pointer text-blue-500 text-lg hover:text-blue-700"
                            @click="submitStates"></i>
                        <span v-if="selectedStates.length" class="text-sm text-gray-500">
                            {{ selectedStates.length }} selected
                        </span>
                    </div>
                </div>

                <!-- City Section -->
                <div v-if="allAvailableCities.length" class="mt-4 w-full border p-3 rounded-md bg-gray-50">
                    <!-- Search City -->
                    <input v-model="citySearch" type="text" placeholder="Search city..."
                        class="w-full border border-gray-300 rounded-md px-2 py-1 mb-3 focus:ring-2 focus:ring-blue-400" />

                    <!-- Select All Cities -->
                    <div class="flex flex-row mb-4">
                        <input type="checkbox" v-model="selectAllCities" @change="toggleAllCities"
                            class="w-4 h-4 mr-2 ml-0" />
                        <label class="font-medium">Select All Cities</label>
                    </div>

                    <!-- Filtered Cities -->
                    <div class="flex flex-row gap-4 h-40 w-96 flex-wrap max-h-40 overflow-y-auto">
                        <div v-for="cityName in filteredCities" :key="cityName" class="flex items-center">
                            <input type="checkbox" :value="cityName" v-model="selectedCities" class="w-4 h-4 mr-2" />
                            <label>{{ cityName }}</label>
                        </div>
                    </div>
                </div>

                <!-- Start button -->
                <div class="mt-3">
                    <button type="submit" id="submit-btn"
                        class="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                        :disabled="loading || !searchTermForSubmit">
                        {{ loading ? "Running..." : "Start" }}
                    </button>
                </div>
            </div>
        </form>

        <!-- Image -->
        <div class="mt-16 flex justify-center">
            <img class="w-[50%]" src="../assets/images/map.ico" alt="map" />
        </div>

        <!-- Overlay -->
        <div v-if="loading" class="overlay">
            <div class="overlay-content animate-fade">
                <div class="spinner mb-3"></div>
                <p class="text-lg font-semibold text-gray-800 mt-3">
                    Estimated Time: {{ expectedTime }}
                </p>
                <p class="text-sm text-gray-700 mt-2">{{ progress }}</p>

                <p class="text-md font-medium text-gray-800 mt-3">
                    ⏰ Elapsed Time: {{ elapsedTimeFormatted }}
                </p>

                <div class="flex justify-center items-center flex-col">
                    <button v-if="partialResultsLength > 0" @click="viewCurrentData"
                        class="bg-green-600 hover:bg-green-700 text-white px-4 py-1 rounded mt-3">
                        Current Data
                    </button>

                    <button v-if="isScraping" @click="stopScraping"
                        class="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded mt-3">
                        Stop Scraping
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { countries } from "../data/countries.js";
import { useRouter } from "vue-router";
import { canUseFeature, getTrialContext, showLimitReached } from "../services/trialUsageService";

// 🔥 Import Firestore + Auth
import {
    db,
    auth,
    doc,
    setDoc,
    collection,
    serverTimestamp,
} from "../firebase.js";

const router = useRouter();
const search = ref("");
const displayWindow = ref(false);
const scrapeEmails = ref(false)
const searchByCountry = ref(false);
const lang_eng = ref(false);
const selectedCountry = ref("");
const selectedStates = ref([]);
const dropdownOpen = ref(false);
const selectedCities = ref([]);
const selectAllCities = ref(false);
const selectAllStates = ref(false);
const citySearch = ref("");
const locationAddedToSearch = ref("");
const loading = ref(false);
const expectedTime = ref("");
const progress = ref("Scraping Progress:0");
const isScraping = ref(false);
const partialResultsLength = ref(0);
const elapsedSeconds = ref(0);
let timerInterval = null;
let etaState = null;
let latestProgressData = null;

const SEARCH_UNIT_WEIGHT = 1;
const LIST_UNIT_WEIGHT = 3;
const DETAIL_UNIT_WEIGHT = 0.25;
const EMAIL_DETAIL_UNIT_WEIGHT = 0.65;
const MIN_LIVE_ETA_UNITS = 3;
const MIN_LIVE_ETA_SECONDS = 20;
const BASE_SECONDS_PER_TARGET_BATCH = 90;
const ETA_BUFFER_MULTIPLIER = 1.35;

const elapsedTimeFormatted = computed(() => {
    const hrs = String(Math.floor(elapsedSeconds.value / 3600)).padStart(2, "0");
    const mins = String(Math.floor((elapsedSeconds.value % 3600) / 60)).padStart(2, "0");
    const secs = String(elapsedSeconds.value % 60).padStart(2, "0");
    return `${hrs}:${mins}:${secs}`;
});

const toggleDropdown = () => (dropdownOpen.value = !dropdownOpen.value);
const availableStates = computed(() =>
    selectedCountry.value ? selectedCountry.value.states : []
);

const allAvailableCities = computed(() =>
    selectedStates.value.length ? selectedStates.value.flatMap((st) => st.cities) : []
);

const filteredCities = computed(() => {
    if (!citySearch.value.trim()) return allAvailableCities.value;
    return allAvailableCities.value.filter((city) =>
        city.toLowerCase().includes(citySearch.value.toLowerCase())
    );
});

const selectedLocationForSearch = computed(() => {
    const countryName = selectedCountry.value?.countryName || "";
    if (!searchByCountry.value || !countryName) return "";

    if (selectedCities.value.length === 1) {
        const cityName = selectedCities.value[0];
        const stateName = selectedStates.value.find((state) =>
            Array.isArray(state.cities) && state.cities.includes(cityName)
        )?.stateName || "";
        return formatLocationText(cityName, stateName, countryName);
    }

    if (selectedStates.value.length === 1) {
        return formatLocationText("", selectedStates.value[0].stateName, countryName);
    }

    return countryName;
});

const searchTermForSubmit = computed(() => stripLocationFromSearch(search.value));

const toggleAllStates = () => {
    if (selectAllStates.value) {
        selectedStates.value = [...availableStates.value];
    } else {
        selectedStates.value = [];
    }
};

const toggleAllCities = () => {
    if (selectAllCities.value) {
        selectedCities.value = [...allAvailableCities.value];
    } else {
        selectedCities.value = [];
    }
};

function formatLocationText(cityName = "", stateName = "", countryName = "") {
    const seen = new Set();
    return [cityName, stateName, countryName]
        .map((value) => String(value || "").trim().replace(/\s+/g, " "))
        .filter((value) => {
            if (!value) return false;
            const key = value.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .join(", ");
}

function stripLocationFromSearch(value, location = locationAddedToSearch.value) {
    const current = String(value || "").trim();
    const suffix = ` in ${location}`;
    if (!location || !current.toLowerCase().endsWith(suffix.toLowerCase())) {
        return current;
    }
    return current.slice(0, -suffix.length).trim();
}

function syncLocationIntoSearch() {
    const location = selectedLocationForSearch.value;
    const baseSearch = stripLocationFromSearch(search.value);

    locationAddedToSearch.value = location;
    if (!baseSearch) return;
    search.value = location ? `${baseSearch} in ${location}` : baseSearch;
}

const submitStates = () => {
    selectedCities.value = [];
    selectAllCities.value = false;
};

let startTimestamp = 0;

function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    startTimestamp = performance.now();
    elapsedSeconds.value = 0;

    timerInterval = setInterval(() => {
        const now = performance.now();
        elapsedSeconds.value = Math.floor((now - startTimestamp) / 1000);
    }, 1000);
}

function stopTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
}

function stopScraping() {
    window.electronAPI.stopScraping();
    isScraping.value = false;
    progress.value = "Stopping scraper...";
    expectedTime.value = "Stopping...";
}

function viewCurrentData() {

    window.electronAPI.requestPartialResult();
}

watch(searchByCountry, (val) => {
    if (!val) {
        selectedCountry.value = "";
        selectedStates.value = [];
        selectedCities.value = [];
        selectAllCities.value = false;
        dropdownOpen.value = false;
    }
});

onMounted(() => {
    document.addEventListener("click", handleClickOutside);
    if (window.electronAPI?.onScrapingProgress) {
        window.electronAPI.onScrapingProgress((progressData) => {
            latestProgressData = progressData || {};
            progress.value = formatScrapingProgress(progressData);
            updateExpectedTimeFromProgress(progressData);
            if (typeof progressData.dataCollected === "number") {
                partialResultsLength.value = progressData.dataCollected;
            }
        });
    }
});

watch(selectedCountry, () => {
    selectedStates.value = [];
    selectedCities.value = [];
    selectAllCities.value = false;
    selectAllStates.value = false;
    dropdownOpen.value = false;
    citySearch.value = "";
});

watch(selectedLocationForSearch, () => {
    syncLocationIntoSearch();
});

onBeforeUnmount(() => {
    document.removeEventListener("click", handleClickOutside);
    stopTimer();
});

const handleClickOutside = (event) => {
    const dropdownBtn = document.getElementById("dropdown-btn");
    const dropdownMenu = document.querySelector(".states-dropdown");
    if (
        dropdownOpen.value &&
        !dropdownBtn.contains(event.target) &&
        (!dropdownMenu || !dropdownMenu.contains(event.target))
    ) {
        dropdownOpen.value = false;
    }
};

const formatSecondsAsDuration = (totalSeconds) => {
    const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
    if (seconds < 60) return "less than 1 min";

    const minutes = Math.max(1, Math.ceil(seconds / 60));
    if (minutes < 60) return `${minutes} min`;

    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    return mins ? `${hours} hr ${mins} min` : `${hours} hr`;
};

function getSelectedTargetCount() {
    if (!selectedCountry.value) return 1;
    if (!selectedStates.value.length) return 1;

    return Math.max(
        1,
        selectedStates.value.reduce((total, state) => {
            const stateCities = Array.isArray(state.cities) ? state.cities : [];
            const selectedInState = selectedCities.value.filter((city) => stateCities.includes(city));
            return total + (selectedInState.length || 1);
        }, 0)
    );
}

function getInitialEstimateSeconds() {
    const targetCount = getSelectedTargetCount();
    const workerCount = displayWindow.value ? 1 : 2;
    const targetBatches = Math.ceil(targetCount / workerCount);
    const emailMultiplier = scrapeEmails.value ? 1.35 : 1;

    return Math.max(
        120,
        Math.round(targetBatches * BASE_SECONDS_PER_TARGET_BATCH * emailMultiplier * ETA_BUFFER_MULTIPLIER)
    );
}

function resetExpectedTime() {
    const initialEstimateSeconds = getInitialEstimateSeconds();
    etaState = {
        startedAt: performance.now(),
        initialEstimateSeconds,
        smoothedTotalSeconds: null,
        lastTotalUnits: 0,
    };
    latestProgressData = null;
    expectedTime.value = `About ${formatSecondsAsDuration(initialEstimateSeconds)}`;
}

function positiveNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
}

function updateExpectedTimeFromProgress(progressData = latestProgressData) {
    if (!etaState) return;

    const elapsedSecondsSinceStart = Math.max(1, (performance.now() - etaState.startedAt) / 1000);
    const searchesTotal = positiveNumber(progressData?.searchesTotal);
    const searchesDone = Math.min(positiveNumber(progressData?.searchesDone), searchesTotal || Infinity);
    const listsTotal = positiveNumber(progressData?.listsTotal);
    const listsDone = Math.min(positiveNumber(progressData?.listsDone), listsTotal || Infinity);
    const detailsTotal = positiveNumber(progressData?.detailsTotal);
    const detailsDone = Math.min(positiveNumber(progressData?.detailsDone), detailsTotal || Infinity);
    const detailWeight = scrapeEmails.value ? EMAIL_DETAIL_UNIT_WEIGHT : DETAIL_UNIT_WEIGHT;

    let projectedDetailsTotal = detailsTotal;
    const hasEnoughListSamples = listsDone >= 3 || listsDone >= Math.ceil(listsTotal * 0.1);
    if (detailsTotal > 0 && hasEnoughListSamples && listsTotal > listsDone) {
        projectedDetailsTotal = Math.max(detailsTotal, Math.ceil((detailsTotal / listsDone) * listsTotal));
    }

    const totalUnits =
        Math.max(searchesTotal, searchesDone) * SEARCH_UNIT_WEIGHT +
        Math.max(listsTotal, listsDone) * LIST_UNIT_WEIGHT +
        Math.max(projectedDetailsTotal, detailsDone) * detailWeight;

    const completedUnits = Math.min(
        totalUnits,
        searchesDone * SEARCH_UNIT_WEIGHT +
            listsDone * LIST_UNIT_WEIGHT +
            detailsDone * detailWeight
    );

    if (
        totalUnits <= 0 ||
        completedUnits < MIN_LIVE_ETA_UNITS ||
        elapsedSecondsSinceStart < MIN_LIVE_ETA_SECONDS
    ) {
        expectedTime.value = `About ${formatSecondsAsDuration(etaState.initialEstimateSeconds)}`;
        return;
    }

    const totalSecondsByRate = (elapsedSecondsSinceStart / completedUnits) * totalUnits * ETA_BUFFER_MULTIPLIER;
    if (!Number.isFinite(totalSecondsByRate) || totalSecondsByRate <= elapsedSecondsSinceStart) {
        expectedTime.value = "Finishing...";
        return;
    }

    const totalGrew = etaState.lastTotalUnits && totalUnits > etaState.lastTotalUnits * 1.35;
    if (!etaState.smoothedTotalSeconds || totalGrew) {
        etaState.smoothedTotalSeconds = totalSecondsByRate;
    } else {
        etaState.smoothedTotalSeconds = etaState.smoothedTotalSeconds * 0.7 + totalSecondsByRate * 0.3;
    }
    etaState.lastTotalUnits = totalUnits;

    const remainingSeconds = Math.max(0, etaState.smoothedTotalSeconds - elapsedSecondsSinceStart);
    expectedTime.value =
        remainingSeconds < 45 ? "Finishing..." : `${formatSecondsAsDuration(remainingSeconds)} remaining`;
}

// ✅ Helper: Save payload to localStorage
function saveSearchHistory(payload) {
    const history = JSON.parse(localStorage.getItem("searchHistory") || "[]");
    const entry = {
        payload,
        timestamp: new Date().toISOString(),
    };
    history.push(entry);
    localStorage.setItem("searchHistory", JSON.stringify(history));
}

// ✅ Helper: Save to Firestore
async function saveScrapingSessionToFirestore(payload) {
    const user = auth.currentUser;
    if (!user) return;

    const sessionRef = doc(collection(db, "scraping_sessions")); // auto ID

    await setDoc(sessionRef, {
        userEmail: user.email,
        payload,
        timestamp: serverTimestamp(),
        status: "running",
    });
}

// ✅ Main submit handler
const handleSubmit = async () => {
    syncLocationIntoSearch();
    const searchTerm = searchTermForSubmit.value;
    if (!searchTerm) return;
    if (loading.value || isScraping.value) return;

    const mapsAllowance = await canUseFeature("googleMapsLeads");
    if (!mapsAllowance.ok) {
        await showLimitReached("googleMapsLeads");
        return;
    }

    loading.value = true;
    isScraping.value = true;
    progress.value = "Starting scraper...";
    startTimer();
    resetExpectedTime();

    const payload = {
        search: searchTerm,
        displayWindow: displayWindow.value,
        lang_eng: lang_eng.value,
        country: {},
        scrapeEmails: scrapeEmails.value,
        trialContext: await getTrialContext()
    };

    if (selectedCountry.value) {
        const countryName = selectedCountry.value.countryName;
        payload.country[countryName] = {};
        selectedStates.value.forEach((state) => {
            let citiesInState = [];
            if (selectedCities.value.length) {
                citiesInState = selectedCities.value.filter((c) =>
                    state.cities.includes(c)
                );
            }
            payload.country[countryName][state.stateName] = citiesInState;
        });
    }

    // ✅ Save payload & timestamp locally
    saveSearchHistory(payload);

    // ✅ Save session in Firestore
    await saveScrapingSessionToFirestore(payload);

    // ✅ Start scraping
    window.electronAPI.startScraping(payload);

    window.electronAPI.onScrapingResult((res) => {
        loading.value = false;
        isScraping.value = false;
        stopTimer();
        etaState = null;
        if (res.success || res.partialResults) {
            router.push({ name: "Results", state: { results: res.results, time: res.time } });
        } else if (res.error) {
            progress.value = res.error;
        }
    });
};

function formatScrapingProgress(progressData = {}) {
    const phase = progressData.phase || progressData.message || "Scraping";
    const parts = [];

    if (progressData.searchesTotal) {
        parts.push(`Search pages ${progressData.searchesDone || 0}/${progressData.searchesTotal}`);
    }
    if (progressData.listsTotal) {
        parts.push(`Lists ${progressData.listsDone || 0}/${progressData.listsTotal}`);
    }
    if (progressData.detailsTotal) {
        parts.push(`Details ${progressData.detailsDone || 0}/${progressData.detailsTotal}`);
    }
    parts.push(`Results ${progressData.dataCollected || 0}`);

    return `${phase}: ${parts.join(" | ")}`;
}
</script>


<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #ff2121;
}

.back-icon:hover {
    cursor: pointer;
    background-color: #ff0000;
}

.states-dropdown {
    max-height: 280px;
    overflow-y: auto;
}

.overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
}

.overlay-content {
    background: #fff;
    padding: 2rem 3rem;
    border-radius: 16px;
    text-align: center;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
}

.spinner {
    border: 4px solid #e0e0e0;
    border-top: 4px solid #3b82f6;
    border-radius: 50%;
    width: 40px;
    height: 40px;
    animation: spin 1s linear infinite;
    margin: 0 auto;
}

@keyframes spin {
    0% {
        transform: rotate(0deg);
    }

    100% {
        transform: rotate(360deg);
    }
}

.animate-fade {
    animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: scale(0.95);
    }

    to {
        opacity: 1;
        transform: scale(1);
    }
}
</style>
