import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const input = process.argv[2];
if (!input) {
  console.error("用法：node scripts/review-upstream.mjs <GTA Town 车辆 JSON 快照>");
  process.exit(1);
}

const context = {window: {}};
for (const file of ["../catalog.js", "../fusion-data.js"]) {
  const code = await readFile(new URL(file, import.meta.url), "utf-8");
  runInNewContext(code, context, {filename: file});
}
const {GARAGE_CATALOG: current, GARAGE_FUSION_PATCH: patch} = context.window;
const disputes = patch?.disputes ?? {};
const incoming = JSON.parse(await readFile(input, "utf-8"));
if (!Array.isArray(incoming.entries) || !/^\d{4}-\d{2}-\d{2}$/.test(incoming.updated ?? "") || incoming.updated < current.updated) {
  throw new Error("上游快照格式无效，或早于当前发布的数据。");
}

const candidates = new Map();
for (const row of incoming.entries) {
  if (!row?.slug) continue;
  if (candidates.has(row.slug)) throw new Error("上游存在重复车型 ID：" + row.slug);
  candidates.set(row.slug, row);
}
const bounds = {speed: 10, acceleration: 10, handling: 10, offroad: 10, strength: 10, seats: 150, top_speed_mph: 450};
const changes = [];
const identityReview = [];
for (const old of current.entries) {
  const next = candidates.get(old.slug);
  const editions = String(next?.edition ?? "").split(";").map(edition => edition.trim());
  if (!next || next.name !== old.name || next.class !== old.class || next.type !== old.type ||
      next.mode !== "story" || next.spoiler !== false || !editions.includes("standard")) {
    identityReview.push({id: old.slug, publishedName: old.name, candidateName: next?.name ?? null});
    continue;
  }
  for (const [field, max] of Object.entries(bounds)) {
    const value = next[field];
    if (!Number.isFinite(value) || value < 0 || value > max || value === old[field]) continue;
    changes.push({
      id: old.slug, field, published: old[field] ?? null, candidate: value,
      hasKnownConflict: Boolean(Object.hasOwn(disputes, old.slug) && disputes[old.slug][field]),
    });
  }
}
console.log(JSON.stringify({published: current.updated, incoming: incoming.updated, identityReview, changes}, null, 2));
