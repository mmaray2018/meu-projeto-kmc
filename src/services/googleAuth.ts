import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export interface GoogleVolunteerProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
}

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth: Auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Keep any OAuth access token strictly in memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;

onAuthStateChanged(auth, (user: User | null) => {
  if (!user) {
    cachedAccessToken = null;
  } else if (!isSigningIn && !cachedAccessToken) {
    cachedAccessToken = null;
  }
});

export function getInMemoryGoogleToken(): string | null {
  return cachedAccessToken;
}

export async function signInWithGoogle(): Promise<GoogleVolunteerProfile> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;

    const email = (result.user.email || '').trim();
    if (!email) {
      throw new Error('GOOGLE_NO_EMAIL');
    }

    return {
      uid: result.user.uid,
      email,
      displayName: (result.user.displayName || '').trim(),
      photoUrl: (result.user.photoURL || '').trim(),
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors if no active session
  }
}
