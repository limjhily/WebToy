/* store.js — 브라우저 안 저장소(IndexedDB). 막혀 있으면 메모리에만 보관합니다. */
const DB = (() => {
  let db = null;
  const mem = {};
  const open = () => new Promise(res => {
    try {
      const r = indexedDB.open('hanbeol', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { db = r.result; res(); };
      r.onerror = r.onblocked = () => res();
    } catch (e) { res(); }
  });
  const get = k => new Promise(res => {
    if (!db) return res(mem[k]);
    try {
      const q = db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(mem[k]);
    } catch (e) { res(mem[k]); }
  });
  const set = (k, v) => new Promise(res => {
    mem[k] = v;
    if (!db) return res();
    try {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(v, k);
      t.oncomplete = t.onerror = t.onabort = () => res();
    } catch (e) { res(); }
  });
  return { open, get, set, persistent: () => !!db };
})();
