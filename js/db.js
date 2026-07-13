const DB_NAME = 'setlistmanager';
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const idb = event.target.result;
      if (!idb.objectStoreNames.contains('bands')) {
        idb.createObjectStore('bands', { keyPath: 'id', autoIncrement: true });
      }
      if (!idb.objectStoreNames.contains('songs')) {
        idb.createObjectStore('songs', { keyPath: 'id', autoIncrement: true });
      }
      if (!idb.objectStoreNames.contains('setlists')) {
        const store = idb.createObjectStore('setlists', { keyPath: 'id', autoIncrement: true });
        store.createIndex('bandId', 'bandId');
      }
      if (!idb.objectStoreNames.contains('setlistSongs')) {
        const store = idb.createObjectStore('setlistSongs', { keyPath: 'id', autoIncrement: true });
        store.createIndex('setlistId', 'setlistId');
        store.createIndex('songId', 'songId');
      }
      if (!idb.objectStoreNames.contains('settings')) {
        idb.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const dbPromise = openDb();

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAll(storeName) {
  const idb = await dbPromise;
  const t = idb.transaction(storeName, 'readonly');
  return reqToPromise(t.objectStore(storeName).getAll());
}

async function getById(storeName, id) {
  const idb = await dbPromise;
  const t = idb.transaction(storeName, 'readonly');
  return reqToPromise(t.objectStore(storeName).get(id));
}

async function getByIndex(storeName, indexName, value) {
  const idb = await dbPromise;
  const t = idb.transaction(storeName, 'readonly');
  return reqToPromise(t.objectStore(storeName).index(indexName).getAll(value));
}

async function put(storeName, value) {
  const idb = await dbPromise;
  const obj = { ...value };
  if (obj.id === undefined || obj.id === null) delete obj.id;
  const t = idb.transaction(storeName, 'readwrite');
  return reqToPromise(t.objectStore(storeName).put(obj));
}

async function putRaw(storeName, value) {
  const idb = await dbPromise;
  const t = idb.transaction(storeName, 'readwrite');
  return reqToPromise(t.objectStore(storeName).put(value));
}

async function remove(storeName, id) {
  const idb = await dbPromise;
  const t = idb.transaction(storeName, 'readwrite');
  return reqToPromise(t.objectStore(storeName).delete(id));
}

// ---- Bands ----
export async function getBands() {
  const bands = await getAll('bands');
  return bands.sort((a, b) => a.name.localeCompare(b.name));
}
export async function getBand(id) {
  return getById('bands', id);
}
export async function saveBand(band) {
  return put('bands', band);
}
export async function deleteBand(id) {
  const setlists = await getByIndex('setlists', 'bandId', id);
  for (const sl of setlists) {
    await deleteSetlist(sl.id);
  }
  await remove('bands', id);
}

// ---- Songs ----
export async function getSongs() {
  const songs = await getAll('songs');
  return songs.sort((a, b) => a.nomeMusica.localeCompare(b.nomeMusica));
}
export async function getSong(id) {
  return getById('songs', id);
}
export async function saveSong(song) {
  return put('songs', song);
}
export async function deleteSong(id) {
  const refs = await getByIndex('setlistSongs', 'songId', id);
  for (const r of refs) await remove('setlistSongs', r.id);
  await remove('songs', id);
}

// ---- Setlists ----
export async function getSetlists() {
  const setlists = await getAll('setlists');
  return setlists.sort((a, b) => a.name.localeCompare(b.name));
}
export async function getSetlistsByBand(bandId) {
  return getByIndex('setlists', 'bandId', bandId);
}
export async function getSetlist(id) {
  return getById('setlists', id);
}
export async function saveSetlist(setlist) {
  return put('setlists', setlist);
}
export async function deleteSetlist(id) {
  const refs = await getByIndex('setlistSongs', 'setlistId', id);
  for (const r of refs) await remove('setlistSongs', r.id);
  await remove('setlists', id);
}

export async function getSongsForSetlist(setlistId) {
  const refs = await getByIndex('setlistSongs', 'setlistId', setlistId);
  refs.sort((a, b) => a.ordem - b.ordem);
  const songs = await Promise.all(refs.map((r) => getSong(r.songId)));
  return refs.map((r, i) => ({ song: songs[i], ordem: r.ordem }));
}

export async function replaceSetlistSongs(setlistId, orderedSongIds) {
  const refs = await getByIndex('setlistSongs', 'setlistId', setlistId);
  for (const r of refs) await remove('setlistSongs', r.id);
  for (let i = 0; i < orderedSongIds.length; i++) {
    await putRaw('setlistSongs', { setlistId, songId: orderedSongIds[i], ordem: i });
  }
}

// ---- Settings (used for the custom metronome click sound) ----
export async function getSetting(key) {
  const rec = await getById('settings', key);
  return rec ? rec.value : null;
}
export async function setSetting(key, value) {
  return putRaw('settings', { key, value });
}
