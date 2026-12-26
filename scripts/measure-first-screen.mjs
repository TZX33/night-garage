import {readFile} from "node:fs/promises";
import {extname, resolve} from "node:path";
import {chromium} from "@playwright/test";

const root = resolve(process.argv[2] || "dist");
const baseline = process.argv.includes("--legacy");
const origin = "http://night-garage.test";
const launch = process.env.NIGHT_GARAGE_SINGLE_PROCESS ? {args: ["--single-process", "--no-zygote", "--disable-gpu"]} : {};
const mime = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml"};

for (const mobile of [false, true]) {
  for (const type of ["vehicles", "weapons"]) {
    const browser = await chromium.launch(launch);
    try {
      const page = await browser.newPage({
        viewport: mobile ? {width: 390, height: 844} : {width: 1280, height: 900},
        deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile,
      });
      const bytes = {scriptsAndData: 0, images: 0, total: 0};
      const hits = {scriptsAndData: 0, images: 0, offsiteImages: 0};
      await page.route("**/*", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) {
          if (request.resourceType() === "image") hits.offsiteImages++;
          return route.abort();
        }
        const path = resolve(root, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
        const extension = extname(path);
        let body;
        try {
          body = await readFile(path);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          return route.fulfill({status: 404});
        }
        const group = extension === ".js" || extension === ".json" ? "scriptsAndData" :
          mime[extension]?.startsWith("image/") ? "images" : null;
        bytes.total += body.length;
        if (group) {
          bytes[group] += body.length;
          hits[group]++;
        }
        return route.fulfill({body, contentType: mime[extension] || "application/octet-stream"});
      });
      const path = baseline ? (type === "vehicles" ? "/#catalog" : "/#weapons") : (type === "vehicles" ? "/" : "/weapons/");
      await page.goto(origin + path, {waitUntil: "networkidle"});
      await page.locator(baseline ? ".vehicle-row:visible" : ".catalog-row").first().waitFor();
      console.log(JSON.stringify({viewport: mobile ? "390x844 @3x" : "1280x900 @1x", type, bytes, hits}));
    } finally {
      await browser.close();
    }
  }
}
