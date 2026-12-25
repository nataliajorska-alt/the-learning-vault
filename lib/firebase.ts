import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

// Tryb demo (`npm run demo`) łączy się z lokalnym emulatorem Firebase. Warunek jest
// wszędzie wpisany wprost, bo tylko wtedy kod demo wypada ze zwykłej paczki.
const firebaseConfig = process.env.NEXT_PUBLIC_DEMO === "1"
  ? {
      apiKey: "demo-key",
      authDomain: "demo-learning-vault.firebaseapp.com",
      projectId: "demo-learning-vault",
    }
  : {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function makeDb(app: FirebaseApp): Firestore {
  // Tylko w przeglądarce: kopia w IndexedDB, żeby odczyt i zapis działały bez sieci.
  if (typeof window !== "undefined") {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      // Baza już działa, na przykład po przeładowaniu modułu w trybie deweloperskim.
      return getFirestore(app);
    }
  }
  return getFirestore(app);
}

export function getFirebase() {
  if (!app) {
    app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = makeDb(app);
    if (process.env.NEXT_PUBLIC_DEMO === "1" && typeof window !== "undefined") {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8085);
    }
  }
  return { app: app!, auth: auth!, db: db! };
}

export const googleProvider = new GoogleAuthProvider();
