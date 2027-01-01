export function uuid() {
    if (globalThis.crypto.randomUUID)
        return globalThis.crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return [...b].map((n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0')).join('');
}
export const fresh = () => ({ answer: '', photo: null, pending: false, attempt: uuid(), updated: 0 });
export const nonempty = (d) => !!(d.answer.trim() || d.photo);
export const keyFor = (student, version, previous) => [student, version, previous || 'initial'].join(':');
let dbp = null;
function database() {
    if (!dbp)
        dbp = new Promise((ok, fail) => {
            const r = indexedDB.open('theoremika-one', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('answers');
            r.onsuccess = () => ok(r.result);
            r.onerror = () => fail(r.error);
            r.onblocked = () => fail(Error('blocked'));
        });
    return dbp;
}
async function local(action, key, d) {
    const db = await database();
    return new Promise((ok, fail) => {
        const tx = db.transaction('answers', action === 'get' ? 'readonly' : 'readwrite'), store = tx.objectStore('answers');
        const r = action === 'get' ? store.get(key) : action === 'put' ? store.put(d, key) : store.delete(key);
        tx.oncomplete = () => ok(action === 'get' ? r.result : undefined);
        tx.onabort = () => fail(tx.error);
        tx.onerror = () => fail(tx.error);
    });
}
const mem = new Map();
let shared = false;
try {
    shared = sessionStorage.getItem('one:guest') === 'yes';
}
catch {
    shared = true;
}
export function sharedMode(on) {
    shared = on;
    mem.clear();
    try {
        sessionStorage.setItem('one:guest', on ? 'yes' : 'no');
    }
    catch {
        shared = true;
    }
}
export const isShared = () => shared;
export function forgetMemory() { mem.clear(); }
export async function readDraft(key) {
    const d = mem.get(key);
    if (d)
        return d;
    if (!shared) {
        try {
            return await local('get', key);
        }
        catch {
            return undefined;
        }
    }
}
export async function writeDraft(key, d) {
    const record = { ...d };
    mem.set(key, record);
    if (shared)
        return 'Только в этой вкладке. Не закрывай её до сдачи.';
    try {
        if (nonempty(d))
            await local('put', key, record);
        else
            await local('delete', key);
        return nonempty(d) ? 'Черновик сохранён на этом устройстве.' : 'До отправки ответ виден только тебе.';
    }
    catch {
        return 'Память устройства недоступна. Не закрывай вкладку до сдачи.';
    }
}
export async function eraseDraft(key) {
    mem.delete(key);
    if (!shared)
        try {
            await local('delete', key);
        }
        catch { /* a matching server ID is authoritative on reload */ }
}
