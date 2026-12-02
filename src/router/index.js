import { createRouter, createWebHashHistory } from "vue-router";
import { auth, authReady  } from "../firebase";
import { getUsage } from "../services/trialUsageService";

import Home from "../views/Home.vue";
import FindLocations from "../views/FindLocations.vue";
import ScrapeWebsites from "../views/ScrapeWebsites.vue";
import ScrapeReviews from "../views/ScrapeReviews.vue";
import ResultsView from "../views/ResultsView.vue";
import WebsitesResultsView from "../views/WebsitesResultsView.vue";
import ReviewsResultsView from "../views/ReviewsResultsView.vue";
import CurrentData from "../views/CurrentData.vue";
import Login from '../views/Login.vue';
import Payment from '../views/Payment.vue';
import Dashboard from "../views/Dashboard.vue";
import WsSend from "../views/WsSend.vue";
import SendEmails from "../views/SendEmails.vue";
import SendEmailsTest from "../views/SendEmailsTest.vue";
import WsSendTest from "../views/WsSendTest.vue";
import LogerViewer from "../views/LogViewer.vue";
import FacebookGroups from "../views/FacebookGroups.vue";
import FacebookMarketplace from "../views/FacebookMarketplace.vue";
import FacebookPageSearch from "../views/FacebookPageSearch.vue";
import WhatsAppCRM from "../views/WhatsAppCRM.vue";

const routes = [
  { path: "/home", name: "Home", component: Home },
  { path: "/find-locations", name: "FindLocations", component: FindLocations, meta: { requiresAuth: true } },
  { path: "/scrape-websites", name: "ScrapeWebsites", component: ScrapeWebsites, meta: { requiresAuth: true } },
  { path: "/scrape-reviews", name: "ScrapeReviews", component: ScrapeReviews , meta: { requiresAuth: true }},
  { path: "/facebook-groups", name: "FacebookGroups", component: FacebookGroups, meta: { requiresAuth: true } },
  { path: "/facebook-marketplace", name: "FacebookMarketplace", component: FacebookMarketplace, meta: { requiresAuth: true } },
  { path: "/facebook-page-search", name: "FacebookPageSearch", component: FacebookPageSearch, meta: { requiresAuth: true } },
  { path: "/results", name: "Results", component: ResultsView },
  { path: "/results2", name: "Results2", component: ResultsView },
  { path: "/websites-results-view", name: "WebsitesResults", component: WebsitesResultsView },
  { path: "/reviews-results-view", name: "ReviewsResults", component: ReviewsResultsView },
  { path: "/login", name: "login", component: Login },
  { path: "/payment", name: "payment", component: Payment , meta: { requiresAuth: true }},
  { path: "/current-data-view", name: "CurrentData", component: CurrentData, meta: { requiresAuth: false }},
   { path: "/dashboard", name: "dashboard", component: Dashboard },
  { path: "/send-ws", name: "WsSend", component: WsSend },
    { path: "/whatsapp-crm", name: "WhatsAppCRM", component: WhatsAppCRM, meta: { requiresAuth: true } },
    { path: "/send-emails", name: "SendEmails", component: SendEmails },
     { path: "/send-emails-test", name: "SendEmailsTest", component: SendEmailsTest },
     { path: "/send-ws-test", name: "WsSendTest", component: WsSendTest },
      { path: "/logs", name: "LogerViewer", component: LogerViewer },
     { path: "/:catchAll(.*)", redirect: "/login" },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes
});

const publicPaths = new Set(["/login", "/current-data-view"]);
const paymentPath = "/payment";

router.beforeEach(async (to, from, next) => {
  await authReady; // Wait for auth state to load
  const user = auth.currentUser;

  if (to.path === "/login" && user) {
    const state = await getUsage().catch(() => null);
    next(state && !state.isLifetimeUser && state.trialExpired ? paymentPath : "/home");
    return;
  }

  if (publicPaths.has(to.path)) {
    next();
    return;
  }

  if (!user) {
    next("/login");
    return;
  }

  if (to.path !== paymentPath) {
    const state = await getUsage().catch(() => null);
    if (state && !state.isLifetimeUser && state.trialExpired) {
      next({ path: paymentPath, query: { trial: "expired" } });
      return;
    }
  }

  next();
});

export default router;
