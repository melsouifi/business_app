<template>
    <router-link to="/home">
        <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#fff"
            style="position: absolute; left:50px; top:50px" class="back-icon">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div class="container mx-auto p-6">
        <h1 class="text-2xl font-bold mb-4 text-center">Scraping Results</h1>
        <!--
        <h2 class="mb-5 font-bold text-gray-700">
            Time executed : <span class="text-green-700">{{ time }}</span>
        </h2>
    -->
        <h3 class="mb-5 font-bold text-gray-700">
            Total results : <span class="text-green-700">{{ filteredResults.length }}</span>
        </h3>

        <!-- Filters -->
        <div class="mb-6 flex flex-wrap items-center gap-4">
            <label class="font-semibold text-gray-700">Filter:</label>
            <select v-model="selectedFilter" class="border px-3 py-2 rounded shadow">
                <option value="">All</option>
                <option value="emailsOnly">Emails Only</option>

                <option value="noWebsites">No Website</option>
                <option value="haveWebsites">Website</option>
                <!-- <option value="rating">Rating (High → Low)</option> -->
                <!-- <option value="reviews">Reviews (High → Low)</option> -->
                <option value="unique">Remove Duplicates (Same Map URL)</option>
            </select>
        </div>

        <!-- Export buttons -->
        <div v-if="filteredResults.length" class="mb-4 flex flex-row gap-3">
            <button @click="exportToExcel" class="px-4 py-2 bg-green-500 text-white rounded shadow">
                Save as Excel
            </button>
            <button @click="exportToJson" class="px-4 py-2 bg-blue-500 text-white rounded shadow">
                Save as JSON
            </button>
        </div>

        <!-- Table -->
        <div v-if="filteredResults.length" class="relative p-2">
            <div class="min-w-max">
                <table class="table-auto border-collapse">
                    <thead class="bg-gray-100 text-gray-700 sticky top-0 z-40">
                        <tr>
                            <th
                                class="w-20 px-4 py-2 border text-sm font-semibold sticky left-0 bg-gray-100 z-50 shadow-md">
                                #
                            </th>
                            <th v-for="key in headers" :key="key"
                                class="px-4 py-2 border whitespace-nowrap text-sm font-semibold">
                                {{ key }}
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        <tr v-for="(row, idx) in paginatedResults" :key="idx" class="hover:bg-gray-50">
                            <td class="w-20 px-4 py-2 border text-gray-600 sticky left-0 bg-white z-30 shadow-md">
                                {{ (currentPage - 1) * itemsPerPage + idx + 1 }}
                            </td>

                            <!-- Data Column -->
                            <td v-for="key in headers" :key="key"
                                class="px-4 py-2 border align-top break-words max-w-[300px]">

                                <!-- Show emails as text -->
                                <span v-if="isEmailKey(key) && row[key]">
                                    {{ row[key] }}
                                </span>

                                <!-- URL LINKS -->
                                <a v-else-if="isUrl(row[key])" :href="fixUrl(row[key])" target="_blank"
                                    class="text-blue-500 underline">
                                    {{ key === 'Main Image' ? 'View Image' : 'View Link' }}
                                </a>

                                <!-- Show plain text -->
                                <span v-else>
                                    {{ row[key] }}
                                </span>
                            </td>
                        </tr>
                    </tbody>

                </table>
            </div>
        </div>

        <!-- Pagination -->
        <div v-if="filteredResults.length > itemsPerPage" class="flex justify-center items-center gap-2 mt-4">
            <button @click="goToPage(currentPage - 1)" :disabled="currentPage === 1"
                class="px-3 py-1 border rounded disabled:opacity-50">Prev</button>

            <span class="px-2">Page {{ currentPage }} of {{ totalPages }}</span>

            <button @click="goToPage(currentPage + 1)" :disabled="currentPage === totalPages"
                class="px-3 py-1 border rounded disabled:opacity-50">Next</button>
        </div>

        <p v-else-if="!filteredResults.length" class="text-gray-500">No results found.</p>
    </div>
</template>

<script setup>
import { ref, onMounted, computed } from "vue";
import * as XLSX from "xlsx";

const results = ref([]);
const flatResults = ref([]);
const headers = ref([]);
const currentPage = ref(1);
const itemsPerPage = 20;
const selectedFilter = ref("");

// ---------------------
// URL DETECTOR
// ---------------------
function isUrl(value) {
    if (!value || typeof value !== "string") return false;

    return (
        value.startsWith("http") ||
        value.includes(".com") ||
        value.includes("facebook.com") ||
        value.includes("instagram.com") ||
        value.includes("linkedin.com") ||
        value.includes("youtube.com") ||
        value.includes("twitter.com") ||
        value.includes("x.com")
    );
}

// ---------------------
// EMAIL DETECTOR
// ---------------------
function isEmailKey(key) {
    return ["email1", "email2", "email3"].includes(String(key || "").toLowerCase().replace(/\s+/g, ""));
}

// ---------------------
// EMAIL VALIDATOR
// ---------------------
function isValidEmail(email) {
    if (!email) return false;
    email = email.trim().toLowerCase();

    const invalidExtensions = [".png", ".jpeg", ".jpg", ".gif", ".svg", ".bmp", ".webp"];
    if (invalidExtensions.some(ext => email.endsWith(ext))) return false;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Fix URLs missing http://
function fixUrl(url) {
    if (url.startsWith("http")) return url;
    return "https://" + url;
}

// ---------------------
// FLATTEN AND SORT DATA
// ---------------------
onMounted(() => {
    const raw = history.state?.results || [];
    results.value = raw;

    // Flatten
    flatResults.value = raw.flatMap((item) => {
        if (item && Array.isArray(item.results)) {
            return item.results.map((r) => ({
                country: item.country || "",
                state: item.state || "",
                cities: Array.isArray(item.cities) ? item.cities.join(", ") : "",
                ...r,
            }));
        } else if (item && typeof item === "object") {
            return [item];
        }
        return [];
    });

    // Clean invalid emails
    flatResults.value.forEach((row) => {
        ["email 1", "email 2", "email 3", "email1", "email2", "email3"].forEach((k) => {
            if (row[k] && !isValidEmail(row[k])) row[k] = "";
        });
    });

    // Sort rows with emails first
    flatResults.value.sort((a, b) => {
        const aHasEmail = ["email 1", "email 2", "email 3", "email1", "email2", "email3"].some((k) => a[k]?.trim());
        const bHasEmail = ["email 1", "email 2", "email 3", "email1", "email2", "email3"].some((k) => b[k]?.trim());
        return bHasEmail - aHasEmail;
    });

    // -------------------------------
    // BUILD DYNAMIC HEADERS (🔥 NEW)
    // -------------------------------
    const keySet = new Set();

    flatResults.value.forEach((row) => {
        Object.keys(row).forEach((key) => keySet.add(key));
    });

    // Remove country/state/cities if all empty
    const locationFields = ["country", "state", "cities"];
    locationFields.forEach((field) => {
        const allEmpty = flatResults.value.every((r) => !r[field] || r[field].trim() === "");
        if (allEmpty) keySet.delete(field);
    });

    // 🔥 Remove columns where ALL rows are empty
    keySet.forEach((key) => {
        const hasData = flatResults.value.some((row) => {
            const val = row[key];
            return val && !(typeof val === "string" && val.trim() === "");
        });

        if (!hasData) keySet.delete(key);
    });

    headers.value = Array.from(keySet);
});

// ---------------------
// Filters (🔥 EMAIL ONLY ADDED)
// ---------------------
const filteredResults = computed(() => {
    let data = [...flatResults.value];

    switch (selectedFilter.value) {
        case "noWebsites":
            return data.filter((r) => !r["Website"]);

        case "haveWebsites":
            return data.filter((r) => r["Website"]);

        case "rating":
            return data
                .filter((r) => parseFloat(r["Rating"]))
                .sort((a, b) => b["Rating"] - a["Rating"]);

        case "unique":
            return Array.from(new Map(data.map((v) => [v["Map Url"], v])).values());

        // 🔥 NEW FILTER: EMAILS ONLY
        case "emailsOnly":
            return data.filter((r) =>
                ["email 1", "email 2", "email 3", "email1", "email2", "email3"].some((k) => r[k] && r[k].trim())
            );
    }

    return data;
});

// ---------------------
// Pagination
// ---------------------
const totalPages = computed(() => Math.ceil(filteredResults.value.length / itemsPerPage));
const paginatedResults = computed(() => {
    const start = (currentPage.value - 1) * itemsPerPage;
    return filteredResults.value.slice(start, start + itemsPerPage);
});
function goToPage(page) {
    if (page >= 1 && page <= totalPages.value) currentPage.value = page;
}

// ---------------------
// Export JSON
// ---------------------
function exportToJson() {
    const filtered = filteredResults.value.map((row) => {
        const obj = {};
        headers.value.forEach((h) => (obj[h] = row[h]));
        return obj;
    });

    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "results.json";
    a.click();
    URL.revokeObjectURL(url);
}

// ---------------------
// Export Excel
// ---------------------
function exportToExcel() {
    const filtered = filteredResults.value.map((row) => {
        const obj = {};
        headers.value.forEach((h) => (obj[h] = row[h]));
        return obj;
    });

    const ws = XLSX.utils.json_to_sheet(filtered);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Results");
    XLSX.writeFile(wb, "results.xlsx");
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
</style>
