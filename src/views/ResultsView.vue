<template>
    <router-link to="/home">
        <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#fff"
            style="position: absolute; left:50px; top:50px" class="back-icon">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div class="container mx-auto p-6">
        <h1 class="text-2xl font-bold mb-4 text-center">Scraping Results</h1>

        <h2 class="mb-5 font-bold text-gray-700">
            Time executed :
            <span class="text-green-700">{{ time }}</span>
        </h2>

        <h3 class="mb-5 font-bold text-gray-700">
            Total results :
            <span class="text-green-700">{{ filteredResults.length }}</span>
        </h3>

        <div class="mb-6 flex flex-wrap items-center gap-4">
            <input v-model.trim="resultSearch" type="search" placeholder="Search location or result"
                class="w-80 border px-3 py-2 rounded shadow focus:outline-none focus:ring-2 focus:ring-blue-400" />

            <label class="font-semibold text-gray-700">Filter:</label>
            <select v-model="selectedFilter" class="border px-3 py-2 rounded shadow">
                <option value="">All</option>
                <option v-if="emailsIsDone" value="emailsOnly">Emails Only</option>
                <option value="noWebsites">No Website</option>
                <option value="haveWebsites">Website</option>
                <option value="rating">Rating (High to Low)</option>
                <option value="unique">Remove Duplicates</option>
            </select>
        </div>

        <div v-if="loading" class="fixed inset-0 z-50 bg-white bg-opacity-70 flex flex-col items-center justify-center">
            <div class="loader mb-4"></div>
            <p class="text-lg font-bold text-gray-700">
                Scraping in progress... Estimated time: {{ formattedTime }}
            </p>
        </div>

        <div v-if="filteredResults.length" class="mb-4 flex flex-row gap-3 justify-items-end items-end">
            <button @click="exportToExcel" class="px-4 py-2 bg-green-500 text-white rounded shadow">
                Save as Excel
            </button>
            <button @click="exportToJson" class="px-4 py-2 bg-blue-500 text-white rounded shadow">
                Save as JSON
            </button>
            <button v-if="!emailsIsDone" @click="scrapeEmails"
                class="px-4 py-2 bg-purple-600 text-white rounded shadow">
                Scrape Emails and Socials
            </button>
        </div>

        <div v-if="filteredResults.length" class="relative p-2">
            <div class="min-w-max">
                <table class="table-auto border-collapse">
                    <thead class="bg-gray-100 text-gray-700 sticky top-0 z-40">
                        <tr>
                            <th class="w-20 px-4 py-2 border text-sm font-semibold sticky left-0 bg-gray-100 z-50 shadow-md">
                                #
                            </th>
                            <th v-for="key in headers" :key="key"
                                class="px-4 py-2 border whitespace-nowrap text-sm font-semibold">
                                {{ key }}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(row, idx) in paginatedResults" :key="row._dedupeKey || idx" class="hover:bg-gray-50">
                            <td class="w-20 px-4 py-2 border text-gray-600 sticky left-0 bg-white z-30 shadow-md">
                                {{ (currentPage - 1) * itemsPerPage + idx + 1 }}
                            </td>
                            <td v-for="key in headers" :key="key" class="px-4 py-2 border align-top break-words max-w-[300px]">
                                <a v-if="isUrl(row[key])" :href="row[key]" target="_blank" class="text-blue-500 underline">
                                    {{ key === "Main Image" ? "View Image" : "View Link" }}
                                </a>
                                <span v-else>{{ row[key] }}</span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div v-if="filteredResults.length > itemsPerPage" class="flex justify-center items-center gap-2 mt-4">
            <button @click="goToPage(currentPage - 1)" :disabled="currentPage === 1"
                class="px-3 py-1 border rounded disabled:opacity-50">
                Prev
            </button>
            <span class="px-2">
                Page {{ currentPage }} of {{ totalPages }}
            </span>
            <button @click="goToPage(currentPage + 1)" :disabled="currentPage === totalPages"
                class="px-3 py-1 border rounded disabled:opacity-50">
                Next
            </button>
        </div>

        <p v-else-if="!filteredResults.length" class="text-gray-500">
            No results found.
        </p>
    </div>
</template>

<script setup>
import { ref, onMounted, computed, watch } from "vue";
import * as XLSX from "xlsx";
import {
    buildHeaders,
    exportRows,
    hasEmail,
    isUrl,
    numericRating,
    prepareLocationRows,
} from "../utils/locationResults.js";

const loading = ref(false);
const estimatedTime = ref(0);
const flatResults = ref([]);
const headers = ref([]);
const time = ref("");
const currentPage = ref(1);
const itemsPerPage = 20;
const selectedFilter = ref("");
const resultSearch = ref("");
const emailsIsDone = ref(false);

function setLocationResults(raw) {
    const safeRaw = JSON.parse(JSON.stringify(Array.isArray(raw) ? raw : []));
    const prepared = prepareLocationRows(safeRaw);

    flatResults.value = prepared.uniqueRows;
    headers.value = buildHeaders(flatResults.value);
    currentPage.value = 1;
}

onMounted(() => {
    time.value = history.state?.time || "";
    emailsIsDone.value = history.state?.results?.emailDone || false;
    setLocationResults(history.state?.results?.allData || []);
});

const filteredResults = computed(() => {
    let data = [...flatResults.value];

    switch (selectedFilter.value) {
        case "emailsOnly":
            data = data.filter(hasEmail);
            break;
        case "noWebsites":
            data = data.filter((r) => !String(r["Website"] || "").trim());
            break;
        case "haveWebsites":
            data = data.filter((r) => String(r["Website"] || "").trim());
            break;
        case "rating":
            data = data
                .filter((r) => numericRating(r) > 0)
                .sort((a, b) => numericRating(b) - numericRating(a));
            break;
        case "unique":
            data = uniqueRows(data);
            break;
    }

    const query = resultSearch.value.toLowerCase();
    if (query) data = data.filter((row) => rowMatchesSearch(row, query));

    return data;
});

watch([selectedFilter, resultSearch], () => {
    currentPage.value = 1;
});

const totalPages = computed(() => Math.ceil(filteredResults.value.length / itemsPerPage));

const paginatedResults = computed(() => {
    const start = (currentPage.value - 1) * itemsPerPage;
    return filteredResults.value.slice(start, start + itemsPerPage);
});

function goToPage(page) {
    if (page >= 1 && page <= totalPages.value) currentPage.value = page;
}

function uniqueRows(rows) {
    const seen = new Set();
    return rows.filter((row) => {
        const key = row._dedupeKey || row["Map Url"] || JSON.stringify(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function rowMatchesSearch(row, query) {
    return Object.entries(row)
        .filter(([key]) => !key.startsWith("_"))
        .flatMap(([, value]) => Array.isArray(value) ? value : [value])
        .join(" ")
        .toLowerCase()
        .includes(query);
}

function exportToJson() {
    const dataStr = JSON.stringify(exportRows(filteredResults.value, headers.value), null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "results.json";
    link.click();
    URL.revokeObjectURL(url);
}

function exportToExcel() {
    const worksheet = XLSX.utils.json_to_sheet(exportRows(filteredResults.value, headers.value));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Results");
    XLSX.writeFile(workbook, "results.xlsx");
}

const formattedTime = computed(() => {
    const seconds = estimatedTime.value;
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins < 60) return `${mins}m ${secs}s`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hours}h ${remMins}m ${secs}s`;
});

async function scrapeEmails() {
    loading.value = true;
    estimatedTime.value = filteredResults.value.length;

    try {
        const safeRows = JSON.parse(JSON.stringify(exportRows(filteredResults.value, headers.value)));
        const newResults = await window.electronAPI.scrapeWebsites(safeRows);
        if (newResults?.[0]?.trialLimit) {
            loading.value = false;
            estimatedTime.value = 0;
            return;
        }
        setLocationResults(newResults);
        emailsIsDone.value = true;
    } catch (err) {
        console.error("Scraping failed:", err);
        alert("Scraping failed. Check console.");
    }

    loading.value = false;
    estimatedTime.value = 0;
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

tr,
td {
    background: linear-gradient(135deg, #e6f3ff 0%, #f8fff8 100%);
}

.modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
}

.modal-box {
    background: white;
    padding: 20px;
    width: 90%;
    max-width: 450px;
    border-radius: 10px;
}

.modal-input {
    width: 100%;
    padding: 8px;
    border: 1px solid #ccc;
    border-radius: 6px;
    margin-bottom: 10px;
}

.modal-textarea {
    width: 100%;
    padding: 8px;
    border: 1px solid #ccc;
    border-radius: 6px;
    height: 80px;
    margin-bottom: 10px;
}

.submit-btn {
    background: #4a0fcf;
    color: white;
    padding: 10px 20px;
    border-radius: 8px;
}

.cancel-btn {
    background: #aaa;
    color: white;
    padding: 10px 20px;
    border-radius: 8px;
    margin-left: 10px;
}
</style>
