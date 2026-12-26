import {readFile} from "node:fs/promises";
import {fileURLToPath, pathToFileURL} from "node:url";
import {loadCatalog} from "./catalog-data.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const validSlug = value => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const isText = value => typeof value === "string" && value.length > 0 && value.length <= 300;
const isNumber = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
const isPrice = value => Number.isSafeInteger(value) && isNumber(value, 100_000_000);
const ratings = {speed: 10, acceleration: 10, handling: 10, offroad: 10, strength: 10, top_speed_mph: 450};
const weaponStats = {damage: 10, accuracy: 10, range: 10, clipSize: 500};

function pricePair(price) {
  if (isPrice(price)) return {low: price, high: price};
  if (price && isPrice(price.low) && isPrice(price.high) && price.low <= price.high) {
    return {low: price.low, high: price.high};
  }
  const match = typeof price === "string" && /^\$?([\d,]+)(?:\s*[–-]\s*\$?([\d,]+))?$/.exec(price.trim());
  if (!match) return undefined;
  const low = Number(match[1].replaceAll(",", ""));
  const high = Number((match[2] ?? match[1]).replaceAll(",", ""));
  return isPrice(low) && isPrice(high) && low <= high ? {low, high} : undefined;
}

function inspectedFields(kind, candidate, row) {
  const changes = [];
  function compare(field, published, incoming, valid) {
    if (incoming === undefined) return;
    const hasKnownConflict = typeof published === "string" && /待核|冲突/.test(published);
    if (incoming === null || valid(incoming)) {
      if (JSON.stringify(published ?? null) !== JSON.stringify(incoming)) {
        changes.push({id: row.slug, field, published: published ?? null, candidate: incoming, hasKnownConflict});
      }
    }
  }
  const bounds = kind === "vehicles" ? {...ratings, seats: 150, cargo: 100} : weaponStats;
  for (const [key, max] of Object.entries(bounds)) {
    compare(key, row.metrics[key], candidate[key], value => isNumber(value, max));
  }

  if (kind === "vehicles") {
    const status = candidate.registration ?? (typeof candidate.unregistrable === "boolean" ?
      (candidate.unregistrable ? "unregistrable" : "registrable") : undefined);
    compare("registration", row.registration, status, value => ["registrable", "unregistrable", "unknown"].includes(value));
    compare("drivetrain", row.drivetrain ?? row.facts.find(([label]) => label === "驱动形式")?.[1], candidate.drivetrain, isText);
    for (const [key, alias] of [["registerFee", "registerText"], ["saleValue", "saleText"]]) {
      const incoming = Object.hasOwn(candidate, key) ? candidate[key] : candidate[alias];
      compare(key, pricePair(row.priceEvidence?.[key]), incoming === null ? null : pricePair(incoming), Boolean);
    }
  } else {
    compare("price", row.metrics.price, candidate.price, isPrice);
    compare("slot", row.slot, candidate.slot, value => ["sidearm", "longarm", "melee", "throwable", ""].includes(value));
    compare("attCount", row.metrics.attCount, candidate.attCount ?? (Array.isArray(candidate.attachments) ?
      candidate.attachments.length : undefined), value => Number.isInteger(value) && isNumber(value, 50));
    compare("itemValue", row.itemValue, candidate.itemValue, isPrice);
  }
  compare("independentImage", row.photos.some(photo => photo.path && !photo.baseFallback), candidate.independentImage,
    value => typeof value === "boolean");
  return changes;
}

export function reviewUpstream(input, data) {
  // An original GTA Town vehicle snapshot ({updated, entries}) still works.
  const snapshots = Array.isArray(input?.entries) ? {[input.kind ?? "vehicles"]: input} : input;
  if (!snapshots || typeof snapshots !== "object" || !Object.keys(snapshots).length) {
    throw new Error("无效快照；需要 {updated, entries} 或按 vehicles / weapons / equipment 分组。");
  }
  const blocked = new Set(data.spoilers.map(row => row.slug));
  const report = {};
  for (const [kind, snapshot] of Object.entries(snapshots)) {
    if (!["vehicles", "weapons", "equipment"].includes(kind) || !validDate(snapshot?.updated) ||
        !Array.isArray(snapshot.entries)) throw new Error("无效快照分组：" + kind);
    const catalogType = kind === "vehicles" ? "vehicles" : "weapons";
    const candidates = new Map();
    const seen = new Set();
    let excluded = 0;
    for (const row of snapshot.entries) {
      if (!row || !validSlug(row.slug)) throw new Error("快照含无效 ID：" + kind);
      if (seen.has(row.slug)) throw new Error("快照含重复 ID：" + row.slug);
      seen.add(row.slug);
      if (row.spoiler !== false || blocked.has(row.slug) || (row.mode != null && row.mode !== "story")) {
        excluded++;
        continue;
      }
      candidates.set(row.slug, row);
    }

    const identityReview = [];
    const changes = [];
    const published = new Map(data[catalogType].filter(row =>
      kind === "vehicles" || (kind === "equipment") === (row.category === "equipment")).map(row => [row.slug, row]));
    for (const [id, next] of candidates) {
      const old = published.get(id);
      const edition = typeof next.edition === "string" ? next.edition.split(";").map(value => value.trim()) : null;
      const mismatch = !old || !isText(next.name) || next.name !== old.name ||
        (next.class != null && next.class !== old.sourceClass) ||
        (next.type != null && old.sourceType != null && next.type !== old.sourceType) ||
        (next.manufacturer != null && next.manufacturer !== old.brand) ||
        (next.baseSlug != null && next.baseSlug !== old.baseSlug) ||
        (next.isUnique != null && Boolean(next.isUnique) !== Boolean(old.unique)) ||
        (kind === "vehicles" && !old.unique && edition && !edition.includes("standard"));
      if (mismatch) {
        identityReview.push({id, status: old ? "changed" : "added", publishedName: old?.name ?? null,
          candidateName: isText(next.name) ? next.name : null});
        continue;
      }
      changes.push(...inspectedFields(kind, next, old));
    }
    // Partial snapshots don't imply deletion.
    if (snapshot.complete === true || (!input.kind && snapshot === input && kind === "vehicles")) {
      for (const [id, row] of published) {
        if (!seen.has(id) && (snapshot.complete === true || !row.unique)) {
          identityReview.push({id, status: "missing", publishedName: row.name, candidateName: null});
        }
      }
    }
    report[kind] = {published: data.updated[catalogType], incoming: snapshot.updated,
      olderSnapshot: snapshot.updated < data.updated[catalogType], excluded, identityReview, changes};
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error("用法：node scripts/review-upstream.mjs <上游 JSON 快照>");
    const input = JSON.parse(await readFile(process.argv[2], "utf8"));
    console.log(JSON.stringify(reviewUpstream(input, loadCatalog(root)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
