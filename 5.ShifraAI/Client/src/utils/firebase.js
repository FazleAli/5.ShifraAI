import { initializeApp } from "firebase/app";
import {getAuth, GoogleAuthProvider} from "firebase/auth"

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "aiagent-361cf.firebaseapp.com",
  projectId: "aiagent-361cf",
  storageBucket: "aiagent-361cf.firebasestorage.app",
  messagingSenderId: "674139653504",
  appId: "1:674139653504:web:571524306ff328ec0cad65"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const auth = getAuth(app)
const provider = new GoogleAuthProvider()

export {auth,provider}