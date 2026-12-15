import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium, expect, test} from "@playwright/test";
import {createCloudBackupHandler} from "../netlify/functions/cloud-backup.mjs";

const origin = "http://127.0.0.1:41791";
const root = fileURLToPath(new URL("..", import.meta.url));
const legacyJson = join(root, "tests/fixtures/previous.json");
const legacyPhotoBackup = join(root, "tests/fixtures/previous.ngbackup");
const recordsKey = "night-garage.records.v1";
const oldCar = "karin-futo-85";
const oldGun = "assassin-nipper-38";
const newCar = "albany-primo";
const newGun = "brainwasher-1992";
const oldJsonRecords = JSON.parse(readFileSync(legacyJson, "utf8"));

// Read the frozen NGAR v2 fixture independently of the production parser.
const archive = readFileSync(legacyPhotoBackup);
const imageOffset = 12 + archive.readUInt32BE(8);
const savedDirectory = JSON.parse(archive.subarray(12, imageOffset).toString("utf8"));
const originalBytes = Array.from(archive.subarray(imageOffset));

async function serveCheckout(context) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = join(root, url.pathname === "/" ? "index.html" : url.pathname);
    try {
      await route.fulfill({path});
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await route.fulfill({status: 404});
    }
  });
}

async function seedLegacySave(page) {
  await page.goto(origin);
  await page.evaluate(async ({key, directory, bytes}) => {
    // Write exactly the previous release's two stores, not the current app's API.
    localStorage.setItem(key, JSON.stringify(directory.records));
    const image = new Blob([Uint8Array.from(bytes)], {type: "image/png"});
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("night-garage-originals", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("photos", {keyPath: "id"});
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("photos", "readwrite");
        transaction.onabort = () => {
          database.close();
          reject(transaction.error);
        };
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.objectStore("photos").put({
          id: directory.photos[0].id, original: image, thumbnail: image, width: 2, height: 2,
        });
      };
    });
  }, {key: recordsKey, directory: savedDirectory, bytes: originalBytes});
  await page.reload();
}

async function assertLibraries(page, cars, guns) {
  await page.locator('nav a[href="#garage"]').click();
  for (const id of cars) {
    await expect(page.locator('#vehicle-list [data-action="garage-edit"][data-id="' + id + '"]')).toBeVisible();
  }
  await page.locator('nav a[href="#armory"]').click();
  for (const id of guns) {
    await expect(page.locator('#weapon-list [data-action="armory-edit"][data-id="' + id + '"]')).toBeVisible();
  }
}

async function assertOriginalPhoto(page) {
  await page.locator('nav a[href="#garage"]').click();
  const imageButton = page.locator('#vehicle-list [data-action="vehicle-photo"][data-id="' + oldCar + '"]');
  await expect(imageButton.locator("img")).toHaveAttribute("src", /^blob:/);
  await imageButton.click();
  const original = page.locator(".original-game-image img");
  await expect(original).toHaveAttribute("src", /^blob:/);
  const bytes = await original.evaluate(async (image) => {
    await image.decode();
    return Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer()));
  });
  expect(bytes).toEqual(originalBytes);
  await page.locator('#dialog [data-action="close"]').first().click();
}

async function addCarAndGun(page) {
  await page.locator('nav a[href="#catalog"]').click();
  await page.locator("#vehicle-search").fill("Albany Primo");
  await page.locator('#vehicle-list [data-action="garage-add"][data-id="' + newCar + '"]').click();
  await expect(page.locator("#toast")).toContainText("已加入我的车库");
  await page.locator('nav a[href="#weapons"]').click();
  await page.locator("#weapon-search").fill("Brainwasher");
  await page.locator('#weapon-list [data-action="armory-add"][data-id="' + newGun + '"]').click();
  await expect(page.locator("#toast")).toContainText("已加入我的枪械库");
}

async function importBackup(page, fixture) {
  await page.locator(".top-backup").click();
  await page.locator("#backup-input").setInputFiles(fixture);
  await expect(page.locator("#backup-feedback")).toContainText("已合并");
  await page.locator('#dialog [data-action="close"]').first().click();
}

test("old records and original screenshot survive; new car and gun survive reload and browser restart", async ({}, testInfo) => {
  const storageDirectory = testInfo.outputPath("browser-profile");
  let context = await chromium.launchPersistentContext(storageDirectory);
  try {
    await serveCheckout(context);
    const page = await context.newPage();
    await seedLegacySave(page);
    await assertLibraries(page, [oldCar], [oldGun]);
    await assertOriginalPhoto(page);
    await addCarAndGun(page);
    await page.reload();
    await assertLibraries(page, [oldCar, newCar], [oldGun, newGun]);
  } finally {
    await context.close();
  }

  context = await chromium.launchPersistentContext(storageDirectory);
  try {
    await serveCheckout(context);
    const page = await context.newPage();
    await page.goto(origin);
    await assertLibraries(page, [oldCar, newCar], [oldGun, newGun]);
    await assertOriginalPhoto(page);
  } finally {
    await context.close();
  }
});

test("old JSON imports through the backup dialog without removing current records", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);
  await addCarAndGun(page);
  await importBackup(page, legacyJson);
  await page.reload();
  await assertLibraries(page, [oldCar, newCar], [oldGun, newGun]);
});

test("old NGAR backup imports and restores the exact original screenshot", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);
  await importBackup(page, legacyPhotoBackup);
  await page.reload();
  await assertLibraries(page, [oldCar], [oldGun]);
  await assertOriginalPhoto(page);
});

test("one unreadable legacy row cannot hide or overwrite the rest of the save", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);
  const badRow = {id: "broken legacy id", name: "Synthetic unreadable car"};
  await page.evaluate(({key, records, row}) => {
    localStorage.setItem(key, JSON.stringify({...records, garage: [...records.garage, row]}));
  }, {key: recordsKey, records: oldJsonRecords, row: badRow});
  await page.reload();
  await assertLibraries(page, [oldCar], [oldGun]);
  await addCarAndGun(page);
  await page.reload();
  await assertLibraries(page, [oldCar, newCar], [oldGun, newGun]);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), recordsKey);
  expect(saved.unreadable).toContainEqual({collection: "garage", data: badRow});
});

test("IndexedDB vault automatically recovers garage and armory if localStorage is evicted", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);
  await addCarAndGun(page);
  await page.waitForTimeout(150);
  // Simulate mobile WebView/Safari wiping localStorage while IndexedDB persists
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await assertLibraries(page, [newCar], [newGun]);
  const healed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), recordsKey);
  expect(healed.garage.map(r => r.id)).toContain(newCar);
  expect(healed.armory.map(r => r.id)).toContain(newGun);
});

test("importing a valid backup recovers even when localStorage contains corrupted JSON", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);
  await page.evaluate(key => localStorage.setItem(key, "{corrupted json"), recordsKey);
  await page.reload();
  await expect(page.locator("#storage-title")).toContainText("暂时无法读取本机存档");
  await importBackup(page, legacyJson);
  await page.reload();
  await assertLibraries(page, [oldCar], [oldGun]);
});

test("exporting backup still succeeds with text records when a screenshot blob is missing and re-imports cleanly", async ({context, page}, testInfo) => {
  await serveCheckout(context);
  await page.goto(origin);
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      garage: [{id: "albany-primo", name: "Albany Primo", note: "still intact", location: "港站", tracker: "", photo: "original:00000000-0000-4000-8000-000000000001", register: null, sale: null, updated: 1000}],
      tips: [], references: [], wishlist: [], armory: [], weaponWishlist: [],
      unreadable: [{collection: "garage", data: {id: "bad id", name: "Broken", photo: "original:00000000-0000-4000-8000-000000000002"}}],
    }));
  }, recordsKey);
  await page.reload();
  await page.locator(".top-backup").click();
  const download = page.waitForEvent("download");
  await page.locator('#dialog [data-action="export"]').click();
  const exported = testInfo.outputPath("partial-missing-photo.ngbackup");
  await (await download).saveAs(exported);
  await expect(page.locator("#backup-feedback")).toContainText("已跳过");
  const raw = readFileSync(exported);
  const metaLen = raw.readUInt32BE(8);
  const manifest = JSON.parse(raw.subarray(12, 12 + metaLen).toString("utf8"));
  expect(manifest.records.garage[0].note).toBe("still intact");
  expect(manifest.records.unreadable[0].data.photo).toBe("");
  // Re-importing the exported file must succeed without missing-photo error
  await page.locator("#backup-input").setInputFiles(exported);
  await expect(page.locator("#backup-feedback")).toContainText("已合并");
});

test("recovery-code cloud backup works end-to-end against real cloud-backup.mjs handler (CAS, 409 merge, full wipe restore)", async ({context, page}) => {
  const memBlobs = new Map();
  let etagSeq = 1;
  const fakeBlobsStore = {
    async getWithMetadata(key) {
      const entry = memBlobs.get(key);
      if (!entry) return null;
      return {data: structuredClone(entry.data), etag: entry.etag, metadata: {}};
    },
    async setJSON(key, data, options = {}) {
      const existing = memBlobs.get(key);
      if (options.onlyIfNew && existing) return {modified: false};
      if (options.onlyIfMatch && (!existing || existing.etag !== options.onlyIfMatch)) return {modified: false};
      const etag = "etag-" + (etagSeq++);
      memBlobs.set(key, {data: structuredClone(data), etag});
      return {modified: true, etag};
    },
  };
  const realHandler = createCloudBackupHandler(() => fakeBlobsStore);

  await serveCheckout(context);
  await context.route("**/api/cloud-backup", async (route) => {
    const req = new Request(route.request().url(), {
      method: route.request().method(),
      headers: route.request().headers(),
      body: route.request().postData() ?? undefined,
    });
    const res = await realHandler(req);
    await route.fulfill({
      status: res.status,
      contentType: res.headers.get("content-type") || "application/json",
      body: await res.text(),
    });
  });
  await page.goto(origin);
  await addCarAndGun(page);

  await page.locator(".top-backup").click();
  await page.locator('#dialog [data-action="cloud-enable"]').click();
  const code = (await page.locator("#dialog .cloud-code").textContent()).trim();
  expect(code).toMatch(/^NG-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await page.locator('#dialog [data-action="close"]').first().click();

  // Simulate another device pushing revision #2 directly through the real handler to trigger a real 409 conflict
  const pullRes = await realHandler(new Request(origin + "/api/cloud-backup", {
    method: "POST",
    headers: {"content-type": "application/json", "x-ng-recovery-code": code},
    body: JSON.stringify({action: "pull"}),
  }));
  const pulled = await pullRes.json();
  const secondPush = await realHandler(new Request(origin + "/api/cloud-backup", {
    method: "POST",
    headers: {"content-type": "application/json", "x-ng-recovery-code": code},
    body: JSON.stringify({
      action: "push",
      baseRevision: pulled.revision,
      records: {
        ...pulled.records,
        garage: [...pulled.records.garage, {id: oldCar, name: "Karin Futo", note: "from other phone", location: "", tracker: "", photo: "", register: null, sale: null, updated: Date.now() + 5000}],
      },
    }),
  }));
  expect(secondPush.status).toBe(200);

  await page.locator(".top-backup").click();
  await page.locator('#dialog [data-action="cloud-sync-now"]').click();
  await expect(page.locator('#dialog [data-action="cloud-resolve-merge"]')).toBeVisible();
  await page.locator('#dialog [data-action="cloud-resolve-merge"]').click();
  await expect(page.locator("#dialog .cloud-status")).toContainText("已同步");
  await page.locator('#dialog [data-action="close"]').first().click();

  // Completely wipe both localStorage AND IndexedDB vault, then recover solely via recovery code
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise(resolve => {
      const req = indexedDB.deleteDatabase("night-garage-vault");
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  });
  await page.reload();
  await page.locator(".top-backup").click();
  await page.locator("#cloud-code-input").fill(code);
  await page.locator('#cloud-restore-form button[type="submit"]').click();
  await expect(page.locator("#dialog .cloud-code")).toHaveText(code);
  await page.locator('#dialog [data-action="close"]').first().click();
  await assertLibraries(page, [newCar, oldCar], [newGun]);

  // Also verify: unbinding, deleting locally (creating local tombstone), then re-entering recovery code restores cloud items cleanly
  await page.locator(".top-backup").click();
  await page.locator('#dialog [data-action="cloud-disconnect"]').click();
  await page.locator('#dialog [data-action="close"]').first().click();
  await page.locator('nav a[href="#garage"]').click();
  await page.locator(`#vehicle-list [data-action="garage-edit"][data-id="${newCar}"]`).click();
  await page.locator('#dialog [data-action="garage-remove-confirm"]').click();
  await page.locator('#dialog [data-action="delete-record"]').click();
  await page.locator(".top-backup").click();
  await page.locator("#cloud-code-input").fill(code);
  await page.locator('#cloud-restore-form button[type="submit"]').click();
  await expect(page.locator("#dialog .cloud-code")).toHaveText(code);
  await page.locator('#dialog [data-action="close"]').first().click();
  await assertLibraries(page, [newCar, oldCar], [newGun]);
});

test("Canis Mesa voice alias and factory trims, cinema blue border color, and armory attachment uncheck work", async ({context, page}) => {
  await serveCheckout(context);
  await page.goto(origin);

  // Voice alias "研磨" finds Canis Mesa and detail modal shows 6 factory trims
  await page.locator("#vehicle-search").fill("研磨");
  const mesaBtn = page.locator('#vehicle-list .model-title[data-id="canis-mesa"]');
  await expect(mesaBtn).toBeVisible();
  await mesaBtn.click();
  await expect(page.locator("#dialog .trim-pill")).toHaveCount(6);
  await expect(page.locator("#dialog")).toContainText("炎魔登山者 1");
  await expect(page.locator("#dialog")).toContainText("炎魔践踏者 3");
  await page.locator('#dialog [data-action="close"]').first().click();

  // Cinema blue border (#54798c -> rgb(84, 121, 140)) on 影视同款 vehicle and weapon cards
  await page.locator("#vehicle-search").fill("");
  await page.locator('[data-action="cinema-filter"]').click();
  const cinemaVehicleCard = page.locator("#vehicle-list .vehicle-row.is-cinema").first();
  await expect(cinemaVehicleCard).toBeVisible();
  await expect(cinemaVehicleCard).toHaveCSS("border-top-color", "rgb(84, 121, 140)");

  await page.locator('nav a[href="#weapons"]').click();
  await page.locator('[data-action="weapon-cinema-toggle"]').click();
  const cinemaWeaponCard = page.locator("#weapon-list .vehicle-row.is-cinema").first();
  await expect(cinemaWeaponCard).toBeVisible();
  await expect(cinemaWeaponCard).toHaveCSS("border-top-color", "rgb(84, 121, 140)");

  // Armory attachment uncheck does NOT stay checked even when note text exists (use modifiable gun klose-k17)
  await page.locator('[data-action="weapon-cinema-toggle"]').click();
  await page.locator("#weapon-search").fill("Klose K17");
  await page.locator('#weapon-list [data-action="armory-add"][data-id="klose-k17"]').click();
  await page.locator('nav a[href="#armory"]').click();
  await page.locator('#weapon-list [data-action="armory-edit"][data-id="klose-k17"]').click();
  const firstCheck = page.locator('#armory-form input[name^="att_on_"]').first();
  const firstNote = page.locator('#armory-form input[name^="att_note_"]').first();
  await firstCheck.check();
  await firstNote.fill("消音备注");
  await page.locator('#armory-form [type="submit"]').click();
  await page.locator('#weapon-list [data-action="armory-edit"][data-id="klose-k17"]').click();
  await expect(firstCheck).toBeChecked();
  await firstCheck.uncheck();
  await page.locator('#armory-form [type="submit"]').click();
  await page.locator('#weapon-list [data-action="armory-edit"][data-id="klose-k17"]').click();
  await expect(firstCheck).not.toBeChecked();
});
