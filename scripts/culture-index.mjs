import {createHash} from "node:crypto";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {brandCards} from "../data/culture-brands.mjs";
import {comparisonPlan} from "../data/prototype-comparisons.mjs";
import {moreFeatures, themes} from "../data/culture-themes.mjs";

const kinds = ["vehicles", "weapons"];
const publicDomain = "https://creativecommons.org/publicdomain/mark/1.0/";
const length = text => [...text].length;

const featuredBrandNames = new Set([
  "Grotti", "Pfister", "Vapid", "Karin", "Bravado",
  "Canis", "Übermacht", "Pegassi", "Annis", "Klose",
]);

const movieSlugMap = {
  "迈阿密风云": "miami-vice",
  "头文字D": "initial-d",
  "速度与激情": "fast-and-furious",
  "疾速追杀": "john-wick",
  "侏罗纪公园": "jurassic-park",
  "007": "007-james-bond",
  "疤面煞星": "scarface",
  "低俗小说": "pulp-fiction",
  "虎胆龙威 2": "die-hard-2",
  "绝命毒师": "breaking-bad",
  "终结者": "terminator",
  "黑暗骑士": "dark-knight",
  "黑客帝国": "matrix",
  "第一滴血": "rambo",
  "亡命驾驶": "drive",
};

const realBrandAliases = {
  Ferrari: "法拉利", Porsche: "保时捷", BMW: "宝马", "Mercedes-Benz": "奔驰 梅赛德斯",
  Audi: "奥迪", Lamborghini: "兰博基尼", Pagani: "帕加尼", Toyota: "丰田",
  Lexus: "雷克萨斯", Nissan: "日产 尼桑", Honda: "本田", Ford: "福特",
  Chevrolet: "雪佛兰", "Chevrolet Corvette": "雪佛兰 科尔维特", Dodge: "道奇", Ram: "道奇 公羊",
  Jeep: "吉普", Volkswagen: "大众", "Rolls-Royce": "劳斯莱斯", Bentley: "宾利",
  Bugatti: "布加迪", McLaren: "迈凯伦", Jaguar: "捷豹", "Land Rover": "路虎 揽胜",
  Cadillac: "凯迪拉克", Buick: "别克", Lincoln: "林肯", Chrysler: "克莱斯勒",
  Pontiac: "庞蒂亚克", Oldsmobile: "奥兹莫比尔", Mitsubishi: "三菱", Subaru: "斯巴鲁",
  Infiniti: "英菲尼迪", Tesla: "特斯拉", "Harley-Davidson": "哈雷", Ducati: "杜卡迪",
  Kawasaki: "川崎", Yamaha: "雅马哈", Vespa: "韦士柏", Glock: "格洛克",
  Colt: "柯尔特", Beretta: "伯莱塔", "Heckler & Koch": "黑克勒 科赫 HK",
  "Smith & Wesson": "史密斯 威森", Benelli: "伯奈利", Kalashnikov: "卡拉什尼科夫 AK",
  "Magnum Research": "沙漠之鹰 沙鹰", Remington: "雷明顿", Mossberg: "莫斯伯格",
  Boeing: "波音", Bell: "贝尔",
};

const cultureTopicTitles = new Set(["黑色电影与经典警匪片", "赛博朋克与复古文化"]);

const movieAliases = {
  "迈阿密风云": "Miami Vice",
  "头文字D": "Initial D AE86",
  "速度与激情": "Fast and Furious Fast & Furious",
  "疾速追杀": "John Wick",
  "侏罗纪公园": "Jurassic Park",
  "007": "James Bond 007",
  "疤面煞星": "Scarface",
  "低俗小说": "Pulp Fiction",
  "盗火线": "Heat",
  "黑客帝国": "The Matrix",
  "黑鹰坠落": "Black Hawk Down",
  "虎胆龙威": "Die Hard",
  "虎胆龙威 2": "Die Hard 2",
  "终结者": "Terminator",
  "终结者 2": "Terminator 2",
  "谍影重重": "Jason Bourne",
  "回到未来": "Back to the Future",
  "绝地战警": "Bad Boys",
  "绝命毒师": "Breaking Bad",
  "第一滴血": "Rambo",
  "亡命驾驶": "Drive",
  "疯狂的麦克斯": "Mad Max",
  "极盗车神": "Baby Driver",
  "极品飞车": "Need for Speed",
  "极速车王": "Ford v Ferrari",
  "机械战警": "RoboCop",
  "罗马假日": "Roman Holiday",
  "出租车司机": "Taxi Driver",
  "黑暗骑士": "The Dark Knight Batman",
  "蝙蝠侠：黑暗骑士": "The Dark Knight Batman",
  "蝙蝠侠：黑暗骑士崛起": "The Dark Knight Rises Batman",
};

const evidenceRank = {"确切出镜": 3, "同系列": 2, "文化联想": 1};

function slugifyAscii(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function makeMovieSlug(title) {
  if (movieSlugMap[title]) return movieSlugMap[title];
  const ascii = slugifyAscii(title);
  const hash = createHash("sha256").update(title).digest("hex").slice(0, 8);
  return ascii ? `${ascii}-${hash.slice(0, 4)}` : `film-${hash}`;
}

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
  const comparisons = plan.comparisons.map(({type, slug, row, ready, era, relation, hook, hotspots, photo, compareMode}) => {
    const {caption, credit, licence, licenceUrl, url} = photo;
    const image = ready ? images.get(photo.path) : null;
    if (ready && (!image || Math.max(image[1], image[2]) < 1280)) throw new Error("原型原图必须至少 1280 像素宽或高：" + slug);
    return {
      type, slug, era, relation, hook, hotspots,
      compareMode: compareMode || "slider",
      status: ready ? "ready" : "pending-photo",
      evidence: relation === "造型参照" ? "造型参照" : "公开图鉴考据",
      evidenceUrl: row.prototypeSource || row.source,
      game: publicMedia(row.media),
      reality: {media: publicMedia(image), caption, credit, licence, licenceUrl, url, modification: "站内派生图仅缩放并转换为 WebP"},
    };
  });

  const curatedThemes = themes.map(({id, title, subtitle, lead, coverSlug, items}) => {
    const cover = bySlug.get(coverSlug)?.row.media;
    if (!cover || length(subtitle) > 16 || items.length < 6 || items.length > 10 || !items.includes(coverSlug)) {
      throw new Error("策展专题缺封面或精选条目：" + id);
    }
    return {
      id, title, subtitle, lead: lead || subtitle, cover: publicMedia(cover), items: items.map(slug => {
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

  const usedBrandSlugs = new Set();
  const brands = brandCards.map(([kind, region, name, realBrand, punchline]) => {
    const rows = data[kind].filter(row => row.brand === name);
    if (!rows.length || length(punchline) < 4 || length(punchline) > 8) {
      throw new Error("厂牌铭牌无收录条目或短签长度错误：" + kind + "/" + name);
    }
    const baseSlug = slugifyAscii(name) || createHash("sha256").update(kind + "/" + name).digest("hex").slice(0, 8);
    let slug = baseSlug;
    if (usedBrandSlugs.has(slug)) slug = `${baseSlug}-${kind === "weapons" ? "arms" : "auto"}`;
    usedBrandSlugs.add(slug);

    const ranked = [...rows].sort((a, b) => Number(Boolean(b.media)) - Number(Boolean(a.media)) ||
      Number(Boolean(a.unique)) - Number(Boolean(b.unique)) ||
      Number(Boolean(b.prototype)) - Number(Boolean(a.prototype)));
    const sample = ranked[0];
    const note = [sample.culture.brandNote || (realBrand ?
      "按已收录条目的造型做厂牌联想，并非一对一授权对应。" : "尚未核实可对应的现实厂牌。"),
      sample.prototype ? "代表条目原型参考：" + sample.prototype : ""].filter(Boolean).join(" ");
    const realList = realBrand ? realBrand.split(" / ") : [];
    const zhRealAliases = realList.map(r => realBrandAliases[r] || "").filter(Boolean);
    const searchText = [name, ...realList, ...zhRealAliases, punchline, region, note].filter(Boolean).join(" ");
    return {
      slug, kind, name, realBrand: realList, region, punchline, note, searchText,
      featured: featuredBrandNames.has(name),
      count: rows.length, sampleSlug: sample.slug, sampleMedia: publicMedia(sample.media, true),
    };
  });

  for (const kind of kinds) {
    const expected = new Set(data[kind].map(row => row.brand).filter(Boolean));
    for (const brand of brands.filter(brand => brand.kind === kind)) {
      if (!expected.delete(brand.name)) throw new Error("重复的厂牌铭牌：" + brand.name);
    }
    if (expected.size) throw new Error("缺少厂牌铭牌：" + [...expected].join("、"));
  }

  // Unified deduplicated movie index across both vehicles & weapons
  const movieMap = new Map();
  for (const type of kinds) {
    for (const row of data[type]) {
      for (const m of row.culture.movies) {
        if (!movieMap.has(m.title)) {
          movieMap.set(m.title, {title: m.title, slug: makeMovieSlug(m.title), items: []});
        }
        movieMap.get(m.title).items.push({
          type, slug: row.slug, zh: row.listZh || row.zh, fullZh: row.zh, name: row.name,
          classLabel: row.classLabel, brand: row.brand, unique: Boolean(row.unique),
          level: m.level, text: m.text || "", inherited: Boolean(row.culture.inherited),
          prototype: row.prototype || "", media: publicMedia(row.media, true),
        });
      }
    }
  }
  const movies = [...movieMap.values()].map(entry => {
    entry.items.sort((a, b) =>
      (evidenceRank[b.level] || 0) - (evidenceRank[a.level] || 0) ||
      Number(Boolean(b.media)) - Number(Boolean(a.media)) ||
      Number(a.inherited) - Number(b.inherited) ||
      a.zh.localeCompare(b.zh, "zh-CN"));
    const levels = [...new Set(entry.items.map(it => it.level))].sort((a, b) => (evidenceRank[b] || 0) - (evidenceRank[a] || 0));
    const topLevel = levels[0] || "文化联想";
    const vehicleCount = entry.items.filter(it => it.type === "vehicles").length;
    const weaponCount = entry.items.filter(it => it.type === "weapons").length;
    const cover = entry.items.find(it => it.media)?.media ?? null;
    const entryKind = cultureTopicTitles.has(entry.title) ? "topic" : "work";
    const searchText = [
      entry.title, movieAliases[entry.title] || "", entry.slug.replaceAll("-", " "),
      ...entry.items.map(it => it.zh + " " + it.name),
    ].filter(Boolean).join(" ");
    return {
      slug: entry.slug, title: entry.title, entryKind, topLevel, levels, searchText,
      vehicleCount, weaponCount, totalCount: entry.items.length,
      crossType: vehicleCount > 0 && weaponCount > 0,
      cover, items: entry.items,
    };
  }).sort((a, b) =>
    (evidenceRank[b.topLevel] || 0) - (evidenceRank[a.topLevel] || 0) ||
    Number(b.crossType) - Number(a.crossType) ||
    b.totalCount - a.totalCount ||
    a.title.localeCompare(b.title, "zh-CN"));

  return {schemaVersion: 1, entries, comparisons, themes: curatedThemes, brands, movies};
}
