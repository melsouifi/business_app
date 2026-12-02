<template>
    <div class="p-6 max-w-md mx-auto">
        <h2 class="text-xl font-bold mb-4 text-center">Login</h2>

        <div class="mb-3">
            <input v-model="email" placeholder="Email" class="w-full p-2 border rounded" />
        </div>

        <div class="mb-3">
            <input v-model="password" type="password" placeholder="Password" class="w-full p-2 border rounded" />
        </div>

        <div class="flex gap-3">
            <button @click="login" class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition">
                Login
            </button>
            <!-- Optional: Sign-up button -->
            <!-- <button @click="signup" class="bg-gray-600 text-white px-4 py-2 rounded">Sign up</button> -->
        </div>

        <p v-if="error" class="text-red-600 mt-3">{{ error }}</p>
    </div>
</template>

<script>
import {
    auth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
} from "../firebase.js";
import { ensureTrialUserDoc } from "../services/trialUsageService";

export default {
    data() {
        return {
            email: "",
            password: "",
            error: "",
        };
    },
    mounted() {
        // Auto-redirect if user is already logged in
        onAuthStateChanged(auth, async (user) => {
            if (user) {
                await this.ensureUserDoc(user);
                this.$router.push("/home");
            }
        });
    },
    methods: {
        async login() {
            this.error = "";
            try {
                const userCredential = await signInWithEmailAndPassword(
                    auth,
                    this.email,
                    this.password
                );
                await this.ensureUserDoc(userCredential.user);
                this.$router.push("/home");
            } catch (e) {
                this.error = e.message;
            }
        },

        async ensureUserDoc(user) {
            await ensureTrialUserDoc(user);
        },

        // Optional signup handler
        // async signup() {
        //   this.error = "";
        //   try {
        //     const userCredential = await createUserWithEmailAndPassword(
        //       auth,
        //       this.email,
        //       this.password
        //     );
        //     await this.ensureUserDoc(userCredential.user);
        //     this.$router.push("/dashboard");
        //   } catch (e) {
        //     this.error = e.message;
        //   }
        // },
    },
};
</script>
