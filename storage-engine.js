"use strict";

window.NightGarageVault = (() => {
  const DB_NAME = "night-garage-vault";
  const STORE = "kv";
  const PRIMARY_KEY = "records-primary";
  const CLOUD_KEY = "cloud-meta";
  const CLOUD_LS_KEY = "night-garage.cloud.v1";
  const ENDPOINT = "/api/cloud-backup";
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars -> 80 bits in 16 chars
  const CODE_RE = /^NG-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

  let dbPromise = null;
  let persistState = "unknown"; // unknown | granted | denied | unsupported

  function openDb() {
    if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { db.close(); dbPromise = null; };
          resolve(db);
        };
      }).catch(err => {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  }

  async function idbGet(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onabort = () => reject(tx.error ?? new Error("IDB write aborted"));
      });
    } catch {
      return false;
    }
  }

  async function requestPersistence() {
    try {
      if (!navigator.storage?.persist) {
        persistState = "unsupported";
        return persistState;
      }
      const already = await navigator.storage.persisted?.();
      if (already) {
        persistState = "granted";
        return persistState;
      }
      const ok = await navigator.storage.persist();
      persistState = ok ? "granted" : "denied";
      return persistState;
    } catch {
      persistState = "unsupported";
      return persistState;
    }
  }

  async function loadPrimary() {
    return await idbGet(PRIMARY_KEY);
  }

  async function savePrimary(records, revision = Date.now()) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        const getReq = store.get(PRIMARY_KEY);
        let written = false;
        getReq.onsuccess = () => {
          const existing = getReq.result;
          // Refuse to let a stale revision overwrite a newer committed snapshot inside the transaction
          if (existing && Number(existing.revision) > revision) {
            written = false;
            return;
          }
          store.put({
            version: 1,
            revision,
            savedAt: Date.now(),
            records,
          }, PRIMARY_KEY);
          written = true;
        };
        getReq.onerror = () => reject(getReq.error);
        tx.oncomplete = () => resolve(written);
        tx.onabort = () => reject(tx.error ?? new Error("IDB write aborted"));
      });
    } catch {
      return false;
    }
  }

  function generateRecoveryCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    let raw = "";
    for (let i = 0; i < 16; i++) {
      raw += ALPHABET[bytes[i] & 31];
    }
    return "NG-" + raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8, 12) + "-" + raw.slice(12, 16);
  }

  function normalizeCode(input) {
    return String(input || "").trim().toUpperCase().replace(/\s+/g, "");
  }

  function isValidCode(code) {
    return CODE_RE.test(normalizeCode(code));
  }

  function readCloudMetaSync() {
    try {
      const m = JSON.parse(localStorage.getItem(CLOUD_LS_KEY));
      if (m && typeof m === "object" && isValidCode(m.code)) {
        return {
          code: normalizeCode(m.code),
          revision: Number(m.revision) || 0,
          lastSyncedAt: Number(m.lastSyncedAt) || 0,
          pending: Boolean(m.pending),
        };
      }
    } catch {}
    return null;
  }

  async function loadCloudMeta() {
    const fromIdb = await idbGet(CLOUD_KEY);
    if (fromIdb && isValidCode(fromIdb.code)) {
      try { localStorage.setItem(CLOUD_LS_KEY, JSON.stringify(fromIdb)); } catch {}
      return fromIdb;
    }
    const fromLs = readCloudMetaSync();
    if (fromLs) {
      await idbSet(CLOUD_KEY, fromLs);
      return fromLs;
    }
    return null;
  }

  async function saveCloudMeta(meta) {
    if (!meta) {
      try { localStorage.removeItem(CLOUD_LS_KEY); } catch {}
      await idbSet(CLOUD_KEY, null);
      return;
    }
    const clean = {
      code: normalizeCode(meta.code),
      revision: Number(meta.revision) || 0,
      lastSyncedAt: Number(meta.lastSyncedAt) || 0,
      pending: Boolean(meta.pending),
    };
    try { localStorage.setItem(CLOUD_LS_KEY, JSON.stringify(clean)); } catch {}
    await idbSet(CLOUD_KEY, clean);
  }

  function stripPhotosForCloud(records) {
    // Cloud backup stores text records only (garage, armory, attachments, wishlists, notes, references text).
    // Local screenshot IDs/base64 stay on device and in manual .ngbackup archives, including inside quarantined unreadable rows.
    const stripRow = row => {
      if (!row || typeof row !== "object") return row;
      const copy = {...row};
      if ("photo" in copy && copy.photo) copy.photo = "";
      return copy;
    };
    const stripUnreadable = entry => {
      if (!entry || typeof entry !== "object") return entry;
      if (entry.data && typeof entry.data === "object" && !Array.isArray(entry.data) && entry.data.photo) {
        return {...entry, data: {...entry.data, photo: ""}};
      }
      return entry;
    };
    const out = {
      version: 1,
      garage: (records.garage ?? []).map(stripRow),
      tips: (records.tips ?? []),
      references: (records.references ?? []).map(stripRow),
      wishlist: [...(records.wishlist ?? [])],
      armory: (records.armory ?? []).map(stripRow),
      weaponWishlist: [...(records.weaponWishlist ?? [])],
      unreadable: Array.isArray(records.unreadable) ? records.unreadable.map(stripUnreadable) : [],
    };
    if (records.tombstones && typeof records.tombstones === "object") {
      out.tombstones = records.tombstones;
    }
    return out;
  }

  async function cloudRequest(body, code = "") {
    const headers = {"Content-Type": "application/json"};
    if (code) headers["X-NG-Recovery-Code"] = normalizeCode(code);
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return {ok: false, unavailable: true, error: "当前网络暂不可达云备份服务，记录已安全保存在本机。"};
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        unavailable: true,
        status: response.status,
        error: "当前访问地址未启用云备份接口（云备份仅在 Netlify 正式站可用；本地存档与文件导出照常有效）。",
      };
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      return {ok: false, unavailable: true, error: "云端返回异常，请稍后重试。"};
    }
    return {...data, status: response.status};
  }

  async function cloudPush(code, records, baseRevision = 0, force = false) {
    return await cloudRequest({
      action: "push",
      baseRevision,
      force,
      records: stripPhotosForCloud(records),
    }, code);
  }

  async function cloudPull(code) {
    return await cloudRequest({action: "pull"}, code);
  }

  return {
    loadPrimary,
    savePrimary,
    requestPersistence,
    getPersistState: () => persistState,
    generateRecoveryCode,
    normalizeCode,
    isValidCode,
    readCloudMetaSync,
    loadCloudMeta,
    saveCloudMeta,
    stripPhotosForCloud,
    cloudPush,
    cloudPull,
  };
})();
