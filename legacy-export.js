"use strict";

const exportButton = document.getElementById("export-legacy");
const status = document.getElementById("export-status");

function openExisting(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let missing = false;
    request.onupgradeneeded = () => {
      // An open of a missing name would create an empty DB. Abort that upgrade instead.
      missing = true;
      request.transaction.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => missing ? resolve(null) : reject(request.error);
  });
}

async function readStore(dbName, storeName, read) {
  const db = await openExisting(dbName);
  if (!db) return null;
  try {
    if (!db.objectStoreNames.contains(storeName)) return null;
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readonly");
      const request = read(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result ?? null);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

async function binary(value, type) {
  if (value == null) return null;
  const blob = value instanceof Blob ? value : new Blob([value], {type});
  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",", 2)[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return {type: blob.type, base64};
}

async function readPhotos() {
  const rows = await readStore("night-garage-originals", "photos", store => store.getAll());
  const photos = [];
  for (const row of rows ?? []) {
    photos.push({
      id: row.id, width: row.width, height: row.height,
      original: await binary(row.original ?? row.originalBytes, row.originalType),
      thumbnail: await binary(row.thumbnail ?? row.thumbnailBytes, row.thumbnailType),
    });
  }
  return photos;
}

async function readArchive() {
  const archive = {format: "night-garage-legacy-v1", localStorage: {}, primary: null, photos: [], unreadable: []};
  try {
    for (const key of ["night-garage.records.v1", "night-garage.records.rev.v1"]) {
      const value = localStorage.getItem(key);
      if (value !== null) archive.localStorage[key] = value;
    }
  } catch {
    archive.unreadable.push("本地记录（localStorage）");
  }
  try {
    archive.primary = await readStore("night-garage-vault", "kv", store => store.get("records-primary"));
  } catch {
    archive.unreadable.push("主档（IndexedDB）");
  }
  try {
    archive.photos = await readPhotos();
  } catch {
    archive.unreadable.push("截图（IndexedDB）");
  }
  return archive;
}

exportButton.addEventListener("click", async () => {
  exportButton.disabled = true;
  status.textContent = "正在读取旧档…";
  try {
    const archive = await readArchive();
    const found = Object.keys(archive.localStorage).length || archive.primary || archive.photos.length;
    const warning = archive.unreadable.length ? "未能读取：" + archive.unreadable.join("、") + "。" : "";
    if (!found) {
      status.textContent = "没有找到可导出的本机旧档。" + warning;
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(archive, null, 2)], {type: "application/json"}));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "夜航车库-旧档.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "JSON 下载已开始。" + warning + "旧档未改动。";
  } catch {
    status.textContent = "没有完成导出。旧档未改动。";
  } finally {
    exportButton.disabled = false;
  }
});
