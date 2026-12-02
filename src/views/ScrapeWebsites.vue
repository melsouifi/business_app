<template>
    <!-- Back Button -->
    <router-link to="/home" class="inline-block mb-4">
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px" fill="#fff"
            class="back-icon fixed left-8 top-8">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <!-- Loading Overlay -->
    <div v-if="loading" class="fixed inset-0 z-50 bg-white bg-opacity-70 flex flex-col items-center justify-center">
        <div class="loader mb-4"></div>
        <p class="text-lg font-bold text-gray-700">
            Scraping in progress... Estimated time: {{ formattedTime }}
        </p>
    </div>

    <div class="flex justify-center items-center min-h-screen bg-gray-100 p-6 pointer-events-none">
        <div class="bg-white rounded-2xl shadow-lg p-8 w-full max-w-3xl pointer-events-auto" id="main-box">
            <h1 class="text-3xl font-extrabold mb-8 text-center text-gray-800">
                Scrape URLs
            </h1>

            <!-- Textarea -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">
                    Enter URLs (one per line)
                </label>
                <textarea v-model="manualUrlInput" rows="5"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-300 focus:outline-none resize-none"
                    placeholder="https://example.com&#10;https://another-site.com" :disabled="loading"></textarea>
            </div>

            <!-- Upload Excel -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg">Upload Excel File</span>
                    <i class="fas fa-upload text-green-500 text-2xl"></i>
                </div>

                <div class="p-6">
                    <!-- Fixed Drag Box -->
                    <div class="w-full px-10 py-14 border-2 border-dashed rounded-xl text-gray-400 text-center cursor-pointer"
                        :class="{ 'bg-green-500 border-green-500 text-white': isDragOver }"
                        @dragover.prevent="isDragOver = true" @dragleave.prevent="isDragOver = false"
                        @drop.prevent="handleFileDrop" @click="fileInput.click()"
                        :style="{ minHeight: '150px', transition: 'background-color 0.2s ease' }">
                        <h5 class="text-lg font-semibold">
                            {{ isDragOver ? 'Drop it here!' : 'Drag & Drop Excel file or click to upload' }}
                        </h5>
                    </div>

                    <input type="file" ref="fileInput" accept=".xlsx, .xls" class="hidden" @change="handleFileSelect"
                        :disabled="loading" />

                    <div v-if="uploading" class="mt-6">
                        <div class="text-sm font-medium text-gray-600 mb-1">
                            Processing file...
                        </div>
                        <div class="w-full bg-gray-200 h-3 rounded">
                            <div class="h-3 bg-green-500 transition-all duration-700"
                                :style="{ width: uploadProgress + '%' }"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Preview URLs -->
            <div v-if="urls.length" class="mb-6">
                <h2 class="text-lg font-semibold mb-3 text-gray-700">Detected Websites</h2>
                <ul class="list-disc list-inside bg-gray-50 border rounded-lg p-3 max-h-40 overflow-y-auto">
                    <li v-for="(u, idx) in urls" :key="idx" class="text-sm text-gray-700 break-all">
                        {{ u }}
                    </li>
                </ul>
            </div>

            <!-- Start Scraping -->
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

/* STATE */
const manualUrlInput = ref("");
const urls = ref([]);
const excelRows = ref([]);
const fileInput = ref(null);
const loading = ref(false);
const isDragOver = ref(false);
const uploading = ref(false);
const uploadProgress = ref(0);
const estimatedTime = ref(0);

const router = useRouter();

/* START BUTTON ENABLED */
const canStart = computed(() => urls.value.length > 0 || manualUrlInput.value.trim().length > 0);

/* FILE SELECT */
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) readExcel(file);
}

/* DRAG & DROP */
function handleFileDrop(e) {
    isDragOver.value = false;
    const file = e.dataTransfer.files[0];
    if (file) readExcel(file);
}

/* READ EXCEL */
function readExcel(file) {
    uploading.value = true;
    uploadProgress.value = 15;

    const reader = new FileReader();

    reader.onloadstart = () => uploadProgress.value = 30;

    reader.onload = (event) => {
        uploadProgress.value = 60;

        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        excelRows.value = rows;

        const extracted = rows
            .map(r => r["Website"])
            .filter(v => typeof v === "string" && v.startsWith("http"));

        urls.value = [...new Set([...urls.value, ...extracted])];

        uploadProgress.value = 100;
        setTimeout(() => (uploading.value = false), 700);
    };

    reader.readAsArrayBuffer(file);
}

/* MANUAL URL HANDLING */
function collectManualUrls() {
    const list = manualUrlInput.value
        .split("\n")
        .map(u => u.trim())
        .filter(u => u.startsWith("http"));

    urls.value = [...new Set([...urls.value, ...list])];
}

/* FORMATTED TIME */
const formattedTime = computed(() => {
    let seconds = estimatedTime.value;
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins < 60) return `${mins}m ${secs}s`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hours}h ${remMins}m ${secs}s`;
});

/* START SCRAPING */
async function startScraping() {
    collectManualUrls();

    if (!urls.value.length) {
        alert("No website URLs found.");
        return;
    }

    loading.value = true;
    estimatedTime.value = urls.value.length * 3; // 3 seconds per website

    try {
        // Simulate scraping delay
        // for (let i = 0; i < urls.value.length; i++) {
        //     await new Promise(resolve => setTimeout(resolve, 3000));
        // }

        // Merge manual URLs into excelRows format
        const mergedRows = [
            ...excelRows.value,
            ...urls.value
                .filter(url => !excelRows.value.some(r => r["Website"] === url))
                .map(url => ({ Website: url }))
        ];

        const safeRows = JSON.parse(JSON.stringify(mergedRows));

        const results = await window.electronAPI.scrapeWebsites(safeRows);

        if (results?.[0]?.trialLimit) {
            loading.value = false;
            estimatedTime.value = 0;
            return;
        }

        router.push({
            name: "WebsitesResults",
            state: { results }
        });

    } catch (err) {
        console.error("❌ Scraping failed:", err);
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
    padding: 8px;
    transition: background-color 0.3s ease;
}

.back-icon:hover {
    cursor: pointer;
    background-color: #d60000;
}

.loader {
    border: 6px solid #f3f3f3;
    border-top: 6px solid #ff2121;
    border-radius: 50%;
    width: 50px;
    height: 50px;
    animation: spin 1s linear infinite;
}

@keyframes spin {
    100% {
        transform: rotate(360deg);
    }
}

/* Prevent vibration effect */
.pointer-events-auto>div[draggable] {
    transition: none !important;
}

#main-box {
    max-width: 38rem !important;
    min-width: 38rem !important;
}
</style>
