import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAoF5j3zsH6usTAAd1cOswRQQtmBVII0oY",
  authDomain: "gm-scraper-e493a.firebaseapp.com",
  projectId: "gm-scraper-e493a",
  storageBucket: "gm-scraper-e493a.firebasestorage.app",
  messagingSenderId: "26809316779",
  appId: "1:26809316779:web:9ab75f0b994a9b8a040eee"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

/**
 * Wait until Firebase Auth finishes loading the current user.
 * This prevents route guards from running before Firebase restores the session.
 */
const authReady = new Promise((resolve) => {
  const unsubscribe = onAuthStateChanged(auth, () => {
    resolve();
    unsubscribe();
  });
});

export {
  app,
  auth,
  db,
  authReady, // ✅ export this for router usage
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  runTransaction,
};
