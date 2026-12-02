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
            <div v-if="campaignResult" class="mb-6 rounded-xl border-2 p-5" :class="campaignResultCardClass">
                <div class="flex items-center justify-between mb-3">
                    <h3 class="text-lg font-bold" :class="campaignResultTitleClass">
                        <i class="fas mr-2" :class="campaignResultIconClass"></i> {{ campaignResultTitle }}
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
                    class="w-full py-2 text-white font-semibold rounded-lg text-sm transition flex items-center justify-center gap-2"
                    :class="campaignResultSaveButtonClass">
                    <i class="fas fa-file-excel"></i> Save Results as Excel
                </button>
            </div>

            <!-- Previous Chats -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                        <span class="font-semibold text-gray-700 text-lg">Previous Chats, Groups & Lists</span>
                        <p class="text-xs text-gray-400 mt-1">
                            {{ previousChats.length ? `${previousChats.length} chats loaded` : 'Connect to load chats' }}
                        </p>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <button @click="loadPreviousChats"
                            class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
                            :disabled="loading || previousChatsLoading">
                            <i class="fas fa-sync mr-2" :class="{ 'fa-spin': previousChatsLoading }"></i>
                            {{ previousChats.length ? 'Refresh Chats' : 'Connect & Load' }}
                        </button>
                        <button v-if="isWhatsAppReady" @click="disconnectWhatsApp"
                            class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
                            :disabled="loading || previousChatsLoading">
                            <i class="fas fa-power-off mr-2"></i> Disconnect
                        </button>
                        <button @click="exportPreviousChatContacts"
                            class="bg-blue-50 hover:bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
                            :disabled="!previousChats.length || previousChatsLoading">
                            <i class="fas fa-file-export mr-2"></i> Export Contacts
                        </button>
                    </div>
                </div>

                <div class="p-6">
                    <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div class="relative flex-1">
                            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 text-sm"></i>
                            <input v-model="previousChatsSearch"
                                class="w-full border border-gray-300 rounded-lg py-2 pl-9 pr-3 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                placeholder="Search name, phone, or last message"
                                :disabled="previousChatsLoading" />
                        </div>
                        <div class="flex items-center gap-2 text-xs font-semibold text-gray-500">
                            <span>{{ selectedPreviousChatCount }} selected</span>
                            <button @click="selectVisiblePreviousChats"
                                class="text-green-700 hover:text-green-800 disabled:opacity-40"
                                :disabled="!hasSelectableVisibleChats">
                                Select visible
                            </button>
                            <button @click="clearPreviousChatSelection"
                                class="text-red-500 hover:text-red-700 disabled:opacity-40"
                                :disabled="selectedPreviousChatCount === 0">
                                Clear
                            </button>
                        </div>
                    </div>

                    <div v-if="previousChats.length" class="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-3">
                        <div class="flex items-center justify-between gap-3 flex-wrap">
                            <span class="text-xs font-bold text-gray-500 uppercase tracking-wide">Select all</span>
                            <span class="text-[11px] text-gray-400">{{ sendablePreviousChatCount }} sendable chats</span>
                        </div>
                        <div class="mt-2 flex flex-wrap gap-2">
                            <label
                                class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-green-200 bg-white text-green-700 hover:bg-green-50 text-xs font-bold transition"
                                :class="(!sendablePreviousChatCount || loading) ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'">
                                <input type="checkbox"
                                    class="accent-green-600"
                                    :checked="allPreviousChatsSelected"
                                    :indeterminate="allPreviousChatsPartiallySelected"
                                    :disabled="!sendablePreviousChatCount || loading"
                                    @change="toggleAllPreviousChats" />
                                <span>All chats</span>
                                <span class="opacity-70">{{ sendablePreviousChatCount }}</span>
                            </label>
                            <label v-for="list in namedPreviousChatLists" :key="list.name"
                                class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-amber-200 bg-white text-amber-700 hover:bg-amber-50 text-xs font-bold transition"
                                :class="(!list.sendableCount || loading) ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'">
                                <input type="checkbox"
                                    class="accent-amber-500"
                                    :checked="isPreviousChatListSelected(list.name)"
                                    :indeterminate="isPreviousChatListPartiallySelected(list.name)"
                                    :disabled="!list.sendableCount || loading"
                                    @change="togglePreviousChatsByList(list.name)" />
                                <span>{{ list.name }}</span>
                                <span class="opacity-70">{{ list.sendableCount }}</span>
                            </label>
                        </div>
                    </div>

                    <div class="mt-4 flex flex-wrap gap-2">
                        <button v-for="filter in previousChatFilters" :key="filter.value"
                            @click="previousChatsFilter = filter.value"
                            class="px-3 py-1.5 rounded-full border text-xs font-bold transition"
                            :class="previousChatsFilter === filter.value ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-green-300'">
                            {{ filter.label }}
                            <span class="ml-1 opacity-75">{{ filter.count || 0 }}</span>
                        </button>
                    </div>

                    <div v-if="previousChats.length" class="mt-4 bg-gray-50 border border-gray-200 rounded-xl p-4">
                        <div class="flex items-center justify-between gap-3 flex-wrap mb-3">
                            <p class="text-xs font-bold text-gray-600 uppercase tracking-wide">Select Previous Chat Range</p>
                            <span class="text-[11px] text-gray-400">{{ previousChatRangeTotal }} visible chats</span>
                        </div>
                        <div class="flex flex-col gap-3 md:flex-row md:items-end">
                            <div class="flex-1">
                                <label class="block text-xs text-gray-500 mb-1">From #</label>
                                <input type="number" v-model.number="previousChatRangeStart" :min="1" :max="previousChatRangeMax"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                    :disabled="loading || !previousChatRangeTotal" />
                            </div>
                            <div class="flex-1">
                                <label class="block text-xs text-gray-500 mb-1">To #</label>
                                <input type="number" v-model.number="previousChatRangeEnd" :min="1" :max="previousChatRangeMax"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                    :disabled="loading || !previousChatRangeTotal" />
                            </div>
                            <div class="flex-1 bg-blue-50 border border-blue-200 rounded-lg p-2 text-center">
                                <p class="text-xs text-blue-500 font-semibold">Will Select</p>
                                <p class="text-lg font-bold text-blue-700">{{ previousChatRangeSendableCount }}</p>
                                <p class="text-xs text-blue-400">chats</p>
                            </div>
                            <button @click="selectPreviousChatRange"
                                class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
                                :disabled="loading || !previousChatRangeSendableCount">
                                Select Range
                            </button>
                        </div>
                    </div>

                    <div v-if="previousChatsError" class="mt-4 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 md:flex-row md:items-start md:justify-between">
                        <div class="flex min-w-0 items-start gap-2">
                        <i class="fas fa-exclamation-circle mt-0.5 shrink-0"></i>
                            <span>{{ previousChatsError }}</span>
                        </div>
                        <div class="flex shrink-0 items-center gap-2">
                            <button @click="loadPreviousChats"
                                class="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                                :disabled="loading || previousChatsLoading">
                                Retry
                            </button>
                            <button @click="openWhatsAppWeb"
                                class="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-700 transition hover:bg-red-100">
                                Open WhatsApp Web
                            </button>
                        </div>
                    </div>

                    <div v-if="previousChatsLoading" class="mt-4 border border-gray-200 rounded-xl p-5 text-center text-sm text-gray-500">
                        <i class="fas fa-circle-notch fa-spin mr-2 text-green-500"></i>
                        Loading chats...
                    </div>

                    <div v-else-if="previousChats.length" class="mt-4 border border-gray-200 rounded-xl overflow-hidden">
                        <div class="hidden md:grid grid-cols-[4.5rem_minmax(0,1.6fr)_7rem_minmax(0,1fr)_8rem] gap-3 px-4 py-2 bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wide">
                            <span>#</span>
                            <span>Chat</span>
                            <span>Type</span>
                            <span>Last Message</span>
                            <span>Last Active</span>
                        </div>

                        <div v-if="filteredPreviousChats.length" class="max-h-72 overflow-y-auto divide-y divide-gray-100">
                            <label v-for="(chat, idx) in filteredPreviousChats" :key="chat.id"
                                class="grid md:grid-cols-[4.5rem_minmax(0,1.6fr)_7rem_minmax(0,1fr)_8rem] gap-3 px-4 py-3 text-sm items-start transition"
                                :class="chat.sendable ? 'hover:bg-green-50 cursor-pointer' : 'bg-gray-50 text-gray-400'">
                                <div class="flex items-center gap-2">
                                    <input type="checkbox"
                                        class="accent-green-600"
                                        :checked="isPreviousChatSelected(chat.id)"
                                        :disabled="!chat.sendable || loading"
                                        @change="togglePreviousChat(chat)" />
                                    <span class="font-mono text-xs text-gray-400">{{ idx + 1 }}</span>
                                </div>
                                <div class="min-w-0">
                                    <div class="font-semibold text-gray-800 truncate" :title="chat.name">{{ chat.name }}</div>
                                    <div class="text-xs text-gray-400 font-mono truncate" :title="chat.phone || chat.id">
                                        {{ chat.phone || chat.id }}
                                    </div>
                                    <div v-if="chat.unreadCount" class="mt-1 inline-flex items-center px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold">
                                        {{ chat.unreadCount }} unread
                                    </div>
                                </div>
                                <div class="min-w-0">
                                    <span class="inline-flex w-fit px-2 py-1 rounded-full text-[10px] font-bold uppercase"
                                        :class="chatTypeClass(chat.type)">
                                        {{ chatTypeLabel(chat.type) }}
                                    </span>
                                    <div v-if="chatListLabel(chat)" class="mt-1 truncate text-[10px] font-semibold text-amber-700"
                                        :title="chatListLabel(chat)">
                                        <i class="fas fa-list mr-1"></i>{{ chatListLabel(chat) }}
                                    </div>
                                </div>
                                <div class="text-xs text-gray-500 truncate md:pt-1" :title="chat.lastMessageBody">
                                    {{ chat.lastMessageBody || '-' }}
                                </div>
                                <div class="text-xs text-gray-400 md:pt-1">
                                    {{ formatChatTimestamp(chat.timestamp) }}
                                </div>
                            </label>
                        </div>

                        <div v-else class="p-5 text-center text-sm text-gray-400">
                            No chats match the current filter.
                        </div>
                    </div>

                    <div v-else class="mt-4 border border-dashed border-gray-200 rounded-xl p-5 text-center text-sm text-gray-400">
                        No previous chats loaded.
                    </div>
                </div>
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
                    <span class="font-semibold text-gray-700 text-lg">Attach Files & Media (Optional)</span>
                    <i class="fas fa-paperclip text-blue-500 text-xl"></i>
                </div>
                <div class="p-6">
                    <div class="flex items-center gap-4 flex-wrap">
                        <button @click="openMediaPicker()"
                            class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold transition"
                            :disabled="loading">
                            <i class="fas fa-paperclip mr-2"></i> Add Files
                        </button>
                        <span v-if="mediaFiles.length" class="text-xs text-green-600 font-semibold">
                            {{ mediaFiles.length }} file{{ mediaFiles.length !== 1 ? 's' : '' }} selected
                        </span>
                        <button v-if="mediaFiles.length" @click="clearMedia()"
                            class="text-red-500 hover:text-red-700 text-xs font-semibold">
                            Clear all
                        </button>
                    </div>
                    <div v-if="mediaFiles.length" class="mt-3 border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-36 overflow-y-auto">
                        <div v-for="file in mediaFiles" :key="file.path" class="flex items-center gap-3 px-3 py-2 text-xs">
                            <i class="fas fa-file text-blue-400 shrink-0"></i>
                            <span class="font-mono text-gray-700 truncate flex-1" :title="file.path">{{ file.name }}</span>
                            <button @click="removeMedia(file.path)" class="text-red-500 hover:text-red-700 shrink-0" :disabled="loading">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                    <p class="text-[10px] text-gray-400 mt-2 italic">Supports images, videos, PDFs, and other document files.</p>
                </div>
            </div>

            <!-- Message -->
            <div class="mb-6">
                <label class="block text-sm font-semibold mb-2 text-gray-700">Your Message</label>
                <textarea v-model="messageBody" rows="4"
                    class="w-full border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-green-300 focus:outline-none"
                    placeholder="Type your message here..." :disabled="loading"></textarea>
            </div>

            <!-- Sending Time -->
            <div class="rounded-xl border border-gray-200 shadow-sm bg-white overflow-hidden mb-6">
                <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <span class="font-semibold text-gray-700 text-lg">Sending Time</span>
                    <i class="fas fa-clock text-emerald-500 text-xl"></i>
                </div>
                <div class="p-6">
                    <div class="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
                        <div>
                            <label class="block text-xs text-gray-500 mb-1">Start At</label>
                            <div class="flex gap-2">
                                <input v-model="sendAtLocal" type="datetime-local" :min="minimumScheduleDateTime"
                                    class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                    :disabled="loading" />
                                <button v-if="sendAtLocal" type="button" @click="sendAtLocal = ''"
                                    class="px-3 rounded-lg border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-50"
                                    :disabled="loading">
                                    Now
                                </button>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs text-gray-500 mb-1">Min Delay (sec)</label>
                            <input v-model.number="delayMinSeconds" type="number" min="0" max="86400" step="1"
                                class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                :disabled="loading" />
                        </div>
                        <div>
                            <label class="block text-xs text-gray-500 mb-1">Max Delay (sec)</label>
                            <input v-model.number="delayMaxSeconds" type="number" min="0" max="86400" step="1"
                                class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-green-300 focus:outline-none"
                                :disabled="loading" />
                        </div>
                    </div>
                    <p class="text-[11px] mt-3 font-semibold" :class="sendTimingWarning ? 'text-amber-600' : 'text-gray-500'">
                        {{ sendTimingSummary }}
                    </p>
                </div>
            </div>

            <!-- Logs -->
            <div v-if="logs.length" class="mb-6">
                <h3 class="text-lg font-bold mb-3 text-gray-700">Transmission Logs</h3>
                <div class="bg-gray-50 border rounded-lg p-3 max-h-40 overflow-y-auto font-mono">
                    <div v-for="(log, idx) in logs" :key="idx"
                        :class="log.success ? 'text-green-700' : 'text-red-700'"
                        class="text-xs flex justify-between gap-3 border-b border-gray-200 py-1 last:border-0">
                        <span class="min-w-0">
                            <span class="block truncate">{{ log.name || log.phone || log.chatId }}</span>
                            <span v-if="log.name && (log.phone || log.chatId)" class="block text-[10px] opacity-70 truncate">
                                {{ log.phone || log.chatId }}
                            </span>
                        </span>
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
import { ref, computed, onMounted, watch } from "vue";
import * as XLSX from "xlsx";
import { canUseFeature, getTrialContext, showLimitReached } from "../services/trialUsageService";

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
const mediaFiles = ref([]);
const sendAtLocal = ref("");
const delayMinSeconds = ref(10);
const delayMaxSeconds = ref(20);
const campaignResult = ref(null);
const previousChats = ref([]);
const previousChatsLoading = ref(false);
const previousChatsSearch = ref("");
const previousChatsFilter = ref("all");
const selectedChatIds = ref(new Set());
const previousChatRangeStart = ref(1);
const previousChatRangeEnd = ref(1);
const previousChatsLoadedAt = ref(null);
const previousChatsError = ref("");
const startRow = ref(1);
const endRow = ref(1);

const LIST_FILTER_PREFIX = "list:";
const UNNAMED_LIST_LABEL = "Broadcast lists";

// ✅ Store original workbook data for saving results later
const originalWorkbookData = ref(null);

/* COMPUTED */
const campaignResultTone = computed(() => {
    if (!campaignResult.value) return "success";
    const sent = Number(campaignResult.value.sent || 0);
    const failed = Number(campaignResult.value.failed || 0);
    if (failed > 0 && sent === 0) return "failed";
    if (failed > 0) return "partial";
    return "success";
});

const campaignResultTitle = computed(() => {
    if (campaignResultTone.value === "failed") return "Campaign Failed";
    if (campaignResultTone.value === "partial") return "Campaign Partially Sent";
    return "Campaign Sent";
});

const campaignResultCardClass = computed(() => {
    if (campaignResultTone.value === "failed") return "border-red-300 bg-red-50";
    if (campaignResultTone.value === "partial") return "border-amber-300 bg-amber-50";
    return "border-green-300 bg-green-50";
});

const campaignResultTitleClass = computed(() => {
    if (campaignResultTone.value === "failed") return "text-red-800";
    if (campaignResultTone.value === "partial") return "text-amber-800";
    return "text-green-800";
});

const campaignResultIconClass = computed(() => {
    if (campaignResultTone.value === "failed") return "fa-exclamation-circle";
    if (campaignResultTone.value === "partial") return "fa-exclamation-triangle";
    return "fa-chart-bar";
});

const campaignResultSaveButtonClass = computed(() => {
    if (campaignResultTone.value === "failed") return "bg-red-600 hover:bg-red-700";
    if (campaignResultTone.value === "partial") return "bg-amber-600 hover:bg-amber-700";
    return "bg-green-600 hover:bg-green-700";
});

const minimumScheduleDateTime = computed(() => formatDateTimeLocal(new Date(Date.now() + 60000)));

const sendTimingWarning = computed(() => {
    const raw = String(sendAtLocal.value || "").trim();
    if (!raw) return false;
    const scheduleDate = scheduleDateFromInput(raw);
    return !scheduleDate || scheduleDate.getTime() <= Date.now();
});

const sendTimingSummary = computed(() => {
    const delayRange = normalizedDelayRange();
    const delayText = delayRange.min === delayRange.max
        ? `${delayRange.min}s`
        : `${delayRange.min}-${delayRange.max}s`;
    const rawSchedule = String(sendAtLocal.value || "").trim();
    const scheduleDate = scheduleDateFromInput(rawSchedule);

    if (rawSchedule && !scheduleDate) {
        return "Choose a valid start time.";
    }

    if (scheduleDate) {
        if (scheduleDate.getTime() <= Date.now()) {
            return "Scheduled time has passed. Clear it to send now or choose a future time.";
        }
        return `Scheduled for ${formatScheduleDisplay(scheduleDate)}. Delay between messages: ${delayText}.`;
    }

    return `Starts immediately. Delay between messages: ${delayText}.`;
});

const selectedCount = computed(() => {
    const s = Math.max(1, startRow.value);
    const e = Math.min(allRows.value.length, endRow.value);
    return Math.max(0, e - s + 1);
});

const previousChatCounts = computed(() => {
    const counts = { all: previousChats.value.length, direct: 0, group: 0, list: 0, other: 0 };
    previousChats.value.forEach((chat) => {
        const key = chat.type || "other";
        if (key === "direct" || key === "group" || key === "list" || key === "other") {
            counts[key] = (counts[key] || 0) + 1;
        }
    });
    return counts;
});

const namedPreviousChatLists = computed(() => {
    const lists = new Map();
    previousChats.value.forEach((chat) => {
        chatListNames(chat).forEach((name) => {
            if (!lists.has(name)) lists.set(name, { name, count: 0, sendableCount: 0 });
            const entry = lists.get(name);
            entry.count += 1;
            if (chat.sendable) entry.sendableCount += 1;
        });
    });
    return Array.from(lists.values()).sort((a, b) => a.name.localeCompare(b.name));
});

const previousChatFilters = computed(() => [
    { value: "all", label: "All Chats", count: previousChatCounts.value.all },
    { value: "direct", label: "Chats", count: previousChatCounts.value.direct },
    { value: "group", label: "Groups", count: previousChatCounts.value.group },
    { value: "list", label: "Lists", count: previousChatCounts.value.list },
    { value: "other", label: "Other", count: previousChatCounts.value.other },
    ...namedPreviousChatLists.value.map((list) => ({
        value: listFilterValue(list.name),
        label: list.name,
        count: list.count,
    })),
]);

const filteredPreviousChats = computed(() => {
    const search = previousChatsSearch.value.trim().toLowerCase();
    return previousChats.value.filter((chat) => {
        const activeListFilter = listFilterName(previousChatsFilter.value);
        const typeMatch = previousChatsFilter.value === "all"
            || (activeListFilter ? chatListNames(chat).includes(activeListFilter) : chat.type === previousChatsFilter.value);
        if (!typeMatch) return false;
        if (!search) return true;
        return [chat.name, chat.phone, chat.id, chat.lastMessageBody, chatListLabel(chat)]
            .some((value) => String(value || "").toLowerCase().includes(search));
    });
});

const previousChatRangeTotal = computed(() => filteredPreviousChats.value.length);
const previousChatRangeMax = computed(() => Math.max(1, previousChatRangeTotal.value));

const previousChatRangeSelection = computed(() => {
    const total = previousChatRangeTotal.value;
    if (!total) return { start: 0, end: 0, chats: [] };

    const start = Math.min(normalizeRangeNumber(previousChatRangeStart.value, 1), total);
    const end = Math.min(normalizeRangeNumber(previousChatRangeEnd.value, total), total);
    if (start > end) return { start, end, chats: [] };

    const chats = filteredPreviousChats.value
        .slice(start - 1, end)
        .filter((chat) => chat?.sendable);
    return { start, end, chats };
});

const previousChatRangeSendableCount = computed(() => previousChatRangeSelection.value.chats.length);

const selectedPreviousChats = computed(() => {
    return previousChats.value.filter((chat) => selectedChatIds.value.has(chat.id) && chat.sendable);
});

const selectedPreviousChatCount = computed(() => selectedPreviousChats.value.length);

const sendablePreviousChatCount = computed(() => {
    return previousChats.value.filter((chat) => chat.sendable).length;
});

const allPreviousChatsSelected = computed(() => {
    return areAllChatIdsSelected(sendablePreviousChatIds());
});

const allPreviousChatsPartiallySelected = computed(() => {
    const ids = sendablePreviousChatIds();
    return areSomeChatIdsSelected(ids) && !areAllChatIdsSelected(ids);
});

const hasSelectableVisibleChats = computed(() => {
    return filteredPreviousChats.value.some((chat) => chat.sendable);
});

const canProceed = computed(() => {
    const hasNumbers = manualPhoneInput.value.trim().length > 5 || selectedCount.value > 0 || selectedPreviousChatCount.value > 0;
    const hasMessage = messageBody.value.trim().length > 0 || mediaFiles.value.length > 0;
    return hasNumbers && hasMessage;
});

/* HELPERS */
function isInRange(idx) {
    return idx >= startRow.value - 1 && idx <= endRow.value - 1;
}

function normalizeRangeNumber(value, fallback = 1) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(1, Math.floor(number));
}

function resetPreviousChatRange() {
    previousChatRangeStart.value = 1;
    previousChatRangeEnd.value = previousChatRangeMax.value;
}

function clampPreviousChatRange() {
    const total = previousChatRangeTotal.value;
    if (!total) {
        previousChatRangeStart.value = 1;
        previousChatRangeEnd.value = 1;
        return;
    }
    previousChatRangeStart.value = Math.min(normalizeRangeNumber(previousChatRangeStart.value, 1), total);
    previousChatRangeEnd.value = Math.min(normalizeRangeNumber(previousChatRangeEnd.value, total), total);
}

function updatePreviousChats(chats) {
    previousChats.value = Array.isArray(chats) ? chats : [];
    previousChatsLoadedAt.value = previousChats.value.length ? new Date() : null;
    previousChatsError.value = "";
    const loadedIds = new Set(previousChats.value.map((chat) => chat.id));
    selectedChatIds.value = new Set([...selectedChatIds.value].filter((id) => loadedIds.has(id)));
    resetPreviousChatRange();
}

function isListedChat(chat) {
    return Boolean(chat?.type === "list" || chat?.isList || (Array.isArray(chat?.listNames) && chat.listNames.length));
}

function chatListNames(chat) {
    const names = Array.isArray(chat?.listNames)
        ? chat.listNames.map((name) => String(name || "").trim()).filter(Boolean)
        : [];
    if (names.length) return [...new Set(names)];
    return isListedChat(chat) ? [UNNAMED_LIST_LABEL] : [];
}

function listFilterValue(name) {
    return `${LIST_FILTER_PREFIX}${encodeURIComponent(name)}`;
}

function listFilterName(value) {
    if (typeof value !== "string" || !value.startsWith(LIST_FILTER_PREFIX)) return "";
    try {
        return decodeURIComponent(value.slice(LIST_FILTER_PREFIX.length));
    } catch (_err) {
        return value.slice(LIST_FILTER_PREFIX.length);
    }
}

function chatListLabel(chat) {
    const names = chatListNames(chat);
    if (names.length) return names.join(", ");
    return chat?.type === "list" ? "Broadcast list" : "";
}

function chatTypeLabel(type) {
    if (type === "direct") return "Chat";
    if (type === "group") return "Group";
    if (type === "list") return "List";
    return "Other";
}

function chatTypeClass(type) {
    if (type === "direct") return "bg-green-100 text-green-700";
    if (type === "group") return "bg-indigo-100 text-indigo-700";
    if (type === "list") return "bg-amber-100 text-amber-700";
    return "bg-gray-100 text-gray-500";
}

function formatChatTimestamp(timestamp) {
    const numeric = Number(timestamp || 0);
    if (!numeric) return "-";
    const date = new Date(numeric * 1000);
    if (!Number.isFinite(date.getTime())) return "-";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function timestampForFile() {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
}

function openWhatsAppWeb() {
    if (window.electronAPI?.openExternal) {
        window.electronAPI.openExternal("https://web.whatsapp.com/");
    }
}

function pad2(value) {
    return String(value).padStart(2, "0");
}

function formatDateTimeLocal(date) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return "";
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function scheduleDateFromInput(value = sendAtLocal.value) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    const date = new Date(raw);
    return Number.isFinite(date.getTime()) ? date : null;
}

function formatScheduleDisplay(date) {
    return date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function normalizeDelaySeconds(value, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(86400, Math.max(0, Math.floor(number)));
}

function normalizedDelayRange() {
    const min = normalizeDelaySeconds(delayMinSeconds.value, 10);
    const max = Math.max(min, normalizeDelaySeconds(delayMaxSeconds.value, 20));
    return { min, max };
}

function plainText(value) {
    return String(value || "").trim();
}

function plainTextArray(values) {
    const entries = Array.isArray(values) ? values : (values ? [values] : []);
    return [...new Set(entries.map(plainText).filter(Boolean))];
}

function previousChatTargetForIpc(chat) {
    const id = plainText(chat?.id);
    const chatIds = plainTextArray(chat?.chatIds);
    const aliasChatIds = plainTextArray(chat?.aliasChatIds);
    const sendableIds = chatIds.length ? chatIds : (aliasChatIds.length ? aliasChatIds : (id ? [id] : []));

    return {
        id: id || sendableIds[0] || "",
        chatIds: sendableIds,
        name: plainText(chat?.name),
        phone: plainText(chat?.phone),
        type: plainText(chat?.type),
    };
}

function isPreviousChatSelected(chatId) {
    return selectedChatIds.value.has(chatId);
}

function sendablePreviousChatIds(chats = previousChats.value) {
    return chats
        .filter((chat) => chat?.sendable && chat.id)
        .map((chat) => chat.id);
}

function previousChatListIds(listName) {
    return sendablePreviousChatIds(
        previousChats.value.filter((chat) => chatListNames(chat).includes(listName))
    );
}

function areAllChatIdsSelected(ids) {
    return ids.length > 0 && ids.every((id) => selectedChatIds.value.has(id));
}

function areSomeChatIdsSelected(ids) {
    return ids.some((id) => selectedChatIds.value.has(id));
}

function setPreviousChatSelection(ids, shouldSelect) {
    if (!ids.length) return;
    const next = new Set(selectedChatIds.value);
    ids.forEach((id) => {
        if (shouldSelect) next.add(id);
        else next.delete(id);
    });
    selectedChatIds.value = next;
}

function togglePreviousChatIds(ids) {
    setPreviousChatSelection(ids, !areAllChatIdsSelected(ids));
}

function togglePreviousChat(chat) {
    if (!chat?.sendable) return;
    const next = new Set(selectedChatIds.value);
    if (next.has(chat.id)) next.delete(chat.id);
    else next.add(chat.id);
    selectedChatIds.value = next;
}

function selectVisiblePreviousChats() {
    const next = new Set(selectedChatIds.value);
    filteredPreviousChats.value.forEach((chat) => {
        if (chat.sendable) next.add(chat.id);
    });
    selectedChatIds.value = next;
}

function toggleAllPreviousChats() {
    togglePreviousChatIds(sendablePreviousChatIds());
}

function isPreviousChatListSelected(listName) {
    return areAllChatIdsSelected(previousChatListIds(listName));
}

function isPreviousChatListPartiallySelected(listName) {
    const ids = previousChatListIds(listName);
    return areSomeChatIdsSelected(ids) && !areAllChatIdsSelected(ids);
}

function togglePreviousChatsByList(listName) {
    togglePreviousChatIds(previousChatListIds(listName));
}

function clearPreviousChatSelection() {
    selectedChatIds.value = new Set();
}

function selectPreviousChatRange() {
    const total = previousChatRangeTotal.value;
    if (!total) return;

    const start = Math.min(normalizeRangeNumber(previousChatRangeStart.value, 1), total);
    const end = Math.min(normalizeRangeNumber(previousChatRangeEnd.value, total), total);
    previousChatRangeStart.value = start;
    previousChatRangeEnd.value = end;

    if (start > end) {
        alert("From # must be less than or equal to To #.");
        return;
    }

    const chats = filteredPreviousChats.value.slice(start - 1, end).filter((chat) => chat?.sendable);
    if (!chats.length) {
        alert("No sendable previous chats in this range.");
        return;
    }

    selectedChatIds.value = new Set(chats.map((chat) => chat.id));
}

async function loadPreviousChats() {
    if (!window.electronAPI?.whatsappLoadChats) {
        alert("WhatsApp chat loading is not available in this build.");
        return;
    }

    previousChatsLoading.value = true;
    loading.value = true;
    previousChatsError.value = "";
    currentStatus.value = isWhatsAppReady.value ? "Refreshing WhatsApp chats..." : "Starting WhatsApp Browser...";

    try {
        const result = await window.electronAPI.whatsappLoadChats({ limit: 5000 });
        if (result?.success) {
            updatePreviousChats(result.chats);
            qrCode.value = null;
            isWhatsAppReady.value = true;
            currentStatus.value = `Loaded ${previousChats.value.length} previous chats.`;
        } else {
            previousChatsError.value = result?.error || "Could not load previous chats.";
            if (!previousChats.value.length) isWhatsAppReady.value = false;
            currentStatus.value = previousChatsError.value;
        }
    } catch (err) {
        previousChatsError.value = err?.message || "Could not load previous chats.";
        if (!previousChats.value.length) isWhatsAppReady.value = false;
        currentStatus.value = previousChatsError.value;
    } finally {
        previousChatsLoading.value = false;
        loading.value = false;
    }
}

async function disconnectWhatsApp() {
    if (!window.electronAPI?.whatsappDisconnect) return;
    try {
        await window.electronAPI.whatsappDisconnect();
    } finally {
        isWhatsAppReady.value = false;
        qrCode.value = null;
        previousChatsLoading.value = false;
        previousChatsError.value = "";
        currentStatus.value = "Disconnected";
    }
}

function exportPreviousChatContacts() {
    if (!previousChats.value.length) return;

    const rows = previousChats.value.map((chat) => ({
        Name: chat.name || "",
        Phone: chat.phone || "",
        ChatId: chat.id || "",
        Type: chatTypeLabel(chat.type),
        Lists: chatListLabel(chat),
        Sendable: chat.sendable ? "TRUE" : "FALSE",
        UnreadCount: chat.unreadCount || 0,
        LastActive: chat.timestamp ? new Date(chat.timestamp * 1000).toISOString() : "",
        LastMessage: chat.lastMessageBody || "",
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Previous Chats");
    XLSX.writeFile(wb, `whatsapp_previous_chats_${timestampForFile()}.xlsx`);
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
    const selectedFiles = await window.electronAPI.openMediaDialog();
    const entries = Array.isArray(selectedFiles)
        ? selectedFiles
        : (selectedFiles ? [selectedFiles] : []);
    if (!entries.length) return;

    const files = entries
        .map((entry) => {
            const filePath = typeof entry === "string" ? entry : entry?.path;
            if (!filePath) return null;
            return {
                path: filePath,
                name: (typeof entry === "string" ? "" : entry?.name) || filePath.split(/[\\/]/).pop() || filePath,
            };
        })
        .filter(Boolean);
    if (!files.length) return;

    const existingPaths = new Set(mediaFiles.value.map(file => file.path));
    const nextFiles = files.filter(file => !existingPaths.has(file.path));

    if (nextFiles.length) mediaFiles.value = [...mediaFiles.value, ...nextFiles];
}
function clearMedia() {
    mediaFiles.value = [];
}
function removeMedia(filePath) {
    mediaFiles.value = mediaFiles.value.filter(file => file.path !== filePath);
}

/* CLEAR */
function clearAllInputs() {
    resetInputState();
    qrCode.value = null;
    loading.value = false;
    isWhatsAppReady.value = false;
    currentStatus.value = "Ready";
}

function resetInputState() {
    manualPhoneInput.value = "";
    messageBody.value = "";
    allRows.value = [];
    phoneList.value = [];
    fileName.value = "";
    mediaFiles.value = [];
    logs.value = [];
    campaignResult.value = null;
    sendAtLocal.value = "";
    delayMinSeconds.value = 10;
    delayMaxSeconds.value = 20;
    previousChats.value = [];
    previousChatsSearch.value = "";
    previousChatsFilter.value = "all";
    selectedChatIds.value = new Set();
    previousChatRangeStart.value = 1;
    previousChatRangeEnd.value = 1;
    previousChatsLoadedAt.value = null;
    previousChatsError.value = "";
    originalWorkbookData.value = null;
    processedCount.value = 0;
    totalTargetCount.value = 0;
    startRow.value = 1;
    endRow.value = 1;
    if (fileInput.value) fileInput.value.value = '';
}

/* ✅ SAVE RESULTS AS EXCEL */
function saveResultsAsExcel() {
    if (!campaignResult.value || !logs.value.length) return;

    let enriched;
    if (originalWorkbookData.value) {
        const resultMap = {};
        logs.value.forEach(log => {
            const phone = String(log.phone || "").replace(/\D/g, "");
            if (phone) resultMap[phone] = log;
        });

        enriched = originalWorkbookData.value.map(row => {
            const phone = String(row['Phone Number'] || '').replace(/\D/g, '');
            const result = resultMap[phone];
            return {
                ...row,
                Sent: result ? (result.success ? 'TRUE' : 'FALSE') : '',
                SendStatus: result?.status || '',
            };
        });
    } else {
        enriched = logs.value.slice().reverse().map(log => ({
            'Name': log.name || '',
            'Phone Number': log.phone,
            'Chat ID': log.chatId || '',
            'Target Type': log.targetType || '',
            Sent: log.success ? 'TRUE' : 'FALSE',
            SendStatus: log.status,
        }));
    }

    const ws = XLSX.utils.json_to_sheet(enriched);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Results');

    // Generate filename with timestamp
    const outName = `campaign_results_${timestampForFile()}.xlsx`;

    XLSX.writeFile(wb, outName);
    console.log(`✅ Results saved as ${outName}`);
}

/* START */
async function startProcess() {
    if (loading.value) return;

    if (allRows.value.length > 0 && startRow.value > endRow.value) {
        alert("Start Row must be less than or equal to End Row.");
        return;
    }

    loading.value = true;
    campaignResult.value = null;
    currentStatus.value = "Starting WhatsApp Browser...";
    logs.value = [];
    processedCount.value = 0;

    const mediaPaths = mediaFiles.value.map(file => file.path).filter(Boolean);
    const delayRange = normalizedDelayRange();
    delayMinSeconds.value = delayRange.min;
    delayMaxSeconds.value = delayRange.max;
    const rawSchedule = String(sendAtLocal.value || "").trim();
    const scheduleDate = scheduleDateFromInput(rawSchedule);

    if (rawSchedule && !scheduleDate) {
        loading.value = false;
        currentStatus.value = "Ready";
        alert("Please choose a valid sending time.");
        return;
    }

    if (scheduleDate && scheduleDate.getTime() <= Date.now() + 5000) {
        loading.value = false;
        currentStatus.value = "Ready";
        alert("Choose a future sending time, or clear Start At to send now.");
        return;
    }

    if (mediaFiles.value.length !== mediaPaths.length) {
        loading.value = false;
        alert("Could not resolve one or more media file paths.");
        return;
    }

    if (!messageBody.value.trim() && mediaPaths.length === 0) {
        loading.value = false;
        currentStatus.value = "Ready";
        alert("Type a message or attach at least one file before sending.");
        return;
    }

    // ✅ Get only the selected row range from Excel
    const selectedRows = allRows.value.length ? allRows.value.slice(startRow.value - 1, endRow.value) : [];
    const excelNumbers = selectedRows
        .map(r => String(r['Phone Number'] || '').replace(/\D/g, ''))
        .filter(n => n.length > 5);

    // Merge with manual numbers, deduplicate
    const manualNumbers = manualPhoneInput.value
        .split("\n").map(n => n.replace(/\D/g, '')).filter(n => n.length > 5);

    let finalNumbers = [...new Set([...manualNumbers, ...excelNumbers])];
    let selectedChatTargets = selectedPreviousChats.value
        .map(previousChatTargetForIpc)
        .filter((chat) => chat.id && chat.chatIds.length);

    if (finalNumbers.length === 0 && selectedChatTargets.length === 0) {
        loading.value = false;
        alert("Please provide at least one valid phone number or select previous chats.");
        return;
    }

    const requestedCount = finalNumbers.length + selectedChatTargets.length;
    let allowance;
    try {
        allowance = await canUseFeature("whatsappMessagesToday", requestedCount);
    } catch (err) {
        loading.value = false;
        currentStatus.value = err?.message || "Could not check WhatsApp trial usage.";
        alert(currentStatus.value);
        return;
    }
    if (!allowance.ok) {
        loading.value = false;
        await showLimitReached("whatsappMessagesToday");
        return;
    }
    if (allowance.allowed < requestedCount) {
        const combined = [
            ...finalNumbers.map((number) => ({ kind: "number", value: number })),
            ...selectedChatTargets.map((chat) => ({ kind: "chat", value: chat })),
        ].slice(0, allowance.allowed);
        finalNumbers = combined.filter((item) => item.kind === "number").map((item) => item.value);
        selectedChatTargets = combined.filter((item) => item.kind === "chat").map((item) => item.value);
    }

    totalTargetCount.value = finalNumbers.length + selectedChatTargets.length;

    if (window.electronAPI) {
        let trialContext = {};
        try {
            trialContext = await getTrialContext();
        } catch (err) {
            loading.value = false;
            currentStatus.value = err?.message || "Could not verify the current account.";
            alert(currentStatus.value);
            return;
        }

        const payload = {
            numbers: finalNumbers,
            chatTargets: selectedChatTargets,
            message: messageBody.value,
            mediaPaths,
            sendAt: scheduleDate ? scheduleDate.toISOString() : "",
            keepSession: isWhatsAppReady.value || selectedChatTargets.length > 0,
            delayMin: delayRange.min * 1000,
            delayMax: delayRange.max * 1000,
            trialContext,
        };

        try {
            currentStatus.value = scheduleDate
                ? `Scheduled for ${formatScheduleDisplay(scheduleDate)}`
                : "Starting WhatsApp Browser...";
            window.electronAPI.startWhatsApp(payload);
        } catch (err) {
            loading.value = false;
            currentStatus.value = err?.message || "Could not start WhatsApp sender.";
            alert(currentStatus.value);
        }
    } else {
        loading.value = false;
        alert("Electron API not found.");
    }
}

watch(previousChatRangeTotal, () => {
    clampPreviousChatRange();
});

/* IPC LISTENERS */
onMounted(() => {
    if (!window.electronAPI) return;

    window.electronAPI.onQRUpdate((event, base64) => {
        loading.value = false;
        qrCode.value = base64;
        isWhatsAppReady.value = false;
        currentStatus.value = "Scan the QR code to connect";
    });

    window.electronAPI.onWhatsAppLoading?.((data = {}) => {
        if (qrCode.value) return;
        const message = String(data.message || "").trim();
        if (message && !/^WhatsApp$/i.test(message)) {
            currentStatus.value = message;
            return;
        }
        const percent = Number.isFinite(data.percent) ? `${data.percent}%` : "";
        currentStatus.value = percent ? `Loading WhatsApp ${percent}` : "Loading WhatsApp...";
    });

    window.electronAPI.onWhatsAppChats?.((data = {}) => {
        if (Array.isArray(data.chats)) updatePreviousChats(data.chats);
    });

    window.electronAPI.onProgressUpdate((event, data) => {
        if (data.mode === "scheduled") {
            loading.value = true;
            processedCount.value = Number(data.count || 0);
            const message = String(data.message || "").trim();
            currentStatus.value = message || "Waiting for scheduled sending time...";
            return;
        }
        if (data.currentPhone === 'Connected') {
            isWhatsAppReady.value = true;
            qrCode.value = null;
            loading.value = data.mode === "send";
            currentStatus.value = data.mode === "send" ? "Connected! Sending messages..." : "Connected";
            return;
        }
        processedCount.value = data.count;
        currentStatus.value = `Processing: ${data.count} / ${totalTargetCount.value}`;
        logs.value.unshift({
            phone: data.currentPhone || '',
            name: data.currentName || '',
            chatId: data.chatId || '',
            targetType: data.targetType || '',
            status: data.status,
            success: data.success
        });
    });

    window.electronAPI.onWhatsAppError((event, data) => {
        const wasLoadingChats = previousChatsLoading.value;
        const message = data?.message || "Unknown error. Check that Chrome is installed.";
        loading.value = false;
        previousChatsLoading.value = false;
        qrCode.value = null;
        isWhatsAppReady.value = false;
        if (wasLoadingChats) previousChatsError.value = message;
        currentStatus.value = message;
        alert("WhatsApp Error: " + message);
    });

    window.electronAPI.onTaskFinished((event, data = {}) => {
        const finishedData = data || {};
        if (Array.isArray(finishedData.results) && finishedData.results.length) {
            logs.value = finishedData.results.slice().reverse().map(result => ({
                phone: result.phone || result.currentPhone || '',
                name: result.name || '',
                chatId: result.chatId || '',
                targetType: result.targetType || '',
                status: result.status || '',
                success: Boolean(result.success),
            }));
        }

        const sent = Number.isFinite(finishedData.sent) ? finishedData.sent : logs.value.filter(l => l.success).length;
        const failed = Number.isFinite(finishedData.failed) ? finishedData.failed : logs.value.filter(l => !l.success).length;
        const total = Number.isFinite(finishedData.total) ? finishedData.total : logs.value.length;
        const summary = `Finished. Sent ${sent}, failed ${failed}.`;
        campaignResult.value = { total, sent, failed };
        loading.value = false;
        qrCode.value = null;
        isWhatsAppReady.value = Boolean(finishedData.connected);
        currentStatus.value = summary;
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
#main-box {
    width: min(64rem, calc(100vw - 2rem));
    max-width: 64rem !important;
    min-width: 0 !important;
}
</style>
