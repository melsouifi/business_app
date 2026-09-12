<template>
    <div class="home-page">
        <header class="header-section">
            <h1 class="title">
                Welcome to <span class="brand">VeilMiner</span>
            </h1>
            <p class="subtitle">
                Extract business insights from Google Maps, websites, and reviews - all in one place.
            </p>
        </header>

        <transition name="fade">
            <div v-if="accessMessage" :class="['access-banner', accessType === 'pro' ? 'pro-banner' : 'trial-banner']">
                {{ accessMessage }}
            </div>
        </transition>

        <div class="actions-container">
            <router-link to="/find-locations" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-map-marker-alt"></i> <span>Find Locations</span>
                </button>
            </router-link>

            <router-link to="/scrape-websites" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-globe"></i> <span>Scrape Emails & Social Links</span>
                </button>
            </router-link>

            <router-link to="/scrape-reviews" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-star"></i> <span>Scrape Reviews</span>
                </button>
            </router-link>

            <router-link to="/facebook-groups" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-users"></i> <span>Scrape FB Groups & Send Messages</span>
                </button>
            </router-link>

            <router-link to="/facebook-page-search" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-search-location"></i> <span>Facebook Page Search</span>
                </button>
            </router-link>

            <router-link to="/send-emails" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-envelope"></i> <span>Send Emails</span>
                </button>
            </router-link>

            <router-link to="/send-ws" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-comment-dots"></i> <span>Send WhatsApp</span>
                </button>
            </router-link>

            <router-link to="/whatsapp-crm" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-inbox"></i> <span>WhatsApp CRM</span>
                </button>
            </router-link>

            <router-link to="/logs" class="action-link">
                <button class="action-btn">
                    <i class="fas fa-list"></i> <span>Logs</span>
                </button>
            </router-link>
        </div>

        <div class="image-container">
            <img src="../assets/images/veilminer.jpg" alt="VeilMiner Illustration" class="main-image" />
        </div>
    </div>
</template>

<script setup>
import { onMounted, ref } from "vue";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useRouter } from "vue-router";

const router = useRouter();
const accessMessage = ref("");
const accessType = ref("trial");

onMounted(() => {
    checkAccess();
});

async function checkAccess() {
    const user = auth.currentUser;
    if (!user) return router.push("/login");

    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
        const trialExpiresAt = new Date();
        trialExpiresAt.setDate(trialExpiresAt.getDate() + 2);
        await updateDoc(userRef, {
            createdAt: serverTimestamp(),
            trialExpiresAt: trialExpiresAt.toISOString(),
            paid: false,
        }).catch(() => { });
        accessMessage.value = "Trial Active - Expires in 3 days";
        return;
    }

    const data = snap.data();
    const now = new Date();

    if (data.paid) {
        accessType.value = "pro";
        accessMessage.value = "Full Access - Thank you for upgrading!";
        return;
    }

    let trialExpiresAt = data.trialExpiresAt ? new Date(data.trialExpiresAt) : null;

    if (!trialExpiresAt) {
        trialExpiresAt = new Date();
        trialExpiresAt.setDate(trialExpiresAt.getDate() + 3);
        await updateDoc(userRef, { trialExpiresAt: trialExpiresAt.toISOString() });
    }

    const diffMs = trialExpiresAt - now;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
        router.push("/payment");
        return;
    }

    accessMessage.value = `Trial Mode - ${diffDays} day${diffDays > 1 ? "s" : ""} remaining`;
}
</script>

<style scoped>
.home-page {
    min-height: 100vh;
    font-family: "Inter", "Segoe UI", sans-serif;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 20px 20px 100px;
}

.header-section {
    margin-top: 10px;
    max-width: 700px;
}

.title {
    font-size: 2rem;
    font-weight: 800;
    color: #1a1a1a;
    margin-bottom: 10px;
}

.brand {
    color: #11823b;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
}

.subtitle {
    color: #555;
    font-size: 1.1rem;
}

.access-banner {
    margin-top: 30px;
    padding: 12px 18px;
    border-radius: 10px;
    font-weight: 600;
    display: inline-block;
    min-width: 280px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

.pro-banner {
    background-color: #e6ffed;
    color: #148c46;
    border: 1px solid #b5efc6;
}

.trial-banner {
    background-color: #fffbe5;
    color: #9a7c00;
    border: 1px solid #ffef9f;
}

.actions-container {
    margin-top: 50px;
    display: flex;
    flex-direction: column;
    gap: 20px;
    align-items: center;
}

.action-link {
    text-decoration: none;
    width: 320px;
}

.action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    height: 60px;
    background: linear-gradient(90deg, #4e7a3e, #3aa655);
    color: white;
    font-weight: 600;
    font-size: 1.1rem;
    border: none;
    border-radius: 14px;
    cursor: pointer;
    box-shadow: 0 6px 14px rgba(0, 0, 0, 0.1);
    transition: all 0.25s ease;
}

.action-btn:hover {
    background: linear-gradient(90deg, #78e38d, #9bf48a);
    color: #1a1a1a;
    transform: translateY(-3px);
}

.action-btn i {
    font-size: 1.2rem;
}

.image-container {
    margin-top: 60px;
    display: flex;
    justify-content: center;
}

.main-image {
    width: 45%;
    border-radius: 20px;
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.15);
    transition: all 0.3s ease;
}

.main-image:hover {
    transform: scale(1.02);
}

.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.4s;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

@media (max-width: 768px) {
    .main-image {
        width: 80%;
    }

    .action-link {
        width: 100%;
        max-width: 400px;
    }
}
</style>
