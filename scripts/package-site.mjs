import {mkdir, readFile, readdir, rm, writeFile} from "node:fs/promises";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {loadCatalog} from "./catalog-data.mjs";
import {contentHash, buildImages, addPrototypeImages} from "./site-images.mjs";
import {loadCulturePlan, buildCultureIndex} from "./culture-index.mjs";
import {escapeHtml, detailPath} from "./catalog-shared.mjs";
import {
  entryBody, detailBody, cultureHubBody, cultureThemesBody, cultureThemeDetailBody,
  cultureCompareBody, cultureBrandsBody, cultureBrandDetailBody,
  cultureMoviesBody, cultureMovieDetailBody, renderShell,
} from "./site-pages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const data = loadCatalog(root);
const culturePlan = loadCulturePlan(root, data);
const types = ["vehicles", "weapons"];
const heroes = {
  vehicles: "assets/night-garage.jpg",
  weapons: "assets/hero-armory.jpg",
  culture: "assets/hero-culture.jpg",
};
const cardWidths = [400, 640, 960];
const coverWidths = [...cardWidths, 1440];
const bannerWidths = [480, 760, 1024, 1440];
const imageWidths = new Map(Object.values(heroes).map(path => [path, bannerWidths]));
const originals = new Set(["assets/icon.svg", ...Object.values(heroes)]);
for (const type of types) {
  for (const row of data[type]) {
    const cover = row.photos.find(photo => photo.path);
    if (cover) imageWidths.set(cover.path, coverWidths);
    for (const photo of row.photos) {
      if (photo.path) originals.add(photo.path);
    }
    if (row.prototypePhoto?.path) originals.add(row.prototypePhoto.path);
  }
}
addPrototypeImages(culturePlan.comparisons, imageWidths, originals);

await rm(dist, {recursive: true, force: true});
await mkdir(join(dist, "static"), {recursive: true});

async function output(path, bytes) {
  const target = join(dist, path);
  await mkdir(dirname(target), {recursive: true});
  await writeFile(target, bytes);
}

async function fingerprint(name, extension, body) {
  const path = "/static/" + name + "." + contentHash(body) + "." + extension;
  await output(path, body);
  return path;
}

const read = path => readFile(join(root, path), "utf8");
const [template, styles, shared, client, legacy, legacyHtml, manifest, rawHeaders] = await Promise.all([
  read("index.html"), read("styles.css"), read("scripts/catalog-shared.mjs"), read("app.js"),
  read("legacy-export.js"), read("legacy-export.html"), read("manifest.json"), read("_headers"),
]);
const stylesheet = await fingerprint("site", "css", styles);
const sharedPath = await fingerprint("catalog-shared", "js", shared);
const app = await fingerprint("app", "js", client.replace("./catalog-shared.mjs", sharedPath));
const exportScript = await fingerprint("legacy-export", "js", legacy);
const images = await buildImages(root, dist, imageWidths, originals);
const shell = params => renderShell(template, {stylesheet, app, ...params});

function indexRow(row, type) {
  const image = row.media;
  const movies = row.culture.movies.map(movie => movie.title);
  return {
    slug: row.slug, name: row.name, zh: row.zh, classLabel: row.classLabel, category: row.category,
    ...(row.listZh && {listZh: row.listZh, listEn: row.listEn}),
    ...(row.defaultRank != null && {defaultRank: row.defaultRank}),
    ...(row.imageStatus && {imageStatus: row.imageStatus}),
    brand: row.brand, ...(row.brandZh && {brandZh: row.brandZh}), ...(row.unique && {unique: true}),
    ...(row.variant && {variant: row.variant}), ...(row.baseSlug && {baseSlug: row.baseSlug}),
    ...(row.prototype && {prototype: row.prototype}), ...(movies.length && {movies}),
    ...(culturePlan.entries[type]?.[row.slug]?.hookKind === "curated" && {hook: culturePlan.entries[type][row.slug].hook}),
    ...(row.saleValueLow != null && {saleValueLow: row.saleValueLow}),
    ...(row.appearances?.length && {appearanceCount: row.appearances.length}),
    ...(image && {media: [...image.slice(0, 3), image[3].slice(0, cardWidths.length)]}),
    search: [...new Set([...row.aliases, ...(row.appearances ?? []).flatMap(item => [item.zh, item.en])])].join(" "),
    ...(row.culture.brandNote && {cultureSearch: row.culture.brandNote.split(/[，。]/, 1)[0]}),
    metrics: row.metrics, ...(Object.keys(row.prices ?? {}).length && {prices: row.prices}),
    ...(type === "weapons" && Object.fromEntries([
      ["slot", {sidearm: "副武器槽", longarm: "长枪槽", melee: "近战", throwable: "投掷"}[row.slot] || ""],
      ["slotKey", row.slot], ...row.facts.filter(([label]) => ["射击模式", "弹药口径"].includes(label))
        .map(([label, value]) => [label === "射击模式" ? "fireMode" : "caliber", value]),
    ])),
  };
}

function packIndex(rows) {
  // Column names travel once; keep the per-row JSON limited to list, search and compare fields.
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const metrics = [...new Set(rows.flatMap(row => Object.keys(row.metrics)))];
  return {
    columns, metrics,
    rows: rows.map(row => columns.map(key => key === "metrics" ? metrics.map(metric => row.metrics[metric] ?? null) : row[key] ?? null)),
  };
}

for (const type of types) {
  for (const row of data[type]) {
    const cover = row.photos.find(photo => photo.path);
    row.media = cover ? images.get(cover.path) : null;
  }
}
const culture = buildCultureIndex(data, culturePlan, images);
const cultureIndexPath = await fingerprint("culture-index", "json", JSON.stringify(culture));
const comparisonByKey = new Map(culture.comparisons.map(item => [item.type + "/" + item.slug, item]));
const brandSlugByKey = new Map(culture.brands.map(brand => [brand.kind + "/" + brand.name, brand.slug]));
const movieSlugByTitle = new Map(culture.movies.map(movie => [movie.title, movie.slug]));
const lookups = {brandSlugByKey, movieSlugByTitle};

const legacyRedirect = '<script>(() => { const p = {"#garage":"/","#catalog":"/","#armory":"/weapons/","#weapons":"/weapons/"}[location.hash]; if (p) { window.NIGHT_GARAGE_REDIRECT = true; location.replace(p + location.search); } })();</script>';
for (const type of types) {
  const rows = data[type];
  const indexPath = await fingerprint(type + "-index", "json", JSON.stringify(packIndex(rows.map(row => indexRow(row, type)))));
  const art = images.get(heroes[type]);
  const listing = type === "vehicles" ? "index.html" : "weapons/index.html";
  await output(listing, shell({
    type, title: type === "vehicles" ? "查车" : "枪械道具", socialImage: "/" + heroes[type],
    body: entryBody(type, indexPath, rows.length, data.updated[type], art),
    entryScript: type === "vehicles" ? legacyRedirect : "",
  }));
  for (const row of rows) {
    const key = row.baseSlug || row.slug;
    const family = rows.filter(entry => entry.slug === key || entry.baseSlug === key);
    const comp = comparisonByKey.get(type + "/" + row.slug) ?? null;
    await output(detailPath(type, row.slug) + "index.html", shell({
      type, title: row.zh + (row.name === row.zh ? "" : " · " + row.name),
      description: [row.zh, row.classLabel, row.prototype].filter(Boolean).join(" · "),
      socialImage: row.media?.[0], body: detailBody(type, row, family, indexPath, comp, lookups),
    }));
  }
}

// Culture Hub + 4 Independent Channels + Detail Pages
await output("culture/index.html", shell({
  type: "culture", title: "夜航文化志", socialImage: "/" + heroes.culture,
  body: cultureHubBody(data, images.get(heroes.culture), cultureIndexPath, culture),
}));
await output("culture/themes/index.html", shell({
  type: "culture", title: "专题故事 · 夜航文化志", socialImage: "/" + heroes.culture,
  body: cultureThemesBody(culture, cultureIndexPath),
}));
for (const theme of culture.themes) {
  await output(`culture/themes/${theme.id}/index.html`, shell({
    type: "culture", title: `${theme.title} · 专题故事`, description: theme.lead,
    socialImage: theme.cover?.original,
    body: cultureThemeDetailBody(data, culture, theme, cultureIndexPath, movieSlugByTitle),
  }));
}
await output("culture/compare/index.html", shell({
  type: "culture", title: "游戏与现实 · 夜航文化志", socialImage: "/" + heroes.culture,
  body: cultureCompareBody(data, culture, cultureIndexPath),
}));
await output("culture/brands/index.html", shell({
  type: "culture", title: "厂牌彩蛋 · 夜航文化志", socialImage: "/" + heroes.culture,
  body: cultureBrandsBody(culture, cultureIndexPath),
}));
for (const brand of culture.brands) {
  await output(`culture/brands/${brand.slug}/index.html`, shell({
    type: "culture", title: `${brand.name} · 厂牌彩蛋`, description: brand.note,
    socialImage: brand.sampleMedia?.original || ("/" + heroes.culture),
    body: cultureBrandDetailBody(data, culture, brand, cultureIndexPath),
  }));
}
await output("culture/movies/index.html", shell({
  type: "culture", title: "影视名场面 · 夜航文化志", socialImage: "/" + heroes.culture,
  body: cultureMoviesBody(culture, cultureIndexPath),
}));
for (const movie of culture.movies) {
  const displayTitle = movie.entryKind === "topic" ? movie.title : `《${movie.title}》`;
  await output(`culture/movies/${movie.slug}/index.html`, shell({
    type: "culture", title: `${displayTitle} · 影视名场面`,
    description: `${displayTitle}关联 GTA VI ${movie.vehicleCount} 辆车与 ${movie.weaponCount} 件枪械道具考据。`,
    socialImage: movie.cover?.original || ("/" + heroes.culture),
    body: cultureMovieDetailBody(culture, movie, cultureIndexPath),
  }));
}

await output("legacy-export/index.html", legacyHtml.replace("{{STYLESHEET}}", stylesheet).replace("{{EXPORT_SCRIPT}}", exportScript));
await output("manifest.json", manifest);
await output(".nojekyll", "");
const commit = process.env.COMMIT_REF;
const headers = process.env.NETLIFY === "true" && /^[0-9a-f]{40}$/.test(commit ?? "") ?
  rawHeaders.replace(/^\/\*\n/m, "/*\n  X-Night-Garage-Tested-Commit: " + commit + "\n") : rawHeaders;
await output("_headers", headers);

// Check the actual publish tree, not just the in-memory filter.
const files = await readdir(dist, {recursive: true, withFileTypes: true});
const publicTextFiles = files.filter(file => file.isFile() && /\.(html|js|json)$/.test(file.name));
const blockedSlugs = data.spoilers.map(row => row.slug);
const blockedImages = data.spoilers.map(row => row.image).filter(path => blockedSlugs.some(slug => path === "assets/weapons/" + slug + ".webp"));
const unlocks = [...new Set(data.unlockTexts)];
const blockedWords = /unlockRaw|默认隐藏剧情|解锁路线|主线任务|剧情任务|坐标|固定刷新|固定位置|刷新点|刷新位置|白嫖点|必刷位置|地图左上|地图右下|地图右上|地图左下|车库密码/;
for (const file of publicTextFiles) {
  const body = await readFile(join(file.parentPath ?? file.path, file.name), "utf8");
  const forbiddenSlug = blockedSlugs.find(slug => body.includes(slug));
  const forbiddenUnlock = unlocks.find(value => body.includes(value) || body.includes(escapeHtml(value)) ||
    body.includes(JSON.stringify(value).slice(1, -1)));
  if (forbiddenSlug || forbiddenUnlock || blockedWords.test(body)) {
    throw new Error("无剧透构建断言失败，公开产物含禁止字段或文本：" + file.name);
  }
}
if (blockedImages.some(path => originals.has(path))) throw new Error("公开图像包含剧情武器专属图片");
console.log(`打包完成：${data.vehicles.length} 辆、${data.weapons.length} 件、${imageWidths.size} 组响应式图片；` +
  `无剧透断言通过（${data.spoilers.length} 个剧情条目、${data.unlockTexts.length} 条上游解锁原文未发布）。`);
console.log(`文化志：${culture.comparisons.filter(item => item.status === "ready").length}/${culture.comparisons.length} 组现实图已本地化，` +
  `${culture.themes.length} 个专题，${culture.brands.length} 个厂牌，${culture.movies.length} 部影视作品独立成页。`);
