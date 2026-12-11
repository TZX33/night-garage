import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium, expect, test} from "@playwright/test";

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
