<template>
    <router-link to="/home" class="inline-block mb-4">
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px" fill="#fff"
            class="back-icon fixed left-8 top-8">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div v-if="loading && !qrCode" class="fixed inset-0 z-50 bg-white bg-opacity-80 flex flex-col items-center justify-center">
        <div class="loader mb-4"></div>
        <p class="text-lg font-bold text-gray-700 text-center px-4">{{ currentStatus }}</p>
        <p v-if="isWhatsAppReady" class="mt-2 text-sm text-gray-500 font-mono">
            Processed: {{ processedCount }} / {{ totalTargetCount }}
        </p>
    </div>

    <div class="flex flex-col justify-center items-center min-h-screen bg-gray-100 p-6 pointer-events-none">

        <div v-if="qrCode && !isWhatsAppReady" class="bg-white p-6 rounded-2xl shadow-lg mb-6 text-center w-full max-w-md border-t-4 border-green-500 pointer-events-auto">
            <h3 class="text-xl font-bold mb-2 text-gray-800">Login to WhatsApp</h3>
            <p class="text-sm text-gray-500 mb-4">Scan this QR code with your phone</p>
            <div class="bg-gray-100 p-4 rounded-xl inline-block">
                <img :src="qrCode" alt="WhatsApp QR Code" class="mx-auto" />
            </div>
            <div class="mt-4 flex items-center justify-center text-orange-500 text-sm font-medium animate-pulse">
                <i class="fas fa-sync fa-spin mr-2"></i> Waiting for scan...
            </div>
        </div>

        <div v-if="isWhatsAppReady" class="bg-green-100 text-green-700 px-6 py-2 rounded-full mb-6 font-semibold flex items-center shadow-sm pointer-events-auto">
            <i class="fas fa-check-circle mr-2"></i> WhatsApp Connected
        </div>

        <div class="bg-white rounded-2xl shadow-lg p-8 w-full max-w-3xl pointer-events-auto" id="main-box">
            <h1 class="text-3xl font-extrabold mb-8 text-center text-gray-800">WhatsApp Bulk Sender</h1>

            <!-- Results Summary Card -->
            <div v-if="campaignResult" class="mb-6 rounded-xl border-2 border-green-300 bg-green-50 p-5">
                <div class="flex items-center justify-between mb-3">
                    <h3 class="text-lg font-bold text-green-800">
                        <i class="fas fa-chart-bar mr-2"></i> Campaign Results
                    </h3>
                    <button @click="campaignResult = null" class="text-gray-400 hover:text-gray-600 text-xs">
                        <i class="fas fa-times"></i> Dismiss
                    </button>
                </div>
                <div class="grid grid-cols-3 gap-3 text-center mb-4">
                    <div class="bg-white rounded-lg p-3 border border-green-200">
                        <p class="text-2xl font-extrabold text-gray-800">{{ campaignResult.total }}</p>
                        <p class="text-xs text-gray-500 font-semibold mt-1">Total</p>
                    </div>
                    <div class="bg-white rounded-lg p-3 border border-green-200">
                        <p class="text-2xl font-extrabold text-green-600">{{ campaignResult.sent }}</p>
                        <p class="text-xs text-gray-500 font-semibold mt-1">✅ Sent</p>
                    </div>
                    <div class="bg-white rounded-lg p-3 border border-red-200">
                        <p class="text-2xl font-extrabold text-red-500">{{ campaignResult.failed }}</p>
                        <p class="text-xs text-gray-500 font-semibold mt-1">❌ Failed</p>
                    </div>
                </div>
                <!-- Save Results Button -->
                <button @click="saveResultsAsExcel"
                    class="w-full py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg text-sm transition flex items-center justify-center gap-2">
                    <i class="fas fa-file-excel"></i> Save Results as Excel
                </button>
            </div>

            <!-- Phone Numbers -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Enter Phone Numbers (one per line)</label>
                <textarea v-model="manualPhoneInput" rows="3"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-green-300 focus:outline-none resize-none"
                    placeholder="e.g. 201234567890" :disabled="loading"></textarea>
            </div>

            <!-- Excel Upload -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg font-sans">Upload Excel File</span>
                    <i class="fas fa-file-excel text-green-500 text-2xl"></i>
                </div>
                <div class="p-6">
                    <div class="w-full px-10 py-10 border-2 border-dashed rounded-xl text-gray-400 text-center cursor-pointer transition-colors"
                        :class="{ 'bg-green-500 border-green-500 text-white': isDragOver }"
                        @dragover.prevent="isDragOver = true" @dragleave.prevent="isDragOver = false"
                        @drop.prevent="handleFileDrop" @click="fileInput.click()"
                        :style="{ minHeight: '120px', transition: 'background-color 0.2s ease' }">
                        <h5 class="text-lg font-semibold">
                            {{ isDragOver ? 'Drop it here!' : (fileName || 'Drag & Drop Excel file or click to upload') }}
                        </h5>
                    </div>
                    <input type="file" ref="fileInput" accept=".xlsx, .xls" class="hidden" @change="handleFileSelect" :disabled="loading" />

                    <!-- Numbers detected -->
                    <div v-if="allRows.length > 0" class="mt-4">
                        <div class="flex items-center gap-2 text-sm text-green-700 font-semibold bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-3">
                            <i class="fas fa-check-circle"></i>
                            {{ allRows.length }} number{{ allRows.length !== 1 ? 's' : '' }} detected in <span class="font-mono ml-1">{{ fileName }}</span>
                        </div>

                        <!-- Row range selector -->
                        <div class="bg-gray-50 border border-gray-200 rounded-xl p-4">
                            <p class="text-xs font-bold text-gray-600 uppercase tracking-wide mb-3">Select Row Range to Send</p>
                            <div class="flex items-center gap-4">
                                <div class="flex-1">
                                    <label class="block text-xs text-gray-500 mb-1">Start Row</label>
                                    <input type="number" v-model.number="startRow" :min="1" :max="allRows.length"
                                        class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                        :disabled="loading" />
                                </div>
                                <div class="flex-1">
                                    <label class="block text-xs text-gray-500 mb-1">End Row</label>
                                    <input type="number" v-model.number="endRow" :min="1" :max="allRows.length"
                                        class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                        :disabled="loading" />
                                </div>
                                <div class="flex-1 bg-blue-50 border border-blue-200 rounded-lg p-2 text-center">
                                    <p class="text-xs text-blue-500 font-semibold">Will Send</p>
                                    <p class="text-lg font-bold text-blue-700">{{ selectedCount }}</p>
                                    <p class="text-xs text-blue-400">numbers</p>
                                </div>
                            </div>
                        </div>

                        <!-- Numbers preview list -->
                        <div class="mt-3 bg-white border border-gray-200 rounded-xl overflow-hidden">
                            <div class="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                              <div class="flex items-center gap-4 text-xs font-bold text-gray-500 uppercase tracking-wide">
    <span class="w-8 shrink-0">#</span>
    <span class="w-36 shrink-0">Phone Number</span>
    <span>Place Name</span>
</div>
<span class="text-xs text-gray-400">{{ allRows.length }} total</span>
                            </div>
                            <div class="max-h-48 overflow-y-auto">
                                <div v-for="(row, idx) in allRows" :key="idx"
    class="flex items-center px-4 py-2 text-xs border-b border-gray-100 last:border-0"
    :class="isInRange(idx) ? 'bg-green-50 text-green-800' : 'text-gray-400'">
    <span class="w-8 font-mono text-gray-400 mr-3 shrink-0">{{ idx + 1 }}</span>
    <span class="font-mono font-semibold w-36 shrink-0">{{ row['Phone Number'] }}</span>
    <span class="truncate text-gray-500 flex-1" :class="isInRange(idx) ? 'text-green-700' : ''">
        {{ row['Place Name'] || '—' }}
    </span>
    <span v-if="isInRange(idx)" class="ml-2 text-green-500 text-xs font-bold shrink-0">✓</span>
</div>
                            </div>
                        </div>
                    </div>

                    <div v-if="fileName && allRows.length === 0" class="mt-3 flex items-center gap-2 text-sm text-red-600 font-semibold bg-red-50 border border-red-200 rounded-lg px-4 py-2">
                        <i class="fas fa-exclamation-circle"></i>
                        No valid numbers found. Make sure the column is named "Phone Number".
                    </div>
                </div>
            </div>

            <!-- Media Attach -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg">Attach Media (Optional)</span>
                    <i class="fas fa-paperclip text-blue-500 text-xl"></i>
                </div>
                <div class="p-6">
                    <div class="flex items-center gap-4">
                        <button @click="openMediaPicker()"
                            class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold transition"
                            :disabled="loading">
                            <i class="fas fa-image mr-2"></i> Select File
                        </button>
                        <span v-if="mediaFile" class="text-xs text-green-600 font-mono truncate max-w-[200px]">
                            {{ mediaFile.name }}
                        </span>
                        <button v-if="mediaFile" @click="clearMedia()" class="text-red-500 hover:text-red-700">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <p class="text-[10px] text-gray-400 mt-2 italic">Supports images (jpg, png) and videos (mp4).</p>
                </div>
            </div>

            <!-- Message -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Your Message</label>
                <textarea v-model="messageBody" rows="4"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-green-300 focus:outline-none"
                    placeholder="Type your message here..." :disabled="loading"></textarea>
            </div>

            <!-- Logs -->
            <div v-if="logs.length" class="mb-6">
                <h3 class="text-lg font-bold mb-3 text-gray-700">Transmission Logs</h3>
                <div class="bg-gray-50 border rounded-lg p-3 max-h-40 overflow-y-auto font-mono">
                    <div v-for="(log, idx) in logs" :key="idx"
                        :class="log.success ? 'text-green-700' : 'text-red-700'"
                        class="text-xs flex justify-between border-b border-gray-200 py-1 last:border-0">
                        <span>{{ log.phone }}</span>
                        <span class="font-bold uppercase">{{ log.status }}</span>
                    </div>
                </div>
            </div>

            <button @click="startProcess"
                class="w-full py-3 mt-4 bg-green-600 text-white font-semibold rounded-lg shadow hover:bg-green-700 transition duration-300 disabled:opacity-50"
                :disabled="!canProceed || loading">
                {{ loading ? "Processing..." : "Verify & Send Messages" }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import * as XLSX from "xlsx";

/* STATE */
const manualPhoneInput = ref("");
const messageBody = ref("");
const allRows = ref([]);        // ✅ ALL rows from Excel (full original data)
const phoneList = ref([]);      // ✅ only the selected range numbers
const qrCode = ref(null);
const loading = ref(false);
const isWhatsAppReady = ref(false);
const isDragOver = ref(false);
const fileName = ref("");
const processedCount = ref(0);
const totalTargetCount = ref(0);
const currentStatus = ref("Ready");
const logs = ref([]);
const fileInput = ref(null);
const mediaFile = ref(null);
const mediaFilePath = ref(null);
const campaignResult = ref(null);
const startRow = ref(1);
const endRow = ref(1);

// ✅ Store original workbook data for saving results later
const originalWorkbookData = ref(null);

/* COMPUTED */
const selectedCount = computed(() => {
    const s = Math.max(1, startRow.value);
    const e = Math.min(allRows.value.length, endRow.value);
    return Math.max(0, e - s + 1);
});

const canProceed = computed(() => {
    const hasNumbers = manualPhoneInput.value.trim().length > 5 || selectedCount.value > 0;
    const hasMessage = messageBody.value.trim().length > 0 || mediaFilePath.value !== null;
    return hasNumbers && hasMessage;
});

/* HELPERS */
function isInRange(idx) {
    return idx >= startRow.value - 1 && idx <= endRow.value - 1;
}

/* EXCEL READ */
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) readExcel(file);
}
function handleFileDrop(e) {
    isDragOver.value = false;
    const file = e.dataTransfer.files[0];
    if (file) readExcel(file);
}
function readExcel(file) {
    fileName.value = file.name;
    const reader = new FileReader();
    reader.onload = (e) => {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);

        // Store original rows (full data for saving results)
        originalWorkbookData.value = rows;

        // Filter only rows with valid Phone Number
        allRows.value = rows.filter(r => {
            const n = String(r['Phone Number'] || '').trim();
            return n.length > 5;
        });

        // Default range = all rows
        startRow.value = 1;
        endRow.value = allRows.value.length;

        // phoneList = all for now (updated on send)
        phoneList.value = allRows.value.map(r => String(r['Phone Number']).trim());
    };
    reader.readAsArrayBuffer(file);
}

/* MEDIA */
async function openMediaPicker() {
    const filePath = await window.electronAPI.openMediaDialog();
    if (!filePath) return;
    mediaFilePath.value = filePath;
    mediaFile.value = { name: filePath.split(/[\\/]/).pop() };
}
function clearMedia() {
    mediaFile.value = null;
    mediaFilePath.value = null;
}

/* CLEAR */
function clearAllInputs() {
    manualPhoneInput.value = "";
    messageBody.value = "";
    allRows.value = [];
    phoneList.value = [];
    fileName.value = "";
    mediaFile.value = null;
    mediaFilePath.value = null;
    logs.value = [];
    processedCount.value = 0;
    totalTargetCount.value = 0;
    startRow.value = 1;
    endRow.value = 1;
    if (fileInput.value) fileInput.value.value = '';
}

/* ✅ SAVE RESULTS AS EXCEL */
function saveResultsAsExcel() {
    if (!originalWorkbookData.value || !campaignResult.value) return;

    // Build a map of phone → sent status from logs
    const resultMap = {};
    logs.value.forEach(log => {
        resultMap[log.phone.replace(/\D/g, '')] = log.success;
    });

    // Add "Sent" column to original data
    const enriched = originalWorkbookData.value.map(row => {
        const phone = String(row['Phone Number'] || '').replace(/\D/g, '');
        const sentStatus = phone in resultMap
            ? (resultMap[phone] ? 'TRUE' : 'FALSE')
            : '';  // rows not in the send range get empty
        return { ...row, Sent: sentStatus };
    });

    const ws = XLSX.utils.json_to_sheet(enriched);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Results');

    // Generate filename with timestamp
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
    const outName = `campaign_results_${ts}.xlsx`;

    XLSX.writeFile(wb, outName);
    console.log(`✅ Results saved as ${outName}`);
}

/* START */
async function startProcess() {
    if (startRow.value > endRow.value) {
        alert("Start Row must be less than or equal to End Row.");
        return;
    }

    loading.value = true;
    campaignResult.value = null;
    currentStatus.value = "Starting WhatsApp Browser...";
    logs.value = [];
    processedCount.value = 0;

    const absolutePath = mediaFilePath.value;

    if (mediaFile.value && !absolutePath) {
        loading.value = false;
        alert("Could not resolve the media file path.");
        return;
    }

    // ✅ Get only the selected row range from Excel
    const selectedRows = allRows.value.slice(startRow.value - 1, endRow.value);
    const excelNumbers = selectedRows
        .map(r => String(r['Phone Number'] || '').replace(/\D/g, ''))
        .filter(n => n.length > 5);

    // Merge with manual numbers, deduplicate
    const manualNumbers = manualPhoneInput.value
        .split("\n").map(n => n.replace(/\D/g, '')).filter(n => n.length > 5);

    const finalNumbers = [...new Set([...manualNumbers, ...excelNumbers])];

    if (finalNumbers.length === 0) {
        loading.value = false;
        alert("Please provide at least one valid phone number.");
        return;
    }

    totalTargetCount.value = finalNumbers.length;

    if (window.electronAPI) {
        window.electronAPI.startWhatsApp({
            numbers: finalNumbers,
            message: messageBody.value,
            mediaPath: absolutePath || null,
            delayMin: 10000,
            delayMax: 20000,
        });
    } else {
        loading.value = false;
        alert("Electron API not found.");
    }
}

/* IPC LISTENERS */
onMounted(() => {
    if (!window.electronAPI) return;

    window.electronAPI.onQRUpdate((event, base64) => {
        loading.value = false;
        qrCode.value = base64;
        isWhatsAppReady.value = false;
        currentStatus.value = "Scan the QR code to connect";
    });

    window.electronAPI.onProgressUpdate((event, data) => {
        if (data.currentPhone === 'Connected') {
            isWhatsAppReady.value = true;
            qrCode.value = null;
            loading.value = true;
            currentStatus.value = "Connected! Sending messages...";
            return;
        }
        processedCount.value = data.count;
        currentStatus.value = `Processing: ${data.count} / ${totalTargetCount.value}`;
        logs.value.unshift({
            phone: data.currentPhone,
            status: data.status,
            success: data.success
        });
    });

    window.electronAPI.onWhatsAppError((event, data) => {
        loading.value = false;
        qrCode.value = null;
        isWhatsAppReady.value = false;
        currentStatus.value = "Error";
        alert("WhatsApp Error: " + (data?.message || "Unknown error. Check that Chrome is installed."));
    });

    window.electronAPI.onTaskFinished(() => {
        const sent = logs.value.filter(l => l.success).length;
        const failed = logs.value.filter(l => !l.success).length;
        campaignResult.value = {
            total: logs.value.length,
            sent,
            failed,
        };

        loading.value = false;
        qrCode.value = null;
        isWhatsAppReady.value = false;
        currentStatus.value = "Finished";

        // Don't clear logs/originalWorkbookData — needed for saving results
        manualPhoneInput.value = "";
        messageBody.value = "";
        mediaFile.value = null;
        mediaFilePath.value = null;
        if (fileInput.value) fileInput.value.value = '';
    });
});
</script>

<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #25d366;
    padding: 8px;
    transition: background-color 0.3s ease;
    z-index: 100;
}
.back-icon:hover { cursor: pointer; background-color: #128c7e; }
.loader {
    border: 6px solid #f3f3f3;
    border-top: 6px solid #25d366;
    border-radius: 50%;
    width: 50px;
    height: 50px;
    animation: spin 1s linear infinite;
}
@keyframes spin { 100% { transform: rotate(360deg); } }
#main-box { max-width: 38rem !important; min-width: 38rem !important; }
</style>