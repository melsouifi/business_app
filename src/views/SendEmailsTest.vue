<template>
    <div class="back-btn-wrap">
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px" fill="#fff"
            class="back-icon fixed left-8 top-8" @click="goBack">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </div>

    <!-- Loading Overlay -->
    <div v-if="loading" class="fixed inset-0 z-50 bg-white bg-opacity-80 flex flex-col items-center justify-center">
        <div class="loader mb-4"></div>
        <p class="text-lg font-bold text-gray-700 text-center px-4">{{ currentStatus }}</p>
        <p v-if="isSending" class="mt-2 text-sm text-gray-500 font-mono">
            Processed: {{ processedCount }} / {{ totalTargetCount }}
        </p>
        <!-- Live progress bar -->
        <div class="mt-4 w-72 bg-gray-200 rounded-full h-2.5">
            <div class="bg-blue-500 h-2.5 rounded-full transition-all duration-500"
                :style="{ width: totalTargetCount ? (processedCount / totalTargetCount * 100) + '%' : '0%' }">
            </div>
        </div>
    </div>

    <div class="flex flex-col justify-center items-center min-h-screen bg-gray-100 p-6">

        <div class="bg-white rounded-2xl shadow-lg p-8 w-full pointer-events-auto" id="main-box">
            <h1 class="text-3xl font-extrabold mb-2 text-center text-gray-800">Email Bulk Sender</h1>
            <p class="text-center text-sm text-gray-400 mb-8">Send emails to many recipients at once</p>

            <!-- 🟡 DEMO BANNER -->
            <!-- <div class="mb-6 rounded-xl border-2 border-yellow-300 bg-yellow-50 px-5 py-3 flex items-center gap-3">
                <i class="fas fa-flask text-yellow-500 text-lg"></i>
                <div>
                    <p class="text-sm font-bold text-yellow-800">Demo / Simulation Mode</p>
                    <p class="text-xs text-yellow-600">No real emails are sent. Results are randomly simulated for preview.</p>
                </div>
            </div> -->

            <!-- Results Summary Card -->
            <div v-if="campaignResult" class="mb-6 rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
                <div class="flex items-center justify-between mb-3">
                    <h3 class="text-lg font-bold text-blue-800">
                        <i class="fas fa-chart-bar mr-2"></i> Campaign Results
                    </h3>
                    <button @click="campaignResult = null" class="text-gray-400 hover:text-gray-600 text-xs">
                        <i class="fas fa-times"></i> Dismiss
                    </button>
                </div>
                <div class="grid grid-cols-3 gap-3 text-center mb-4">
                    <div class="bg-white rounded-lg p-3 border border-blue-200">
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
                    class="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm transition flex items-center justify-center gap-2">
                    <i class="fas fa-file-excel"></i> Save Results as Excel
                </button>
            </div>

            <!-- SMTP Credentials Card (simulated — accepts anything) -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <i class="fas fa-lock text-blue-500"></i>
                        <span class="font-semibold text-gray-700 text-lg">Email Account (SMTP)</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span v-if="credentialsSaved"
                            class="text-xs text-green-600 font-semibold bg-green-50 border border-green-200 px-2 py-1 rounded-full">
                            <i class="fas fa-check-circle mr-1"></i> Saved
                        </span>
                        <button v-if="credentialsSaved && !editingCredentials" @click="editingCredentials = true"
                            class="text-xs text-blue-600 hover:text-blue-800 font-semibold border border-blue-200 px-3 py-1 rounded-full transition">
                            <i class="fas fa-edit mr-1"></i> Change
                        </button>
                    </div>
                </div>
                <div class="p-6">
                    <!-- Saved display -->
                    <div v-if="credentialsSaved && !editingCredentials" class="bg-gray-50 rounded-lg p-4">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                                <i class="fas fa-envelope text-blue-500"></i>
                            </div>
                            <div>
                                <p class="font-semibold text-gray-800">{{ credentials.user }}</p>
                                <p class="text-xs text-gray-400">{{ credentials.host }} : {{ credentials.port }}</p>
                            </div>
                        </div>
                    </div>

                    <!-- Credentials form -->
                    <div v-if="!credentialsSaved || editingCredentials" class="space-y-4">
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-xs font-semibold text-gray-600 mb-1">SMTP Host</label>
                                <input v-model="credentials.host" type="text" placeholder="smtp.gmail.com"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none" />
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-gray-600 mb-1">Port</label>
                                <input v-model.number="credentials.port" type="number" placeholder="587"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none" />
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Email Address</label>
                            <input v-model="credentials.user" type="email" placeholder="you@gmail.com"
                                class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none" />
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Password / App Password</label>
                            <div class="relative">
                                <input v-model="credentials.pass" :type="showPassword ? 'text' : 'password'"
                                    placeholder="••••••••••••"
                                    class="w-full border border-gray-300 rounded-lg p-2 pr-10 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none" />
                                <button @click="showPassword = !showPassword"
                                    class="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 text-xs">
                                    <i :class="showPassword ? 'fas fa-eye-slash' : 'fas fa-eye'"></i>
                                </button>
                            </div>
                            <p class="text-[10px] text-gray-400 mt-1">For Gmail, use an App Password from your Google
                                account security settings.</p>
                        </div>
                        <div class="flex items-center gap-2">
                            <input type="checkbox" v-model="credentials.secure" id="secureCheck" class="rounded" />
                            <label for="secureCheck" class="text-xs text-gray-600">Use SSL (port 465)</label>
                        </div>
                        <div class="flex gap-3">
                            <button @click="saveCredentials"
                                class="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm transition">
                                <i class="fas fa-save mr-2"></i> Save Credentials
                            </button>
                            <button v-if="editingCredentials" @click="editingCredentials = false"
                                class="px-4 py-2 border border-gray-300 text-gray-600 hover:bg-gray-50 font-semibold rounded-lg text-sm transition">
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Recipients — Manual -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Enter Email Addresses (one per
                    line)</label>
                <textarea v-model="manualEmailInput" rows="3"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-300 focus:outline-none resize-none"
                    placeholder="e.g. john@example.com&#10;jane@company.com&#10;sales@business.com"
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
                        :class="{ 'bg-blue-500 border-blue-500 text-white': isDragOver }"
                        @dragover.prevent="isDragOver = true" @dragleave.prevent="isDragOver = false"
                        @drop.prevent="handleFileDrop" @click="fileInput.click()"
                        :style="{ minHeight: '100px' }">
                        <h5 class="text-lg font-semibold">
                            {{ isDragOver ? 'Drop it here!' : (fileName || 'Drag & Drop Excel file or click to upload')
                            }}
                        </h5>
                        <p class="text-xs mt-1 opacity-60">Accepted columns: "Email 1", "Email 2", or "Email 3"</p>
                    </div>
                    <input type="file" ref="fileInput" accept=".xlsx, .xls" class="hidden"
                        @change="handleFileSelect" :disabled="loading" />

                    <div v-if="allRows.length > 0" class="mt-4">
                        <div
                            class="flex items-center gap-2 text-sm text-green-700 font-semibold bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-3">
                            <i class="fas fa-check-circle"></i>
                            {{ allRows.length }} email{{ allRows.length !== 1 ? 's' : '' }} detected in <span
                                class="font-mono ml-1">{{ fileName }}</span>
                        </div>

                        <!-- Row range selector -->
                        <div class="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-3">
                            <p class="text-xs font-bold text-gray-600 uppercase tracking-wide mb-3">Select Row Range to
                                Send</p>
                            <div class="flex items-center gap-4">
                                <div class="flex-1">
                                    <label class="block text-xs text-gray-500 mb-1">Start Row</label>
                                    <input type="number" v-model.number="startRow" :min="1" :max="allRows.length"
                                        class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none"
                                        :disabled="loading" />
                                </div>
                                <div class="flex-1">
                                    <label class="block text-xs text-gray-500 mb-1">End Row</label>
                                    <input type="number" v-model.number="endRow" :min="1" :max="allRows.length"
                                        class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-300 focus:outline-none"
                                        :disabled="loading" />
                                </div>
                                <div class="flex-1 bg-blue-50 border border-blue-200 rounded-lg p-2 text-center">
                                    <p class="text-xs text-blue-500 font-semibold">Will Send</p>
                                    <p class="text-lg font-bold text-blue-700">{{ selectedCount }}</p>
                                    <p class="text-xs text-blue-400">emails</p>
                                </div>
                            </div>
                        </div>

                        <!-- Preview list -->
                        <div class="bg-white border border-gray-200 rounded-xl overflow-hidden">
                            <div
                                class="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                                <div
                                    class="flex items-center gap-4 text-xs font-bold text-gray-500 uppercase tracking-wide">
                                    <span class="w-8 shrink-0">#</span>
                                    <span class="w-48 shrink-0">Email</span>
                                    <span>Place Name</span>
                                </div>
                                <span class="text-xs text-gray-400">{{ allRows.length }} total</span>
                            </div>
                            <div class="max-h-48 overflow-y-auto">
                                <div v-for="(row, idx) in allRows" :key="idx"
                                    class="flex items-center px-4 py-2 text-xs border-b border-gray-100 last:border-0"
                                    :class="isInRange(idx) ? 'bg-blue-50 text-blue-800' : 'text-gray-400'">
                                    <span class="w-8 font-mono text-gray-400 mr-3 shrink-0">{{ idx + 1 }}</span>
                                    <span class="font-mono font-semibold w-48 shrink-0 truncate">{{ getEmail(row)
                                        }}</span>
                                    <span class="truncate flex-1"
                                        :class="isInRange(idx) ? 'text-blue-600' : 'text-gray-400'">
                                        {{ row['Place Name'] || '—' }}
                                    </span>
                                    <span v-if="isInRange(idx)"
                                        class="ml-2 text-blue-500 text-xs font-bold shrink-0">✓</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div v-if="fileName && allRows.length === 0"
                        class="mt-3 flex items-center gap-2 text-sm text-red-600 font-semibold bg-red-50 border border-red-200 rounded-lg px-4 py-2">
                        <i class="fas fa-exclamation-circle"></i>
                        No valid emails found. Make sure a column is named "Email 1", "Email 2", or "Email 3".
                    </div>
                </div>
            </div>

            <!-- Attachment -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg">Attach File (Optional)</span>
                    <i class="fas fa-paperclip text-blue-500 text-xl"></i>
                </div>
                <div class="p-6">
                    <div class="flex items-center gap-4">
                        <!-- ✅ Use native file input for demo — no Electron needed -->
                        <label
                            class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer"
                            :class="{ 'opacity-50 pointer-events-none': loading }">
                            <i class="fas fa-paperclip mr-2"></i> Select File
                            <input type="file" class="hidden" @change="handleAttachmentSelect" :disabled="loading" />
                        </label>
                        <span v-if="attachmentFile" class="text-xs text-green-600 font-mono truncate max-w-[200px]">
                            {{ attachmentFile.name }}
                        </span>
                        <button v-if="attachmentFile" @click="attachmentFile = null"
                            class="text-red-500 hover:text-red-700">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <p class="text-[10px] text-gray-400 mt-2 italic">Any file type supported.</p>
                </div>
            </div>

            <!-- Subject -->
            <div class="mb-4">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Subject</label>
                <input v-model="emailSubject" type="text"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-300 focus:outline-none"
                    placeholder="Your email subject..." :disabled="loading" />
            </div>

            <!-- Message Body -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Message Body</label>
                <textarea v-model="messageBody" rows="6"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-300 focus:outline-none font-mono text-sm"
                    placeholder="Type your email message here... HTML is supported." :disabled="loading"></textarea>
                <p class="text-[10px] text-gray-400 mt-1">HTML formatting is supported (e.g. &lt;b&gt;bold&lt;/b&gt;,
                    &lt;br&gt;).</p>
            </div>

            <!-- Logs -->
            <div v-if="logs.length" class="mb-6">
                <h3 class="text-lg font-bold mb-3 text-gray-700">Transmission Logs</h3>
                <div class="bg-gray-50 border rounded-lg p-3 max-h-52 overflow-y-auto font-mono" ref="logsContainer">
                    <div v-for="(log, idx) in logs" :key="idx"
                        :class="log.success ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50'"
                        class="text-xs flex justify-between border-b border-gray-100 py-1.5 px-2 rounded mb-1 last:border-0 last:mb-0">
                        <span class="truncate mr-4 flex items-center gap-2">
                            <i :class="log.success ? 'fas fa-check-circle text-green-500' : 'fas fa-times-circle text-red-400'"></i>
                            {{ log.email }}
                        </span>
                        <span class="font-bold uppercase shrink-0">{{ log.status }}</span>
                    </div>
                </div>
            </div>

            <button @click="startProcess"
                class="w-full py-3 mt-4 bg-blue-600 text-white font-semibold rounded-lg shadow hover:bg-blue-700 transition duration-300 disabled:opacity-50"
                :disabled="!canProceed || loading">
                <i class="fas fa-paper-plane mr-2"></i>
                {{ loading ? `Sending... (${processedCount}/${totalTargetCount})` : "Send Emails" }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, nextTick } from "vue";
import * as XLSX from "xlsx";

/* ── STATE ── */
const manualEmailInput = ref("");
const emailSubject = ref("");
const messageBody = ref("");
const allRows = ref([]);
const loading = ref(false);
const isSending = ref(false);
const isDragOver = ref(false);
const fileName = ref("");
const processedCount = ref(0);
const totalTargetCount = ref(0);
const currentStatus = ref("Ready");
const logs = ref([]);
const fileInput = ref(null);
const logsContainer = ref(null);
const attachmentFile = ref(null);
const campaignResult = ref(null);
const startRow = ref(1);
const endRow = ref(1);
const originalWorkbookData = ref(null);
const showPassword = ref(false);
const credentialsSaved = ref(false);
const editingCredentials = ref(false);

const credentials = ref({
    host: 'smtp.gmail.com',
    port: 587,
    user: '',
    pass: '',
    secure: false,
});

/* ── SIMULATION CONFIG ──
   ~85% success rate — tweak successRate to adjust */
const SUCCESS_RATE = 0.85;
const DELAY_MIN_MS = 400;   // min delay between sends (ms) — keep realistic for demo
const DELAY_MAX_MS = 900;   // max delay

const FAILURE_REASONS = [
    'Mailbox not found',
    'Connection timeout',
    'Recipient rejected',
    'Spam filter blocked',
    'Invalid address',
];

/* ── COMPUTED ── */
const selectedCount = computed(() => {
    const s = Math.max(1, startRow.value);
    const e = Math.min(allRows.value.length, endRow.value);
    return Math.max(0, e - s + 1);
});

const canProceed = computed(() => {
    const hasEmails = manualEmailInput.value.trim().length > 5 || selectedCount.value > 0;
    const hasSubject = emailSubject.value.trim().length > 0;
    const hasMessage = messageBody.value.trim().length > 0;
    const hasCreds = credentialsSaved.value;
    return hasEmails && hasSubject && hasMessage && hasCreds && !editingCredentials.value;
});

/* ── HELPERS ── */
function isInRange(idx) {
    return idx >= startRow.value - 1 && idx <= endRow.value - 1;
}

function getEmail(row) {
    for (const key of Object.keys(row)) {
        const normalized = key.trim().toLowerCase().replace(/\s+/g, '');
        if (['email1', 'email2', 'email3'].includes(normalized)) {
            const val = String(row[key] || '').trim();
            if (val.includes('@')) return val;
        }
    }
    return '';
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function randomDelay() {
    return DELAY_MIN_MS + Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS);
}

function simulateSend(email) {
    // Deterministically fail some — weighted random
    const isSuccess = Math.random() < SUCCESS_RATE;
    const status = isSuccess
        ? 'Sent Successfully'
        : FAILURE_REASONS[Math.floor(Math.random() * FAILURE_REASONS.length)];
    return { email, status, success: isSuccess };
}

async function scrollLogsToTop() {
    await nextTick();
    if (logsContainer.value) logsContainer.value.scrollTop = 0;
}

/* ── CREDENTIALS (simulated — just saves locally in memory) ── */
function saveCredentials() {
    if (!credentials.value.host || !credentials.value.user || !credentials.value.pass) {
        alert("Please fill in all credential fields.");
        return;
    }
    // ✅ No real save needed — just mark as saved for the demo
    credentialsSaved.value = true;
    editingCredentials.value = false;
}

function goBack() {
    window.history.back();
}

/* ── ATTACHMENT (browser native file picker) ── */
function handleAttachmentSelect(e) {
    const file = e.target.files[0];
    if (file) attachmentFile.value = { name: file.name };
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
        allRows.value = rows.filter(r => getEmail(r) !== '');
        startRow.value = 1;
        endRow.value = allRows.value.length;
    };
    reader.readAsArrayBuffer(file);
}

/* ── SAVE RESULTS ── */
function saveResultsAsExcel() {
    if (!originalWorkbookData.value || !campaignResult.value) return;
    const resultMap = {};
    logs.value.forEach(log => { resultMap[log.email] = log.success; });
    const enriched = originalWorkbookData.value.map(row => {
        const email = getEmail(row);
        const sentStatus = email in resultMap ? (resultMap[email] ? 'TRUE' : 'FALSE') : '';
        return { ...row, Sent: sentStatus };
    });
    const ws = XLSX.utils.json_to_sheet(enriched);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Results');
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `email_results_${ts}.xlsx`);
}

/* ── MAIN SIMULATION ── */
async function startProcess() {
    const selectedRows = allRows.value.slice(startRow.value - 1, endRow.value);
    const excelEmails = selectedRows.map(r => getEmail(r)).filter(e => e !== '');
    const manualEmails = manualEmailInput.value.split("\n").map(e => e.trim()).filter(e => e.includes('@'));
    const finalEmails = [...new Set([...manualEmails, ...excelEmails])];

    if (finalEmails.length === 0) {
        alert("Please provide at least one valid email address.");
        return;
    }

    // Reset state
    loading.value = true;
    isSending.value = true;
    campaignResult.value = null;
    logs.value = [];
    processedCount.value = 0;
    totalTargetCount.value = finalEmails.length;

    // ── Phase 1: Simulate SMTP connection (1.5s) ──
    currentStatus.value = "Connecting to SMTP server...";
    await sleep(1500);

    currentStatus.value = "Verifying credentials...";
    await sleep(1000);

    currentStatus.value = "Connected! Sending messages...";
    await sleep(500);

    // ── Phase 2: Send each email with random result ──
    for (let i = 0; i < finalEmails.length; i++) {
        const email = finalEmails[i];
        currentStatus.value = `Sending to ${email}...`;

        await sleep(randomDelay());

        const result = simulateSend(email);
        processedCount.value = i + 1;

        // Add to top of logs
        logs.value.unshift({
            email: result.email,
            status: result.status,
            success: result.success,
        });
        await scrollLogsToTop();
    }

    // ── Phase 3: Wrap up ──
    currentStatus.value = "Finalizing...";
    await sleep(800);

    const sent = logs.value.filter(l => l.success).length;
    const failed = logs.value.filter(l => !l.success).length;

    campaignResult.value = {
        total: logs.value.length,
        sent,
        failed,
    };

    loading.value = false;
    isSending.value = false;
    currentStatus.value = "Finished";

    // Clear inputs after send
    emailSubject.value = "";
    messageBody.value = "";
    attachmentFile.value = null;
    manualEmailInput.value = "";
    if (fileInput.value) fileInput.value.value = '';
}
</script>

<style scoped>
.back-icon {
    border-radius: 50%;
    background-color: #3b82f6;
    padding: 8px;
    transition: background-color 0.3s ease;
    z-index: 100;
    cursor: pointer;
}
.back-icon:hover { background-color: #1d4ed8; }
.loader {
    border: 6px solid #f3f3f3;
    border-top: 6px solid #3b82f6;
    border-radius: 50%;
    width: 50px;
    height: 50px;
    animation: spin 1s linear infinite;
}
@keyframes spin { 100% { transform: rotate(360deg); } }
#main-box { max-width: 38rem !important; min-width: 38rem !important; }
</style>