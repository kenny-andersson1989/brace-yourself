// Fotodagboken. Bilderna sparas i IndexedDB på telefonen och lämnar den bara om du själv exporterar.

const DB = 'braceyourself';
const STORE = 'photos';
export const RESTORE_MARKER = '!restore-marker';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const s = req.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('idx', 'idx');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(error => { dbp = null; throw error; });
  }
  return dbp;
}

function tx(mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const res = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(res?.result ?? res);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Photo transaction aborted'));
  }));
}

// Alla foton, utan själva bilden (den hämtas med url()).
let cache = null;
export async function all() {
  if (!cache) {
    const rows = await exportAll();
    cache = rows.map(({ blob, ...meta }) => ({ ...meta, size: blob?.size || 0 }));
    cache.sort((a, b) => a.idx - b.idx || a.at - b.at);
  }
  return cache;
}

export async function add({ idx, angle, blob, date }) {
  const photo = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), idx, angle, date, at: Date.now(), blob };
  await tx('readwrite', (s) => s.put(photo));
  cache = null;
  return photo.id;
}

export async function remove(id) {
  await tx('readwrite', (s) => s.delete(id));
  const u = urls.get(id);
  if (u) { URL.revokeObjectURL(u); urls.delete(id); }
  cache = null;
}

export async function blob(id) {
  const row = await tx('readonly', (s) => s.get(id));
  return row?.blob || null;
}

const urls = new Map();
export async function url(id) {
  if (!urls.has(id)) {
    const b = await blob(id);
    if (!b) return '';
    urls.set(id, URL.createObjectURL(b));
  }
  return urls.get(id);
}

// Senaste fotot av en vinkel för den här skenan eller en tidigare (för spökbilden).
export async function previous(angle, idx) {
  const list = (await all()).filter((p) => p.angle === angle && p.idx <= idx);
  return list[list.length - 1] || null;
}

export async function latestFor(angle, idx) {
  const list = (await all()).filter((p) => p.angle === angle && p.idx === idx);
  return list[list.length - 1] || null;
}

// För säkerhetskopian.
export async function exportAll() {
  const rows = await tx('readonly', (s) => s.getAll());
  return rows.filter(row => row.id !== RESTORE_MARKER);
}

export async function restoreMarker() {
  const marker = await tx('readonly', s => s.get(RESTORE_MARKER));
  return marker?.restoreId;
}

export async function importAll(rows, restoreId) {
  await tx('readwrite', (s) => {
    try {
      s.clear();
      for (const row of rows) s.add(row);
      if (restoreId) s.add({ id: RESTORE_MARKER, restoreId });
    } catch (error) {
      s.transaction.abort();
      throw error;
    }
  });
  invalidate();
}

function invalidate() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  cache = null;
}

export async function clearAll() {
  await tx('readwrite', (s) => s.clear());
  invalidate();
}

// Gör om en bild till JPEG med en största sida, så att den inte tar onödig plats.
export async function shrink(source, max = 1440, quality = 0.85) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', quality));
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
