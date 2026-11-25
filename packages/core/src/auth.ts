// Google sign-in for the web app. Import from '@airlock/core/auth'.
// (The extension does not import this: MV3 pages cannot run the popup flow; it links to the web app instead.)
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User, type Auth } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { app } from './firebase';

export const auth: Auth = getAuth(app);

export function useAuth() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [loading, setLoading] = useState<boolean>(!auth.currentUser);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setLoading(false);
      }),
    []
  );

  const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
  const signOutUser = () => signOut(auth);

  return { user, loading, signIn, signOut: signOutUser };
}

export type { User };
