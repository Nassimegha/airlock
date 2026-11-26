// Seeds the demo team "Meridian Legal Partners", its policy and 5 fake receipts in the local emulators.
//   pnpm emulators        (terminal 1, needs Java 11+)
//   pnpm seed             (terminal 2)
// In production, the same data is created from the web app: /team -> "Load demo data" (signed-in user).
import { connectFirestoreEmulator } from 'firebase/firestore';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { app, db } from '../packages/core/src/firebase';
import { ensureUserTeam, seedDemoReceipts } from '../packages/core/src/firestore';

async function main() {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const { user } = await signInAnonymously(auth);
  const teamId = await ensureUserTeam(user.uid);
  await seedDemoReceipts(teamId, user.uid);
  console.log(`Seeded team ${teamId} for emulator user ${user.uid}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
