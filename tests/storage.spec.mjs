import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {createCloudBackupHandler} from "../netlify/functions/cloud-backup.mjs";
import {expect, origin, root, test} from "./site-fixture.mjs";

test("旧档导出保留 localStorage 原文、IndexedDB 主档与两种截图格式，且不写不上传", async ({page}) => {
  const previous = await readFile(join(root, "tests/fixtures/previous.json"), "utf8");
  const binary = await readFile(join(root, "tests/fixtures/previous.ngbackup"));
  const imageBase64 = binary.subarray(12 + binary.readUInt32BE(8)).toString("base64");
  const requests = [];
  page.on("request", request => requests.push(request.url()));
  await page.goto(origin + "/legacy-export/");
  const initial = await page.evaluate(async ({previous, imageBase64}) => {
    const records = JSON.parse(previous);
    const seed = (name, store, rows, keyPath) => new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        const target = request.result.createObjectStore(store, keyPath ? {keyPath} : undefined);
        for (const [key, data] of rows) key === null ? target.put(data) : target.put(data, key);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { request.result.close(); resolve(); };
    });
    const local = {records: previous, revision: "41", cloud: "not-for-local-export"};
    localStorage.setItem("night-garage.records.v1", local.records);
    localStorage.setItem("night-garage.records.rev.v1", local.revision);
    localStorage.setItem("night-garage.cloud.v1", local.cloud);
    const primary = {records, revision: 42, savedAt: 1740000000000};
    const bytes = Uint8Array.from(atob(imageBase64), char => char.charCodeAt(0));
    await seed("night-garage-vault", "kv", [["records-primary", primary], ["cloud-meta", local.cloud]]);
    await seed("night-garage-originals", "photos", [
      [null, {id: "original:a", width: 2, height: 1, original: new Blob([bytes], {type: "image/png"}),
        thumbnail: new Blob([bytes], {type: "image/webp"})}],
      [null, {id: "original:b", width: 2, height: 1, originalBytes: bytes.buffer, originalType: "image/png",
        thumbnailBytes: bytes.buffer, thumbnailType: "image/webp"}],
    ], "id");
    const store = IDBDatabase.prototype.transaction;
    window.usedModes = [];
    IDBDatabase.prototype.transaction = function (names, mode, ...options) {
      window.usedModes.push(mode);
      return store.call(this, names, mode, ...options);
    };
    return {primary, local};
  }, {previous, imageBase64});

  const download = page.waitForEvent("download");
  await page.getByRole("button", {name: "读取并导出 JSON"}).click();
  const archive = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(archive.format).toBe("night-garage-legacy-v1");
  expect(archive.primary).toEqual(initial.primary);
  expect(archive.localStorage).toEqual({
    "night-garage.records.v1": previous, "night-garage.records.rev.v1": "41",
  });
  expect(archive.photos).toHaveLength(2);
  for (const photo of archive.photos) {
    expect(photo.original).toEqual({type: "image/png", base64: imageBase64});
    expect(photo.thumbnail).toEqual({type: "image/webp", base64: imageBase64});
  }
  expect(archive.unreadable).toEqual([]);
  expect(await page.evaluate(() => usedModes)).toEqual(["readonly", "readonly"]);
  expect(await page.evaluate(() => ({records: localStorage.getItem("night-garage.records.v1"),
    revision: localStorage.getItem("night-garage.records.rev.v1"), cloud: localStorage.getItem("night-garage.cloud.v1"),
  }))).toEqual(initial.local);
  expect(requests.filter(url => !url.startsWith(origin + "/legacy-export/") && !url.startsWith(origin + "/static/"))).toEqual([]);
});

test("无旧档时不会创建 IndexedDB，也能原样导出损坏的旧记录", async ({page}) => {
  await page.goto(origin + "/legacy-export/");
  await page.getByRole("button", {name: "读取并导出 JSON"}).click();
  await expect(page.getByRole("status")).toHaveText("没有找到可导出的本机旧档。");
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  await page.evaluate(() => localStorage.setItem("night-garage.records.v1", "{不完整"));
  const download = page.waitForEvent("download");
  await page.getByRole("button", {name: "读取并导出 JSON"}).click();
  const archive = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(archive.localStorage["night-garage.records.v1"]).toBe("{不完整");
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
});

test("历史 Netlify 云备份函数仍可读取原档且拒绝过期版本覆盖", async () => {
  const blobs = new Map();
  let version = 0;
  const handler = createCloudBackupHandler(() => ({
    async getWithMetadata(key) { return structuredClone(blobs.get(key) ?? null); },
    async setJSON(key, data, options = {}) {
      const current = blobs.get(key);
      if ((options.onlyIfNew && current) || (options.onlyIfMatch && current?.etag !== options.onlyIfMatch)) {
        return {modified: false};
      }
      const etag = "test-" + (++version);
      blobs.set(key, {data: structuredClone(data), etag});
      return {modified: true, etag};
    },
  }));
  const request = body => handler(new Request(origin + "/api/cloud-backup", {
    method: "POST",
    headers: {"content-type": "application/json", "x-ng-recovery-code": "NG-ABCD-EFGH-JKLM-NPQR"},
    body: JSON.stringify(body),
  }));
  const previous = JSON.parse(await readFile(join(root, "tests/fixtures/previous.json"), "utf8"));
  expect((await request({action: "push", baseRevision: 0, records: previous})).status).toBe(200);
  const conflict = await request({action: "push", baseRevision: 0, records: {version: 1, garage: []}});
  expect(conflict.status).toBe(409);
  expect((await (await request({action: "pull"})).json()).records).toEqual(previous);
});
