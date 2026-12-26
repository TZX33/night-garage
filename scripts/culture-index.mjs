import {existsSync} from "node:fs";
import {join} from "node:path";
import {brandCards} from "../data/culture-brands.mjs";
import {comparisonPlan} from "../data/prototype-comparisons.mjs";
import {moreFeatures, themes} from "../data/culture-themes.mjs";

const kinds = ["vehicles", "weapons"];
const publicDomain = "https://creativecommons.org/publicdomain/mark/1.0/";
const length = text => [...text].length;

const categoryHooks = {
  "super-sport": "从低伏车头读跑车座舱的比例",
  muscle: "从长车头读双门肌肉车的比例",
  street: "从窗线与车尾辨认街车的轮廓",
  "suv-offroad": "从轮拱与车身辨认越野车剪影",
  bike: "从两轮和车架读出车身的姿态",
  commercial: "从驾驶室和工作车身辨认用途",
  tactical: "从车顶与外观识别勤务车用途",
  "water-air": "从艇身或机身外轮廓辨认用途",
  pistol: "先看握把与上缘的短枪剪影",
  smg: "从紧凑枪身辨认短枪托的轮廓",
  rifle: "沿长枪身与肩托辨认外观线条",
  shotgun: "从前段与肩托读出长枪身比例",
  sniper: "从细长外形与肩托辨认轮廓",
  heavy: "从体积与前后比例辨认轮廓",
  melee: "从握柄与前端辨认近战道具",
  throwable: "先看外壳形状再认投掷道具",
  equipment: "从外观结构辨识随身装备",
};

export function loadCulturePlan(root, data) {
  const records = new Map(kinds.flatMap(type => data[type].map(row => [type + "/" + row.slug, row])));
  const comparisons = comparisonPlan.map(item => {
    const row = records.get(item.type + "/" + item.slug);
    if (!row?.photos.some(photo => photo.path)) throw new Error("文化对照缺游戏图：" + item.slug);
    const photo = item.photo ?? row.prototypePhoto;
    if (!photo?.credit || !photo.licence || !photo.url?.startsWith("https://commons.wikimedia.org/wiki/File:") ||
        !/^assets\/prototypes\/[a-z0-9-]+-hd\.jpg$/.test(photo.path)) {
      throw new Error("文化对照缺原型图或许可来源：" + item.slug);
    }
    const ready = existsSync(join(root, photo.path));
    if (!item.photo && !ready) throw new Error("缺少已收录的现实图：" + photo.path);
    if (item.hotspots.length < 2 || item.hotspots.length > 3 || item.hotspots.some(point =>
      !point.part || !point.note || !point.label || length(point.label) > 12)) {
      throw new Error("辨识锚点缺信息：" + item.slug);
    }
    return {...item, row, ready, photo: {...photo, licenceUrl: (photo.licenceUrl || publicDomain).replace(/^http:/, "https:")}};
  });

  const bySlug = new Map([...records].map(([key, row]) => [row.slug, {type: key.split("/")[0], row}]));
  const features = new Map(Object.entries(moreFeatures).map(([slug, [era, hook]]) => [slug, {era, hook}]));
  for (const item of comparisons) features.set(item.slug, item);
  const entries = Object.fromEntries(kinds.map(type => [type, Object.fromEntries(data[type].map(row => {
    const feature = features.get(row.slug);
    const hook = feature?.hook || (row.photos.some(photo => photo.path) ? categoryHooks[row.category] : "尚无独立图先用名称核对条目");
    if (!hook || length(hook) < 12 || length(hook) > 16) throw new Error("识别语须 12–16 字：" + row.slug + " " + hook);
    return [row.slug, {hook, hookKind: feature ? "curated" : "category"}];
  }))]));
  return {comparisons, bySlug, features, entries};
}

const publicMedia = (media, small = false) => media ? {
  original: media[0], width: media[1], height: media[2],
  variants: media[3].slice(0, small ? 2 : undefined).map(([width, hash]) => ({width, url: "/static/" + hash + ".webp"})),
} : null;

export function buildCultureIndex(data, plan, images) {
  const {bySlug, features, entries} = plan;
  const comparisons = plan.comparisons.map(({type, slug, row, ready, era, relation, hook, hotspots, photo}) => {
    const {caption, credit, licence, licenceUrl, url} = photo;
    const image = ready ? images.get(photo.path) : null;
    if (ready && (!image || Math.max(image[1], image[2]) < 1280)) throw new Error("原型原图必须至少 1280 像素宽或高：" + slug);
    return {
      type, slug, era, relation, hook, hotspots, status: ready ? "ready" : "pending-photo",
      evidence: relation === "造型参照" ? "造型参照" : "公开图鉴考据",
      evidenceUrl: row.prototypeSource || row.source,
      game: publicMedia(row.media),
      reality: {media: publicMedia(image), caption, credit, licence, licenceUrl, url, modification: "站内派生图仅缩放并转换为 WebP"},
    };
  });
  const curatedThemes = themes.map(({id, title, subtitle, coverSlug, items}) => {
    const cover = bySlug.get(coverSlug)?.row.media;
    if (!cover || length(subtitle) > 16 || items.length < 6 || items.length > 10 || !items.includes(coverSlug)) {
      throw new Error("策展专题缺封面或精选条目：" + id);
    }
    return {
      id, title, subtitle, cover: publicMedia(cover), items: items.map(slug => {
        const entry = bySlug.get(slug);
        const feature = features.get(slug);
        if (!entry || !feature?.era) throw new Error("策展引用缺公开条目或年代：" + slug);
        const {type, row} = entry;
        const movie = row.culture.movies[0] ?? null;
        const relation = feature.relation || row.prototypeLevel;
        return {type, slug, era: feature.era, hook: feature.hook, movie, relation,
          evidence: movie?.level ?? (relation === "造型参照" ? "造型参照" : "公开图鉴考据")};
      }),
    };
  });
  const brands = brandCards.map(([kind, region, name, realBrand, punchline]) => {
    const rows = data[kind].filter(row => row.brand === name);
    if (!rows.length || length(punchline) < 4 || length(punchline) > 8) {
      throw new Error("厂牌铭牌无收录条目或短签长度错误：" + kind + "/" + name);
    }
    const ranked = [...rows].sort((a, b) => Number(Boolean(b.media)) - Number(Boolean(a.media)) ||
      Number(Boolean(a.unique)) - Number(Boolean(b.unique)) ||
      Number(Boolean(b.prototype)) - Number(Boolean(a.prototype)));
    const sample = ranked[0];
    const note = [sample.culture.brandNote || (realBrand ?
      "按已收录条目的造型做厂牌联想，并非一对一授权对应。" : "尚未核实可对应的现实厂牌。"),
      sample.prototype ? "代表条目原型参考：" + sample.prototype : ""].filter(Boolean).join(" ");
    return {kind, name, realBrand: realBrand ? realBrand.split(" / ") : [], region, punchline, note,
      count: rows.length, sampleSlug: sample.slug, sampleMedia: publicMedia(sample.media, true)};
  });
  for (const kind of kinds) {
    const expected = new Set(data[kind].map(row => row.brand).filter(Boolean));
    for (const brand of brands.filter(brand => brand.kind === kind)) {
      if (!expected.delete(brand.name)) throw new Error("重复的厂牌铭牌：" + brand.name);
    }
    if (expected.size) throw new Error("缺少厂牌铭牌：" + [...expected].join("、"));
  }
  return {schemaVersion: 1, entries, comparisons, themes: curatedThemes, brands};
}
