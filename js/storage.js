const DB_NAME = "pdf-error-lookup";
const DB_VERSION = 2;
const STORE = "records";
const SOURCES = "sources";
const TRANSLATIONS = "translations";

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("model", "model", { unique: false });
        store.createIndex("code", "code", { unique: false });
      }
      if (!db.objectStoreNames.contains(SOURCES)) {
        db.createObjectStore(SOURCES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(TRANSLATIONS)) {
        db.createObjectStore(TRANSLATIONS, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveImport(records, source) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, SOURCES], "readwrite");
    const store = tx.objectStore(STORE);
    for (const item of records) store.put(item);
    tx.objectStore(SOURCES).put(source);
    tx.oncomplete = () => { db.close(); resolve(records.length); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getAllRecords() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => { db.close(); resolve(req.result || []); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getSources() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(SOURCES, "readonly").objectStore(SOURCES).getAll();
    req.onsuccess = () => { db.close(); resolve(req.result || []); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getCachedTranslation(id) {
  const db = await openDB();
  return new Promise((resolve) => {
    const req = db.transaction(TRANSLATIONS, "readonly").objectStore(TRANSLATIONS).get(id);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror = () => { db.close(); resolve(null); };
  });
}

export async function saveCachedTranslation(id, data) {
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(TRANSLATIONS, "readwrite");
    tx.objectStore(TRANSLATIONS).put({ id, ...data, updatedAt: Date.now() });
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); resolve(); };
  });
}

export async function clearAllData() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, SOURCES, TRANSLATIONS], "readwrite");
    tx.objectStore(STORE).clear();
    tx.objectStore(SOURCES).clear();
    tx.objectStore(TRANSLATIONS).clear();
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
