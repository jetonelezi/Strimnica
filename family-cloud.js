import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    GoogleAuthProvider,
    signInWithPopup,
    signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
    collection,
    getDocs,
    getFirestore,
    onSnapshot,
    writeBatch,
    doc,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { adminEmail, firebaseConfig } from "./firebase-config.js";

const configIsReady = Object.values(firebaseConfig).every(value =>
    typeof value === "string" && value.length > 0 && !value.startsWith("PASTE_")
);

function getServices() {
    if (!configIsReady) {
        throw new Error("Plotëso firebase-config.js me konfigurimin Web App të Firebase.");
    }

    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    return { auth: getAuth(app), db: getFirestore(app) };
}

function familyDocumentId(name) {
    const id = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id) throw new Error("Emri i familjes nuk mund të përdoret si ID në Firebase.");
    return id;
}

export function isFirebaseConfigured() {
    return configIsReady;
}

export function mergeFamilyTrees(localFamilies, cloudFamilies) {
    const cloudByName = new Map(cloudFamilies.map(family => [family.name, family]));
    const merged = localFamilies.map(family => cloudByName.get(family.name) || family);
    const localNames = new Set(localFamilies.map(family => family.name));
    cloudFamilies.forEach(family => {
        if (!localNames.has(family.name)) merged.push(family);
    });
    return merged;
}

export function isAuthorizedAdmin(user) {
    return Boolean(user && user.email === adminEmail);
}

export function watchFamilyTrees(onData, onError) {
    const { db } = getServices();
    return onSnapshot(collection(db, "familyTrees"), snapshot => {
        const families = snapshot.docs
            .map(item => item.data())
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map(({ order, ...family }) => family);
        onData(families);
    }, onError);
}

export function watchAdminAuth(callback) {
    const { auth } = getServices();
    return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
    const { auth } = getServices();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    return signInWithPopup(auth, provider);
}

export async function signOutAdmin() {
    const { auth } = getServices();
    return signOut(auth);
}

export async function saveFamilyTree(family, order) {
    const { db } = getServices();
    await setDoc(doc(db, "familyTrees", familyDocumentId(family.name)), { ...family, order });
}

export async function importExistingTrees(families) {
    const { db } = getServices();
    const collectionRef = collection(db, "familyTrees");
    const existing = await getDocs(collectionRef);
    const existingById = new Map(existing.docs.map(item => [item.id, item]));
    const batch = writeBatch(db);
    let added = 0;
    let reordered = false;

    families.forEach((family, order) => {
        const id = familyDocumentId(family.name);
        const existingFamily = existingById.get(id);
        if (!existingFamily) {
            batch.set(doc(db, "familyTrees", id), { ...family, order });
            added++;
        } else if (existingFamily.data().order !== order) {
            batch.update(doc(db, "familyTrees", id), { order });
            reordered = true;
        }
    });

    if (added || reordered) await batch.commit();
    return { added };
}
