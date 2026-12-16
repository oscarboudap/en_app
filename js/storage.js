const DB_NAME = 'english-setlist';
const STORE = 'state';
const KEY = 'progress';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Load the saved state, migrating legacy localStorage data to IndexedDB. */
export async function loadState(fallbackKey, defaultState) {
  try {
    const db = await openDatabase();
    const saved = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (saved) return saved;
    const legacy = localStorage.getItem(fallbackKey);
    const migrated = legacy ? Object.assign(defaultState(), JSON.parse(legacy)) : defaultState();
    await saveState(migrated);
    return migrated;
  } catch (error) {
    console.error('IndexedDB unavailable; using localStorage fallback.', error);
    try {
      return Object.assign(defaultState(), JSON.parse(localStorage.getItem(fallbackKey) || 'null'));
    } catch (fallbackError) {
      console.error('Could not read local progress.', fallbackError);
      return defaultState();
    }
  }
}

/** Persist app state to IndexedDB and maintain a localStorage fallback. */
export async function saveState(state, fallbackKey = 'english-setlist-v1') {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state, KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (error) {
    console.error('Could not save to IndexedDB; saving fallback copy.', error);
  }
  try {
    localStorage.setItem(fallbackKey, JSON.stringify(state));
  } catch (error) {
    console.error('Could not save localStorage fallback.', error);
  }
}
