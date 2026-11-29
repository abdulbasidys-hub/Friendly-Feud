import { initializeApp } from 'firebase/app';
import { getAuth, browserLocalPersistence, setPersistence, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';
const env=import.meta.env;
export const configured=Boolean(env.VITE_FIREBASE_API_KEY);
const projectId=env.VITE_FIREBASE_PROJECT_ID || 'demo-friendly-feud';
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY || 'demo-key',authDomain:env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,projectId,appId:env.VITE_FIREBASE_APP_ID || 'demo',databaseURL:env.VITE_FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`});
export const auth=getAuth(app), db=getFirestore(app), functions=getFunctions(app,'us-central1'), rtdb=getDatabase(app);
if(env.VITE_USE_EMULATORS === 'true') {connectAuthEmulator(auth,'http://127.0.0.1:9099');connectFirestoreEmulator(db,'127.0.0.1',8080);connectFunctionsEmulator(functions,'127.0.0.1',5001);connectDatabaseEmulator(rtdb,'127.0.0.1',9000);}
export const persistenceReady=setPersistence(auth,browserLocalPersistence);
export const call=(name,data)=>httpsCallable(functions,name)(data).then(r=>r.data);
