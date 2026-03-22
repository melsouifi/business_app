<template>
    <router-link to="/" class="hidden">
        <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#fff"
            style="position: absolute; left:50px; top:50px" class="back-icon">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div class="container mx-auto p-6">
        <h1 class="text-2xl font-bold mb-4 text-center">Current Scraping Data</h1>

        <h3 class="mb-5 font-bold text-gray-700">
            Total results :
            <span class="text-green-700">{{ filteredResults.length }}</span>
        </h3>

        <!-- Filters -->
        <div class="mb-6 flex flex-wrap items-center gap-4">
            <label class="font-semibold text-gray-700">Filter:</label>
            <select v-model="selectedFilter" class="border px-3 py-2 rounded shadow">
                <option value="">All</option>
                <option value="emails">Emails Only</option>
                <option value="noWebsites">No Website</option>
                <option value="haveWebsites">Website</option>
                <option value="rating">Rating (High → Low)</option>
                <!-- <option value="reviews">Reviews (High → Low)</option> -->
                <option value="unique">Remove Duplicates (Same Map URL)</option>
            </select>
        </div>

        <!-- Export buttons -->
        <div v-if="filteredResults.length" class="mb-4 flex flex-row gap-3 justify-items-end items-end">
            <button @click="exportToExcel" class="px-4 py-2 bg-green-500 text-white rounded shadow">
                Save as Excel
            </button>
            <button @click="exportToJson" class="px-4 py-2 bg-blue-500 text-white rounded shadow">
                Save as JSON
            </button>
        </div>

        <!-- Table container -->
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

                            <td v-for="key in headers" :key="key"
                                class="px-4 py-2 border align-top break-words max-w-[300px]">
                                <a v-if="isUrl(row[key])" :href="row[key]" target="_blank"
                                    class="text-blue-500 underline">
                                    {{ key === "Main Image" ? "View Image" : "View Link" }}
                                </a>
                                <span v-else>{{ row[key] }}</span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Pagination -->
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
import { ref, onMounted, computed, nextTick } from "vue";
import * as XLSX from "xlsx";

const results = ref([]);
const flatResults = ref([]);
const headers = ref([]);
const time = ref("");
const currentPage = ref(1);
const itemsPerPage = 20;
const selectedFilter = ref("");

// ✅ Process data in small async chunks
async function processData(decoded) {
    const temp = [];
    const data = decoded.results || [];

    for (let i = 0; i < data.length; i++) {
        const item = data[i];
        const results = item.results || [];

        for (let j = 0; j < results.length; j++) {
            const r = results[j];
            temp.push({
                country: item.country || "",
                state: item.state || "",
                cities: item.cities?.length ? item.cities.join(", ") : "",
                ...r,
            });
        }

        if (i % 3 === 0) await nextTick();
    }

    // ✅ Remove empty or invalid URLs
    const valid = temp.filter((r) => r["Map Url"] && r["Map Url"].trim() !== "");

    // ✅ Compute headers dynamically
    const keys = Object.keys(valid[0] || {});
    const dynamicHeaders = keys.filter((key) => {
        if (["country", "state", "cities"].includes(key)) {
            return valid.some((row) => row[key] && row[key].trim() !== "");
        }
        return true;
    });

    flatResults.value = valid;
    headers.value = dynamicHeaders;
    time.value = decoded.time || "Partial Results";
    console.log(`✅ Processed ${valid.length} results`);
}

// ✅ Listen for IPC data
onMounted(() => {
    window.electronAPI.onCurrentData(async (decoded) => {
        console.log("✅ Received Current Data:", decoded);
        results.value = decoded.results || [];
        await processData(decoded);
    });
    window.electronAPI.notifyReady();
});

// --- Filters ---
const filteredResults = computed(() => {
    let data = [...flatResults.value];

    switch (selectedFilter.value) {
        case "emails":
            data = data.filter((r) => r["email 1"] || r["email 2"] || r["email 3"]);
            break;
        case "noWebsites":
            data = data.filter((r) => !r["Website"] || r["Website"].trim() === "");
            break;
        case "haveWebsites":
            data = data.filter((r) => r["Website"] && r["Website"].trim() !== "");
            break;
        case "rating":
            data = data
                .filter((r) => r["Rating"] && !isNaN(parseFloat(r["Rating"])))
                .sort((a, b) => parseFloat(b["Rating"]) - parseFloat(a["Rating"]));
            break;
        case "reviews":
            data = data
                .filter(
                    (r) =>
                        r["Number Of Reviews"] &&
                        !isNaN(parseInt(r["Number Of Reviews"])) &&
                        parseInt(r["Number Of Reviews"]) > 0
                )
                .sort(
                    (a, b) =>
                        parseInt(b["Number Of Reviews"]) - parseInt(a["Number Of Reviews"])
                );
            break;
        case "unique":
            // ✅ Deduplicate by Map URL
            data = Array.from(
                new Map(data.map((item) => [item["Map Url"], item])).values()
            );
            break;
    }

    return data;
});

// --- Pagination ---
const totalPages = computed(() =>
    Math.ceil(filteredResults.value.length / itemsPerPage)
);
const paginatedResults = computed(() => {
    const start = (currentPage.value - 1) * itemsPerPage;
    return filteredResults.value.slice(start, start + itemsPerPage);
});
function goToPage(page) {
    if (page >= 1 && page <= totalPages.value) currentPage.value = page;
}
function isUrl(value) {
    return typeof value === "string" && value.startsWith("http");
}

// --- Export functions ---
function exportToJson() {
    const filtered = filteredResults.value.map((row) => {
        const obj = {};
        headers.value.forEach((h) => (obj[h] = row[h]));
        return obj;
    });

    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
        type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "current_data.json";
    link.click();
    URL.revokeObjectURL(url);
}

function exportToExcel() {
    const filtered = filteredResults.value.map((row) => {
        const obj = {};
        headers.value.forEach((h) => (obj[h] = row[h]));
        return obj;
    });

    const worksheet = XLSX.utils.json_to_sheet(filtered);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Current Data");
    XLSX.writeFile(workbook, "current_data.xlsx");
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
