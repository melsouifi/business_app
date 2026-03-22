<template>
    <div>
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px" fill="#fff"
            class="back-icon fixed left-8 top-8" @click="goBack">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </div>

    <!-- Loading Overlay -->
    <div v-if="loading && !showQR" class="fixed inset-0 z-50 bg-white bg-opacity-80 flex flex-col items-center justify-center">
        <div class="loader mb-4"></div>
        <p class="text-lg font-bold text-gray-700 text-center px-4">{{ currentStatus }}</p>
        <p v-if="isWhatsAppReady" class="mt-2 text-sm text-gray-500 font-mono">
            Processed: {{ processedCount }} / {{ totalTargetCount }}
        </p>
        <!-- Progress bar -->
        <div v-if="isWhatsAppReady" class="mt-4 w-72 bg-gray-200 rounded-full h-2.5">
            <div class="bg-green-500 h-2.5 rounded-full transition-all duration-500"
                :style="{ width: totalTargetCount ? (processedCount / totalTargetCount * 100) + '%' : '0%' }">
            </div>
        </div>
    </div>

    <div class="flex flex-col justify-center items-center min-h-screen bg-gray-100 p-6 pointer-events-none">

        <!-- Simulated QR Code Card -->
        <div v-if="showQR && !isWhatsAppReady"
            class="bg-white p-6 rounded-2xl shadow-lg mb-6 text-center w-full max-w-md border-t-4 border-green-500 pointer-events-auto">
            <h3 class="text-xl font-bold mb-2 text-gray-800">Login to WhatsApp</h3>
            <p class="text-sm text-gray-500 mb-4">Scan this QR code with your phone</p>
            <div class="bg-gray-100 p-4 rounded-xl inline-block">
                <!-- ✅ Simulated QR using a static placeholder pattern SVG -->
                <svg width="180" height="180" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
                    <!-- Outer border squares -->
                    <rect x="10" y="10" width="50" height="50" fill="none" stroke="#000" stroke-width="6"/>
                    <rect x="20" y="20" width="30" height="30" fill="#000"/>
                    <rect x="120" y="10" width="50" height="50" fill="none" stroke="#000" stroke-width="6"/>
                    <rect x="130" y="20" width="30" height="30" fill="#000"/>
                    <rect x="10" y="120" width="50" height="50" fill="none" stroke="#000" stroke-width="6"/>
                    <rect x="20" y="130" width="30" height="30" fill="#000"/>
                    <!-- Random inner data dots -->
                    <rect x="70" y="10" width="10" height="10" fill="#000"/>
                    <rect x="85" y="10" width="10" height="10" fill="#000"/>
                    <rect x="100" y="10" width="10" height="10" fill="#000"/>
                    <rect x="70" y="25" width="10" height="10" fill="#000"/>
                    <rect x="100" y="25" width="10" height="10" fill="#000"/>
                    <rect x="70" y="40" width="10" height="10" fill="#000"/>
                    <rect x="85" y="40" width="10" height="10" fill="#000"/>
                    <rect x="10" y="70" width="10" height="10" fill="#000"/>
                    <rect x="25" y="70" width="10" height="10" fill="#000"/>
                    <rect x="10" y="85" width="10" height="10" fill="#000"/>
                    <rect x="40" y="85" width="10" height="10" fill="#000"/>
                    <rect x="10" y="100" width="10" height="10" fill="#000"/>
                    <rect x="25" y="100" width="10" height="10" fill="#000"/>
                    <rect x="55" y="70" width="10" height="10" fill="#000"/>
                    <rect x="70" y="70" width="10" height="10" fill="#000"/>
                    <rect x="85" y="70" width="10" height="10" fill="#000"/>
                    <rect x="100" y="70" width="10" height="10" fill="#000"/>
                    <rect x="115" y="70" width="10" height="10" fill="#000"/>
                    <rect x="55" y="85" width="10" height="10" fill="#000"/>
                    <rect x="85" y="85" width="10" height="10" fill="#000"/>
                    <rect x="115" y="85" width="10" height="10" fill="#000"/>
                    <rect x="130" y="85" width="10" height="10" fill="#000"/>
                    <rect x="160" y="85" width="10" height="10" fill="#000"/>
                    <rect x="70" y="100" width="10" height="10" fill="#000"/>
                    <rect x="100" y="100" width="10" height="10" fill="#000"/>
                    <rect x="130" y="70" width="10" height="10" fill="#000"/>
                    <rect x="160" y="70" width="10" height="10" fill="#000"/>
                    <rect x="145" y="100" width="10" height="10" fill="#000"/>
                    <rect x="160" y="100" width="10" height="10" fill="#000"/>
                    <rect x="55" y="115" width="10" height="10" fill="#000"/>
                    <rect x="70" y="115" width="10" height="10" fill="#000"/>
                    <rect x="100" y="115" width="10" height="10" fill="#000"/>
                    <rect x="115" y="115" width="10" height="10" fill="#000"/>
                    <rect x="145" y="115" width="10" height="10" fill="#000"/>
                    <rect x="55" y="130" width="10" height="10" fill="#000"/>
                    <rect x="85" y="130" width="10" height="10" fill="#000"/>
                    <rect x="115" y="130" width="10" height="10" fill="#000"/>
                    <rect x="130" y="130" width="10" height="10" fill="#000"/>
                    <rect x="160" y="130" width="10" height="10" fill="#000"/>
                    <rect x="55" y="145" width="10" height="10" fill="#000"/>
                    <rect x="70" y="145" width="10" height="10" fill="#000"/>
                    <rect x="100" y="145" width="10" height="10" fill="#000"/>
                    <rect x="145" y="145" width="10" height="10" fill="#000"/>
                    <rect x="55" y="160" width="10" height="10" fill="#000"/>
                    <rect x="85" y="160" width="10" height="10" fill="#000"/>
                    <rect x="115" y="160" width="10" height="10" fill="#000"/>
                    <rect x="130" y="160" width="10" height="10" fill="#000"/>
                    <rect x="160" y="160" width="10" height="10" fill="#000"/>
                </svg>
            </div>
            <div class="mt-4 flex items-center justify-center text-orange-500 text-sm font-medium animate-pulse">
                <i class="fas fa-sync fa-spin mr-2"></i> Waiting for scan...
            </div>
            <!-- ✅ Demo button to simulate scan -->
            <button @click="simulateScan"
                class="mt-4 px-5 py-2 bg-green-500 hover:bg-green-600 text-white text-sm font-semibold rounded-lg transition">
                <i class="fas fa-qrcode mr-2"></i> Simulate Scan
            </button>
        </div>

        <!-- Connected badge -->
        <div v-if="isWhatsAppReady"
            class="bg-green-100 text-green-700 px-6 py-2 rounded-full mb-6 font-semibold flex items-center shadow-sm pointer-events-auto">
            <i class="fas fa-check-circle mr-2"></i> WhatsApp Connected
        </div>

        <div class="bg-white rounded-2xl shadow-lg p-8 w-full max-w-3xl pointer-events-auto" id="main-box">
            <h1 class="text-3xl font-extrabold mb-4 text-center text-gray-800">WhatsApp Bulk Sender</h1>

            <!-- 🟡 DEMO BANNER -->
            <!-- <div class="mb-6 rounded-xl border-2 border-yellow-300 bg-yellow-50 px-5 py-3 flex items-center gap-3">
                <i class="fas fa-flask text-yellow-500 text-lg"></i>
                <div>
                    <p class="text-sm font-bold text-yellow-800">Demo / Simulation Mode</p>
                    <p class="text-xs text-yellow-600">No real messages are sent. Results are randomly simulated for preview.</p>
                </div>
            </div> -->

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
                    placeholder="e.g. 201234567890&#10;60123456789&#10;971501234567"
                    :disabled="loading"></textarea>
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
                        :style="{ minHeight: '120px' }">
                        <h5 class="text-lg font-semibold">
                            {{ isDragOver ? 'Drop it here!' : (fileName || 'Drag & Drop Excel file or click to upload') }}
                        </h5>
                        <p class="text-xs mt-1 opacity-60">Column must be named "Phone Number"</p>
                    </div>
                    <input type="file" ref="fileInput" accept=".xlsx, .xls" class="hidden"
                        @change="handleFileSelect" :disabled="loading" />

                    <div v-if="allRows.length > 0" class="mt-4">
                        <div class="flex items-center gap-2 text-sm text-green-700 font-semibold bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-3">
                            <i class="fas fa-check-circle"></i>
                            {{ allRows.length }} number{{ allRows.length !== 1 ? 's' : '' }} detected in
                            <span class="font-mono ml-1">{{ fileName }}</span>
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

                        <!-- Numbers preview -->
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
                                    <span class="truncate flex-1" :class="isInRange(idx) ? 'text-green-700' : 'text-gray-500'">
                                        {{ row['Place Name'] || '—' }}
                                    </span>
                                    <span v-if="isInRange(idx)" class="ml-2 text-green-500 font-bold shrink-0">✓</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div v-if="fileName && allRows.length === 0"
                        class="mt-3 flex items-center gap-2 text-sm text-red-600 font-semibold bg-red-50 border border-red-200 rounded-lg px-4 py-2">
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
                        <!-- ✅ Native browser file picker — no Electron needed -->
                        <label class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer"
                            :class="{ 'opacity-50 pointer-events-none': loading }">
                            <i class="fas fa-image mr-2"></i> Select File
                            <input type="file" accept="image/*,video/mp4" class="hidden"
                                @change="handleMediaSelect" :disabled="loading" />
                        </label>
                        <span v-if="mediaFile" class="text-xs text-green-600 font-mono truncate max-w-[200px]">
                            {{ mediaFile.name }}
                        </span>
                        <button v-if="mediaFile" @click="mediaFile = null" class="text-red-500 hover:text-red-700">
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
                <div class="bg-gray-50 border rounded-lg p-3 max-h-48 overflow-y-auto font-mono" ref="logsContainer">
                    <div v-for="(log, idx) in logs" :key="idx"
                        :class="log.success ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50'"
                        class="text-xs flex justify-between border-b border-gray-100 py-1.5 px-2 rounded mb-1 last:mb-0">
                        <span class="flex items-center gap-2">
                            <i :class="log.success ? 'fas fa-check-circle text-green-500' : 'fas fa-times-circle text-red-400'"></i>
                            {{ log.phone }}
                        </span>
                        <span class="font-bold uppercase shrink-0">{{ log.status }}</span>
                    </div>
                </div>
            </div>

            <button @click="startProcess"
                class="w-full py-3 mt-4 bg-green-600 text-white font-semibold rounded-lg shadow hover:bg-green-700 transition duration-300 disabled:opacity-50"
                :disabled="!canProceed || loading">
                <i class="fas fa-paper-plane mr-2"></i>
                {{ loading ? `Processing... (${processedCount}/${totalTargetCount})` : "Verify & Send Messages" }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, nextTick } from "vue";
import * as XLSX from "xlsx";

/* ── STATE ── */
const manualPhoneInput = ref("");
const messageBody = ref("");
const allRows = ref([]);
const loading = ref(false);
const isWhatsAppReady = ref(false);
const showQR = ref(false);
const isDragOver = ref(false);
const fileName = ref("");
const processedCount = ref(0);
const totalTargetCount = ref(0);
const currentStatus = ref("Ready");
const logs = ref([]);
const fileInput = ref(null);
const logsContainer = ref(null);
const mediaFile = ref(null);
const campaignResult = ref(null);
const startRow = ref(1);
const endRow = ref(1);
const originalWorkbookData = ref(null);

/* ── SIMULATION CONFIG ── */
const SUCCESS_RATE = 0.88;       // 88% success
const DELAY_MIN_MS = 350;
const DELAY_MAX_MS = 800;

const FAILURE_REASONS = [
    'Not on WhatsApp',
    'Message failed to deliver',
    'Number invalid',
    'Connection timeout',
    'Account restricted',
];

/* ── COMPUTED ── */
const selectedCount = computed(() => {
    const s = Math.max(1, startRow.value);
    const e = Math.min(allRows.value.length, endRow.value);
    return Math.max(0, e - s + 1);
});

const canProceed = computed(() => {
    const hasNumbers = manualPhoneInput.value.trim().length > 5 || selectedCount.value > 0;
    const hasMessage = messageBody.value.trim().length > 0 || mediaFile.value !== null;
    return hasNumbers && hasMessage;
});

/* ── HELPERS ── */
function isInRange(idx) {
    return idx >= startRow.value - 1 && idx <= endRow.value - 1;
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function randomDelay() {
    return DELAY_MIN_MS + Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS);
}

function simulateSend(phone) {
    const isSuccess = Math.random() < SUCCESS_RATE;
    const status = isSuccess
        ? 'Sent Successfully'
        : FAILURE_REASONS[Math.floor(Math.random() * FAILURE_REASONS.length)];
    return { phone, status, success: isSuccess };
}

async function scrollLogsToTop() {
    await nextTick();
    if (logsContainer.value) logsContainer.value.scrollTop = 0;
}

function goBack() {
    window.history.back();
}

/* ── MEDIA ── */
function handleMediaSelect(e) {
    const file = e.target.files[0];
    if (file) mediaFile.value = { name: file.name };
}

/* ── EXCEL ── */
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
    reader.onload = (ev) => {
        const data = new Uint8Array(ev.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);
        originalWorkbookData.value = rows;
        allRows.value = rows.filter(r => {
            const n = String(r['Phone Number'] || '').trim();
            return n.length > 5;
        });
        startRow.value = 1;
        endRow.value = allRows.value.length;
    };
    reader.readAsArrayBuffer(file);
}

/* ── SAVE RESULTS ── */
function saveResultsAsExcel() {
    if (!originalWorkbookData.value || !campaignResult.value) return;
    const resultMap = {};
    logs.value.forEach(log => {
        resultMap[log.phone.replace(/\D/g, '')] = log.success;
    });
    const enriched = originalWorkbookData.value.map(row => {
        const phone = String(row['Phone Number'] || '').replace(/\D/g, '');
        const sentStatus = phone in resultMap ? (resultMap[phone] ? 'TRUE' : 'FALSE') : '';
        return { ...row, Sent: sentStatus };
    });
    const ws = XLSX.utils.json_to_sheet(enriched);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Results');
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
    XLSX.writeFile(wb, `campaign_results_${ts}.xlsx`);
}

/* ── SIMULATE QR SCAN ── */
function simulateScan() {
    showQR.value = false;
    isWhatsAppReady.value = true;
    loading.value = true;
    currentStatus.value = "Connected! Sending messages...";
    runSendLoop();
}

/* ── MAIN PROCESS ── */
let pendingNumbers = [];

async function startProcess() {
    if (startRow.value > endRow.value) {
        alert("Start Row must be less than or equal to End Row.");
        return;
    }

    const selectedRows = allRows.value.slice(startRow.value - 1, endRow.value);
    const excelNumbers = selectedRows
        .map(r => String(r['Phone Number'] || '').replace(/\D/g, ''))
        .filter(n => n.length > 5);

    const manualNumbers = manualPhoneInput.value
        .split("\n").map(n => n.replace(/\D/g, '')).filter(n => n.length > 5);

    const finalNumbers = [...new Set([...manualNumbers, ...excelNumbers])];

    if (finalNumbers.length === 0) {
        alert("Please provide at least one valid phone number.");
        return;
    }

    // Reset
    loading.value = true;
    campaignResult.value = null;
    logs.value = [];
    processedCount.value = 0;
    totalTargetCount.value = finalNumbers.length;
    pendingNumbers = finalNumbers;
    isWhatsAppReady.value = false;

    // ── Phase 1: Simulate browser launch ──
    currentStatus.value = "Starting WhatsApp Browser...";
    await sleep(1500);

    currentStatus.value = "Loading WhatsApp Web...";
    await sleep(1200);

    // ── Phase 2: Show simulated QR code ──
    currentStatus.value = "Scan the QR code to connect";
    loading.value = false;
    showQR.value = true;

    // Auto-scan after 3 seconds for smooth demo recording
    setTimeout(() => {
        if (showQR.value) simulateScan();
    }, 3000);
}

/* ── SEND LOOP (runs after QR scan) ── */
async function runSendLoop() {
    await sleep(800);

    for (let i = 0; i < pendingNumbers.length; i++) {
        const phone = pendingNumbers[i];
        currentStatus.value = `Sending to ${phone}...`;

        await sleep(randomDelay());

        const result = simulateSend(phone);
        processedCount.value = i + 1;

        logs.value.unshift({
            phone: result.phone,
            status: result.status,
            success: result.success,
        });
        await scrollLogsToTop();
    }

    // ── Wrap up ──
    currentStatus.value = "Finalizing...";
    await sleep(1000);

    const sent = logs.value.filter(l => l.success).length;
    const failed = logs.value.filter(l => !l.success).length;
    campaignResult.value = { total: logs.value.length, sent, failed };

    loading.value = false;
    isWhatsAppReady.value = false;
    showQR.value = false;
    currentStatus.value = "Finished";

    manualPhoneInput.value = "";
    messageBody.value = "";
    mediaFile.value = null;
    if (fileInput.value) fileInput.value.value = '';
}
</script>

<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #25d366;
    padding: 8px;
    transition: background-color 0.3s ease;
    z-index: 100;
    cursor: pointer;
}
.back-icon:hover { background-color: #128c7e; }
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