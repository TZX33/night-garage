import {readFile} from "node:fs/promises";
import {extname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {test as base, expect} from "@playwright/test";
import {chromium} from "@playwright/test";

export const root = fileURLToPath(new URL("..", import.meta.url));
export const dist = join(root, "dist");
export const origin = "http://night-garage.test";
const contentTypes = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json",
  ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
};

// A single-process Chromium cannot reuse a worker browser across isolated contexts.
const browserTest = process.env.NIGHT_GARAGE_SINGLE_PROCESS ? base.extend({
  context: async ({}, use, testInfo) => {
    const browser = await chromium.launch(testInfo.project.use.launchOptions);
    try {
      const context = await browser.newContext({acceptDownloads: true});
      await use(context);
    } finally {
      await browser.close();
    }
  },
}) : base;

export const test = browserTest.extend({
  page: async ({page}, use) => {
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const path = join(dist, url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
      try {
        const body = await readFile(path);
        return route.fulfill({body, contentType: contentTypes[extname(path)] || "application/octet-stream"});
      } catch (error) {
        if (error.code === "ENOENT" || error.code === "EISDIR") return route.fulfill({status: 404});
        throw error;
      }
    });
    await use(page);
  },
});

export async function openCatalog(page, path) {
  const response = await page.goto(origin + path);
  expect(response.status()).toBe(200);
  await expect(page.locator(".catalog-row").first()).toBeVisible();
  return page;
}

export {expect};
