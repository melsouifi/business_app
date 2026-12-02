<template>
    <!-- Help Modal -->
    <transition name="fade">
        <div v-if="showHelp" class="modal-overlay" @click.self="closeHelp">
            <div class="modal-box">
                <h3>Need Help?</h3>
                <p class="modal-desc">
                    Send us your question or feedback, and we’ll get back to you soon.
                </p>

                <textarea v-model="helpMessage" placeholder="Your Message" class="modal-textarea"></textarea>

                <div class="modal-actions">
                    <button class="submit-btn" @click="submitHelp">Submit</button>
                    <button class="cancel-btn" @click="closeHelp">Cancel</button>
                </div>

                <p v-if="helpStatus" class="modal-status">{{ helpStatus }}</p>
            </div>
        </div>
    </transition>

    <div :class="['app', { 'app-full-workspace': isFullWorkspaceRoute }]">
        <!-- Help Button -->
        <div v-if="showHelpButton" class="help-container w-full flex justify-end">
            <button class="help-btn" @click="openHelp">Help</button>
        </div>

        <h1 v-if="showAppTitle" class="app-title text-4xl mb-5">Business Finder App</h1>
        <TrialUsagePanel v-if="showTrialUsagePanel" />
        <router-view></router-view>
        <LifetimeOfferModal />
        <TrialUpgradeModal />
    </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import LifetimeOfferModal from "./components/LifetimeOfferModal.vue";
import TrialUsagePanel from "./components/TrialUsagePanel.vue";
import TrialUpgradeModal from "./components/TrialUpgradeModal.vue";
import {
    auth,
    db,
    collection,
    addDoc,
    serverTimestamp,
} from "./firebase"; // ✅ adjust path if your file is in `src/firebase.js`

const route = useRoute();
const showHelp = ref(false);
const helpMessage = ref("");
const helpStatus = ref("");
const isFullWorkspaceRoute = computed(() => route.path === "/whatsapp-crm");
const showHelpButton = computed(() => !isFullWorkspaceRoute.value);
const showAppTitle = computed(() => route.path !== "/home" && !isFullWorkspaceRoute.value);
const showTrialUsagePanel = computed(() =>
    !["/login", "/payment", "/current-data-view"].includes(route.path) && !isFullWorkspaceRoute.value
);

function openHelp() {
    helpMessage.value = "";
    helpStatus.value = "";
    showHelp.value = true;
}

function closeHelp() {
    showHelp.value = false;
    helpMessage.value = "";
    helpStatus.value = "";
}

// Handle help submission
async function submitHelp() {
    const user = auth.currentUser;

    if (!helpMessage.value.trim()) {
        helpStatus.value = "⚠️ Please enter your message.";
        return;
    }

    if (!user) {
        helpStatus.value = "❌ Please log in to send a help request.";
        return;
    }

    try {
        await addDoc(collection(db, "help_messages"), {
            email: user.email,
            message: helpMessage.value.trim(),
            createdAt: serverTimestamp(),
        });

        helpStatus.value = "✅ Message sent successfully!";
        helpMessage.value = "";

        setTimeout(() => {
            closeHelp();
        }, 2000);
    } catch (err) {
        console.error("Error saving message:", err);
        helpStatus.value = "❌ Failed to send message. Please try again.";
    }
}
</script>

<style scoped>
.app {
    font-family: Arial, sans-serif;
    padding: 20px;
    background: linear-gradient(135deg, #e6f3ff 0%, #f8fff8 100%);
    min-height: 100vh;
}

.app-full-workspace {
    padding: 0;
    background: #f4f7fb;
}

div:not(.help-container) {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
}

/* 💬 Help Button */
.help-container {
    margin-top: 25px;
}

.help-btn {
    padding: 10px 10px;
    border-radius: 8px;
    font-weight: 600;
    border: none;
    background: none;
    cursor: pointer;
    transition: all 0.25s;
}

.help-btn:hover {
    background-color: #11823b;
    color: white;
    transform: translateY(-2px);
}

/* 💬 Modal */
.modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 999;
}

.modal-box {
    background: white;
    border-radius: 12px;
    padding: 30px;
    width: 90%;
    max-width: 420px;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
    text-align: center;
}

.modal-box h3 {
    margin-bottom: 10px;
    color: #1a1a1a;
}

.modal-desc {
    font-size: 0.9rem;
    color: #555;
    margin-bottom: 20px;
}

.modal-textarea {
    width: 100%;
    border: 1px solid #ccc;
    border-radius: 8px;
    padding: 10px;
    margin-bottom: 15px;
    font-size: 1rem;
    resize: none;
    height: 100px;
}

.modal-actions {
    display: flex;
    justify-content: space-between;
    gap: 10px;
}

.submit-btn {
    background: #11823b;
    color: white;
    border: none;
    padding: 10px 20px;
    border-radius: 8px;
    cursor: pointer;
}

.cancel-btn {
    background: #ccc;
    color: #333;
    border: none;
    padding: 10px 20px;
    border-radius: 8px;
    cursor: pointer;
}

.modal-status {
    margin-top: 15px;
    font-weight: 600;
    color: #11823b;
}

/* ✨ Fade animation */
.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.4s;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}
</style>
