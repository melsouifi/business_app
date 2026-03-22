import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import './assets/tailwind.css'
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";
let app;
onAuthStateChanged(auth, (user) => {
  if (!app) {
    app = createApp(App);
    app.use(router);
    app.mount("#app");
  }

  if (user) {
    // ✅ User already logged in, redirect to home
    if (router.currentRoute.value.path === "/login") {
      router.push("/home");
    }
  } else {
    // 🚪 No user logged in, send to login
    if (router.currentRoute.value.path !== "/login") {
      router.push("/login");
    }
  }
});