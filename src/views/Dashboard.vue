<!-- renderer/src/pages/Dashboard.vue -->
<template>
    <div class="p-6 max-w-3xl mx-auto">
        <h2 class="text-2xl font-bold mb-4">Dashboard</h2>

        <div class="mb-4">
            <p>Welcome: {{ userEmail }}</p>
            <p>Trial remaining: <strong>{{ trialCount }}</strong></p>
            <p v-if="licensed" class="text-green-600">Licensed: Yes</p>
        </div>

        <div class="flex gap-3 mb-4">
            <button @click="startScrape" :disabled="starting" class="bg-blue-600 text-white px-4 py-2 rounded">
                {{ starting ? "Starting..." : "Start Scraping" }}
            </button>
            <button @click="stopScrape" class="bg-red-600 text-white px-4 py-2 rounded">Stop</button>
            <button v-if="!licensed" @click="$router.push('/payment')"
                class="bg-green-600 text-white px-4 py-2 rounded">Pay to unlock</button>
        </div>

        <div class="mt-6">
            <h3 class="font-semibold">Current progress</h3>
            <div v-if="progressText">{{ progressText }}</div>
            <div v-if="dataCount">Items collected: {{ dataCount }}</div>
            <div v-if="lastPartial && lastPartial.length">
                <h4 class="mt-2">Partial items (first 5):</h4>
                <ul>
                    <li v-for="(r, idx) in lastPartial.slice(0, 5)" :key="idx">{{ r['Place Name'] || r['Map Url'] ||
                        JSON.stringify(r) }}</li>
                </ul>
            </div>
        </div>

    </div>
</template>

<script>
import { auth, onAuthStateChanged, doc, getDoc, updateDoc } from "../firebase.js";
import { getAuth } from "firebase/auth";
;
export default {
    data() {
        return {
            uid: null,
            userEmail: "",
            trialCount: 0,
            licensed: false,
            starting: false,
            progressText: "",
            dataCount: 0,
            lastPartial: [],
        };
    },
    async mounted() {
        onAuthStateChanged(getAuth(), async (user) => {
            if (!user) {
                this.$router.push("/");
                return;
            }
            this.uid = user.uid;
            this.userEmail = user.email;
            // load Firestore user doc to get trial count & license
            await this.loadUserDoc();
        });

        // Listen to scraper progress/result
        window.electronAPI.onScrapingProgress((payload) => {
            if (payload.message) this.progressText = payload.message;
            else {
                this.progressText = "Scraping in progress";
                this.dataCount = payload.dataCollected || 0;
                this.lastPartial = (payload.results || []).flatMap(it => it.results || []);
            }
        });
        window.electronAPI.onScrapingResult((payload) => {
            if (payload.success) {
                this.progressText = "Scraping finished";
                this.dataCount = (payload.results || []).flatMap(i => i.results || []).length;
            } else {
                this.progressText = "Scraping error: " + (payload.error || "unknown");
            }
            this.starting = false;
        });
    },
    methods: {
        async loadUserDoc() {
            const uRef = doc((await import("../firebase")).db, "users", this.uid);
            const snap = await getDoc(uRef);
            if (snap.exists()) {
                const d = snap.data();
                this.trialCount = d.trialCount || 0;
                this.licensed = !!d.licenseActive;
            } else {
                // create if missing
                await setDoc(uRef, { email: this.userEmail, trialCount: 2, licenseActive: false });
                this.trialCount = 2;
            }
        },

        async decrementTrial() {
            // decrement trial by 1 in firestore (atomicity can be improved with transactions)
            const { db } = await import("../firebase");
            const uRef = doc(db, "users", this.uid);
            const snap = await getDoc(uRef);
            if (!snap.exists()) return false;
            const d = snap.data();
            if (d.licenseActive) return true;
            if ((d.trialCount || 0) <= 0) return false;
            await updateDoc(uRef, { trialCount: (d.trialCount || 0) - 1 });
            this.trialCount = (d.trialCount || 0) - 1;
            return true;
        },

        async startScrape() {
            if (!this.licensed) {
                // check trial
                const ok = await this.decrementTrial();
                if (!ok) {
                    alert("No trials left, please purchase a license.");
                    this.$router.push("/payment");
                    return;
                }
            }

            this.starting = true;
            // Build payload (example)
            const payload = {
                search: "dental clinic",
                displayWindow: false,
                lang_eng: false,
                country: {}, // or provide selections
            };
            window.electronAPI.startScraping(payload);
        },

        stopScrape() {
            window.electronAPI.stopScraping();
        },
    },
};
</script>
