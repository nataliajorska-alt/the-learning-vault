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

/** Tryb demo (`npm run demo`): lokalny emulator Firebase z przykładowymi danymi.
 *  Bez tej zmiennej w środowisku budowania ten kod w ogóle nie trafia do paczki. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const firebaseConfig = DEMO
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
  // Browser only — enable IndexedDB persistence so reads + writes work offline.
  if (typeof window !== "undefined") {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      // Already initialized (e.g. HMR) — fall back to existing instance.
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
    if (DEMO && typeof window !== "undefined") {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8085);
    }
  }
  return { app: app!, auth: auth!, db: db! };
}

export const googleProvider = new GoogleAuthProvider();
