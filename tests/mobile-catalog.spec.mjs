import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {expect, test} from "@playwright/test";

const origin = "http://127.0.0.1:41791";
const root = fileURLToPath(new URL("..", import.meta.url));
const nipper = "assassin-nipper-38";

test.use({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});

test.beforeEach(async ({context, page}) => {
  await context.route(/^https?:\/\//, async (route) => {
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
  await page.goto(origin + "/#catalog");
});

test("mobile search finds exact entries by accent-free names and aliases", async ({page}) => {
  const vehicleSearch = page.locator("#vehicle-search");
  await vehicleSearch.fill("Ubermacht Cypher");
  await expect(page.locator('#vehicle-list .model-title[data-id="ubermacht-cypher"]')).toBeVisible();
  await vehicleSearch.fill("极速追杀");
  await expect(page.locator('#vehicle-list .model-title[data-id="vapid-dominator-65"]')).toBeVisible();

  await page.locator('nav a[href="#weapons"]').tap();
  const gunSearch = page.locator("#weapon-search");
  await gunSearch.fill("沙鹰 Kalinga");
  await expect(page.locator('#weapon-list .model-title[data-id="fairview-kalinga-50"]')).toBeVisible();
  await gunSearch.fill("沙漠之鹰");
  await expect(page.locator('#weapon-list .model-title[data-id="fairview-ff-50"]')).toHaveCount(0);
  await gunSearch.fill("大狙");
  await expect(page.locator('#weapon-list .model-title[data-id="fairview-ff-50"]')).toBeVisible();
  await expect(page.locator('#weapon-list .model-title[data-id="fairview-kalinga-50"]')).toHaveCount(0);
  await gunSearch.fill("沙鹰 Nipper");
  await expect(page.locator("#weapon-list .model-title")).toHaveCount(0);
  await gunSearch.fill("喷子");
  await expect(page.locator('#weapon-list .model-title[data-id="girardi-super400"]')).toBeVisible();
  await gunSearch.fill("John Wick");
  await expect(page.locator('#weapon-list .model-title[data-id="klose-k17"]')).toBeVisible();
});

test("a personal gun screenshot displays in the armory and opens at original size after reload", async ({page}) => {
  await page.locator('nav a[href="#weapons"]').tap();
  await page.locator("#weapon-search").fill("Assassin Nipper");
  await page.locator(`#weapon-list [data-action="armory-add"][data-id="${nipper}"]`).tap();
  await page.locator('nav a[href="#armory"]').tap();
  await page.locator(`#weapon-list [data-action="armory-edit"][data-id="${nipper}"]`).tap();

  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const context = canvas.getContext("2d");
    context.fillStyle = "#4488cc";
    context.fillRect(0, 0, 640, 360);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('#armory-form input[type="file"]').setInputFiles({
    name: "test-screenshot.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await page.locator('#armory-form [type="submit"]').tap();
  await expect(page.locator("#dialog")).not.toBeVisible();

  const thumbnail = page.locator(`#weapon-list .weapon-thumb[data-id="${nipper}"] img`);
  await expect(thumbnail).toHaveAttribute("src", /^blob:/);
  await page.reload();
  await expect(thumbnail).toHaveAttribute("src", /^blob:/);
  await thumbnail.tap();
  const original = page.locator(".weapon-detail-stage img");
  await expect(original).toHaveAttribute("src", /^blob:/);
  const dimensions = await original.evaluate(async (image) => {
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  });
  expect(dimensions).toEqual([640, 360]);
});

test("browser back clears details from the previous tab", async ({page}) => {
  await page.locator('nav a[href="#weapons"]').tap();
  await page.locator("#weapon-search").fill("Assassin Nipper");
  await page.locator(`#weapon-list .model-title[data-id="${nipper}"]`).tap();
  await expect(page.locator("#dialog")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#catalog$/);
  await expect(page.locator('nav a[href="#catalog"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#dialog")).not.toBeVisible();
  await page.locator("#vehicle-search").tap();
});

test("backups still import and export when the browser refuses Blob storage", async ({page}, testInfo) => {
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, ...args) {
      if (this.name === "photos" && value.original instanceof Blob) {
        throw new DOMException("Error preparing Blob/File data to be stored in object store", "UnknownError");
      }
      return add.call(this, value, ...args);
    };
  });
  await page.reload();

  const previous = join(root, "tests/fixtures/previous.ngbackup");
  await page.locator(".top-backup").tap();
  await page.locator("#backup-input").setInputFiles(previous);
  await expect(page.locator("#backup-feedback")).toContainText("已合并");
  await page.reload();

  await page.locator('nav a[href="#garage"]').tap();
  const photo = page.locator('#vehicle-list [data-action="vehicle-photo"][data-id="karin-futo-85"]');
  await expect(photo.locator("img")).toHaveAttribute("src", /^blob:/);
  await page.locator(".top-backup").tap();
  const download = page.waitForEvent("download");
  await page.locator('#dialog [data-action="export"]').tap();
  const exported = testInfo.outputPath("exported.ngbackup");
  await (await download).saveAs(exported);

  const originalBytes = (path) => {
    const archive = readFileSync(path);
    return archive.subarray(12 + archive.readUInt32BE(8));
  };
  expect(originalBytes(exported)).toEqual(originalBytes(previous));
});
