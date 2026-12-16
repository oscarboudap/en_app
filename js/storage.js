const DB_NAME = 'english-setlist';
const STORE = 'state';
const KEY = 'progress';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      if (!request.result.objectStoreNames.contains('secrets')) request.result.createObjectStore('secrets');
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

/** Save the user's Anthropic key in a separate IndexedDB object store only. */
export async function saveApiKey(value) {
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('secrets', 'readwrite');
    if (value) tx.objectStore('secrets').put(value, 'anthropic');
    else tx.objectStore('secrets').delete('anthropic');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

/** Read the locally stored Anthropic key without including it in app exports. */
export async function loadApiKey() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('secrets').objectStore('secrets').get('anthropic');
    request.onsuccess = () => resolve(request.result || '');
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
