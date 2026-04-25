import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

let authPromise: Promise<any> | null = null;

export const signIn = async () => {
  if (authPromise) return authPromise;
  
  try {
    authPromise = signInWithPopup(auth, googleProvider);
    const result = await authPromise;
    return result;
  } catch (error: any) {
    if (error.code === 'auth/cancelled-popup-request') {
      console.warn("Authentication popup cancelled by user.");
    } else {
      console.error("Authentication error:", error);
    }
    throw error;
  } finally {
    authPromise = null;
  }
};
export const logout = () => signOut(auth);

// Connection check
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();
