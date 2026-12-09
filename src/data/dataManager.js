import { defaultData } from "./defaultData";

// Data is kept in IndexedDB (hundreds of MB available) instead of
// localStorage (~5MB), so many PDFs and spreadsheets fit.
const STORAGE_KEY = "presentation-data";
const DB_NAME = "eight-btns";
const STORE = "kv";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function fromLocalStorage() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export async function loadData() {
  try {
    const data = await idbGet(STORAGE_KEY);
    if (data) return data;

    // One-time migration from the old localStorage storage
    const legacy = fromLocalStorage();
    if (legacy) {
      await idbSet(STORAGE_KEY, legacy);
      localStorage.removeItem(STORAGE_KEY);
      return legacy;
    }
  } catch {
    const legacy = fromLocalStorage();
    if (legacy) return legacy;
  }
  return structuredClone(defaultData);
}

export async function saveData(data) {
  try {
    await idbSet(STORAGE_KEY, data);
  } catch (err) {
    console.error("Failed to save data", err);
    alert("השמירה נכשלה – ייתכן שהקבצים גדולים מדי עבור הדפדפן.");
  }
}

export function resetData() {
  idbDelete(STORAGE_KEY).catch(() => {});
  localStorage.removeItem(STORAGE_KEY);
  return structuredClone(defaultData);
}
