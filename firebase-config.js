
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAkxo3qCE35xyFEGxdUmgPZHaJzGzUxQGU",
  authDomain: "mm-fitness-7602a.firebaseapp.com",
  projectId: "mm-fitness-7602a",
  storageBucket: "mm-fitness-7602a.firebasestorage.app",
  messagingSenderId: "423869261060",
  appId: "1:423869261060:web:fa718114b43bed71cb5c51",
  measurementId: "G-ZV276BK4FR"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
