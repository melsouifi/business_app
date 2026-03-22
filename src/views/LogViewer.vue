<template>
    <div class="min-h-screen bg-gray-900 text-green-400 font-mono p-6">

        <!-- Header -->
        <div class="flex items-center justify-between mb-6">
            <div class="flex items-center gap-4">
                <router-link to="/home"
                    class="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm transition">
                    ← Back
                </router-link>
                <h1 class="text-xl font-bold text-white">App Log Viewer</h1>
            </div>
            <div class="flex gap-3">
                <button @click="testLog"
                    class="bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition">
                    🧪 Write Test Log
                </button>
                <button @click="loadLog"
                    class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition">
                    🔄 Refresh
                </button>
                <button @click="openFolder"
                    class="bg-green-700 hover:bg-green-800 text-white px-4 py-2 rounded-lg text-sm font-semibold transition">
                    📁 Open Folder
                </button>
                <button @click="clearDisplay"
                    class="bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded-lg text-sm font-semibold transition">
                    🗑 Clear View
                </button>
            </div>
        </div>

        <!-- Log path -->
        <div class="bg-gray-800 rounded-lg px-4 py-2 mb-4 flex items-center justify-between">
            <span class="text-xs text-gray-400">Log file: <span class="text-yellow-400">{{ logPath }}</span></span>
            <span class="text-xs text-gray-500">{{ totalLines }} total lines — showing last 200</span>
        </div>

        <!-- Status message -->
        <div v-if="statusMsg"
            class="mb-4 px-4 py-2 rounded-lg text-sm font-semibold"
            :class="statusMsg.startsWith('✅') ? 'bg-green-900 text-green-300' : 'bg-yellow-900 text-yellow-300'">
            {{ statusMsg }}
        </div>

        <!-- Filter bar -->
        <div class="flex gap-3 mb-4">
            <input v-model="filterText" type="text" placeholder="Filter logs... (e.g. whatsapp, error, chrome)"
                class="flex-1 bg-gray-800 border border-gray-600 text-green-300 placeholder-gray-500 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-green-500" />
            <select v-model="filterLevel"
                class="bg-gray-800 border border-gray-600 text-green-300 rounded-lg px-3 py-2 text-sm focus:outline-none">
                <option value="">All Levels</option>
                <option value="[error]">Errors Only</option>
                <option value="[warn]">Warnings</option>
                <option value="[info]">Info</option>
            </select>
            <button @click="filterText = ''; filterLevel = ''"
                class="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm transition">
                Clear Filter
            </button>
        </div>

        <!-- Log display -->
        <div ref="logBox"
            class="bg-gray-950 border border-gray-700 rounded-xl p-4 h-[60vh] overflow-y-auto text-xs leading-6 whitespace-pre-wrap">
            <div v-if="filteredLines.length === 0" class="text-gray-500 text-center mt-10">
                {{ logContent ? 'No lines match your filter.' : 'Loading...' }}
            </div>
            <div v-for="(line, idx) in filteredLines" :key="idx"
                :class="lineClass(line)"
                class="py-0.5 px-1 rounded hover:bg-gray-800 transition-colors">
                {{ line }}
            </div>
        </div>

        <!-- Bottom bar -->
        <div class="flex justify-between items-center mt-3 text-xs text-gray-500">
            <span>{{ filteredLines.length }} lines shown</span>
            <div class="flex gap-4">
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" v-model="autoRefresh" class="rounded" />
                    <span>Auto-refresh every 3s</span>
                </label>
                <button @click="scrollToBottom"
                    class="text-blue-400 hover:text-blue-300 transition">
                    ↓ Scroll to bottom
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';

const logContent = ref('');
const logPath = ref('');
const totalLines = ref(0);
const filterText = ref('');
const filterLevel = ref('');
const autoRefresh = ref(true);
const statusMsg = ref('');
const logBox = ref(null);
let refreshTimer = null;

/* ── Computed filtered lines ── */
const filteredLines = computed(() => {
    if (!logContent.value) return [];
    let lines = logContent.value.split('\n').filter(l => l.trim());

    if (filterLevel.value) {
        lines = lines.filter(l => l.toLowerCase().includes(filterLevel.value.toLowerCase()));
    }
    if (filterText.value.trim()) {
        const term = filterText.value.toLowerCase();
        lines = lines.filter(l => l.toLowerCase().includes(term));
    }
    return lines;
});

/* ── Line color coding ── */
function lineClass(line) {
    const l = line.toLowerCase();
    if (l.includes('[error]') || l.includes('❌') || l.includes('failed') || l.includes('error')) {
        return 'text-red-400';
    }
    if (l.includes('[warn]') || l.includes('⚠️') || l.includes('warn')) {
        return 'text-yellow-400';
    }
    if (l.includes('✅') || l.includes('ready') || l.includes('sent') || l.includes('success')) {
        return 'text-green-400';
    }
    if (l.includes('===') || l.includes('chrome') || l.includes('whatsapp')) {
        return 'text-blue-400';
    }
    return 'text-gray-300';
}

/* ── Load log ── */
async function loadLog() {
    if (!window.electronAPI) return;
    try {
        const result = await window.electronAPI.readLog();
        logContent.value = result.content;
        logPath.value = result.path;
        totalLines.value = result.totalLines;
    } catch (err) {
        logContent.value = `Error: ${err.message}`;
    }
}

/* ── Test log ── */
async function testLog() {
    if (!window.electronAPI) return;
    const msg = await window.electronAPI.testLog();
    statusMsg.value = '✅ ' + msg;
    await loadLog();
    setTimeout(() => statusMsg.value = '', 4000);
}

/* ── Open folder ── */
async function openFolder() {
    if (!window.electronAPI) return;
    const p = await window.electronAPI.openLogFolder();
    statusMsg.value = `✅ Opened: ${p}`;
    setTimeout(() => statusMsg.value = '', 3000);
}

/* ── Clear display ── */
function clearDisplay() {
    logContent.value = '';
    filterText.value = '';
    filterLevel.value = '';
}

/* ── Scroll ── */
async function scrollToBottom() {
    await nextTick();
    if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight;
}

/* ── Auto refresh ── */
function startAutoRefresh() {
    refreshTimer = setInterval(async () => {
        if (autoRefresh.value) await loadLog();
    }, 3000);
}

onMounted(async () => {
    await loadLog();
    await scrollToBottom();
    startAutoRefresh();
});

onUnmounted(() => {
    if (refreshTimer) clearInterval(refreshTimer);
});
</script>