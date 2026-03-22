<template>
    <!-- Back Button -->
    <router-link to="/home" class="inline-block mb-4" :class="{ 'pointer-events-none opacity-50': loading }">
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px" fill="#fff"
            class="back-icon fixed left-8 top-8">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <!-- Main Container -->
    <div class="flex justify-center items-center min-h-screen bg-gray-100 p-6 relative">

        <!-- Overlay while loading -->
        <div v-if="loading"
            class="absolute inset-0 bg-black bg-opacity-40 flex flex-col justify-center items-center z-50 pointer-events-auto">
            <div class="loader ease-linear rounded-full border-8 border-t-8 border-gray-200 h-16 w-16 mb-4"></div>
            <span class="text-white text-lg font-semibold">Scraping in progress...</span>
        </div>

        <div class="bg-white rounded-2xl shadow-lg p-8 w-full max-w-3xl transition-all duration-300" id="main-box"
            :class="{ 'pointer-events-none opacity-50': loading }">

            <h1 class="text-3xl font-extrabold mb-8 text-center text-gray-800">
                Scrape Google Maps Reviews
            </h1>

            <!-- Textarea -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">
                    Enter URLs (one per line)
                </label>
                <textarea v-model="urlInput" rows="5"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-300 focus:outline-none resize-none"
                    placeholder="https://example.com&#10;https://another-site.com" :disabled="loading"></textarea>
            </div>

            <!-- Upload Card -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg">Upload Excel File</span>
                    <i class="fas fa-upload text-green-500 text-2xl"></i>
                </div>

                <div class="p-6">
                    <div class="w-full px-10 py-14 border-2 border-dashed rounded-xl text-gray-400 text-center transition-all duration-300 cursor-pointer"
                        :class="{
                            'bg-green-500 border-solid border-green-500 text-white scale-105': isDragOver,
                            'hover:bg-green-50 hover:border-green-400': !isDragOver
                        }" @dragover.prevent="isDragOver = true" @dragleave.prevent="isDragOver = false"
                        @drop.prevent="handleFileDrop" @click="fileInput.click()" :disabled="loading">
                        <h5 class="text-lg font-semibold">
                            {{ isDragOver ? 'Drop it here!' : 'Drag & Drop Excel file or click to upload' }}
                        </h5>
                    </div>

                    <input type="file" ref="fileInput" accept=".xlsx, .xls" class="hidden" @change="handleFileSelect"
                        :disabled="loading" />

                    <!-- Progress -->
                    <div v-if="uploading" class="mt-6">
                        <div class="text-sm font-medium text-gray-600 mb-1">
                            Processing file...
                        </div>
                        <div class="w-full bg-gray-200 h-3 rounded overflow-hidden">
                            <div class="h-3 bg-green-500 transition-all duration-700 ease-in-out"
                                :style="{ width: uploadProgress + '%' }"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Preview -->
            <div v-if="urls.length" class="mb-6">
                <h2 class="text-lg font-semibold mb-3 text-gray-700">Detected URLs</h2>
                <ul class="list-disc list-inside bg-gray-50 border rounded-lg p-3 max-h-40 overflow-y-auto">
                    <li v-for="(u, idx) in urls" :key="idx" class="text-sm text-gray-700 break-all">
                        {{ u }}
                    </li>
                </ul>
            </div>

            <!-- Start Button -->
            <button @click="startScraping"
                class="w-full py-3 mt-4 bg-blue-600 text-white font-semibold rounded-lg shadow hover:bg-blue-700 transition duration-300 disabled:opacity-50"
                :disabled="!canStart || loading">
                {{ loading ? "Scraping..." : "Start Scraping" }}
            </button>
        </div>
    </div>
</template>
<script setup>
import { ref, computed } from "vue";
import * as XLSX from "xlsx";
import { useRouter } from "vue-router";

const urlInput = ref("");
const urls = ref([]);
const fileInput = ref(null);
const router = useRouter();
const loading = ref(false);
const isDragOver = ref(false);
const uploading = ref(false);
const uploadProgress = ref(0);

const canStart = computed(() => {
    return urlInput.value.trim().length > 0 || urls.value.length > 0;
});

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) readExcel(file);
}

function handleFileDrop(event) {
    isDragOver.value = false;
    const file = event.dataTransfer.files[0];
    if (file) readExcel(file);
}

function readExcel(file) {
    uploading.value = true;
    uploadProgress.value = 10;

    const reader = new FileReader();
    reader.onloadstart = () => (uploadProgress.value = 30);
    reader.onprogress = () => (uploadProgress.value = 60);

    reader.onload = (e) => {
        uploadProgress.value = 80;
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        // Convert sheet to JSON with headers
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

        // Extract only values under the column "Map Url"
        const extracted = rows
            .map(row => row["Map Url"]) // access by column name
            .filter(v => typeof v === "string" && v.startsWith("http"));

        urls.value = [...new Set([...urls.value, ...extracted])];

        uploadProgress.value = 100;
        setTimeout(() => (uploading.value = false), 800);
    };

    reader.readAsArrayBuffer(file);
}

function collectUrls() {
    const manual = urlInput.value
        .split("\n")
        .map((u) => u.trim())
        .filter((u) => u.startsWith("http"));
    urls.value = [...new Set([...urls.value, ...manual])];
}

async function startScraping() {
    collectUrls();
    if (!urls.value.length) return;

    loading.value = true;
    try {
        const results = await window.electronAPI.scrapeReviews([...urls.value]);
        router.push({
            name: "ReviewsResults",
            query: { results: JSON.stringify(results) },
        });
    } catch (err) {
        console.error("❌ Scraping failed:", err);
        alert("Scraping failed. Check console for details.");
    } finally {
        loading.value = false;
    }
}
</script>


<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #ff2121;
    padding: 8px;
    transition: background-color 0.3s ease;
}

.back-icon:hover {
    cursor: pointer;
    background-color: #e00000;
}

#main-box {
    max-width: 38rem !important;
    min-width: 38rem !important;
}

/* Loader spinner */
.loader {
    border-top-color: #3490dc;
    animation: spin 1s linear infinite;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}
</style>
