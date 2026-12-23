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
    setDoc,
    addDoc,
    deleteDoc,
    updateDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
    getStorage,
    ref,
    uploadBytes,
    getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";
import { adminEmail, firebaseConfig } from "./firebase-config.js";

const previousFamilyName = "Ardhacakë të tjerë";
const currentFamilyName = "Familje të tjera";

const configIsReady = Object.values(firebaseConfig).every(value =>
    typeof value === "string" && value.length > 0 && !value.startsWith("PASTE_")
);

function getServices() {
    if (!configIsReady) {
        throw new Error("Plotëso firebase-config.js me konfigurimin Web App të Firebase.");
    }

    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    return { app, auth: getAuth(app), db: getFirestore(app) };
}

function canonicalFamilyName(name) {
    return name === previousFamilyName ? currentFamilyName : name;
}

function canonicalizeFamily(family) {
    const name = canonicalFamilyName(family.name);
    return name === family.name ? family : { ...family, name };
}

function familyDocumentId(name) {
    const canonicalName = canonicalFamilyName(name);
    const stableName = canonicalName === currentFamilyName ? previousFamilyName : canonicalName;
    const id = stableName.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id) throw new Error("Emri i familjes nuk mund të përdoret si ID në Firebase.");
    return id;
}

export function isFirebaseConfigured() {
    return configIsReady;
}

export function mergeFamilyTrees(localFamilies, cloudFamilies) {
    const local = localFamilies.map(canonicalizeFamily);
    const cloud = cloudFamilies.map(canonicalizeFamily);
    const cloudByName = new Map(cloud.map(family => [family.name, family]));
    const merged = local.map(family => cloudByName.get(family.name) || family);
    const mergedNames = new Set(merged.map(family => family.name));
    cloud.forEach(family => {
        if (!mergedNames.has(family.name)) {
            merged.push(family);
            mergedNames.add(family.name);
        }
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
            .map(({ order, ...family }) => canonicalizeFamily(family));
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

export function watchNews(onData, onError) {
    const { db } = getServices();
    return onSnapshot(collection(db, "news"), snapshot => {
        const news = snapshot.docs
            .map(item => ({ id: item.id, ...item.data() }))
            .sort((a, b) => {
                const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || a.date || 0).getTime();
                const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || b.date || 0).getTime();
                return bTime - aTime;
            });
        onData(news);
    }, onError);
}

async function resizeNewsImage(file) {
    const bitmap = await createImageBitmap(file);
    const maxWidth = 1600;
    const scale = Math.min(1, maxWidth / bitmap.width);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
}

export async function uploadNewsImages(files) {
    const { app } = getServices();
    const storage = getStorage(app);
    const urls = [];

    for (const file of Array.from(files || [])) {
        if (!file.type.startsWith("image/")) continue;
        const resized = await resizeNewsImage(file);
        const safeName = file.name.replace(/[^a-z0-9_.-]/gi, "-").toLowerCase();
        const randomId = `${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        const imageRef = ref(storage, `news/${Date.now()}-${randomId}-${safeName}`);
        await uploadBytes(imageRef, resized, { contentType: "image/jpeg" });
        urls.push(await getDownloadURL(imageRef));
    }

    return urls;
}

export async function saveNews(news) {
    const { db } = getServices();
    await addDoc(collection(db, "news"), {
        ...news,
        createdAt: serverTimestamp()
    });
}

export async function deleteNews(news) {
    const { db } = getServices();
    await deleteDoc(doc(db, "news", news.id));
}

export async function updateNews(newsId, news) {
    const { db } = getServices();
    await updateDoc(doc(db, "news", newsId), news);
}

export function watchBusinesses(onData, onError) {
    const { db } = getServices();
    return onSnapshot(collection(db, "businesses"), snapshot => {
        const businesses = snapshot.docs
            .map(item => ({ id: item.id, ...item.data() }))
            .sort((a, b) => (a.order || 0) - (b.order || 0));
        onData(businesses);
    }, onError);
}

export async function uploadBusinessLogo(file) {
    if (!file) return "";
    const { app } = getServices();
    const storage = getStorage(app);
    const resized = await resizeNewsImage(file);
    const safeName = file.name.replace(/[^a-z0-9_.-]/gi, "-").toLowerCase();
    const randomId = `${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    const logoRef = ref(storage, `businesses/${Date.now()}-${randomId}-${safeName}`);
    await uploadBytes(logoRef, resized, { contentType: "image/jpeg" });
    return await getDownloadURL(logoRef);
}

export async function saveBusiness(business, order = Date.now()) {
    const { db } = getServices();
    await addDoc(collection(db, "businesses"), {
        ...business,
        order,
        createdAt: serverTimestamp()
    });
}

export async function deleteBusiness(business) {
    const { db } = getServices();
    await deleteDoc(doc(db, "businesses", business.id));
}

export async function updateBusiness(businessId, business) {
    const { db } = getServices();
    await updateDoc(doc(db, "businesses", businessId), business);
}
