import {readFile, stat} from "node:fs/promises";
import {join} from "node:path";
import {loadCatalog} from "../scripts/catalog-data.mjs";
import {reviewUpstream} from "../scripts/review-upstream.mjs";
import {dist, expect, openCatalog, origin, root, test} from "./site-fixture.mjs";

test("基础款先于特别版；传动轴短名、双语搜索和旧详情链接都有效", async ({page}) => {
  await openCatalog(page, "/");
  await expect(page.locator("#catalog-sort")).toHaveValue("default");
  await expect(page.locator(".catalog-row.is-standout")).toHaveCount(0);
  const search = page.locator("#catalog-search");
  const list = page.locator(".catalog-row");
  const names = ["女妖", "安旅者", "赫斯勒", "君主", "马绍尔", "铁腕", "虚华", "游侠"];
  for (const query of ["传动轴", "DriveShaft"]) {
    await search.fill(query);
    await expect(list).toHaveCount(8);
    await expect(page.locator(".catalog-variant")).toHaveText(Array(8).fill("荧幕名车"));
    expect((await list.locator(".model-title").allTextContents()).sort()).toEqual(names.toSorted());
  }
  await page.locator("#catalog-sort").selectOption("nameZh");
  const shown = await list.locator(".model-title").allTextContents();
  expect(shown).toEqual(names.toSorted((a, b) => a.localeCompare(b, "zh-CN")));
  await page.locator("#catalog-sort").selectOption("nameEn");
  await expect(list.locator(".model-alias").first()).toHaveText("Banshee");
  await search.clear();
  await page.locator("#catalog-sort").selectOption("speed");
  const values = await list.locator(".catalog-value").allTextContents();
  const speeds = values.map(value => Number(value.trim().split(/\s+/).at(-1)));
  expect(speeds.every(Number.isFinite)).toBe(true);
  expect(speeds).toEqual(speeds.toSorted((a, b) => b - a));

  await page.goto(origin + "/vehicles/driveshaft-banshee/");
  await expect(page.getByRole("heading", {level: 1})).toHaveText("《传动轴》女妖");
  await expect(page.locator(".detail-alias")).toHaveText("DriveShaft Banshee");
});

test("登记适用性、出售区间与单点样本、枪械道具来源与缺图明确区分", async ({page}) => {
  const data = loadCatalog(root);
  expect(data.vehicles.filter(row => row.registration === "unregistrable")).toHaveLength(13);
  for (const row of data.vehicles.filter(row => row.registration === "unregistrable")) {
    expect(row.metrics.registerFee).toBe("不适用");
    expect(row.registrationSource).toMatch(/^https:/);
  }
  await page.goto(origin + "/vehicles/stanier-g2-police-cruiser/");
  await expect(page.locator(".spec-grid")).toContainText("不可登记");
  await expect(page.locator(".spec-grid")).toContainText("不适用");
  await page.goto(origin + "/vehicles/karin-futo-85/");
  await expect(page.locator(".spec-grid")).toContainText("GTA$ 600–3,350");
  await expect(page.locator(".spec-grid")).toContainText("GTA$ 1,430（不替代区间）");
  await page.goto(origin + "/vehicles/albany-primo/");
  await expect(page.locator(".spec-grid")).toContainText("待核：RWD / FWD");

  await openCatalog(page, "/weapons/");
  await expect(page).toHaveTitle(/枪械道具/);
  await page.getByRole("button", {name: "道具·装备", exact: true}).click();
  const search = page.locator("#catalog-search");
  for (const [query, slug] of [["篮球", "basketball"], ["网球拍", "tennis-racket"], ["排球", "volleyball"]]) {
    await search.fill(query);
    await expect(page.locator(`a.model-title[href="/weapons/${slug}/"]`)).toBeVisible();
  }
  await page.getByRole("button", {name: "全部", exact: true}).first().click();
  await search.fill("Arras Flasher");
  await page.locator('a.model-title[href="/weapons/arras-flasher/"]').click();
  await expect(page.locator(".spec-grid")).toContainText("不计入");
  await page.goto(origin + "/weapons/pocketblast-dsg/");
  await expect(page.locator(".detail-no-photo")).toContainText("暂无经核可展示的独立游戏图");
  await expect(page.locator(".spec-grid")).toContainText("30 发");
});

test("独立文化索引完整引用公开条目，已入库才提供可访问的原图和 WebP", async ({page}) => {
  const data = loadCatalog(root);
  const requests = [];
  page.on("request", request => requests.push(request.url()));
  await openCatalog(page, "/");
  await openCatalog(page, "/weapons/");
  await page.goto(origin + "/culture/");
  const index = await page.locator("#workspace").getAttribute("data-culture-index");
  expect(requests.some(url => url.includes("culture-index.") || url.includes("/assets/prototypes/"))).toBe(false);
  const culture = await page.evaluate(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error("文化索引请求失败：" + response.status);
    return response.json();
  }, index);
  expect(culture.schemaVersion).toBe(1);
  for (const type of ["vehicles", "weapons"]) {
    const hooks = culture.entries[type];
    expect(Object.keys(hooks)).toHaveLength(data[type].length);
    for (const row of data[type]) expect(hooks[row.slug].hook.length).toBeGreaterThanOrEqual(12);
    expect(Object.values(hooks).every(row => row.hook.length <= 16)).toBe(true);
  }
  expect(culture.comparisons).toHaveLength(24);
  const readyComparisons = culture.comparisons.filter(row => row.status === "ready");
  expect(readyComparisons).toHaveLength(21);
  expect(readyComparisons.filter(row => row.compareMode === "slider")).toHaveLength(8);
  expect(readyComparisons.filter(row => row.compareMode === "side")).toHaveLength(13);
  const localFiles = async media => {
    for (const name of [media.original, ...media.variants.map(it => it.url)]) {
      expect((await stat(join(dist, name))).size).toBeGreaterThan(0);
    }
  };
  for (const item of culture.comparisons) {
    expect(culture.entries[item.type][item.slug].hook).toBe(item.hook);
    expect(item.hotspots).toHaveLength(2);
    expect(item.hotspots.every(point => point.part && point.label.length <= 12 && point.note)).toBe(true);
    expect(item.reality.url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(item.reality.licenceUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    expect(item.reality.credit).toBeTruthy();
    await localFiles(item.game);
    if (item.status === "ready") {
      expect(item.reality.media.variants.length).toBeGreaterThanOrEqual(3);
      await localFiles(item.reality.media);
      expect(await readFile(join(dist, item.reality.media.original))).toEqual(await readFile(join(root, item.reality.media.original)));
    } else {
      expect(item.status).toBe("pending-photo");
      expect(item.reality.media).toBeNull();
    }
  }
  expect(culture.themes.map(theme => theme.id)).toEqual(["neon-miami", "muscle-golden", "jdm-street", "silver-screen"]);
  for (const theme of culture.themes) {
    await localFiles(theme.cover);
    expect(theme.items.length).toBeGreaterThanOrEqual(6);
    expect(theme.items.length).toBeLessThanOrEqual(10);
    for (const item of theme.items) expect(culture.entries[item.type][item.slug]).toBeTruthy();
  }
  for (const type of ["vehicles", "weapons"]) {
    const rows = culture.brands.filter(brand => brand.kind === type);
    expect(rows.map(brand => brand.name).toSorted()).toEqual([...new Set(data[type].map(row => row.brand).filter(Boolean))].toSorted());
    for (const brand of rows) {
      expect(data[type].filter(row => row.brand === brand.name)).toHaveLength(brand.count);
      expect(data[type].find(row => row.slug === brand.sampleSlug)?.brand).toBe(brand.name);
      if (brand.sampleMedia) await localFiles(brand.sampleMedia);
    }
  }
});

test("上游增量审阅报告隔离身份与字段变化，并排除剧透和未审条目", () => {
  const data = loadCatalog(root);
  const spoiler = data.spoilers[0];
  const bySlug = (kind, slug) => data[kind].find(row => row.slug === slug);
  const futo = bySlug("vehicles", "karin-futo-85");
  const dsg = bySlug("weapons", "pocketblast-dsg");
  const basketball = bySlug("weapons", "basketball");
  const safeIdentity = row => ({slug: row.slug, name: row.name, spoiler: false, class: row.sourceClass});
  const snapshot = entries => ({updated: "2026-12-26", entries});
  const report = reviewUpstream({
    vehicles: snapshot([{...safeIdentity(futo), seats: 3, saleText: "$700–$3,500", speed: 99}]),
    weapons: snapshot([{...safeIdentity(dsg), clipSize: 28}, {...safeIdentity(spoiler), name: spoiler.name, unlockRaw: spoiler.unlockRaw}]),
    equipment: snapshot([{...safeIdentity(basketball), itemValue: 22}, {slug: "unknown-prop", name: "Unreviewed"}]),
  }, data);
  expect(report.vehicles.changes.map(change => change.field)).toEqual(["seats", "saleValue"]);
  expect(report.weapons.changes[0]).toMatchObject({field: "clipSize", published: 30, candidate: 28});
  expect(report.weapons.excluded).toBe(1);
  expect(report.equipment.excluded).toBe(1);
  expect(report.equipment.changes[0]).toMatchObject({field: "itemValue", published: 20, candidate: 22});
  expect(JSON.stringify(report)).not.toContain(spoiler.slug);
  expect(JSON.stringify(report)).not.toContain("unlockRaw");
  const legacy = reviewUpstream(snapshot([{...safeIdentity(futo), name: "Different identity", seats: 3}]), data);
  expect(legacy.vehicles.identityReview).toContainEqual(expect.objectContaining({id: futo.slug, status: "changed"}));
  expect(legacy.vehicles.changes).toEqual([]);
});

test("新版夜航文化志独立四栏、拉杆/并排对照、厂牌与影视内页、详情页滑杆与底部对比托盘正常", async ({page}) => {
  // Culture Hub has 4 top-level cards (no giant wall)
  await page.goto(origin + "/culture/");
  await expect(page.locator(".hub-card")).toHaveCount(4);

  // Channel 1: Themes -> dedicated story page
  await page.locator('.hub-card[href="/culture/themes/"]').click();
  await expect(page).toHaveURL(origin + "/culture/themes/");
  await expect(page.locator(".theme-story-card")).toHaveCount(4);
  await page.locator('.theme-story-card[href="/culture/themes/jdm-street/"]').click();
  await expect(page).toHaveURL(origin + "/culture/themes/jdm-street/");
  await expect(page.locator(".exhibit-card")).toHaveCount(7);

  // Channel 2: Game & Reality -> matched-angle slider & hotspot switching + side-by-side mode
  await page.goto(origin + "/culture/compare/");
  const firstSlider = page.locator(".slider-panel:not([hidden]) [data-ba-slider]");
  await expect(firstSlider).toBeVisible();
  await expect(firstSlider).toHaveAttribute("data-compare-mode", "slider");
  await firstSlider.locator('[data-action="ba-preset"][data-val="0"]').click();
  expect(await firstSlider.evaluate(node => node.style.getPropertyValue("--split"))).toBe("0%");
  await firstSlider.locator('[data-action="hotspot-select"][data-idx="1"]').click();
  await expect(firstSlider.locator('[data-hotspot-note="1"]')).toBeVisible();
  await firstSlider.locator('[data-action="ba-layout"][data-mode="side"]').click();
  await expect(firstSlider.locator(".ba-side-grid")).toBeVisible();

  // Channel 3: Brands -> paginated + searchable + stays inside Culture
  await page.goto(origin + "/culture/brands/");
  await expect(page.locator("#brand-wall .brand-tile:not([hidden])")).toHaveCount(18);
  await page.locator("#brand-search").fill("Ferrari");
  await expect(page.locator('#brand-wall .brand-tile[data-brand-slug="grotti"]')).toBeVisible();
  await page.locator('#brand-wall .brand-tile[data-brand-slug="grotti"]').click();
  await expect(page).toHaveURL(origin + "/culture/brands/grotti/");
  await expect(page.locator(".exhibit-card").first()).toBeVisible();

  // Channel 4: Movies -> deduplicated + stays inside Culture
  await page.goto(origin + "/culture/movies/");
  await page.locator("#movie-search").fill("疾速追杀");
  await expect(page.locator("#movie-grid .movie-card:not([hidden])")).toHaveCount(1);
  await page.locator('#movie-grid .movie-card[data-movie-slug="john-wick"]').click();
  await expect(page).toHaveURL(origin + "/culture/movies/john-wick/");
  await expect(page.locator("h2", {hasText: "关联车辆"})).toBeVisible();
  await expect(page.locator("h2", {hasText: "关联枪械与道具"})).toBeVisible();

  // Detail page on-demand compare & glowing stat bars
  await page.goto(origin + "/vehicles/karin-futo-85/");
  await expect(page.locator(".stat-bar").first()).toBeVisible();
  const barBox = await page.locator(".stat-bar span").first().boundingBox();
  expect(barBox?.height).toBeGreaterThanOrEqual(4);
  expect(barBox?.width).toBeGreaterThan(10);
  await page.locator('[data-action="detail-stage"][data-mode="compare"]').click();
  await expect(page.locator('[data-stage-pane="compare"] [data-ba-slider]')).toBeVisible();

  // Floating bottom Compare Dock on catalog
  await openCatalog(page, "/");
  await page.locator(".catalog-row").nth(0).getByRole("button", {name: /^加入对比/}).click();
  await expect(page.locator("#compare-dock")).toBeVisible();
  await page.locator(".catalog-row").nth(1).getByRole("button", {name: /^加入对比/}).click();
  await page.locator('#compare-dock [data-action="compare-open"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", {name: "关闭", exact: true}).click();
});
