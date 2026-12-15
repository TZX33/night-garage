"use strict";

window.NightGaragePhotos = (() => {
  const databaseName = "night-garage-originals";
  const storeName = "photos";
  const assetPattern = /^original:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  const maxImageBytes = 32 * 1024 * 1024;
  const backupMagic = new Uint8Array([78, 71, 65, 82, 2, 0, 0, 0]); // NGAR, version 2
  const directoryLimit = 12 * 1024 * 1024;
  const urls = new Map();
  let connection;

  function database() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName, {keyPath: "id"});
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            connection = undefined;
          };
          resolve(db);
        };
      }).catch(error => {
        connection = undefined;
        throw error;
      });
    }
    return connection;
  }

  async function transact(mode, operation) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error("Photo storage interrupted"));
    });
  }

  async function imageType(file) {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return "image/png";
    if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
    const text = String.fromCharCode(...head);
    if (text.startsWith("RIFF") && text.slice(8) === "WEBP") return "image/webp";
    throw new Error("Not a supported image");
  }

  function newPhotoId() {
    // The phone can reach the site over LAN HTTP, where randomUUID is unavailable.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    return "original:" + [
      hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20),
    ].join("-");
  }

  async function storePhoto(file) {
    if (!(file instanceof Blob) || !file.size || file.size > maxImageBytes) {
      throw new Error("Image is too large or empty");
    }
    const original = file.slice(0, file.size, await imageType(file));
    const bitmap = await createImageBitmap(original);
    const {width, height} = bitmap;
    let thumbnail;
    try {
      if (!width || !height || width * height > 40_000_000) throw new Error("Image dimensions are too large");
      const scale = Math.min(1, 480 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      thumbnail = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.85));
      if (!thumbnail) throw new Error("Thumbnail could not be rendered");
    } finally {
      bitmap.close();
    }
    const id = newPhotoId();
    const asset = {id, original, thumbnail, width, height};
    try {
      await transact("readwrite", store => store.add(asset));
    } catch (error) {
      // Some WebKit storage sessions reject Blobs but will store the same bytes.
      if (error?.name !== "UnknownError" || !error.message.includes("Error preparing Blob/File data")) throw error;
      const [originalBytes, thumbnailBytes] = await Promise.all([original.arrayBuffer(), thumbnail.arrayBuffer()]);
      await transact("readwrite", store => store.add({
        id, width, height, originalBytes, thumbnailBytes,
        originalType: original.type, thumbnailType: thumbnail.type,
      }));
    }
    showAsset(asset);
    return id;
  }

  async function readPhoto(id) {
    const asset = await transact("readonly", store => store.get(id));
    if (!asset?.originalBytes) return asset;
    return {
      ...asset,
      original: new Blob([asset.originalBytes], {type: asset.originalType}),
      thumbnail: new Blob([asset.thumbnailBytes], {type: asset.thumbnailType}),
    };
  }

  function showAsset(asset) {
    if (urls.has(asset.id)) return false;
    urls.set(asset.id, {
      thumb: URL.createObjectURL(asset.thumbnail), full: URL.createObjectURL(asset.original),
      width: asset.width, height: asset.height,
      fileExtension: asset.original.type === "image/jpeg" ? "jpg" : asset.original.type.slice(6),
      personal: true,
    });
    return true;
  }

  async function restorePreviews(ids) {
    const missing = [...ids].filter(id => !urls.has(id));
    const assets = [];
    for (const id of missing) {
      try {
        const asset = await readPhoto(id);
        if (asset) assets.push(asset);
      } catch {
        // Skip unreadable single screenshot so other previews still restore.
      }
    }
    return assets.map(showAsset).some(Boolean);
  }

  async function remove(id) {
    if (!assetPattern.test(id)) return;
    await transact("readwrite", store => store.delete(id));
    const view = urls.get(id);
    if (view) {
      URL.revokeObjectURL(view.thumb);
      URL.revokeObjectURL(view.full);
      urls.delete(id);
    }
  }

  async function backup(records, ids, {allowMissing = false} = {}) {
    const originals = [];
    const photos = [];
    const missing = [];
    for (const id of ids) {
      let asset = null;
      try {
        asset = await readPhoto(id);
      } catch {
        asset = null;
      }
      if (!asset) {
        if (!allowMissing) throw new Error("Original photograph is missing");
        missing.push(id);
        continue;
      }
      photos.push({id, length: asset.original.size});
      originals.push(asset.original);
    }
    const cleanRecords = missing.length ? JSON.parse(JSON.stringify(records)) : records;
    if (missing.length) {
      const missingSet = new Set(missing);
      for (const col of ["garage", "references", "armory"]) {
        if (!Array.isArray(cleanRecords[col])) continue;
        for (const row of cleanRecords[col]) {
          if (row && missingSet.has(row.photo)) row.photo = "";
        }
      }
      if (Array.isArray(cleanRecords.unreadable)) {
        for (const entry of cleanRecords.unreadable) {
          if (entry?.data && typeof entry.data === "object" && missingSet.has(entry.data.photo)) {
            entry.data.photo = "";
          }
        }
      }
    }
    const directory = new TextEncoder().encode(JSON.stringify({records: cleanRecords, photos}));
    if (directory.length > directoryLimit) throw new Error("Backup index is too large");
    const prefix = new Uint8Array(backupMagic.length + 4);
    prefix.set(backupMagic);
    new DataView(prefix.buffer).setUint32(backupMagic.length, directory.length);
    const blob = new Blob([prefix, directory, ...originals], {type: "application/octet-stream"});
    return allowMissing ? {blob, missing, count: photos.length} : blob;
  }

  async function unpack(file) {
    const prefixLength = backupMagic.length + 4;
    const prefix = new Uint8Array(await file.slice(0, prefixLength).arrayBuffer());
    if (!backupMagic.every((value, index) => value === prefix[index])) {
      // Old JSON backups include screenshots inline and still restore unchanged.
      if (file.size > directoryLimit) throw new Error("Invalid JSON backup");
      return {records: JSON.parse(await file.text()), photos: new Map()};
    }
    if (prefix.length !== prefixLength) throw new Error("Incomplete backup");
    const length = new DataView(prefix.buffer).getUint32(backupMagic.length);
    let position = prefixLength + length;
    if (!length || length > directoryLimit || position > file.size) throw new Error("Invalid backup index");
    const directory = JSON.parse(await file.slice(prefixLength, position).text());
    if (!directory || !Array.isArray(directory.photos)) throw new Error("Invalid backup index");
    const photos = new Map();
    for (const {id, length: size} of directory.photos) {
      if (!assetPattern.test(id) || photos.has(id) || !Number.isInteger(size) ||
          size <= 0 || size > maxImageBytes || position + size > file.size) {
        throw new Error("Invalid photograph range");
      }
      photos.set(id, file.slice(position, position + size));
      position += size;
    }
    if (position !== file.size) throw new Error("Extra or missing backup data");
    return {records: directory.records, photos};
  }

  return {isId: value => typeof value === "string" && assetPattern.test(value),
          storePhoto, restorePreviews, remove, backup, unpack, maxImageBytes, view: id => urls.get(id)};
})();
