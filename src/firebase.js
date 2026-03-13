import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAnalytics } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyAz8r4gyd1BK2Ao_3eFoF0yiuPOwTZU8KY",
    authDomain: "unisync-3b48b.firebaseapp.com",
    projectId: "unisync-3b48b",
    storageBucket: "unisync-3b48b.firebasestorage.app",
    messagingSenderId: "580979400430",
    appId: "1:580979400430:web:895c032c3afa53cb41ddff",
    measurementId: "G-T8QWHHQPTJ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const analytics = getAnalytics(app);

export { db, storage, analytics };
export default app;
