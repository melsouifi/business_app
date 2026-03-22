<template>
    <router-link to="/" class="inline-block mb-6">
        <svg xmlns="http://www.w3.org/2000/svg" height="28px" viewBox="0 -960 960 960" width="28px"
            class="text-blue-600 hover:text-blue-800 transition-colors absolute left-6 top-6">
            <path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z" />
        </svg>
    </router-link>

    <div class="p-6 max-w-7xl mx-auto">
        <!-- Title + Export -->
        <div class="flex flex-col md:flex-row justify-between items-center mb-8">
            <h1 class="text-3xl font-bold text-gray-800 mb-4 md:mb-0">
                📊 Google Maps Reviews
                <span v-if="currentPlace.reviews" class="mt-2 sm:mt-0 text-sm text-gray-600">
                    📝 {{ currentPlace.reviews.length }} review<span v-if="currentPlace.reviews.length !== 1">s</span>
                </span>
            </h1>

            <button @click="exportJSON"
                class="px-5 py-2 bg-green-600 text-white rounded-lg shadow hover:bg-green-700 transition">
                💾 Export JSON
            </button>
        </div>

        <!-- Current Place -->
        <div v-if="currentPlace" class="mb-10">
            <h2
                class="text-base font-medium text-gray-700 mb-4 p-3 bg-gray-100 rounded-lg break-all flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <span>
                    📍
                    <a :href="currentPlace.map_url" target="_blank" class="text-blue-700 hover:underline">
                        Map Link
                    </a>
                </span>
                <!-- <span v-if="currentPlace.reviews" class="mt-2 sm:mt-0 text-sm text-gray-600">
                    📝 {{ currentPlace.reviews.length }} review<span v-if="currentPlace.reviews.length !== 1">s</span>
                </span> -->
            </h2>

            <!-- Reviews Grid -->
            <div v-if="currentPlace.reviews && currentPlace.reviews.length"
                class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <div v-for="(review, i) in currentPlace.reviews" :key="i"
                    class="bg-white border rounded-xl shadow-sm p-5 hover:shadow-md transition flex flex-col">
                    <div class="flex items-center gap-2 mb-2">
                        <h3 class="text-base font-semibold text-blue-700 truncate">
                            <a :href="review['Profile Link']" target="_blank" class="hover:underline">
                                {{ review['User Name'] }}
                            </a>
                        </h3>
                    </div>

                    <p class="text-yellow-600 font-medium text-sm mb-1">
                        ⭐ {{ review["User Rating"] }}
                    </p>
                    <p class="text-gray-500 text-xs mb-3">
                        {{ review["Review Date"] }}
                    </p>

                    <p class="text-gray-700 text-sm leading-relaxed flex-grow">
                        {{ review["Review Content"] }}
                    </p>
                </div>
            </div>

            <!-- No Reviews -->
            <div v-else class="text-gray-500 italic text-center py-6">
                No reviews available for this place.
            </div>
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="flex justify-center items-center gap-3 mt-8">
            <button @click="prevPage" :disabled="currentPage === 1"
                class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed">
                ⬅ Prev
            </button>
            <span class="text-sm font-medium text-gray-700">Place {{ currentPage }} / {{ totalPages }}</span>
            <button @click="nextPage" :disabled="currentPage === totalPages"
                class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed">
                Next ➡
            </button>
        </div>
    </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// ✅ Parse array of { map_url, reviews }
const results = JSON.parse(route.query.results || "[]");
console.log("Parsed data:", results);

// Pagination
const currentPage = ref(1);
const totalPages = computed(() => results.length);
const currentPlace = computed(() => results[currentPage.value - 1] || {});

// Navigation
function nextPage() {
    if (currentPage.value < totalPages.value) currentPage.value++;
}
function prevPage() {
    if (currentPage.value > 1) currentPage.value--;
}

// ✅ Export JSON only
function exportJSON() {
    const dataStr = JSON.stringify(results, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "google_reviews.json";
    a.click();
    URL.revokeObjectURL(url);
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
</style>
