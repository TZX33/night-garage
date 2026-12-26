import {readFile, readdir, stat} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {loadCatalog} from "../scripts/catalog-data.mjs";
import {dist, expect, openCatalog, origin, root, test} from "./site-fixture.mjs";

const names = {vehicles: "车型对比", weapons: "枪械对比"};
const navigate = (page, label) => page.getByRole("navigation", {name: "主导航"}).getByRole("link", {name: label, exact: true}).click();
const search = page => page.locator("#catalog-search");

test("三大入口、旧 hash 退场，枪械和文化页不加载查车横幅", async ({page}) => {
  const requests = [];
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await openCatalog(page, "/#garage");
  await expect(page).toHaveURL(origin + "/");
  await expect(page.getByRole("navigation", {name: "主导航"}).getByRole("link")).toHaveText(["查车", "枪械道具", "夜航文化志"]);
  expect(requests.filter(path => path.includes("-index."))).toEqual([expect.stringContaining("vehicles-index.")]);
  expect(requests).not.toContain("/storage-engine.js");
  expect(requests).not.toContain("/local-photos.js");
  expect(requests).not.toContain("/weapons-catalog.js");
  expect(requests.some(path => path.includes("cloud-backup") || path.includes("legacy-export"))).toBe(false);
  await expect(page.locator(".top-backup, input[type=file], #storage-note")).toHaveCount(0);

  await page.locator(".hero img").evaluate(img => img.decode());
  const carHero = await page.locator(".hero img").evaluate(img => new URL(img.currentSrc).pathname);
  requests.length = 0;
  await page.goto(origin + "/#armory");
  await expect(page).toHaveURL(origin + "/weapons/");
  await expect(page.getByRole("heading", {name: "枪械与道具图鉴"})).toBeVisible();
  await expect(page.locator(".catalog-row")).toHaveCount(20);
  await page.locator(".hero img").evaluate(img => img.decode());
  expect(requests).not.toContain(carHero);
  expect(requests.filter(path => path.includes("-index."))).toEqual([expect.stringContaining("weapons-index.")]);
  const gunHero = await page.locator(".hero img").evaluate(img => new URL(img.currentSrc).pathname);

  requests.length = 0;
  await navigate(page, "夜航文化志");
  await expect(page).toHaveURL(origin + "/culture/");
  await page.locator(".hero img").evaluate(img => img.decode());
  expect(requests).not.toContain(carHero);
  expect(requests).not.toContain(gunHero);
  expect(requests.filter(path => path.includes("-index."))).toEqual([]);
  await navigate(page, "查车");
  await expect(page.getByRole("heading", {name: "车辆图鉴"})).toBeVisible();
});

test("炎魔语音别名、六套原厂外观、厂牌和影视可互跳", async ({page}) => {
  await openCatalog(page, "/");
  await search(page).fill("研磨");
  const mesa = page.locator('a.model-title[href="/vehicles/canis-mesa/"]');
  await expect(mesa).toHaveText("卡尼斯炎魔");
  await expect(page.locator(".catalog-trim-note")).toHaveText("6 套原厂外观");
  await mesa.click();
  await expect(page).toHaveURL(origin + "/vehicles/canis-mesa/");
  await expect(page.getByRole("heading", {level: 1})).toHaveText("卡尼斯炎魔");
  await expect(page.locator(".appearance")).toHaveCount(6);
  await page.goBack();
  await expect(search(page)).toHaveValue("研磨");
  await expect(mesa).toBeVisible();
  await mesa.click();
  await expect(page).toHaveURL(origin + "/vehicles/canis-mesa/");
  await page.getByRole("link", {name: "炎魔践踏者 3", exact: true}).click();
  await expect(page).toHaveURL(/#mesa-trekker-3$/);
  await expect(page.locator(".appearance:target")).toContainText("$975");
  await page.reload();
  await expect(page.locator(".appearance")).toHaveCount(6);

  await page.locator(".breadcrumbs").getByRole("link", {name: "Canis"}).click();
  await expect(page).toHaveURL(/\?brand=Canis$/);
  await expect(page.locator("#catalog-summary")).toContainText("Canis");
  await expect(mesa).toBeVisible();
  await mesa.click();
  await page.getByRole("link", {name: "《侏罗纪公园》", exact: true}).click();
  await expect(page).toHaveURL(origin + "/culture/movies/jurassic-park/");
  await expect(page.getByRole("heading", {level: 1})).toContainText("侏罗纪公园");
  await expect(page.locator('a.model-title[href="/vehicles/canis-mesa/"]')).toBeVisible();
});

test("直开车辆和枪械详情、基础款和特别版双向链接、浏览器后退", async ({page}) => {
  const direct = await page.goto(origin + "/vehicles/1010-cheetah/");
  expect(direct.status()).toBe(200);
  await expect(page.locator(".detail-lead")).toHaveClass(/is-standout/);
  expect(await page.locator(".detail-lead").evaluate(node => getComputedStyle(node).borderTopColor)).toBe("rgb(107, 91, 54)");
  await page.locator(".related-links").getByRole("link", {name: /^基础款/}).click();
  await expect(page).toHaveURL(origin + "/vehicles/grotti-cheetah-95/");
  await expect(page.locator(".detail-lead")).toHaveClass(/is-cinema/);
  expect(await page.locator(".detail-lead").evaluate(node => getComputedStyle(node).borderTopColor)).toBe("rgb(84, 121, 140)");
  await expect(page.locator(".rapid-read")).toContainText("确切出镜");
  await expect(page.locator(".rapid-read")).toContainText("社区解读");
  await page.locator('.related-links a[href="/vehicles/1010-cheetah/"]').click();
  await expect(page).toHaveURL(origin + "/vehicles/1010-cheetah/");
  await page.goBack();
  await expect(page).toHaveURL(origin + "/vehicles/grotti-cheetah-95/");
  await expect(page.locator(".detail-lead")).toHaveClass(/is-cinema/);

  expect((await page.goto(origin + "/weapons/klose-k17/")).status()).toBe(200);
  await expect(page.getByRole("heading", {level: 1})).toBeVisible();
  await expect(page.locator(".rapid-read")).toContainText("同系列");
  await expect(page.locator(".rapid-read")).toContainText("文化联想");
  expect((await page.reload()).status()).toBe(200);
  await expect(page.getByRole("heading", {name: "详细参数"})).toBeVisible();
});

for (const type of ["vehicles", "weapons"]) {
  test(type + " 最多 4 项对比、最优高亮、仅看差异，刷新不写档", async ({page}) => {
    await openCatalog(page, type === "vehicles" ? "/" : "/weapons/");
    if (type === "weapons") await page.getByRole("button", {name: "手枪·左轮", exact: true}).click();
    const rows = page.locator(".catalog-row");
    for (let i = 0; i < 4; i++) await rows.nth(i).getByRole("button", {name: /^加入对比/}).click();
    await rows.nth(4).getByRole("button", {name: /^加入对比/}).click();
    await expect(page.getByRole("status").filter({hasText: "最多对比 4 项"})).toBeVisible();
    const open = page.getByRole("button", {name: names[type], exact: true});
    await expect(open).toContainText("4/4");
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("thead th")).toHaveCount(5);
    await expect(dialog.locator("td.best-val").first()).toBeVisible();
    await expect(dialog.locator('tr[data-same="true"]').first()).toBeVisible();
    await dialog.getByRole("checkbox", {name: "仅看差异"}).check();
    await expect(dialog.locator('tr[data-same="true"]').first()).toBeHidden();
    await dialog.getByRole("checkbox", {name: "仅看差异"}).uncheck();
    await expect(dialog.locator('tr[data-same="true"]').first()).toBeVisible();
    await dialog.getByRole("button", {name: "关闭", exact: true}).click();

    await navigate(page, type === "vehicles" ? "枪械道具" : "查车");
    await expect(page.getByRole("button", {name: names[type === "vehicles" ? "weapons" : "vehicles"]})).toBeDisabled();
    await navigate(page, type === "vehicles" ? "查车" : "枪械道具");
    await expect(open).toContainText("4/4");
    await page.reload();
    await expect(open).toBeDisabled();
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  });
}

test("分类、双语与别名搜索、参数表与默认批量", async ({page}) => {
  await openCatalog(page, "/");
  await search(page).fill("Ubermacht Cypher");
  await expect(page.locator('a.model-title[href="/vehicles/ubermacht-cypher/"]')).toBeVisible();
  await search(page).fill("极速追杀");
  await expect(page.locator('a.model-title[href="/vehicles/vapid-dominator-65/"]')).toBeVisible();
  await search(page).clear();
  await page.getByRole("button", {name: "肌肉车", exact: true}).click();
  await expect(page.locator(".catalog-meta").first()).toContainText("肌肉车");
  await page.getByRole("button", {name: "参数表", exact: true}).click();
  await expect(page.locator(".catalog-table .catalog-value").first()).toBeVisible();
  await page.locator("#catalog-sort").selectOption("speed");
  await expect(page.locator("#catalog-sort")).toHaveValue("speed");

  await navigate(page, "枪械道具");
  await expect(page.locator(".catalog-row")).toHaveCount(20);
  await page.getByRole("button", {name: "显示更多", exact: true}).click();
  await expect(page.locator(".catalog-row")).toHaveCount(40);
  await search(page).fill("沙鹰 Kalinga");
  await expect(page.locator('a.model-title[href="/weapons/fairview-kalinga-50/"]')).toBeVisible();
  await search(page).fill("大狙");
  await expect(page.locator('a.model-title[href="/weapons/fairview-ff-50/"]')).toBeVisible();
  await search(page).fill("John Wick");
  await expect(page.locator('a.model-title[href="/weapons/klose-k17/"]')).toBeVisible();
});

test("响应式卡片 WebP、点开原图字节与尺寸不变、原型图展开前不请求", async ({page}) => {
  await openCatalog(page, "/");
  await search(page).fill("炎魔");
  const row = page.locator(".catalog-row").filter({has: page.locator('a.model-title[href="/vehicles/canis-mesa/"]')});
  const card = row.locator(".card-art img");
  const chosen = await card.evaluate(async img => {
    await img.decode();
    return {src: img.currentSrc, sizes: img.sizes, srcset: img.srcset, w: img.width, h: img.height};
  });
  expect(chosen.src).toMatch(/\/static\/[\da-f]{20}\.webp$/);
  expect(chosen.srcset).toContain("400w");
  expect(chosen.srcset).not.toContain("960w");
  expect(chosen.sizes).toContain("550px");
  expect(chosen.w).toBeGreaterThan(0);
  expect(chosen.h).toBeGreaterThan(0);
  // Clicking card image navigates directly to detail page (not raw lightbox)
  await row.locator(".card-art").click();
  await expect(page).toHaveURL(origin + "/vehicles/canis-mesa/");
  // On detail page, clicking main picture opens clean in-page zoom without "在新标签页打开原图"
  await page.locator(".picture-link").click();
  const original = page.locator("img.original-image");
  const details = await original.evaluate(async img => {
    await img.decode();
    return [img.getAttribute("src"), img.naturalWidth, img.naturalHeight];
  });
  expect(details).toEqual(["/assets/studio-covers/canis-mesa-v2.jpg", 832, 468]);
  await expect(page.getByRole("link", {name: "在新标签页打开原图"})).toHaveCount(0);
  const [source, copied] = await Promise.all([readFile(join(root, details[0])), readFile(join(dist, details[0]))]);
  expect(copied.equals(source)).toBe(true);

  const requested = [];
  page.on("request", req => requested.push(new URL(req.url()).pathname));
  await page.goto(origin + "/vehicles/karin-futo-85/");
  const photoPath = "/assets/prototypes/karin-futo-85-hd.jpg";
  expect(requested).not.toContain(photoPath);
  await expect(page.locator(".prototype-image > img")).toHaveCount(0);
  const load = page.waitForResponse(response => response.url() === origin + photoPath);
  await page.locator(".prototype-image summary").click();
  expect((await load).status()).toBe(200);
  await expect(page.locator(".prototype-image > img")).toBeVisible();
});

for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  test(`${viewport.width}×${viewport.height} 三入口与详情无横向溢出，横幅只有一份`, async ({page}) => {
    await page.setViewportSize(viewport);
    const urls = [
      "/", "/weapons/", "/culture/", "/culture/themes/", "/culture/themes/neon-miami/",
      "/culture/compare/", "/culture/brands/", "/culture/brands/grotti/",
      "/culture/movies/", "/culture/movies/john-wick/",
      "/vehicles/canis-mesa/", "/weapons/klose-k17/",
    ];
    for (const url of urls) {
      const images = [];
      const listener = req => { if (req.resourceType() === "image") images.push(req.url()); };
      page.on("request", listener);
      expect((await page.goto(origin + url)).status()).toBe(200);
      if (url === "/" || url === "/weapons/") await expect(page.locator(".catalog-row").first()).toBeVisible();
      const hero = page.locator(".hero img");
      if (await hero.count()) {
        const candidate = await hero.evaluate(async img => {
          await img.decode();
          const urls = [img.srcset, img.closest("picture").querySelector("source").srcset]
            .flatMap(src => src.split(",").map(entry => new URL(entry.trim().split(" ")[0], location.href).href));
          return {urls, current: img.currentSrc, isMobile: img.closest("picture").querySelector("source").srcset.includes(new URL(img.currentSrc).pathname)};
        });
        expect(images.filter(image => candidate.urls.includes(image))).toEqual([candidate.current]);
        expect(candidate.isMobile).toBe(viewport.width < 701);
      }
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      expect(widths[0], url).toBeLessThanOrEqual(widths[1]);
      page.off("request", listener);
    }
  });
}

test("公开产物无剧透条目、解锁原文、原始脚本，静态文件哈希和缓存可核对", async () => {
  const data = loadCatalog(root);
  expect(data.spoilers).toHaveLength(18);
  expect(data.unlockTexts).toHaveLength(183);
  const files = await readdir(join(dist, "weapons"), {withFileTypes: true});
  expect(files.filter(file => file.isDirectory())).toHaveLength(data.weapons.length);
  for (const row of data.spoilers) {
    await expect(stat(join(dist, "weapons", row.slug))).rejects.toMatchObject({code: "ENOENT"});
  }
  for (const filename of ["weapons-catalog.js", "storage-engine.js", "local-photos.js"]) {
    await expect(stat(join(dist, filename))).rejects.toMatchObject({code: "ENOENT"});
  }
  const statics = await readdir(join(dist, "static"));
  const indexes = statics.filter(name => name.endsWith(".json"));
  expect(indexes).toHaveLength(3);
  for (const name of statics.filter(name => !name.endsWith(".webp")).concat(statics.find(name => name.endsWith(".webp")))) {
    const bytes = await readFile(join(dist, "static", name));
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
    expect(name).toContain(hash);
    if (name.endsWith(".json")) {
      const text = bytes.toString("utf8");
      expect(text).not.toContain("unlockRaw");
      expect(data.unlockTexts.every(unlock => !text.includes(unlock))).toBe(true);
    }
  }
  const headers = await readFile(join(dist, "_headers"), "utf8");
  expect(headers).toMatch(/\/vehicles\/\*\n  Cache-Control: .*must-revalidate/);
  expect(headers).toMatch(/\/static\/\*\n  Cache-Control: .*31536000, immutable/);
});
