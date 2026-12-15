"use strict";

const catalogEndpoint = "https://gtatown.com/creators/data/vehicles.json";
const supportUrl = "https://support.rockstargames.com/articles/4jUHNdP22SmaKSF8DWqhXC/how-to-change-grand-theft-auto-vi-settings";
const recordsKey = "night-garage.records.v1";
const catalogKey = "night-garage.catalog.v4";
const prefsKey = "night-garage.prefs.v2";

const referenceById = window.GARAGE_REFERENCES ?? {};
const gameEvidenceById = window.GARAGE_GAME_EVIDENCE ?? {};
const supplementById = window.GARAGE_SOURCE_SUPPLEMENT ?? {};
const fusionPatch = window.GARAGE_FUSION_PATCH ?? {prototypeZhOverrides: {}, prototypeZh: {}, disputes: {}, covers: {}, aliases: {}, appearances: {}};
const standoutBundle = window.GARAGE_STANDOUT_CATALOG ?? {updated: "2026-12-10", entries: []};
const localCovers = window.GARAGE_LOCAL_COVERS ?? {};
const localPhotos = window.NightGaragePhotos;
const vault = window.NightGarageVault;
const revKey = "night-garage.records.rev.v1";

const approvedMixedEditions = new Set(["vapid-ganado-70", "grotti-cheetah-95", "crest-kayak", "vapid-stanier-55", "dinka-enduro-72"]);
const day = 86_400_000;
const batchSize = 24;

// 方案 A：9 类（100% 映射到 GTA Town 18 个官方基础车型类，基础款与 Standout 特别版共用同一套精准分类）
const classes = {
  "Supercars": ["超跑", "super-sport"], "Sports Cars": ["跑车", "super-sport"],
  "Muscle Cars": ["肌肉车", "muscle"],
  "Sedans": ["轿车", "street"], "Coupes": ["双门车", "street"],
  "SUVs": ["SUV", "suv-offroad"], "Off-Road Vehicles": ["越野车", "suv-offroad"], "Pickups": ["皮卡", "suv-offroad"],
  "Bikes": ["摩托 / 单车", "bike"],
  "Vans": ["厢式车", "commercial"], "Trucks": ["卡车", "commercial"],
  "Utility Vehicles": ["多用途车", "commercial"], "Industrial Vehicles": ["工程车", "commercial"], "Transport Vehicles": ["运输车辆", "commercial"],
  "Emergency Vehicles": ["应急勤务", "tactical"], "Military Vehicles": ["军用载具", "tactical"],
  "Watercraft": ["船艇", "water-air"], "Aircraft": ["飞行载具", "water-air"],
};
const categories = {
  all: "全部",
  "super-sport": "超跑 / 跑车",
  muscle: "肌肉车",
  street: "轿车 / 双门",
  "suv-offroad": "SUV / 越野 / 皮卡",
  bike: "摩托 / 单车",
  commercial: "货车 / 特种",
  tactical: "警用 / 军用",
  "water-air": "船艇 / 飞机",
};
const preview = [
  "albany-primo", "bravado-buffalo-07", "karin-futo-85", "bravado-bison",
  "truth-justice-caracara", "class-act-comet", "bravado-youga-74", "maibatsu-sanchez"
];
const priceSamples = {
  "albany-primo": {sale: 600, register: 2250, source: "https://howtovideogame.com/gta-6-car-sell-values/"},
  "bravado-bison-3800": {sale: 3515, register: 13500, source: "https://howtovideogame.com/gta-6-car-sell-values/"},
  "karin-futo-85": {sale: 1430, register: 4750, source: "https://www.clevr.tools/gta-6/car-values"},
};
const trackerOptions = ["", "无追踪器", "标准追踪器", "高级追踪器", "特殊载具"];
const ratingFields = ["speed", "acceleration", "handling", "offroad", "strength"];
const labFields = {
  estimatedKmh: ["换算极速（252车）", "换算极速", "km/h"],
  zeroToSixty: ["0–60 mph 加速", "起步加速", "秒"],
  quarterMile: ["四分之一英里用时", "¼ 英里", "秒"],
  stoppingMeters: ["刹停距离", "刹停", "m"],
  turnRadius: ["转弯半径", "转弯半径", "m"],
  corneringG: ["横向抓地", "横向抓地", "g"],
};
const priceFields = {
  saleValue: ["出售参考（按上限）", "出售参考"],
  registerFee: ["登记费参考（低优先）", "登记费"],
};
const lowerFirst = new Set(["zeroToSixty", "quarterMile", "stoppingMeters", "turnRadius", "registerFee"]);
const neutralCompareFields = new Set(["weightKg", "gears"]);

const stats = {
  speed: ["速度评分", "速度"],
  acceleration: ["加速评分", "加速"],
  handling: ["公路操控评分", "公路操控"],
  offroad: ["越野操控评分", "越野操控"],
  strength: ["刚度 / 强度评分", "刚度"],
  cargo: ["载物空间", "载物"],
  estimatedKmh: labFields.estimatedKmh,
  saleValue: priceFields.saleValue,
  registerFee: priceFields.registerFee,
  roadScore: ["公路综合评分", "公路综合"],
  offroadScore: ["越野综合评分", "越野综合"],
  zeroToSixty: labFields.zeroToSixty,
  quarterMile: labFields.quarterMile,
  stoppingMeters: labFields.stoppingMeters,
  turnRadius: labFields.turnRadius,
  corneringG: labFields.corneringG,
  seats: ["座位数", "座位"],
  weightKg: ["车重", "车重"],
  fuelLiters: ["油箱容量", "油箱"],
  gears: ["挡位数", "挡位"],
  top_speed_mph: ["实测速度（仅54车·含船机）", "实测速度"],
};
const tableFields = ["speed", "acceleration", "handling", "strength", "cargo"];
const quickSortFields = ["speed", "acceleration", "handling", "offroad", "strength", "cargo", "saleValue", "registerFee"];
const sortGroups = [
  ["名称", [["nameZh", "车型名称（中文）"], ["nameEn", "英文原名（A–Z）"]]],
  ["游戏原生评分", ["speed", "acceleration", "handling", "offroad", "strength", "roadScore", "offroadScore"]],
  ["实用规格与价格", ["cargo", "saleValue", "registerFee", "seats", "weightKg", "fuelLiters", "gears"]],
  ["实验室换算与实测", ["estimatedKmh", "zeroToSixty", "quarterMile", "stoppingMeters", "turnRadius", "corneringG", "top_speed_mph"]],
];
const coreComparison = [
  "speed", "acceleration", "handling", "offroad", "strength", "cargo",
  "estimatedKmh", "saleValue", "registerFee",
  "roadScore", "offroadScore", "seats", "weightKg", "fuelLiters", "gears",
  "zeroToSixty", "quarterMile", "stoppingMeters", "turnRadius", "corneringG", "top_speed_mph"
];
const platforms = ["通用", "PS5", "Xbox Series X|S"];

// 「教程与技巧」独立页预置内容：官方操作教程（6张）+ 无剧透按键操作技巧（6张）
const starterTips = [
  {
    id: "off-settings", kind: "official", tag: "基础设置", platform: "通用", url: supportUrl,
    title: "游戏设置总入口与分类位置",
    answer: "按暂停键打开主菜单 → 选择「设置（Settings）」。其中控制方案、控制器灵敏度、镜头视角、显示/画面、界面（UI）与音频均有独立子页，随时可在游玩中热调生效。"
  },
  {
    id: "off-controls", kind: "official", tag: "键位布局", platform: "通用", url: supportUrl,
    title: "步行、瞄准与载具控制方案如何分开调整",
    answer: "暂停菜单 → 设置 →「控制方案」可分别查看并切换步行、枪战瞄准、陆地载具、水上载具与飞行载具的按键布局；若觉得转向或镜头太慢/太飘，到相邻的「控制器」子页微调灵敏度与死区。"
  },
  {
    id: "off-driving-keys", kind: "official", tag: "载具按键", platform: "通用", url: supportUrl,
    title: "载具高频基础按键速查（PS5 / Xbox）",
    answer: "• 加速 / 刹车倒车：R2 / L2（RT / LT）\n• 手刹漂移：R1 或 ×（RB 或 A，取决于控制方案）\n• 切换驾驶视角（含第一人称仪表盘）：触摸板 / View 键\n• 后视镜回看：按下右摇杆 R3 / RS\n• 切换远近车灯：十字键「右」；敞篷车停稳后长按十字键「右」可开关顶篷\n• 切电台 / 调音量：长按十字键「左」打开电台轮盘"
  },
  {
    id: "off-camera", kind: "official", tag: "视角镜头", platform: "通用", url: supportUrl,
    title: "驾驶镜头高度与视角自动回正设置",
    answer: "暂停菜单 → 设置 →「镜头」。可分别为陆地/水上载具和飞行载具调整镜头高度（高镜头更方便看清弯道与来车），以及是否允许第一人称车内/车头盖独立视角。"
  },
  {
    id: "off-ui", kind: "official", tag: "字幕与界面", platform: "通用", url: supportUrl,
    title: "调整字幕大小、HUD 缩放与公制单位（km/h）",
    answer: "暂停菜单 → 设置 →「UI / 界面」。可调字幕字号与说话人颜色、雷达与 HUD 缩放、关闭多余弹窗提示；计量单位可切换为公制（km/h），方便与车库内的换算极速直接对照。"
  },
  {
    id: "off-phone", kind: "official", tag: "手机与拍照", platform: "通用", url: supportUrl,
    title: "呼出游戏手机、拍照与查看图鉴操作",
    answer: "短按十字键「上」呼出游戏内手机，使用方向键选择应用、确认键进入、返回键收起。进入拍照模式后可调整焦距与景深，拍下喜欢的座驾或涂装留作纪念。"
  },
  {
    id: "mech-waink", kind: "mech", tag: "快捷扫车", platform: "通用",
    title: "不翻手机直接唤出 WAiNK 扫车快捷键",
    answer: "步行朝向目标车辆时，直接长按十字键「上」唤出 WAiNK 界面，再按住 R1 / RB 即可快速扫描车况、安防警报与追踪器档位，省去逐层点开手机桌面的步骤。"
  },
  {
    id: "mech-tracker", kind: "mech", tag: "追踪器机制", platform: "通用",
    title: "追踪器三档规则（避免前期白忙活）",
    answer: "1）无追踪器：前期最友好，可直接开回安全屋车库留用或直接销赃；\n2）标准追踪器：直接开进改装店受限，需先花登记费洗白登记后再进行改装与入库；\n3）高级追踪器：低速或停车时会持续向警方回传定位，前期尚未解锁对应破解工具前不建议强行留车。"
  },
  {
    id: "mech-mask", kind: "mech", tag: "通缉逃脱", platform: "通用",
    title: "戴面罩 + 后备箱常备换装加快消星",
    answer: "GTA VI 警方具备服装与外观视觉记忆：动手前先通过快捷菜单戴上面罩可延缓识别；在主力座驾后备箱里常备一套替换衣物，脱离警方视线后下车换装可明显加快消星节奏。"
  },
  {
    id: "mech-trunk", kind: "mech", tag: "载物与装备", platform: "通用",
    title: "利用后备箱载物格管理长武器与补给",
    answer: "步行靠近车尾打开后备箱，即可存取长武器、防弹衣与替换服装。不同车型的载物格（Storage）差异很大（超跑通常 0–2 格，皮卡/SUV/厢式车可达 6–10 格），外出长途探索建议备一台高载物格座驾。"
  },
  {
    id: "mech-surface", kind: "mech", tag: "驾驶手感", platform: "通用",
    title: "区分「公路操控」与「越野操控」的实用技巧",
    answer: "游戏内将铺装路面（Asphalt）与非铺装路面（Off-Road）的抓地与转向拆开计算：顶级超跑公路操控高达 8+，但一旦冲进沙地、沼泽或土路极易甩尾打滑；遇到泥沙路段提前轻收油门或换开高「越野操控」的皮卡/越野车与全驱车型，稳定性差距非常明显。"
  },
  {
    id: "mech-atm", kind: "mech", tag: "正道经济", platform: "通用",
    title: "大额现金随手存 ATM / 手机银行，减少意外损耗",
    answer: "完成正经差事或销赃获得大额现金后，顺路通过路边 ATM 或手机银行存入账户，可避免意外被捕或重伤倒地时按比例损失随身现金。"
  },
];

// 防剧透/去作弊正则检测引擎（仅作用于用户自记的个人笔记）
const SPOILER_PATTERNS = /坐标|刷新点|固定刷新|固定位置|白嫖点|必刷位置|地图左上|地图右下|地图右上|地图左下|密码是|车库密码|无限刷钱|复制bug|复制载具|金钱翻倍|卡bug|glitch|大结局|结局|背叛|死掉|最后一关/i;

function splitSpoilerSentences(raw) {
  const text = cleanText(raw, 2500);
  if (!text) return {cleanText: "", maskedText: ""};
  const parts = text.split(/(?<=[。！？!?\n；;])/);
  const clean = [];
  const masked = [];
  for (const part of parts) {
    const s = part.trim();
    if (!s) continue;
    if (SPOILER_PATTERNS.test(s)) masked.push(s);
    else clean.push(s);
  }
  return {cleanText: clean.join("\n"), maskedText: masked.join("\n")};
}

const glyph = {
  brand: '<path d="M2.5 16.5h19M4 14.5l3.4-5.2h9.2l3.4 5.2M3 14.5h18v4.8H3zM6.5 16.8h1.3m8.4 0h1.3M8 5l4-2 4 2"/>',
  catalog: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm7 2h7m-7 4h7M6.5 9h.01m-.01 4h.01"/>',
  garage: '<path d="M3 10l9-6 9 6v10H3zm4 10v-7h10v7m-10-3h10"/>',
  note: '<path d="M6 3h9l4 4v14H6zm8 0v5h5M9 11h7m-7 4h7m-7 3h4"/>',
  backup: '<path d="M12 3v12m-4-4 4 4 4-4M5 15v5h14v-5"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.7"/><path d="m15 15 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  compare: '<path d="M12 5v14M4 19h16M6 5h12M7 5l-4 8h8zm10 0-4 8h8z"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  refresh: '<path d="M20 8a8.3 8.3 0 0 0-14-2L3 9m0-5v5h5m-4 7a8.3 8.3 0 0 0 14 2l3-3m0 5v-5h-5"/>',
  car: '<path d="m3 12 3-5h12l3 5v6H3zm0 0h18M6 15h1m10 0h1M5 18v2m14-2v2"/>',
  truck: '<path d="M2 6h13v11H2zm13 5h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="19" cy="18" r="2"/>',
  bike: '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="m5 17 4-7 5 7h-9m14 0-4-11h3m-12 4h5"/>',
  air: '<path d="M12 2v20m0-16L3 14v2l9-4 9 4v-2l-9-8m0 13-4 2m4-2 4 2"/>',
  water: '<path d="M12 3v11m0-10 6 8H6l6-8zM3 15h18l-3 5H6z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4L4 16zm10-10 4 4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
  weapon: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1.4"/>',
  armory: '<path d="M12 3 4 6.5V12c0 5 3.4 8.4 8 9.8 4.6-1.4 8-4.8 8-9.8V6.5z"/><path d="m9 12 2 2 4-4"/>',
};
const iconsByType = {truck: "truck", motorcycle: "bike", bicycle: "bike", boat: "water", plane: "air", helicopter: "air"};
const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, token => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[token]);

function icon(name) {
  return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + glyph[name] + '</svg>';
}

document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = icon(element.dataset.icon); });

function readStorage(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function writeStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function cleanText(value, length) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}

function safeLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function number(value, maximum) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maximum ? value : null;
}

function cleanPhoto(value) {
  if (localPhotos.isId(value)) return value;
  return typeof value === "string" && value.length <= 1_500_000 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}

function validId(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,120}$/i.test(value);
}

const armoryStorageOptions = ["", "随身主力", "后备箱", "武器柜"];

function normalizeWeaponAttachments(input) {
  const clean = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return clean;
  for (const [key, val] of Object.entries(input)) {
    const k = cleanText(key, 32);
    if (!k || !val || typeof val !== "object") continue;
    const on = Boolean(val.on);
    const note = cleanText(val.note, 80);
    if (on || note) clean[k] = {on, note};
  }
  return clean;
}

function normalizeTombstones(input) {
  const clean = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return clean;
  for (const col of ["garage", "tips", "references", "wishlist", "armory", "weaponWishlist"]) {
    const map = input[col];
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    const out = {};
    for (const [id, ts] of Object.entries(map)) {
      const t = number(ts, Number.MAX_SAFE_INTEGER);
      if (validId(id) && t != null && t > 0) out[id] = t;
    }
    if (Object.keys(out).length) clean[col] = out;
  }
  return clean;
}

function normalizeRecords(input, recover = false) {
  const collections = ["garage", "tips", "references", "wishlist", "armory", "weaponWishlist"];
  if (!input || input.version !== 1 || !collections.some(key => Array.isArray(input[key]))) return null;
  const unreadable = Array.isArray(input.unreadable) ? [...input.unreadable] : [];
  for (const key of collections) {
    if (Array.isArray(input[key]) || (key !== "garage" && input[key] == null)) continue;
    if (!recover) return null;
    unreadable.push({collection: key, data: input[key] ?? null});
  }
  const items = key => Array.isArray(input[key]) ? input[key] : [];
  const garage = new Map();
  const tips = new Map();
  const references = new Map();
  const wishlist = new Set();
  const armory = new Map();
  const weaponWishlist = new Set();

  for (const row of items("garage")) {
    if (!row || !validId(row.id) || !cleanText(row.name, 140)) {
      if (!recover) return null;
      unreadable.push({collection: "garage", data: row});
      continue;
    }
    garage.set(row.id, {
      id: row.id, name: cleanText(row.name, 140), note: cleanText(row.note, 800), photo: cleanPhoto(row.photo),
      location: cleanText(row.location, 60),
      tracker: trackerOptions.includes(row.tracker) ? row.tracker : "",
      register: number(row.register, 999_999_999), sale: number(row.sale, 999_999_999),
      updated: number(row.updated, Number.MAX_SAFE_INTEGER) ?? 0,
    });
  }
  for (const row of items("tips")) {
    if (!row || !validId(row.id) || !cleanText(row.title, 120)) {
      if (!recover) return null;
      unreadable.push({collection: "tips", data: row});
      continue;
    }
    tips.set(row.id, {
      id: row.id, title: cleanText(row.title, 120),
      answer: cleanText(row.answer, 2500),
      masked: cleanText(row.masked, 2500),
      tag: cleanText(row.tag, 22),
      platform: platforms.includes(row.platform) ? row.platform : "通用", url: safeLink(row.url),
      updated: number(row.updated, Number.MAX_SAFE_INTEGER) ?? 0,
    });
  }
  for (const row of items("references")) {
    if (!row || !validId(row.id)) {
      if (!recover) return null;
      unreadable.push({collection: "references", data: row});
      continue;
    }
    references.set(row.id, {
      id: row.id, zh: cleanText(row.zh, 100), photo: cleanPhoto(row.photo),
      updated: number(row.updated, Number.MAX_SAFE_INTEGER) ?? 0,
    });
  }
  for (const id of items("wishlist")) {
    if (validId(id)) wishlist.add(id);
    else if (recover) unreadable.push({collection: "wishlist", data: id});
  }
  for (const row of items("armory")) {
    if (!row || !validId(row.id) || !cleanText(row.name, 140)) {
      if (!recover) return null;
      unreadable.push({collection: "armory", data: row});
      continue;
    }
    armory.set(row.id, {
      id: row.id,
      name: cleanText(row.name, 140),
      storage: armoryStorageOptions.includes(row.storage) ? row.storage : "",
      pricePaid: number(row.pricePaid, 999_999_999),
      attachments: normalizeWeaponAttachments(row.attachments),
      note: cleanText(row.note, 800),
      photo: cleanPhoto(row.photo),
      updated: number(row.updated, Number.MAX_SAFE_INTEGER) ?? 0,
    });
  }
  for (const id of items("weaponWishlist")) {
    if (validId(id)) weaponWishlist.add(id);
    else if (recover) unreadable.push({collection: "weaponWishlist", data: id});
  }
  return {
    version: 1,
    garage: [...garage.values()],
    tips: [...tips.values()],
    references: [...references.values()],
    wishlist: [...wishlist],
    armory: [...armory.values()],
    weaponWishlist: [...weaponWishlist],
    unreadable,
    tombstones: normalizeTombstones(input.tombstones),
  };
}

function normalizeCatalog(input, fromSource = false) {
  if (!Array.isArray(input?.entries) || !/^\d{4}-\d{2}-\d{2}$/.test(input.updated) ||
      !Number.isFinite(Date.parse(input.updated))) return null;
  const rows = new Map();
  for (const item of input.entries) {
    if (!item || !validId(item.slug) || !Object.hasOwn(classes, item.class)) continue;
    if (fromSource) {
      const standard = item.edition === "standard" || (approvedMixedEditions.has(item.slug) &&
        typeof item.edition === "string" && item.edition.split(";").some(edition => edition.trim() === "standard"));
      if (item.mode !== "story" || !standard || item.spoiler !== false) continue;
    }
    const link = safeLink(item.url);
    if (link !== "https://gtatown.com/garage/vehicles/" + item.slug) continue;
    const name = cleanText(item.name, 140);
    if (!name) continue;
    const row = {
      slug: item.slug, name, class: item.class, type: cleanText(item.type, 25), manufacturer: cleanText(item.manufacturer, 70), url: link,
      real_life: cleanText(item.real_life, 280), drivetrain: cleanText(item.drivetrain, 32),
      seats: number(item.seats, 150), top_speed_mph: number(item.top_speed_mph, 450),
      isStandout: false,
    };
    for (const key of ratingFields) row[key] = number(item[key], 10);
    rows.set(row.slug, row);
  }
  return rows.size ? {updated: input.updated, checkedAt: Number(input.checkedAt) || 0, entries: [...rows.values()]} : null;
}

function updateCatalogMeasurements(base, snapshot) {
  if (!base || !snapshot || snapshot.updated < base.updated) return null;
  const incoming = new Map(snapshot.entries.map(row => [row.slug, row]));
  let matched = 0;
  let skipped = 0;
  const entries = [];
  for (const model of base.entries) {
    const values = incoming.get(model.slug);
    if (!values) {
      skipped++;
      entries.push({...model});
      continue;
    }
    matched++;
    const row = {...model};
    for (const key of [...ratingFields, "seats", "top_speed_mph"]) {
      if (values[key] != null) row[key] = values[key];
    }
    if (["RWD", "FWD", "AWD", "4WD"].includes(values.drivetrain)) row.drivetrain = values.drivetrain;
    entries.push(row);
  }
  if (!matched) return null;
  return {...snapshot, entries, matched, skipped};
}

const emptyRecords = {version: 1, garage: [], tips: [], references: [], wishlist: [], armory: [], weaponWishlist: [], unreadable: [], tombstones: {}};
let recordStoreUnreadable = false;
let records = readRecordsForUse() ?? emptyRecords;
let currentLocalRev = Number(readStorage(revKey)) || 0;
let vaultHydrated = false;
let vaultWriteChain = Promise.resolve();
let cloudMeta = vault?.readCloudMetaSync?.() ?? null;
let cloudBindGen = 0;
let cloudRetryAttempt = 0;
let cloudStatus = ""; // "" | "syncing" | "ok" | "pending" | "conflict" | "oversize" | "error"
let cloudStatusDetail = "";
let cloudSyncTimer = null;
let cloudSyncInFlight = false;
let cloudConflictSnapshot = null;
const savedPrefs = readStorage(prefsKey) ?? {};
const bundledCatalog = normalizeCatalog(window.GARAGE_CATALOG);
const cachedCatalog = normalizeCatalog(readStorage(catalogKey));
let catalog = updateCatalogMeasurements(bundledCatalog, cachedCatalog) ?? bundledCatalog;

let baseVehicles = new Map();
let standoutVehicles = new Map();
let vehicles = new Map();

let vehicleCategory = "all";
let variantFilter = "all"; // all | base | standout
let cinemaOnly = false;
let garageTab = "owned"; // owned | wishlist
let tipFilter = "all"; // all | official | mech | mine
let fullCatalog = false;
let pageLimit = batchSize;
let view = "catalog";
let ascending = true;
let catalogueLayout = savedPrefs.layout === "table" ? "table" : "gallery";
let compareDiffOnly = false;
let toastTimer;
let refreshing = false;
const comparison = new Set();
const openTips = new Set();
const dialog = $("dialog");

function savePrefs() {
  writeStorage(prefsKey, {layout: catalogueLayout});
}

$("vehicle-sort").innerHTML = sortGroups.map(([groupLabel, items]) =>
  '<optgroup label="' + groupLabel + '">' + items.map(item => {
    const [key, label] = Array.isArray(item) ? item : [item, stats[item][0]];
    return '<option value="' + key + '">' + label + '</option>';
  }).join("") + '</optgroup>'
).join("");

function flash(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3700);
}

function readRecordsForUse() {
  let result = null;
  try {
    const raw = localStorage.getItem(recordsKey);
    result = raw == null ? emptyRecords : normalizeRecords(JSON.parse(raw), true);
  } catch {
    // An unavailable or damaged store is not the same thing as an empty one.
  }
  recordStoreUnreadable = result == null;
  return result;
}

function currentRecords() {
  let raw = null;
  try { raw = localStorage.getItem(recordsKey); } catch {}
  if (raw != null) {
    const fresh = readRecordsForUse();
    if (fresh) {
      const lsRev = Number(readStorage(revKey)) || 0;
      if (lsRev > currentLocalRev || (currentLocalRev === 0 && recordCount(records) === 0)) {
        records = fresh;
        if (lsRev > currentLocalRev) currentLocalRev = lsRev;
        return fresh;
      }
      if (lsRev === currentLocalRev && currentLocalRev > 0) return fresh;
    }
  }
  return records;
}

function isWishlisted(id) {
  return records.wishlist.includes(id);
}

function recordsWithPhotos(snapshot) {
  const unreadableRows = (snapshot?.unreadable ?? []).map(entry => entry?.data);
  return [...(snapshot?.garage ?? []), ...(snapshot?.references ?? []), ...(snapshot?.armory ?? []), ...unreadableRows];
}

function originalPhotoIds(snapshot) {
  return new Set(recordsWithPhotos(snapshot).map(row => row?.photo).filter(localPhotos.isId));
}

function discardUnreferencedPhotos(ids) {
  const referenced = originalPhotoIds(records);
  const lsCopy = readRecordsForUse();
  if (lsCopy) {
    for (const id of originalPhotoIds(lsCopy)) referenced.add(id);
  }
  for (const id of ids) {
    if (!referenced.has(id)) localPhotos.remove(id).catch(() => {});
  }
}

function refreshPersonalPreviews() {
  const ids = originalPhotoIds(records);
  if (!ids.size) return;
  localPhotos.restorePreviews(ids).then(changed => {
    if (changed) {
      renderVehicles();
      window.NG_WEAPONS_UI?.render();
    }
  }).catch(() => {});
}

const backupMetaKey = "night-garage-backup-meta-v1";

function readBackupMeta() {
  const m = readStorage(backupMetaKey);
  if (!m || typeof m !== "object") return {exportedAt: 0, editsSinceExport: 0};
  return {
    exportedAt: Number(m.exportedAt) || 0,
    editsSinceExport: Number(m.editsSinceExport) || 0,
  };
}

function recordCount(rec) {
  if (!rec) return 0;
  return (rec.garage?.length ?? 0) + (rec.wishlist?.length ?? 0) +
    (rec.armory?.length ?? 0) + (rec.weaponWishlist?.length ?? 0) +
    (rec.references?.length ?? 0) + (rec.tips?.length ?? 0) +
    (rec.unreadable?.length ?? 0);
}

function queueVaultWrite(snapshot, rev) {
  if (!vault?.savePrimary) return Promise.resolve(false);
  vaultWriteChain = vaultWriteChain
    .then(() => vault.savePrimary(snapshot, rev))
    .catch(() => false);
  return vaultWriteChain;
}

function applyAutoTombstones(prev, next) {
  const now = Date.now();
  const base = normalizeTombstones(next.tombstones ?? prev?.tombstones ?? {});
  const rowCols = ["garage", "tips", "references", "armory"];
  for (const col of rowCols) {
    const prevIds = new Set((prev?.[col] ?? []).map(r => r.id));
    const nextIds = new Set((next?.[col] ?? []).map(r => r.id));
    const map = {...(base[col] ?? {})};
    for (const id of prevIds) if (!nextIds.has(id)) map[id] = now;
    for (const id of nextIds) delete map[id];
    if (Object.keys(map).length) base[col] = map;
    else delete base[col];
  }
  for (const col of ["wishlist", "weaponWishlist"]) {
    const prevIds = new Set(prev?.[col] ?? []);
    const nextIds = new Set(next?.[col] ?? []);
    const map = {...(base[col] ?? {})};
    for (const id of prevIds) if (!nextIds.has(id)) map[id] = now;
    for (const id of nextIds) delete map[id];
    if (Object.keys(map).length) base[col] = map;
    else delete base[col];
  }
  return {...next, tombstones: base};
}

function updateBackupReminder() {
  const banner = $("storage-note");
  const titleEl = $("storage-title");
  const descEl = $("storage-desc");
  if (!banner || !titleEl || !descEl) return;
  if (recordStoreUnreadable || records.unreadable.length) {
    banner.classList.add("needs-backup");
    titleEl.textContent = recordStoreUnreadable ? "暂时无法读取本机存档" : "部分旧记录需要恢复";
    descEl.textContent = recordStoreUnreadable ?
      "原存档未被覆盖。请勿清除网站数据，点右侧「备份」可用恢复码或备份文件恢复。" :
      "可读取的记录照常显示和保存；异常条目也会保留，并随备份一起导出。";
    return;
  }
  if (cloudStatus === "conflict") {
    banner.classList.add("needs-backup");
    titleEl.textContent = "云端备份有新版本待合并";
    descEl.textContent = "未自动覆盖任何数据。点右侧「备份」可一键智能合并本机与云端记录。";
    return;
  }
  if (cloudStatus === "oversize") {
    banner.classList.add("needs-backup");
    titleEl.textContent = "云备份未更新：文字记录超过 512 KB 上限";
    descEl.textContent = "本机存档照常保存，但云端不会自动同步；请点右侧「备份」导出本地文件留存。";
    return;
  }
  const persistHint = vault?.getPersistState?.() === "granted" ? "已启用持久存储保护。" : "";
  if (cloudMeta?.code) {
    const isPending = cloudMeta.pending || cloudStatus === "pending" || cloudStatus === "error";
    banner.classList.toggle("needs-backup", cloudStatus === "error");
    titleEl.textContent = cloudStatus === "syncing"
      ? "正在同步到云备份…"
      : isPending
        ? "已保存在本机双保险，云备份待网络恢复后同步"
        : "已开启恢复码云备份（本机 + 云端双保险）";
    const lastText = cloudMeta.lastSyncedAt
      ? "上次云端同步：" + new Date(cloudMeta.lastSyncedAt).toLocaleString("zh-CN", {hour12: false}) + "。"
      : "";
    descEl.textContent = (lastText || "文字记录自动同步到云端，") + "大尺寸截图仅存本机与手动 .ngbackup。" + persistHint;
    return;
  }
  const total = (records.garage?.length ?? 0) + (records.wishlist?.length ?? 0) +
    (records.armory?.length ?? 0) + (records.weaponWishlist?.length ?? 0);
  const meta = readBackupMeta();
  const shouldRemind = (total >= 3 && !meta.exportedAt) || (total >= 3 && meta.editsSinceExport >= 5);
  banner.classList.toggle("needs-backup", shouldRemind);
  if (shouldRemind) {
    titleEl.textContent = meta.exportedAt
      ? "上次备份后又有 " + meta.editsSinceExport + " 次新改动，建议顺手备份"
      : "你已保存 " + total + " 条记录，可开启免费恢复码云备份";
    descEl.textContent = "记录已双写至本机 IndexedDB 保险库。若使用微信/应用内浏览器或常清缓存，建议点右侧「备份」开启云备份。" + persistHint;
  } else {
    titleEl.textContent = "你的记录已双写保存在当前浏览器（IndexedDB 保险库）";
    descEl.textContent = "关闭页面不用手动保存。换浏览器、换设备或使用微信内置浏览器前，可在右侧「备份」开启恢复码云备份或导出文件。" + persistHint;
  }
}

function markBackupSynced() {
  writeStorage(backupMetaKey, {exportedAt: Date.now(), editsSinceExport: 0});
  updateBackupReminder();
}

function saveRecords(next, fromImport = false, options = {}) {
  const {allowRecover = false, skipCloudPush = false} = options || {};
  const allowBypass = Boolean(fromImport || allowRecover);
  const storedLs = readRecordsForUse();
  const prevSnapshot = currentRecords();
  if (!storedLs && recordStoreUnreadable && !allowBypass) {
    updateBackupReminder();
    flash("本机存档无法读取，已阻止覆盖原数据。可打开「备份」导入文件或从云端恢复。");
    return false;
  }
  const finalNext = (!fromImport && !skipCloudPush) ? applyAutoTombstones(prevSnapshot, next) : next;
  const previousPhotos = originalPhotoIds(prevSnapshot);
  const rev = Math.max(Date.now(), currentLocalRev + 1, (Number(readStorage(revKey)) || 0) + 1);
  const lsOk = writeStorage(recordsKey, finalNext);
  if (lsOk) writeStorage(revKey, rev);
  if (!lsOk && !vault?.savePrimary) {
    flash("没有保存成功。请检查浏览器存储权限或空间。");
    return false;
  }
  const rollbackSnapshot = records;
  const rollbackRev = currentLocalRev;
  records = finalNext;
  currentLocalRev = rev;
  recordStoreUnreadable = false;
  const idbPromise = queueVaultWrite(finalNext, rev);
  if (!lsOk) {
    idbPromise.then(ok => {
      if (!ok && currentLocalRev === rev) {
        records = rollbackSnapshot;
        currentLocalRev = rollbackRev;
        renderVehicles();
        window.NG_WEAPONS_UI?.render();
        flash("本机存储写入失败，之前的记录未改动，请检查浏览器隐私设置或空间。");
      } else if (ok) {
        discardUnreferencedPhotos(previousPhotos);
      }
    });
    flash("本机基础缓存受限，已写入 IndexedDB 保险库，建议尽快备份。");
  }
  if (fromImport) {
    markBackupSynced();
  } else {
    const meta = readBackupMeta();
    writeStorage(backupMetaKey, {exportedAt: meta.exportedAt, editsSinceExport: meta.editsSinceExport + 1});
    updateBackupReminder();
  }
  if (cloudMeta?.code && !skipCloudPush) {
    cloudRetryAttempt = 0;
    cloudMeta = {...cloudMeta, pending: true};
    vault?.saveCloudMeta?.(cloudMeta);
    if (cloudStatus !== "conflict") cloudStatus = "pending";
    updateBackupReminder();
    scheduleCloudPush(1500);
  }
  renderVehicles();
  window.NG_WEAPONS_UI?.render();
  if (lsOk) discardUnreferencedPhotos(previousPhotos);
  return true;
}

async function hydrateVault(fromResume = false) {
  if (!vault) {
    vaultHydrated = true;
    return;
  }
  const startBindGen = cloudBindGen;
  const startLocalRev = currentLocalRev;
  if (!fromResume) {
    vault.requestPersistence().then(() => updateBackupReminder()).catch(() => {});
  }
  const [idbPayload, loadedCloud] = await Promise.all([
    vault.loadPrimary().catch(() => null),
    vault.loadCloudMeta().catch(() => null),
  ]);
  if (startBindGen === cloudBindGen && loadedCloud?.code && (!cloudMeta?.code || loadedCloud.revision >= (cloudMeta.revision || 0))) {
    cloudMeta = loadedCloud;
  }
  let lsRaw = null;
  try { lsRaw = localStorage.getItem(recordsKey); } catch {}
  const lsRev = Number(readStorage(revKey)) || 0;
  const idbRecords = idbPayload?.records ? normalizeRecords(idbPayload.records, true) : null;
  const idbRev = Number(idbPayload?.revision) || 0;

  if (currentLocalRev > startLocalRev) {
    // User already edited during hydration; merge recovered vault if it had data not yet in memory
    if (idbRecords && recordCount(idbRecords) > 0 && idbRev > startLocalRev) {
      const merged = mergeRecordSets(idbRecords, records, {preserveLocalPhotos: true});
      saveRecords(merged, false, {allowRecover: true});
    }
  } else if ((lsRaw == null || recordStoreUnreadable) && idbRecords && (recordStoreUnreadable || recordCount(idbRecords) > 0)) {
    records = idbRecords;
    currentLocalRev = Math.max(currentLocalRev, idbRev || Date.now());
    recordStoreUnreadable = false;
    if (writeStorage(recordsKey, idbRecords)) writeStorage(revKey, currentLocalRev);
    renderVehicles();
    window.NG_WEAPONS_UI?.render();
    refreshPersonalPreviews();
    updateBackupReminder();
    if (recordCount(idbRecords) > 0) {
      flash("已从本机 IndexedDB 保险库自动恢复你的存档");
    }
  } else if (lsRaw != null && !recordStoreUnreadable) {
    const freshLs = readRecordsForUse();
    if (freshLs) {
      if (idbRecords && idbRev > Math.max(lsRev, currentLocalRev) && (lsRev > 0 || recordCount(freshLs) === 0)) {
        records = idbRecords;
        currentLocalRev = idbRev;
        if (writeStorage(recordsKey, idbRecords)) writeStorage(revKey, idbRev);
        renderVehicles();
        window.NG_WEAPONS_UI?.render();
        refreshPersonalPreviews();
      } else if (recordCount(freshLs) > 0 && (!idbRecords || idbRev < lsRev || lsRev === 0)) {
        const nextRev = Math.max(lsRev, currentLocalRev, Date.now());
        currentLocalRev = nextRev;
        if (!lsRev) writeStorage(revKey, nextRev);
        queueVaultWrite(freshLs, nextRev);
      } else if (fromResume && lsRev > currentLocalRev) {
        records = freshLs;
        currentLocalRev = lsRev;
        renderVehicles();
        window.NG_WEAPONS_UI?.render();
        refreshPersonalPreviews();
      }
    }
  }
  vaultHydrated = true;
  updateBackupReminder();
  if (cloudMeta?.code && cloudMeta.pending && cloudStatus !== "oversize" && navigator.onLine !== false) {
    scheduleCloudPush(800);
  }
  if (dialog.open && $("cloud-backup-panel")) {
    refreshCloudPanel();
  }
}

function useCatalog() {
  baseVehicles = new Map((catalog?.entries ?? []).map(vehicle => [vehicle.slug, {...vehicle, isStandout: false}]));
  standoutVehicles = new Map();
  for (const raw of standoutBundle.entries ?? []) {
    if (!raw?.slug || !Object.hasOwn(classes, raw.class) || baseVehicles.has(raw.slug)) continue;
    standoutVehicles.set(raw.slug, {...raw, isStandout: true});
  }
  vehicles = new Map([...baseVehicles, ...standoutVehicles]);
  const wBundle = window.NIGHT_GARAGE_WEAPONS;
  const wCount = wBundle?.entries?.length ?? 0;
  const wUpdated = wBundle?.updated ?? "";
  let updated = standoutBundle.updated > (catalog?.updated ?? "") ? standoutBundle.updated : catalog?.updated;
  if (wUpdated > (updated ?? "")) updated = wUpdated;
  $("catalog-status").textContent = updated ?
    "图鉴数据日期 " + updated + "（" + vehicles.size + " 款载具" + (wCount ? " · " + wCount + " 件枪械" : "") + "）" :
    "图鉴待同步";
}

async function refreshCatalog(userInitiated = false) {
  if (refreshing) return;
  refreshing = true;
  const button = document.querySelector('[data-action="refresh"]');
  button.disabled = true;
  try {
    const response = await fetch(catalogEndpoint, {cache: "no-cache", credentials: "omit", signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error("source unavailable");
    const payload = await response.json();
    const snapshot = normalizeCatalog({...payload, checkedAt: Date.now()}, true);
    if (!snapshot || !catalog) throw new Error("no approved catalogue");
    if (snapshot.updated < catalog.updated) {
      catalog = {...catalog, checkedAt: snapshot.checkedAt};
      writeStorage(catalogKey, catalog);
      if (userInitiated) flash("来源暂无更新的基础车型参数，继续使用当前图鉴。");
      return;
    }
    const next = updateCatalogMeasurements(catalog, snapshot);
    if (!next) throw new Error("incomplete snapshot");
    catalog = next;
    const persisted = writeStorage(catalogKey, next);
    useCatalog();
    renderVehicles();
    if (userInitiated) {
      const note = next.skipped ? `（${next.matched} 款已同步，${next.skipped} 款保留本地基准）` : "";
      flash(persisted ? `基础车型参数已更新${note}。个人记录未改动。` : "参数已更新，但未能写入浏览器缓存。");
    }
  } catch {
    if (userInitiated) flash(catalog ? "暂时无法连通外站更新，继续使用本地完整图鉴。" : "更新失败。车库和教程仍能使用。");
  } finally {
    button.disabled = false;
    refreshing = false;
  }
}

function updateHeroForView() {
  const hero = $("hero");
  const art = $("hero-art");
  const title = $("hero-title");
  if (view === "weapons" || view === "armory") {
    hero.classList.add("hero-armory");
    if (art.getAttribute("src") !== "assets/hero-armory.jpg") {
      hero.classList.remove("hero-img-missing");
      art.setAttribute("src", "assets/hero-armory.jpg");
    }
    title.textContent = "挑一把顺手的，其余交给夜晚";
  } else {
    hero.classList.remove("hero-armory");
    if (art.getAttribute("src") !== "assets/night-garage.jpg") {
      hero.classList.remove("hero-img-missing");
      art.setAttribute("src", "assets/night-garage.jpg");
    }
    title.textContent = "留住你的探索，只需记录下来";
  }
}

function useView(next, scroll = false) {
  const changed = next !== view;
  if (changed && dialog.open) dialog.close();
  view = next;
  const isWeaponView = view === "weapons" || view === "armory";
  if (changed && !isWeaponView) {
    vehicleCategory = "all";
    variantFilter = "all";
    cinemaOnly = false;
    pageLimit = batchSize;
    fullCatalog = false;
    $("vehicle-search").value = "";
    $("vehicle-sort").value = "nameZh";
    ascending = true;
    $("game-photo-filter").value = "all";
    $("collection-filter").value = "all";
  }
  document.querySelectorAll(".nav a").forEach(link => {
    if (link.hash === "#" + view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  updateHeroForView();
  $("vehicles-panel").hidden = isWeaponView;
  $("weapons-panel").hidden = !isWeaponView;
  if (isWeaponView) {
    window.NG_WEAPONS_UI?.onView(view, changed);
  } else {
    $("vehicle-title").textContent = view === "garage" ? "我的车库" : "车辆图鉴";
    $("vehicle-subtitle").textContent = view === "garage" ?
      "管理已入库座驾与心愿单，记录停放车库、追踪器实测与驾驶感受。" :
      `共 ${vehicles.size} 款（${baseVehicles.size} 基础款 + ${standoutVehicles.size} Standout 特别版），不展示刷新地点或解锁路线。`;
    $("vehicle-icon").innerHTML = icon(view === "garage" ? "garage" : "catalog");
    renderVehicles();
  }
  if (scroll) $("workspace").scrollIntoView({block: "start"});
}

function go(next, scroll = false) {
  if (location.hash !== "#" + next) history.pushState(null, "", "#" + next);
  useView(next, scroll);
}

function chip(text, action, value, active, extraClass = "") {
  return '<button class="chip' + (extraClass ? ' ' + extraClass : '') + '" data-action="' + action + '" data-id="' + value +
    '" aria-pressed="' + active + '">' + escapeHtml(text) + '</button>';
}

function link(url, text, css = "source") {
  return url ? '<a class="' + css + '" href="' + escapeHtml(url) + '" target="_blank" rel="noopener" title="站外来源，可能包含本网站未展示的内容">' + text + '</a>' : "";
}

function recordFor(id) {
  const local = records.garage.find(row => row.id === id);
  const personal = records.references.find(row => row.id === id);
  const model = vehicles.get(id);

  if (model && model.isStandout) {
    const baseModel = model.baseSlug ? baseVehicles.get(model.baseSlug) : null;
    const baseSup = model.baseSlug ? (supplementById[model.baseSlug] ?? {}) : {};
    const baseProtoZh = model.baseSlug ? (fusionPatch.prototypeZhOverrides?.[model.baseSlug] || baseSup.prototypeZh || fusionPatch.prototypeZh?.[model.baseSlug] || "") : "";
    const supp = {
      gameZh: model.gameZh || "",
      gameZhId: model.gameZhId || "",
      gameZhSource: model.gameZhId ? "https://github.com/psviethoa/gta6-text-lang/tree/932ac7cd076d67017eab4272c4fa7429243da638#contents" : "",
    };
    const evidence = {
      gtabase: model.gtabase || "",
      registerText: model.registerText || "",
      saleText: model.saleText || "",
    };
    const merged = {
      ...model,
      ref: {},
      evidence,
      supp,
      local,
      personal,
      disputes: {},
      reviewedCover: null,
      aliases: fusionPatch.aliases?.[id] ?? [],
      appearances: [],
      baseModel,
      prototype: model.real_life || baseModel?.real_life || "",
      prototypeZh: model.prototypeZh || baseProtoZh,
    };
    merged.prices = {
      registerFee: referencePrice(model.registerText, null, null, evidence, null),
      saleValue: referencePrice(model.saleText, null, null, evidence, null, true),
    };
    merged.registerFee = merged.prices.registerFee?.low ?? null;
    // Standout 的 Sell Value 是游戏固定车况估值，允许参与排序
    merged.saleValue = merged.prices.saleValue?.high ?? null;
    merged.saleValueLow = merged.prices.saleValue?.low ?? null;
    return merged;
  }

  const ref = Object.hasOwn(referenceById, id) ? referenceById[id] : {};
  const evidence = Object.hasOwn(gameEvidenceById, id) ? gameEvidenceById[id] : {};
  const supp = Object.hasOwn(supplementById, id) ? supplementById[id] : {};
  const guide = supp.garageGuide ?? {};
  const scan = supp.scanSpecs ?? {};
  const reviewedRatings = supp.reviewedRatings ?? {};
  const overrideProtoZh = fusionPatch.prototypeZhOverrides?.[id] || "";
  const patchedProtoZh = fusionPatch.prototypeZh?.[id] || "";
  const disputes = fusionPatch.disputes?.[id] ?? {};
  const reviewedCover = fusionPatch.covers?.[id] ?? null;
  const aliases = fusionPatch.aliases?.[id] ?? [];
  const appearances = fusionPatch.appearances?.[id] ?? [];

  if (model) {
    const merged = {
      ...model, ref, evidence, supp, local, personal, disputes, reviewedCover, aliases, appearances,
      prototypeZh: overrideProtoZh || supp.prototypeZh || patchedProtoZh,
      cargo: scan.cargo ?? evidence.cargo ?? ref.cargo ?? supp.cargo ?? guide.cargo ?? evidence.gtabossCargo?.cargo,
      seats: scan.seats ?? model.seats ?? evidence.seats ?? supp.gtadbSeats ?? guide.seats,
      drivetrain: model.drivetrain || evidence.drivetrain || guide.drivetrain,
      prototype: supp.prototypeStyleOnly ? null : (supp.reviewedPrototype || model.real_life || ref.realLife ||
        evidence.gtabasePrototype || evidence.resembles || guide.prototype),
    };
    if (scan.cargo == null && evidence.cargo != null && evidence.gtabossCargo && evidence.cargo !== evidence.gtabossCargo.cargo &&
        ![ref.cargo, supp.cargo, guide.cargo].includes(evidence.cargo)) {
      merged.cargo = null;
      merged.cargoDisputed = true;
    }
    for (const key of [...ratingFields, "roadScore", "offroadScore", "weightKg", "fuelLiters", "gears"]) {
      const primaryValue = model[key] ?? evidence[key];
      merged[key] = primaryValue ?? reviewedRatings[key] ?? guide[key];
      if (primaryValue == null && reviewedRatings[key] != null) merged.reviewedRatingsSource = reviewedRatings.source;
    }
    if (ratingFields.every(key => merged[key] == null)) merged.unshownRatingsSource = supp.unshownRatingsSource;
    for (const key of Object.keys(labFields)) merged[key] = supp[key];
    const sample = Object.hasOwn(priceSamples, id) ? priceSamples[id] : null;
    merged.prices = {
      registerFee: referencePrice(evidence.registerText, sample?.register, evidence.registrationCost, evidence, sample?.source),
      saleValue: referencePrice(evidence.saleText, sample?.sale, evidence.sellValue, evidence, sample?.source),
    };
    merged.registerFee = merged.prices.registerFee?.low ?? null;
    merged.saleValue = merged.prices.saleValue?.isRange ? merged.prices.saleValue.high : null;
    merged.saleValueLow = merged.prices.saleValue?.isRange ? merged.prices.saleValue.low : null;
    for (const key of Object.keys(disputes)) merged[key] = null;
    return merged;
  }
  if (local || isWishlisted(id)) {
    return {
      slug: id, name: local?.name || id, class: "", local, personal, ref, evidence, supp,
      disputes, reviewedCover, aliases, appearances, prototypeZh: overrideProtoZh || patchedProtoZh, isUnknown: true,
    };
  }
  return null;
}

function chineseName(row) {
  if (row.supp.gameZh) return [row.supp.gameZh, "游戏内简中", row.supp.gameZhSource];
  if (row.supp.officialZh) return [row.supp.officialZh, "官方简中文案", row.supp.officialZhSource];
  if (row.personal?.zh) return [row.personal.zh, "你记录的名称"];
  if (row.supp.zh) return [row.supp.zh, "简中参考 · 非官译", row.supp.zhSource];
  if (row.ref.zh) return [row.ref.zh, "社区参考 · 非官译", row.ref.zhSource];
  if (row.supp.labZh) return [row.supp.labZh, "实验室繁中参考 · 非官译", row.supp.labSource];
  return ["", ""];
}

function cataloguePhotos(row) {
  if (row.isStandout) {
    const out = [];
    if (row.localImg) {
      out.push({
        thumb: row.localImg,
        full: row.localImg,
        preview: row.localImg,
        original: row.imgUrl || "",
        source: row.gtabase || row.url || "",
        kind: "Standout Official Render",
        credit: row.imgSource || "GTABase",
        width: 832,
        height: 468,
        standoutIndependent: true,
      });
    }
    if (row.baseSlug) {
      const baseRow = recordFor(row.baseSlug);
      if (baseRow) {
        const basePhotos = cataloguePhotos(baseRow).map(p => ({...p, baseFallback: true}));
        out.push(...basePhotos);
      }
    }
    return out;
  }
  const photos = [...(row.supp.officialGallery ?? []), ...(row.evidence.gallery ?? [])];
  const ordered = photos.sort((a, b) => Number(isBaseFullHdPhoto(b)) - Number(isBaseFullHdPhoto(a)) ||
    Number(isFullHdPhoto(b)) - Number(isFullHdPhoto(a)) ||
    Number(isHdPhoto(b)) - Number(isHdPhoto(a)) ||
    Number(Boolean(a.custom)) - Number(Boolean(b.custom)) || Number(isDetailPhoto(a)) - Number(isDetailPhoto(b))).map(photo => {
    const local = localCovers[photo.full];
    if (!local) return photo;
    const [full, thumb] = local;
    return {...photo, full, thumb, preview: full, original: photo.full};
  });
  if (row.reviewedCover) ordered.unshift(row.reviewedCover);
  return ordered;
}

function gamePhotos(row) {
  const refs = new Set([row.personal?.photo, row.local?.photo].filter(Boolean));
  const own = [...refs].map(photo => localPhotos.isId(photo) ? localPhotos.view(photo) :
    {thumb: photo, full: photo, personal: true}).filter(Boolean);
  return [...own, ...cataloguePhotos(row)];
}

function isHdPhoto(photo) {
  return photo.width >= 1280 && photo.height >= 720;
}

function isDetailPhoto(photo) {
  return photo.kind?.includes("Detail") ?? false;
}

function isFullHdPhoto(photo) {
  return isHdPhoto(photo) && !isDetailPhoto(photo);
}

function isBaseFullHdPhoto(photo) {
  return !photo.custom && !photo.personal && !photo.baseFallback && isFullHdPhoto(photo);
}

function hasHdPhoto(row) {
  return gamePhotos(row).some(p => !p.baseFallback && isHdPhoto(p));
}

function offsiteHdLink(row) {
  const shot = row.ref.offsiteHd;
  if (!shot) return "";
  return link(shot.url, "查看站外高清游戏图（" + shot.width + " × " + shot.height + "）") +
    ' <span class="muted">· ' + escapeHtml(shot.credit) + '</span>';
}

function prototypePhoto(row) {
  if (!row.ref.photo) return null;
  const base = "assets/prototypes/" + row.slug;
  return {thumb: base + "-thumb.jpg", full: base + "-hd.jpg", ...row.ref.photo};
}

function photoCredit(photo) {
  if (!photo?.url) return "";
  const licence = link(safeLink(photo.licenceUrl), escapeHtml(photo.licence)) || escapeHtml(photo.licence);
  return '<p class="photo-credit">原型实拍 · ' + escapeHtml(photo.caption) + ' · ' + escapeHtml(photo.credit) + ' · ' +
    licence + ' · ' + link(safeLink(photo.url), "Wikimedia Commons 原图") + ' · 已缩放</p>';
}

function money(value) {
  return value == null ? "未记录" : "GTA$ " + value.toLocaleString("zh-CN");
}

function referencePrice(listed, sampled, fallback, evidence, sampleSource, isFixedStandout = false) {
  const values = /^\$([\d,]+)(?:–\$([\d,]+))?$/.exec(listed ?? "");
  if (values) {
    const low = Number(values[1].replaceAll(",", ""));
    const high = values[2] ? Number(values[2].replaceAll(",", "")) : low;
    if (Number.isSafeInteger(low) && Number.isSafeInteger(high) && low <= high) {
      return {low, high, isRange: Boolean(values[2]), isFixedStandout, source: evidence.gtabase, label: "GTABase"};
    }
  }
  if (sampled != null) return {low: sampled, high: sampled, isRange: false, isFixedStandout: false, source: sampleSource, label: "社区记录"};
  if (fallback != null) return {low: fallback, high: fallback, isRange: false, isFixedStandout: false, source: evidence.op, label: "OP.GG"};
  return null;
}

function statText(row, key) {
  if (row.disputes?.[key] || (key === "cargo" && row.cargoDisputed)) return "待核";
  if (row.unshownRatingsSource && ratingFields.includes(key)) return "未展示";
  if (Object.hasOwn(priceFields, key)) {
    const entry = row.prices?.[key];
    if (!entry) return "—";
    const {low, high} = entry;
    return money(low) + (high > low ? "–" + high.toLocaleString("zh-CN") : "");
  }
  if (row[key] == null) return "—";
  if (key === "top_speed_mph") return (row[key] * 1.609344).toFixed(1) + " km/h";
  if (key === "cargo") return row[key] + " 格";
  if (key === "seats") return row[key] + " 座";
  if (key === "weightKg") return row[key].toLocaleString("zh-CN") + " kg";
  if (key === "fuelLiters") return row[key] + " L";
  if (key === "gears") return row[key] + " 挡";
  if (key === "roadScore" || key === "offroadScore") return row[key].toLocaleString("zh-CN");
  if (Object.hasOwn(labFields, key)) return row[key].toFixed(2) + " " + labFields[key][2];
  return row[key].toFixed(1);
}

function wishButton(vehicle) {
  const wished = isWishlisted(vehicle.slug);
  const label = wished ? "移出心愿单" : "加入心愿单";
  return '<button class="square' + (wished ? ' wish-on' : '') + '" data-action="wish-toggle" data-id="' + vehicle.slug +
    '" aria-pressed="' + wished + '" title="' + label + '" aria-label="' + label + '：' + escapeHtml(vehicle.name) + '">' +
    icon("star") + '</button>';
}

function garageButton(vehicle) {
  const label = vehicle.local ? "编辑车库记录" : "加入我的车库";
  return '<button class="square' + (vehicle.local ? ' on' : '') + '" data-action="' +
    (vehicle.local ? "garage-edit" : "garage-add") + '" data-id="' + vehicle.slug +
    '" title="' + label + '" aria-label="' + label + '：' + escapeHtml(vehicle.name) + '">' +
    icon(vehicle.local ? "garage" : "plus") + '</button>';
}

function compareButton(vehicle) {
  const selected = comparison.has(vehicle.slug);
  return '<button class="square' + (selected ? ' on' : '') +
    '" data-action="compare-toggle" data-id="' + vehicle.slug + '" aria-pressed="' + selected +
    '" title="选择对比" aria-label="选择对比：' + escapeHtml(vehicle.name) + '">' +
    icon(selected ? "check" : "compare") + '</button>';
}

function menuPhotoLabel(row) {
  return row.supp.menuPhotoType || (row.supp.menuPhotoDisplay ? "游戏展示图" : "游戏菜单图");
}

function prototypeSummary(row) {
  if (row.prototypeZh && row.prototype) return row.prototypeZh + " · " + row.prototype;
  return row.prototypeZh || row.prototype || (row.supp.styleReference ? "造型参照：" + row.supp.styleReference : "");
}

function prototypeSource(row) {
  if (!row.prototype) return row.supp.prototypeZh ? row.supp.prototypeZhSource || row.supp.zhSource : row.supp.styleReferenceSource;
  if (row.supp.reviewedPrototype) return row.supp.reviewedPrototypeSource;
  if (row.real_life) return row.url;
  if (row.ref.realLife) return row.ref.realSource;
  if (row.evidence.gtabasePrototype) return row.evidence.gtabase;
  if (row.evidence.resembles) return row.evidence.op;
  return row.supp.garageGuide?.source;
}

function cargoSource(row) {
  if (row.cargo == null) return "";
  if (row.isStandout) return link(row.gtabase, "GTABase 特别版规格");
  const {scanSpecs: scan, garageGuide: guide} = row.supp;
  if (scan?.cargo != null) return link(scan.source, scan.cargoSourceLabel || "游戏扫描卡转录");
  if (row.evidence.cargo != null) return link(row.evidence.gtabase, "GTABase 载物数据");
  if (row.ref.cargo != null) return link(row.ref.cargoSource, "载物参考来源");
  if (row.supp.cargo != null) return link(row.supp.cargoSource, row.supp.cargoFromScan ? "实机截图来源" : "社区载物参考");
  if (guide?.cargo != null) return link(guide.source, "Leonida Cars 载物参考");
  return link(row.evidence.gtabossCargo?.cargoSource, "GTA Boss 载物参考");
}

function metricSource(row, key) {
  const dispute = row.disputes?.[key];
  if (dispute) return link(dispute.url, dispute.label || "冲突证据");
  if (key === "cargo") return cargoSource(row);
  if (key === "top_speed_mph" && row[key] != null) return link(row.url + "#:~:text=Fastest%20we%20hit", "GTA Town 实测来源");
  return priceSource(row, key);
}

function photoBadge(photo) {
  if (photo.personal) return "我的截图";
  if (photo.standoutIndependent) return "特别版棚拍图";
  if (photo.kind === "Studio Vehicle Render") return "棚拍展示图";
  if (photo.baseFallback) return "基础款参考";
  if (isDetailPhoto(photo)) return isHdPhoto(photo) ? "高清局部" : "载具局部";
  if (photo.custom) return isHdPhoto(photo) ? "高清改装图" : "游戏改装图";
  return isHdPhoto(photo) ? "高清游戏图" : "游戏图";
}

const cultureQueryAliases = [
  ["极速追杀", "疾速追杀"], ["约翰威克", "疾速追杀"], ["john wick", "疾速追杀"],
  ["速激", "速度与激情"], ["老白", "绝命毒师"], ["毒师", "绝命毒师"],
  ["蝙蝠侠", "黑暗骑士"], ["兰博", "第一滴血"], ["头文字d", "头文字D"],
  ["黑客", "黑客帝国"], ["终结者", "终结者"], ["邦德", "007"],
  ["迈阿密", "迈阿密风云"], ["高司令", "亡命驾驶"],
];

function normalizeSearchText(value) {
  return String(value ?? "").toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
}

function makeSearchMatcher(query, identityAliases = []) {
  const words = normalizeSearchText(query).split(" ").filter(Boolean);
  const aliases = [...cultureQueryAliases, ...identityAliases.map(([alias, target]) => [alias, target, true])]
    .map(([alias, target, identityOnly]) => ({
      phrase: normalizeSearchText(alias).split(" "),
      target: normalizeSearchText(target),
      identityOnly,
    }))
    .sort((first, second) => second.phrase.length - first.phrase.length);
  const groups = [];
  for (let i = 0; i < words.length;) {
    const match = aliases.find(({phrase}) => phrase.every((word, offset) => word === words[i + offset]));
    if (match) {
      const {phrase, target, identityOnly} = match;
      groups.push({terms: [phrase.join(" "), target], identityOnly});
      i += phrase.length;
    } else {
      groups.push({terms: [words[i]]});
      i++;
    }
  }
  // Each search term must match, but an alias and its canonical form are alternatives.
  return (identityText, contextText = "") => {
    const identity = normalizeSearchText(identityText);
    const context = normalizeSearchText(contextText);
    return groups.every(({terms, identityOnly}) => terms.some(term =>
      identity.includes(term) || (!identityOnly && context.includes(term))));
  };
}

function vehicleLoreFor(row) {
  const lore = window.NIGHT_GARAGE_LORE;
  if (!lore) return null;
  const own = lore.vehicles?.[row.slug] || null;
  const inheritedEntry = !own && row.isStandout && row.baseSlug ? lore.vehicles?.[row.baseSlug] || null : null;
  const entry = own || inheritedEntry;
  const brandNote = lore.vehicleBrands?.[row.manufacturer] || "";
  if (!entry && !brandNote) return null;
  return {
    brand: row.manufacturer || "",
    brandNote,
    naming: entry?.naming || "",
    icon: entry?.icon || "",
    movies: entry?.movies || [],
    movieNote: entry?.movieNote || "",
    inherited: Boolean(inheritedEntry),
    directCinema: Boolean(!row.isStandout && own?.movies?.length),
  };
}

function renderLoreCard(data) {
  if (!data) return "";
  const rows = [];
  const brandParts = [];
  if (data.brandNote) brandParts.push((data.brand ? data.brand + "：" : "") + data.brandNote);
  if (data.naming) brandParts.push(data.naming);
  if (brandParts.length) {
    rows.push('<div class="lore-row"><span class="lore-label">厂牌与命名梗</span><p class="lore-text">' +
      escapeHtml(brandParts.join(" ")) + '</p></div>');
  }
  if (data.icon) {
    rows.push('<div class="lore-row"><span class="lore-label">现实原型地位</span><p class="lore-text">' +
      escapeHtml(data.icon) + '</p></div>');
  }
  if (data.movies?.length || data.movieNote) {
    const pills = data.movies?.length ? '<div class="movie-pills">' +
      data.movies.map(m => '<span class="movie-pill">《' + escapeHtml(m) + '》</span>').join("") + '</div>' : '';
    rows.push('<div class="lore-row"><span class="lore-label">影视与流行文化</span>' + pills +
      (data.movieNote ? '<p class="lore-text">' + escapeHtml(data.movieNote) + '</p>' : '') + '</div>');
  }
  if (!rows.length) return "";
  return '<section class="lore-card" aria-label="夜航文化志"><div class="lore-head"><strong>夜航文化志</strong>' +
    (data.inherited ? '<span class="lore-sub">同型原型典故（源自基础款）</span>' : '<span class="lore-sub">现实考据 · 无游戏剧透</span>') +
    '</div><div class="lore-list">' + rows.join("") + '</div></section>';
}

function renderVehicle(vehicle, order, photoFilter) {
  const givenClass = classes[vehicle.class]?.[0] || "个人记录";
  const photos = gamePhotos(vehicle);
  const predicate = photoFilter === "base-full-hd" ? isBaseFullHdPhoto :
    photoFilter === "full-hd" ? isFullHdPhoto :
    photoFilter === "hd" ? isHdPhoto :
    photoFilter === "standout-img" ? (p => Boolean(p.standoutIndependent)) : null;
  const idx = predicate ? photos.findIndex(predicate) : 0;
  const frame = idx >= 0 ? idx : 0;
  const photo = photos[frame];
  const thumb = photo?.thumb || vehicle.supp.menuPhotoThumb;
  const photoAction = photo ? "vehicle-photo" : "vehicle";
  const referenceLabel = menuPhotoLabel(vehicle);
  const photoLabel = photo ? "查看游戏大图" : "查看" + referenceLabel;
  const badge = photo ? photoBadge(photo) : referenceLabel;
  const standoutCorner = vehicle.isServiceVariant ? '<span class="standout-corner">勤务 / 改型</span>' :
    vehicle.isStandout ? '<span class="standout-corner">★ 特别版</span>' : "";

  const image = thumb ? '<button class="model-icon model-thumb" type="button" data-action="' + photoAction + '" data-id="' + vehicle.slug +
    '" data-frame="' + frame + '" aria-label="' + photoLabel + '：' + escapeHtml(vehicle.name) + '">' + gameImage(thumb, "", true) +
    standoutCorner + '<span class="thumb-badge">' + badge + '</span></button>' :
    '<span class="model-icon no-vehicle-photo" title="未找到可在本站展示的游戏图">' + icon(iconsByType[vehicle.type] ?? "car") +
    (vehicle.supp.menuPhotoUrl ? link(vehicle.supp.menuPhotoUrl, "菜单图参考") : '<small>暂无游戏图</small>') + '</span>';

  const note = view === "garage" && vehicle.local?.note ? '<p class="row-note">' + escapeHtml(vehicle.local.note) + '</p>' : "";
  const extraTags = [];
  const loreInfo = vehicleLoreFor(vehicle);
  if (vehicle.isServiceVariant) {
    extraTags.push('<span class="pill-tag">' + escapeHtml(vehicle.standoutSetZh || "勤务变体") + '</span>');
    if (vehicle.unregistrable) extraTags.push('<span class="pill-tag amber">不可常规登记</span>');
  } else if (vehicle.isStandout) {
    extraTags.push('<span class="pill-tag gold">' + escapeHtml(vehicle.standoutSetZh || "特别版") + '</span>');
  }
  if (vehicle.editionZh) extraTags.push('<span class="pill-tag amber">' + escapeHtml(vehicle.editionZh) + '</span>');
  if (vehicle.appearances?.length) extraTags.push('<span class="pill-tag">' + vehicle.appearances.length + ' 套原厂外观</span>');
  if (loreInfo?.directCinema) extraTags.push('<span class="pill-tag cinema">影视同款</span>');
  if (vehicle.local?.location) extraTags.push('<span class="pill-tag">' + escapeHtml(vehicle.local.location) + '</span>');
  if (vehicle.local?.tracker) extraTags.push('<span class="pill-tag amber">' + escapeHtml(vehicle.local.tracker) + '</span>');

  const values = tableFields.map(key => '<span class="value' + (vehicle[key] == null ? ' empty' : '') +
    (key === order ? ' active-value' : '') +
    '"><span class="mobile-label">' + stats[key][1] + '</span>' + statText(vehicle, key) + '</span>').join("");

  const saleEntry = vehicle.prices?.saleValue;
  const saleNote = order === "saleValue" && saleEntry && !saleEntry.isRange && !saleEntry.isFixedStandout ?
    ' <small class="muted">单点参考 · 不参与区间排序</small>' : "";
  const extraValue = !["nameZh", "nameEn"].includes(order) && !tableFields.includes(order) ?
    '<p class="model-sorted-value">' + stats[order][1] + ' <strong>' + statText(vehicle, order) + '</strong>' + saleNote + '</p>' : "";

  const [zh, zhLabel] = chineseName(vehicle);
  const gameName = vehicle.supp.gameZh;
  const alias = gameName && gameName !== vehicle.name ? '<span class="model-alias">' + escapeHtml(vehicle.name) + '</span>' :
    !gameName && zh ? '<span class="model-alias" title="' + zhLabel + '">' + escapeHtml(zh) +
      (vehicle.supp.officialZh ? ' <span class="alias-origin">官译</span>' : '') + '</span>' : "";
  const prototype = prototypeSummary(vehicle);
  const original = prototype ? '<p class="model-prototype" title="' + escapeHtml(prototype) + '">' + escapeHtml(prototype) + '</p>' : "";
  const sourceLabel = vehicle.url?.includes("gtabase.com") ? "GTABase" : "GTA Town";
  const rowClasses = "vehicle-row" +
    (vehicle.isStandout && !vehicle.isServiceVariant ? " is-standout" : "") +
    (loreInfo?.directCinema ? " is-cinema" : "");

  return '<article class="' + rowClasses + '"><div class="model">' + image +
    '<div class="model-info"><button class="model-title" type="button" data-action="vehicle" data-id="' + vehicle.slug + '">' +
    escapeHtml(gameName || vehicle.name) + '</button>' + alias + original + extraValue + '<div class="model-meta"><span>' + givenClass + '</span>' +
    extraTags.join("") + link(vehicle.url, sourceLabel) + note + '</div></div></div>' + values +
    '<div class="row-actions">' + wishButton(vehicle) + garageButton(vehicle) + compareButton(vehicle) + '</div></article>';
}

function renderGarageTabs() {
  const bar = $("garage-tabs-bar");
  if (view !== "garage") {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  bar.innerHTML =
    chip("已入库（" + records.garage.length + "）", "garage-tab", "owned", garageTab === "owned") +
    chip("心愿单（" + records.wishlist.length + "）", "garage-tab", "wishlist", garageTab === "wishlist", "amber");
}

function renderVehicles() {
  const isGarage = view === "garage";
  renderGarageTabs();

  const query = $("vehicle-search").value.toLowerCase().trim();
  const order = $("vehicle-sort").value;
  const photoFilter = $("game-photo-filter").value;
  const collectionFilter = $("collection-filter").value;
  const isNameOrder = order === "nameZh" || order === "nameEn";
  const isSampler = !isGarage && !query && !fullCatalog && !cinemaOnly && photoFilter === "all" && collectionFilter === "all" &&
    variantFilter === "all" && vehicleCategory === "all" && order === "nameZh" && ascending;

  let all;
  if (isGarage) {
    const ids = garageTab === "owned" ? records.garage.map(r => r.id) : records.wishlist;
    all = ids.map(id => recordFor(id)).filter(Boolean);
  } else {
    all = isSampler ? preview.map(id => recordFor(id)).filter(Boolean) :
      [...vehicles.values()].map(row => recordFor(row.slug));
  }

  const matchesSearch = query && makeSearchMatcher(query);
  const options = isGarage ? all : [...vehicles.values()];
  const available = new Set(options.map(row => classes[row.class]?.[1]));

  $("filters").innerHTML = Object.entries(categories).filter(([id]) => id === "all" || available.has(id))
    .map(([id, text]) => chip(text, "vehicle-filter", id, id === vehicleCategory)).join("");

  const cinemaTotal = [...baseVehicles.values()].filter(v => window.NIGHT_GARAGE_LORE?.vehicles?.[v.slug]?.movies?.length).length;
  $("view-toggles").innerHTML =
    chip("图鉴", "vehicle-layout", "gallery", catalogueLayout === "gallery") +
    chip("参数表", "vehicle-layout", "table", catalogueLayout === "table") +
    '<span class="view-divider" aria-hidden="true"></span>' +
    chip("全部 " + vehicles.size, "variant-filter", "all", variantFilter === "all") +
    chip("基础款 " + baseVehicles.size, "variant-filter", "base", variantFilter === "base") +
    chip("特别版 " + standoutVehicles.size, "variant-filter", "standout", variantFilter === "standout", "amber") +
    (!isGarage && cinemaTotal ?
      '<span class="view-divider" aria-hidden="true"></span>' +
      chip("影视同款 " + cinemaTotal, "cinema-filter", "toggle", cinemaOnly, "cinema") : "");

  $("collection-filter").parentElement.hidden = isGarage;

  const visibleRows = all.filter(row => {
    if (vehicleCategory !== "all" && classes[row.class]?.[1] !== vehicleCategory) return false;
    if (variantFilter === "base" && row.isStandout) return false;
    if (variantFilter === "standout" && !row.isStandout) return false;
    const lore = vehicleLoreFor(row);
    if (cinemaOnly && !lore?.directCinema) return false;
    if (!isGarage) {
      if (collectionFilter === "wish" && !isWishlisted(row.slug)) return false;
      if (collectionFilter === "owned" && !row.local) return false;
    }
    if (photoFilter === "base-full-hd" && !gamePhotos(row).some(isBaseFullHdPhoto)) return false;
    if (photoFilter === "full-hd" && !gamePhotos(row).some(isFullHdPhoto)) return false;
    if (photoFilter === "hd" && !hasHdPhoto(row)) return false;
    if (photoFilter === "standout-img" && !row.localImg) return false;

    return !matchesSearch || matchesSearch([
      row.name, row.supp.gameZh, row.supp.officialZh, row.supp.zh, row.supp.labZh, row.personal?.zh, row.ref.zh,
      ...(row.aliases ?? []),
      ...(row.appearances ?? []).flatMap(a => [a.zh, a.en, a.kind]),
      row.standoutSet, row.standoutSetZh, row.editionZh, row.baseName,
      row.isServiceVariant ? "勤务 警车 出租车 救生 变体" : (row.isStandout ? "特别版 standout" : "基础款"),
      row.manufacturer, row.prototype, row.prototypeZh, row.supp.styleReference,
      row.class, classes[row.class]?.[0],
      ...(lore?.movies ?? []), lore?.movieNote, lore?.brandNote, lore?.naming,
      lore?.directCinema ? "影视同款 电影" : "",
      row.local?.location, row.local?.tracker, isGarage ? row.local?.note : ""
    ].join(" "));
  }).sort((a, b) => {
    const byNameZh = (a.supp.gameZh || a.name).replace(/^'\d+/, "").localeCompare(
      (b.supp.gameZh || b.name).replace(/^'\d+/, ""), "zh-CN", {numeric: true});
    const byNameEn = a.name.replace(/^'\d+ /, "").localeCompare(b.name.replace(/^'\d+ /, ""), "en", {numeric: true});

    if (order === "nameZh") return ascending ? byNameZh : -byNameZh;
    if (order === "nameEn") return ascending ? byNameEn : -byNameEn;
    if (a[order] == null) return b[order] == null ? byNameZh : 1;
    if (b[order] == null) return -1;
    const diff = ascending ? a[order] - b[order] : b[order] - a[order];
    if (diff !== 0) return diff;
    if (order === "saleValue" && a.saleValueLow != null && b.saleValueLow != null && a.saleValueLow !== b.saleValueLow) {
      return ascending ? a.saleValueLow - b.saleValueLow : b.saleValueLow - a.saleValueLow;
    }
    return byNameZh;
  });

  const labeled = order === "nameZh" ? "中文车名" : order === "nameEn" ? "英文原名" : stats[order][0];
  $("sort-direction").textContent = isNameOrder ? (ascending ? "A–Z" : "Z–A") : (ascending ? "升序" : "降序");
  $("sort-direction").setAttribute("aria-label", labeled + "当前" + (ascending ? "升序" : "降序") + "，点击切换");

  const heading = isGarage ?
    (garageTab === "owned" ? "已入库 " + records.garage.length + " 辆" : "心愿单 " + records.wishlist.length + " 辆") :
    isSampler ? `精选速览（点下方展开全部 ${vehicles.size} 款）` : "符合条件 " + visibleRows.length + " 辆";

  const caption = isNameOrder ? "评分 / 10 · 载物按格" : "按" + labeled + "排序 · 未知排最后";

  const summary = $("vehicle-summary");
  summary.classList.toggle("show-quick-sort", catalogueLayout === "gallery");
  summary.innerHTML = '<strong>' + heading + '</strong><span>' + caption + '</span>' +
    '<div class="quick-sort" role="group" aria-label="按指标快捷排序">' +
    quickSortFields.map(key => statHeader(key, stats[key][1], order)).join("") + '</div>';

  const isFiltered = Boolean(query || cinemaOnly || vehicleCategory !== "all" || variantFilter !== "all" || photoFilter !== "all" || collectionFilter !== "all");
  const empty = !catalog && !isGarage ?
    '<strong>车辆图鉴需要更新</strong><span>联网同步后即可查车，个人记录不受影响。</span>' :
    !isFiltered && isGarage ?
      (garageTab === "owned" ? '<strong>车库还是空的</strong><span>在图鉴里点车型右侧的「＋」即可入库。</span>' :
        '<strong>心愿单还是空的</strong><span>在图鉴里点车型右侧的「★」即可加入心愿单。</span>') :
    isGarage && all.length ?
      '<strong>当前筛选条件下没有匹配的记录</strong><span>你的' + (garageTab === "owned" ? '车库' : '心愿单') +
      '里仍有 ' + all.length + ' 辆车未显示。<button class="link-btn" data-action="vehicle-reset-filters">重置筛选</button></span>' :
    '<strong>没有找到符合条件的车</strong><span>试试输入更短的车型名，或放宽分类和筛选条件。</span>';

  const suffix = visibleRows.length > pageLimit ? '<button class="link-btn" data-action="more">显示更多（余 ' + (visibleRows.length - pageLimit) + ' 辆）</button>' : "";
  $("vehicle-list").className = catalogueLayout === "gallery" ? "vehicle-gallery-layout" : "vehicle-table-layout";
  $("vehicle-list").innerHTML = visibleRows.length ?
    '<div class="table-header">' + statHeader("nameZh", "车型", order) + tableFields.map(key => statHeader(key, stats[key][1], order)).join("") +
    '<span>愿 / 存 / 比</span></div><div class="vehicle-rows">' +
    visibleRows.slice(0, pageLimit).map(row => renderVehicle(row, order, photoFilter)).join("") + '</div>' :
    '<div class="empty-state">' + empty + '</div>';

  $("vehicle-footer").innerHTML = isGarage ?
    (all.length ? '<span>你的驾驶备注与追踪器实测均只存在本机。</span>' : '<button class="link-btn" data-action="find">返回图鉴查车</button>') + suffix :
    !catalog ? '<button class="link-btn" data-action="refresh">更新基础数据</button>' :
    `<span>载具总库 · ${vehicles.size} 款（基础 ${baseVehicles.size} + 特别版 ${standoutVehicles.size}）</span>` +
    (isSampler ? `<button class="link-btn" data-action="catalog-all">浏览全部 ${vehicles.size} 款载具</button>` : suffix);

  $("compare-open").disabled = comparison.size < 2;
  $("compare-count").textContent = comparison.size;
}

function gameImage(source, alt, lazy = false) {
  return '<img src="' + escapeHtml(source) + '" alt="' + escapeHtml(alt) + '"' +
    (lazy ? ' loading="lazy"' : '') + ' decoding="async" referrerpolicy="no-referrer" data-game-image>';
}

function menuPhotoFigure(row) {
  const {menuPhotoPreview, menuPhotoWidth, menuPhotoHeight, menuPhotoUrl, menuPhotoDisplay} = row.supp;
  const label = menuPhotoLabel(row);
  const source = menuPhotoDisplay ? escapeHtml(menuPhotoDisplay) + " 出处" : "GTA VI Explorer 出处";
  return '<figure class="vehicle-gallery"><div class="gallery-image menu-preview-image">' +
    gameImage(menuPhotoPreview, row.name + ' 的' + label, true) + '</div><figcaption class="photo-credit">' +
    label + ' · ' + menuPhotoWidth + ' × ' + menuPhotoHeight + ' · 仅供核对外形，不是实机截图 · ' +
    link(menuPhotoUrl, source) + '</figcaption></figure>';
}

function menuPhotoDetails(row, photos) {
  if (!row.supp.menuPhotoPreview || photos.some(isBaseFullHdPhoto)) return "";
  return '<details class="field-set"><summary>查看基础款外观（游戏菜单参考）</summary>' +
    menuPhotoFigure(row) + '</details>';
}

function statHeader(key, label, order) {
  return '<button type="button" class="metric-header" data-action="sort-by" data-id="' + key + '" aria-pressed="' + (key === order) +
    '" title="按' + label + '排序">' + label + (key === order ? (ascending ? ' <span aria-hidden="true">↑</span>' : ' <span aria-hidden="true">↓</span>') : '') + '</button>';
}

function renderTips() {
  const query = $("tip-search").value.toLowerCase().trim();
  const cards = [
    ...[...records.tips].sort((a, b) => b.updated - a.updated).map(tip => ({...tip, kind: "mine"})),
    ...starterTips,
  ].filter(tip => {
    if (tipFilter === "official" && tip.kind !== "official") return false;
    if (tipFilter === "mech" && tip.kind !== "mech") return false;
    if (tipFilter === "mine" && tip.kind !== "mine") return false;
    return [tip.title, tip.answer, tip.tag, tip.platform].join(" ").toLowerCase().includes(query);
  });
  $("tip-filters").innerHTML = [
    ["all", "全部"],
    ["official", "官方操作教程"],
    ["mech", "无剧透操作技巧"],
    ["mine", "我的笔记（" + records.tips.length + "）"],
  ].map(([id, label]) => chip(label, "tip-filter", id, id === tipFilter)).join("");

  $("tip-list").innerHTML = cards.length ? cards.map(tip => {
    const key = tip.kind + ":" + tip.id;
    const maskedHtml = tip.masked ?
      '<details class="spoiler-fold"><summary>已自动折叠疑似坐标 / 破衡 / 剧透段落（点击展开）</summary><p>' +
      escapeHtml(tip.masked) + '</p></details>' : "";
    const kindBadge = tip.kind === "official" ? '<span class="tag official">官方操作教程</span>' :
      tip.kind === "mech" ? '<span class="tag mech">无剧透技巧</span>' :
      (!tip.answer && !tip.masked ? '<span class="tag todo">待补充</span>' : '<span class="tag">我的笔记</span>');
    return '<details class="tip-card" data-key="' + key + '"' + (openTips.has(key) ? ' open' : '') +
      '><summary><span>' + escapeHtml(tip.title) + '<span class="tip-meta">' +
      kindBadge +
      (tip.tag ? '<span class="tag">' + escapeHtml(tip.tag) + '</span>' : '') +
      '<span>' + escapeHtml(tip.platform) + '</span>' +
      '</span></span>' + icon("chevron") + '</summary><p class="tip-answer">' +
      (tip.answer ? escapeHtml(tip.answer) :
        tip.masked ? "（该笔记正文均触发防剧透规则，已完整移入下方折叠保护区）" :
        "内容还没写完，随时可以点下方编辑补充。") +
      '</p>' + maskedHtml + '<div class="tip-actions">' +
      link(tip.url, tip.kind === "official" ? "Rockstar 官方支持" : "看原链接（站外）") +
      (tip.kind === "mine" ? '<button class="link-btn" data-action="tip-edit" data-id="' + tip.id + '">编辑</button>' : '') +
      '</div></details>';
  }).join("") : '<div class="empty-state"><strong>没有找到匹配的教程或笔记</strong><span>试试更短的关键词，或点右上角新建一条个人操作笔记。</span></div>';
}

function openDialog(title, markup, wide = false) {
  $("dialog-title").textContent = title;
  $("dialog-body").innerHTML = markup;
  dialog.classList.toggle("wide", wide);
  if (!dialog.open) dialog.showModal();
  const first = $("dialog-body").querySelector("[data-autofocus]");
  if (first) first.focus();
}

function vehicleDetails(id) {
  const row = recordFor(id);
  if (!row) return;
  const personalPrice = row.local && (row.local.sale != null || row.local.register != null);
  const photos = gamePhotos(row);
  const photo = photos[0];
  const wished = isWishlisted(id);

  const extras = (row.supp.officialCloseups ?? []).map((shot, index) =>
    '<button class="picture-choice" data-action="vehicle-photo" data-id="' + id + '" data-frame="' +
    (photos.length + index) + '" aria-label="查看官方改装细节原图">' + gameImage(shot.thumb, "", true) + '</button>').join("");
  const [zh, zhLabel, zhSource] = chineseName(row);
  const naming = zh ? '<strong>' + escapeHtml(zh) + '</strong> · ' + zhLabel + ' ' +
    link(zhSource, row.supp.gameZh ? "Xbox 1.0.2.1 文本来源" : "名称来源") : "未核验";
  const storeName = row.supp.gameZh && row.supp.officialZh && row.supp.officialZh !== zh ?
    '<br>官方商店文案：' + escapeHtml(row.supp.officialZh) + ' ' + link(row.supp.officialZhSource, "商店来源") : "";
  const personalName = row.personal?.zh && row.personal.zh !== zh ?
    '<br>你的记法：' + escapeHtml(row.personal.zh) : "";
  const gallery = photo ? '<figure class="vehicle-gallery"><button data-action="vehicle-photo" data-id="' + id +
    '" class="gallery-image" aria-label="查看游戏原图">' + gameImage(photo.preview || photo.full, row.name + ' 的游戏图片') +
    '</button><figcaption>' + gameImageCredit(row, photo) + '</figcaption></figure>' :
    row.supp.menuPhotoPreview ? menuPhotoFigure(row) :
    '<p class="dialog-copy media-missing">暂无可核验的站内游戏图，不以现实车辆照片替代。</p>';
  const prototype = prototypePhoto(row);
  const guide = row.supp.garageGuide;
  const scan = row.supp.scanSpecs;

  const disputeEntries = Object.entries(row.disputes ?? {});
  const conflictHtml = disputeEntries.length ? disputeEntries.map(([fieldKey, info]) =>
    '<p class="conflict-note"><strong>' + escapeHtml(stats[fieldKey]?.[0] || fieldKey) + '待核：</strong>' +
    escapeHtml(info.note) + ' ' + link(info.url, info.label || "冲突证据") + '</p>'
  ).join("") : "";
  const cargoDispute = row.cargoDisputed ? '<p class="dialog-copy">载物格资料不一致，暂不参与排序：' +
    link(row.evidence.gtabase, 'GTABase：' + row.evidence.cargo + ' 格') + ' · ' +
    link(row.evidence.gtabossCargo.cargoSource, 'GTA Boss：' + row.evidence.gtabossCargo.cargo + ' 格') + '</p>' : '';
  const scanCorroboration = scan?.note ?
    '<p class="dialog-copy">' + escapeHtml(scan.note) +
      (row.evidence.gtabossCargo?.cargo === scan.cargo ?
        ' ' + link(row.evidence.gtabossCargo.cargoSource, "GTA Boss 交叉核对") : '') + '</p>' : '';

  const labs = row.supp.labSource ? '<p class="dialog-copy"><strong>按游戏内数据换算</strong> · Xbox 1.0.2.1；不是实测。0–60 mph 约为 0–96.6 km/h。' +
    ' ' + link(row.supp.labSource, "换算指标来源") + '</p>' + metricCards(row, Object.keys(labFields)) : "";

  const personalMeta = [];
  if (row.local?.location) personalMeta.push('停放车库：' + escapeHtml(row.local.location));
  if (row.local?.tracker) personalMeta.push('实测追踪器：' + escapeHtml(row.local.tracker));

  const standoutRow = row.isStandout ?
    '<dt>' + (row.isServiceVariant ? '变体归属' : '特别版系列') + '</dt><dd><span class="pill-tag' +
    (row.isServiceVariant ? '' : ' gold') + '">' +
    (row.isServiceVariant ? escapeHtml(row.standoutSetZh || '勤务变体') : '★ Standout · ' + escapeHtml(row.standoutSetZh || row.standoutSet)) +
    '</span>' +
    (row.editionZh ? ' <span class="pill-tag amber">' + escapeHtml(row.editionZh) + '</span>' : '') +
    (row.unregistrable ? ' <span class="pill-tag amber">通常不可常规登记</span>' : '') +
    (row.baseSlug ? ' · 对应基础款：<button class="link-btn" data-action="vehicle" data-id="' + row.baseSlug + '">' +
      escapeHtml(supplementById[row.baseSlug]?.gameZh || row.baseName) + '</button>' : '') + '</dd>' : "";

  const appearancesHtml = row.appearances?.length ?
    '<section class="field-set"><p class="dialog-copy"><strong>同车系原厂外观 / 涂装版本（' + row.appearances.length +
    ' 套）</strong> · 游戏内与主流资料库均归入同一车型，改装或偶遇时可见不同原厂外观套件：</p><div class="trim-list">' +
    row.appearances.map(item =>
      '<span class="trim-pill"><strong>' + escapeHtml(item.zh) + '</strong><span>' + escapeHtml(item.en) +
      (item.price ? ' · ' + escapeHtml(item.price) : '') + '</span></span>'
    ).join("") + '</div></section>' : "";

  const displayKeys = Object.keys(stats).filter(key => {
    if (Object.hasOwn(labFields, key) || Object.hasOwn(priceFields, key)) return false;
    if (row.isStandout && row[key] == null && ["roadScore", "offroadScore", "top_speed_mph"].includes(key)) return false;
    return true;
  });

  openDialog(row.supp.gameZh ? row.supp.gameZh + " · " + row.name : row.name,
    '<p class="dialog-copy">' + escapeHtml(classes[row.class]?.[0] || "个人记录") +
      (row.manufacturer ? ' · ' + escapeHtml(row.manufacturer) : '') +
      (personalMeta.length ? ' · ' + personalMeta.join(' · ') : '') + '</p>' +
      '<dl class="vehicle-facts"><dt>中文名称</dt><dd>' + naming + storeName + personalName + '</dd>' + standoutRow +
      '<dt>现实原型</dt><dd>' +
      (row.prototypeZh ? '<strong>' + escapeHtml(row.prototypeZh) + '</strong>' + (row.prototype ? '<br>' : '') : '') +
      (row.prototype ? escapeHtml(row.prototype) + ' <span class="muted">（社区考据）</span> ' + link(prototypeSource(row), "原型来源") : '') +
      (!row.prototype && !row.prototypeZh ? '未核验' : '') +
      (row.supp.styleReference ? '<br>同类造型参照：' + escapeHtml(row.supp.styleReference) + ' ' +
        link(row.supp.styleReferenceSource, "外观对照来源") : '') +
      (row.ref.alternate ? '<br>另一来源指出 ' + escapeHtml(row.ref.alternate) + ' ' + link(row.ref.alternateSource, "另一考据来源") : '') +
      '</dd>' + (row.drivetrain ? '<dt>驱动形式</dt><dd>' + escapeHtml(row.drivetrain) + '</dd>' : '') + '</dl>' +
      gallery + (photo ? menuPhotoDetails(row, photos) : '') + appearancesHtml +
      (row.ref.offsiteHd ? '<p class="dialog-copy">' + offsiteHdLink(row) + '</p>' : '') +
      (extras ? '<p class="dialog-copy">官方改装细节图</p><div class="gallery-strip">' + extras + '</div>' : '') +
      (row.ref.gamePhotoLink ? '<p class="dialog-copy">' + link(row.ref.gamePhotoLink, "查看游戏车型参考图（站外）", "link-btn") + '</p>' : '') +
      (row.url ? metricCards(row, displayKeys) +
        conflictHtml + cargoDispute + scanCorroboration +
        '<p class="dialog-copy">「公路操控」对应铺装路面，「越野操控」对应非铺装路面，「刚度」为游戏内 Strength 评分，「—」表示未核实。' +
        (row.top_speed_mph != null ? ' 实测速度仅记录来源测到的最高值，目前全库仅覆盖 54 款载具（含船机）。' : '') +
        (row.unshownRatingsSource ? ' 此车型的游戏图鉴未展示评分条，不参与这些评分的排序。' +
          link(row.unshownRatingsSource, 'GamesDB 车型记录') : '') + '</p>' +
        '<p class="detail-sources">' + (row.url.includes("gtatown.com") ? link(row.url, "Data: GTA Town") : "") + link(row.evidence.op, "OP.GG 游戏评分") +
        link(row.evidence.gtabase, "GTABase 车型规格") +
        link(row.reviewedRatingsSource, "补充的游戏内评分") +
        (scan?.seats != null ? link(scan.source, "扫描卡座位数") :
          row.seats === row.supp.gtadbSeats ? link(row.supp.gtadbSource, "GTADB 座位数") : "") +
        link(guide?.source, "Leonida Cars 补充规格") + '</p>' + labs : "") +
      renderLoreCard(vehicleLoreFor(row)) +
      '<details class="field-set"><summary>查看登记费与出售价值（故事模式参考）</summary>' +
      (personalPrice ? '<p class="dialog-copy">我的记录 · 登记费：' + money(row.local.register) +
        '；出售价值：' + money(row.local.sale) + '</p>' : '') +
      priceReference(row, personalPrice) + '</details>' +
      (prototype ? '<details class="field-set"><summary>查看现实原型照片</summary><figure class="vehicle-gallery">' +
        '<img class="vehicle-photo" src="' + prototype.full + '" alt="' + escapeHtml(prototype.caption) + '">' +
        '<figcaption>' + photoCredit(prototype) + '</figcaption></figure></details>' : '') +
      (row.local?.note ? '<p class="details-note">' + escapeHtml(row.local.note) + '</p>' : "") +
      '<div class="dialog-actions">' +
      '<button class="btn primary" data-action="' + (row.local ? 'garage-edit' : 'garage-add') +
      '" data-id="' + id + '">' + icon(row.local ? 'edit' : 'plus') + (row.local ? '编辑车库记录' : '加入我的车库') + '</button>' +
      '<button class="btn" data-action="wish-toggle" data-id="' + id + '">' + icon("star") + (wished ? '移出心愿单' : '加入心愿单') + '</button>' +
      compareButton(row) + '<button class="btn" data-action="edit-reference" data-id="' + id + '">补录名称 / 截图</button></div>', true);
}

function metricCards(row, keys) {
  return '<div class="metrics">' + keys.map(key => '<div class="metric"><span>' + stats[key][0] +
    '</span><strong>' + statText(row, key) + '</strong>' + metricSource(row, key) +
    '</div>').join("") + '</div>';
}

function priceReference(row, personalPrice) {
  const prices = Object.keys(priceFields).filter(key => row.prices?.[key]);
  if (prices.length) return '<p class="dialog-copy">故事模式参考，以游戏内报价为准。</p><dl class="vehicle-facts">' +
    prices.map(key => '<dt>' + stats[key][1] + '</dt><dd>' + statText(row, key) + ' ' +
      priceSource(row, key) + '</dd>').join("") + '</dl>';
  return personalPrice ? "" : '<p class="dialog-copy">暂无核实价格。可在车库分开记录登记费和出售价值。</p>';
}

function priceSource(row, key) {
  const entry = row.prices?.[key];
  return entry ? link(entry.source, entry.label + ' 价格来源') : "";
}

function gameImageCredit(row, photo) {
  if (photo.standoutIndependent) {
    return '<p class="photo-credit">GTA VI © Rockstar Games · Standout 特别版棚拍展示图 · ' +
      link(photo.source, (photo.credit || 'GTABase') + ' 车型页面') + '</p>';
  }
  if (photo.kind === "Studio Vehicle Render") {
    return '<p class="photo-credit">GTA VI © Rockstar Games · 载具棚拍展示图 · ' +
      link(photo.source, (photo.credit || 'GTABase') + ' 车型页面') + '</p>';
  }
  if (photo.baseFallback) {
    return '<p class="photo-credit">暂缺该变体独立图，当前展示对应基础款外观作参考（涂装与套件以游戏内实机为准）。</p>';
  }
  return '<p class="photo-credit">' + (photo.personal ? '你的游戏截图' :
    photo.kind === 'Official Rockstar Media' ? 'GTA VI © Rockstar Games · ' + link(photo.source, 'Rockstar 官方媒体原图（宣传画面）') :
    ['Official Rockstar Frame', 'Official Rockstar Crop'].includes(photo.kind) ? 'GTA VI © Rockstar Games · ' +
      link(photo.source, 'Rockstar 官方视频取帧') + ' · ' + escapeHtml(photo.credit) +
      (photo.cropped ? ' · 原像素裁图，未放大' : '') :
    (isDetailPhoto(photo) || ['Rockstar Press Crop', 'Published Gameplay Still', 'Published Gameplay Crop'].includes(photo.kind)) ?
      'GTA VI © Rockstar Games · ' + link(photo.source, escapeHtml(photo.credit) + ' 游戏截图出处') +
      (photo.cropped ? ' · 原像素裁图，未放大' : '') :
    photo.kind === 'GTA Wiki Capture' ? 'GTA VI © Rockstar Games · ' + link(photo.source, 'GTA Wiki 实机截图出处') :
    photo.kind === 'GTA6 Motors Capture' ? 'GTA VI © Rockstar Games · ' + link(photo.source, 'GTA6 Motors 实机截图出处') :
    photo.kind === 'Rockstar Wallpaper Promo' ? 'GTA VI © Rockstar Games · ' +
      link(photo.source, 'Wallpaper 刊载的官方游戏画面') :
    photo.kind === 'GTA6Info Capture' ? 'GTA VI © Rockstar Games · ' + link(photo.source, 'GTA6Info 实机截图出处') :
    photo.kind === 'GTA6DATA Scan' ? 'GTA VI © Rockstar Games · ' + link(photo.source, 'GTA6DATA 实机扫描图出处') :
    photo.kind === 'Cutscene Wire Capture' ? 'GTA VI © Rockstar Games · 原视频：' +
      link(photo.creditUrl, escapeHtml(photo.credit)) + ' · ' + link(photo.source, 'Cutscene Wire 实机取帧出处') +
      ' · 图源标注 ' + link(photo.licenceUrl, 'CC BY 3.0') :
    'GTA VI © Rockstar Games · ' + link(row.evidence.op, 'OP.GG 图库') + ' · ' +
      link(photo.source, photo.kind === 'Trailer Screenshot' ? 'Rockstar 预告取帧来源' : 'Rockstar 媒体来源')) +
    (isDetailPhoto(photo) ? ' · 载具局部' : '') +
    (photo.custom ? ' · 改装或版本外观示例，参数按基础款' : '') + '</p>';
}

function showVehiclePhoto(id, requestedFrame = 0, fromComparison = false) {
  const row = recordFor(id);
  const photos = row ? [...gamePhotos(row), ...(row.supp.officialCloseups ?? [])] : [];
  if (!photos.length) return;
  const index = Math.min(photos.length - 1, Math.max(0, Number(requestedFrame) || 0));
  const photo = photos[index];
  const fromCompare = fromComparison ? ' data-return="compare"' : '';
  const strip = photos.length > 1 ? '<div class="gallery-strip" role="group" aria-label="同车型游戏图片">' + photos.map((shot, i) =>
    '<button class="picture-choice" data-action="vehicle-photo" data-id="' + id + '" data-frame="' + i + '" aria-pressed="' + (i === index) +
    '" aria-label="第 ' + (i + 1) + ' 张游戏图片"' + fromCompare + '>' + gameImage(shot.thumb, "", true) + '</button>').join('') + '</div>' : '';
  const fullSizeLabel = photo.cropped ? '打开全尺寸裁图' : photo.original ? '打开全尺寸游戏图' : '打开全尺寸原图';
  openDialog((row.supp.gameZh || row.name) + ' · 游戏图片', '<figure class="vehicle-gallery enlarged"><div class="original-game-image">' +
    gameImage(photo.full, row.name + ' 的游戏图片') + '</div><figcaption>' + gameImageCredit(row, photo) +
    '<p class="photo-credit" data-image-size' + (photo.cropped ?
      ' data-cropped="' + (photo.kind === 'Official Rockstar Crop' ? 'official' : 'gameplay') + '"' : '') +
    ' role="status">正在读取图片尺寸…</p></figcaption></figure>' + strip + menuPhotoDetails(row, photos) +
    '<div class="dialog-actions">' + (fromComparison ? '<button class="btn primary" data-action="compare-open">返回对比</button>' : '') +
    '<button class="btn" data-action="vehicle" data-id="' + id + '">查看车型详情</button>' +
    (!photo.personal ? '<a class="btn" href="' + escapeHtml(photo.full) + '" target="_blank" rel="noopener">' +
      fullSizeLabel + '</a>' + link(photo.original, '外站原始图片') :
      photo.fileExtension ? '<a class="btn" href="' + escapeHtml(photo.full) + '" download="' + id + '.' + photo.fileExtension +
      '">下载我的原图</a>' : '') +
    offsiteHdLink(row) + link(row.ref.gamePhotoLink, "查看游戏车型参考图（站外）") + '</div>', true);
}

function compareDetails() {
  const rows = [...comparison].map(recordFor).filter(Boolean);
  if (rows.length < 2) {
    if (dialog.open) dialog.close();
    return;
  }

  const bodyRows = coreComparison.map(key => {
    const texts = rows.map(row => statText(row, key));
    const numericVals = rows.map(row => typeof row[key] === "number" ? row[key] : null);
    const validNums = numericVals.filter(v => v != null);
    const distinctNums = new Set(validNums);
    const hasBest = !neutralCompareFields.has(key) && validNums.length >= 2 && distinctNums.size > 1;
    const bestNum = hasBest ? (lowerFirst.has(key) ? Math.min(...validNums) : Math.max(...validNums)) : null;
    const allSame = new Set(texts).size <= 1;

    return '<tr class="' + (compareDiffOnly && allSame ? 'same-row-hidden' : '') + '" data-same="' + allSame + '"><th scope="row">' +
      (Object.hasOwn(priceFields, key) ? stats[key][1] + '（故事模式）' : stats[key][0]) + '</th>' +
      rows.map((row, idx) => {
        const isBest = bestNum != null && numericVals[idx] === bestNum;
        const source = metricSource(row, key);
        return '<td class="' + (isBest ? 'best-val' : '') + '">' + texts[idx] +
          (source ? '<br>' + source : '') + '</td>';
      }).join("") + '</tr>';
  }).join("");

  const protoTexts = rows.map(row => prototypeSummary(row) || '—');
  const protoSame = new Set(protoTexts).size <= 1;

  openDialog("车型对比",
    '<div class="compare-toolbar"><p class="dialog-copy">评分满分 10；绿色高亮为该项最优（用时/刹停/转弯/登记费取更低值）。</p>' +
    '<label class="diff-toggle"><input type="checkbox" id="compare-diff-only"' + (compareDiffOnly ? ' checked' : '') + '>仅看差异</label></div>' +
    '<div class="compare-scroll"><table class="compare-table"><thead><tr><th scope="col">指标</th>' +
    rows.map(row => {
      const [zh, label] = chineseName(row);
      const photo = gamePhotos(row)[0];
      const picture = photo ? '<button type="button" class="model-icon model-thumb compare-photo" data-action="vehicle-photo" data-id="' +
        row.slug + '" data-return="compare" aria-label="查看游戏大图：' + escapeHtml(zh || row.name) + '">' +
        gameImage(photo.thumb, "", true) + '<span>' + photoBadge(photo) + '</span></button>' :
        '<small class="muted compare-photo-missing">暂无实机图</small>';
      const title = row.supp.gameZh ? escapeHtml(zh) + '<span class="model-alias">' + escapeHtml(row.name) + '</span>' :
        escapeHtml(row.name) + (zh ? '<span class="model-alias" title="' + label + '">' + escapeHtml(zh) + '</span>' : '');
      return '<th scope="col">' + picture + title + (row.isStandout ? '<span class="pill-tag gold" style="margin-top:4px">★ 特别版</span>' : '') + '</th>';
    }).join("") +
    '</tr></thead><tbody>' + bodyRows +
    '<tr class="' + (compareDiffOnly && protoSame ? 'same-row-hidden' : '') + '" data-same="' + protoSame + '"><th scope="row">现实原型</th>' +
    rows.map((row, i) => '<td>' + escapeHtml(protoTexts[i]) + '<br>' +
      link(prototypeSource(row), row.prototype || row.prototypeZh ? '原型考据来源' : '外观对照来源') + '</td>').join('') +
    '</tr></tbody></table></div><div class="dialog-actions end"><button class="btn" data-action="compare-clear">清空对比</button><button class="btn primary" data-action="close">完成</button></div>', true);
}

function dataSources() {
  const allRows = [...vehicles.keys()].map(recordFor);
  const baseRows = allRows.filter(r => !r.isStandout);
  const standoutRows = allRows.filter(r => r.isStandout);
  const counts = [
    ["载具总收录", allRows.length],
    ["基础款载具", baseRows.length],
    ["Standout 特别版", standoutRows.length],
    ["游戏内简中官译", allRows.filter(r => r.supp.gameZh).length],
    ["中文现实原型覆盖", allRows.filter(r => r.prototypeZh).length],
    ["基础款本地高清图", baseRows.filter(r => cataloguePhotos(r)[0]?.full.startsWith("assets/")).length],
    ["特别版独立本地图", standoutRows.filter(r => Boolean(r.localImg)).length],
    ["有载物格数据", allRows.filter(r => r.cargo != null).length],
    ["有游戏 5 维评分", allRows.filter(r => r.speed != null).length],
    ["收录枪械与近战", window.NIGHT_GARAGE_WEAPONS?.entries?.length ?? 0],
    ["枪械官中译名覆盖", (window.NIGHT_GARAGE_WEAPONS?.entries ?? []).filter(w => w.nameZh).length],
  ];
  openDialog("数据覆盖与来源", '<div class="metrics">' + counts.map(([name, value]) =>
    '<div class="metric"><span>' + name + '</span><strong>' + value + '</strong></div>').join("") + '</div>' +
    '<p class="dialog-copy">载具库收录 ' + baseRows.length + ' 款核验基础载具与 ' + standoutRows.length + ' 款无剧透 Standout 特别版及勤务变体；枪械库收录 ' +
    (window.NIGHT_GARAGE_WEAPONS?.entries?.length ?? 0) + ' 件武器（常规基础枪、独特变体、近战与投掷物，默认隐藏 18 把剧情剧透枪）。两者均已匹配 Xbox 1.0.2.1 游戏内官方简中词库，且所有关键图源已替换为清晰棚拍图并本地离线打包。</p>' +
    '<p class="detail-sources">' + link("https://gtatown.com/creators/data?c=datasets", "GTA Town 载具与枪械数据集") +
      link("https://www.gtabase.com/gta-6/vehicles/", "GTABase 规格、价格与特别版图") +
      link("https://github.com/psviethoa/gta6-text-lang/tree/932ac7cd076d67017eab4272c4fa7429243da638#contents", "Xbox 1.0.2.1 游戏内简中文本") +
      link("https://oplay.cc/gta6/lab", "Oplay 载具实验室") +
      link("https://op.gg/zh-cn/gta6/vehicles", "OP.GG 车辆数据") +
      link("https://gta.wiki/w/Category:Images_of_GTA_VI", "GTA Wiki 实机图") +
      link("https://www.rockstargames.com/VI/media/screenshots", "Rockstar 官方图库") + '</p>');
}

function toggleWishlist(id, inDialog = false) {
  const latest = currentRecords();
  const exists = latest.wishlist.includes(id);
  const wishlist = exists ? latest.wishlist.filter(x => x !== id) : [id, ...latest.wishlist];
  if (saveRecords({...latest, wishlist})) {
    if (inDialog && dialog.open) vehicleDetails(id);
    flash(exists ? "已移出心愿单" : "已加入心愿单");
  }
}

function addToGarage(id) {
  const row = recordFor(id);
  const latest = currentRecords();
  if (!row || latest.garage.some(entry => entry.id === id)) return;
  const entry = {id, name: row.name, note: "", location: "", tracker: "", photo: "", register: null, sale: null, updated: Date.now()};
  if (saveRecords({...latest, garage: [entry, ...latest.garage]})) {
    if (dialog.open) vehicleDetails(id);
    flash("已加入我的车库");
  }
}

function field(label, input, help = "") {
  return '<label class="field"><span>' + label + '</span>' + input + (help ? '<small>' + help + '</small>' : '') + '</label>';
}

function screenshotField(saved) {
  return field("自己的游戏截图（选填）", '<input name="photo" type="file" accept="image/png,image/jpeg,image/webp">',
    "PNG、JPG 或 WebP，最大 32 MB。原图不压缩，只在本机保存。") +
    (saved ? '<label><input name="clearPhoto" type="checkbox">移除已存截图</label>' : "");
}

function editGarage(id) {
  const row = currentRecords().garage.find(entry => entry.id === id);
  if (!row) return;
  const full = recordFor(id);
  openDialog("编辑车库记录", '<form id="garage-form" class="stack" data-id="' + id + '">' +
    '<p class="dialog-copy">' + escapeHtml(full?.supp?.gameZh ? full.supp.gameZh + " · " + row.name : row.name) + '</p>' +
    '<div class="two">' +
    field("停放车库（选填）", '<input name="location" maxlength="60" value="' + escapeHtml(row.location || "") + '" placeholder="如：港站车库 / 安全屋">') +
    field("实测追踪器档位（选填）", '<select name="tracker">' + trackerOptions.map(opt =>
      '<option value="' + escapeHtml(opt) + '"' + ((row.tracker || "") === opt ? ' selected' : '') + '>' + (opt || '未记录') + '</option>'
    ).join("") + '</select>') + '</div>' +
    field("驾驶备注", '<textarea name="note" maxlength="800" placeholder="例如：过弯顺手，日常开很舒服" data-autofocus>' + escapeHtml(row.note) + '</textarea>') +
    '<details class="field-set"' + (row.register != null || row.sale != null ? ' open' : '') +
    '><summary>记录实测价格（选填）</summary><div class="two">' +
    field("登记费 GTA$", '<input name="register" type="number" step="1" min="0" max="999999999" inputmode="numeric" value="' + (row.register ?? "") + '">') +
    field("出售价值 GTA$", '<input name="sale" type="number" step="1" min="0" max="999999999" inputmode="numeric" value="' + (row.sale ?? "") + '">') + '</div></details>' +
    screenshotField(row.photo) +
    '<p class="inline-alert" role="alert" hidden></p><div class="dialog-actions end">' +
    '<button type="button" class="btn danger" data-action="garage-remove-confirm" data-id="' + id + '">移出车库</button>' +
    '<button type="submit" class="btn primary">保存记录</button></div></form>');
}

function editTip(id = "") {
  const tip = records.tips.find(row => row.id === id) ?? {title: "", answer: "", masked: "", tag: "", platform: "通用", url: ""};
  const combinedText = [tip.answer, tip.masked].filter(Boolean).join("\n");
  openDialog(id ? "编辑个人笔记" : "记一条操作笔记", '<form id="tip-form" class="stack" data-id="' + id + '">' +
    field("问题或标题", '<input name="title" maxlength="120" required data-autofocus value="' + escapeHtml(tip.title) + '" placeholder="例如：怎么开关敞篷车顶？">') +
    field("内容（自动检测并折叠坐标 / 刷钱 Bug / 剧透句）", '<textarea name="answer" maxlength="2500" placeholder="记录按键技巧或粘贴社区零散攻略，含坐标/固定刷车点/密码/结局的句子会自动转入折叠保护区">' + escapeHtml(combinedText) + '</textarea>') +
    '<div class="two">' + field("标签（选填）", '<input name="tag" maxlength="22" value="' + escapeHtml(tip.tag) + '" placeholder="例如：按键 / 驾驶">') +
    field("平台", '<select name="platform">' + platforms.map(name => '<option' + (tip.platform === name ? ' selected' : '') +
      '>' + name + '</option>').join("") + '</select>') + '</div>' +
    field("出处链接（选填）", '<input name="url" type="url" inputmode="url" maxlength="2000" placeholder="https://…" value="' + escapeHtml(tip.url) + '">', "只保存地址，不抓取原帖或生成预览。") +
    '<p class="inline-alert" role="alert" hidden></p><div class="dialog-actions end">' +
    (id ? '<button type="button" class="btn danger" data-action="tip-delete-confirm" data-id="' + id + '">删除</button>' : '') +
    '<button type="submit" class="btn primary">保存笔记</button></div></form>');
}

function formError(form, message) {
  const node = form.querySelector(".inline-alert");
  node.textContent = message;
  node.hidden = false;
}

async function optionalPhoto(form, file) {
  if (!file?.size) return undefined;
  if (file.size > localPhotos.maxImageBytes) {
    formError(form, "请选择不超过 32 MB 的截图。");
    return null;
  }
  const submit = form.querySelector('[type="submit"]');
  let photo;
  submit.disabled = true;
  try {
    photo = await localPhotos.storePhoto(file);
  } catch {
    formError(form, "截图没存上。请确认文件是可打开的 PNG、JPG 或 WebP，并检查浏览器空间。");
    return null;
  } finally {
    submit.disabled = false;
  }
  if (!form.isConnected) {
    discardUnreferencedPhotos([photo]);
    return null;
  }
  return photo;
}

function editReference(id) {
  const row = recordFor(id);
  if (!row) return;
  openDialog("补录名称和截图", '<form id="reference-form" class="stack" data-id="' + id + '">' +
    '<p class="dialog-copy">' + escapeHtml(row.name) + '。补录只存在当前浏览器，不会将车辆加入你的车库。</p>' +
    field("你看到的游戏内中文名", '<input name="zh" maxlength="100" data-autofocus value="' + escapeHtml(row.personal?.zh) +
      '" placeholder="按游戏界面的文字填写">') +
    screenshotField(row.personal?.photo) +
    '<p class="inline-alert" role="alert" hidden></p><div class="dialog-actions end"><button type="submit" class="btn primary">保存车辆资料</button></div></form>');
}

async function saveReferenceForm(form) {
  const id = form.dataset.id;
  const values = new FormData(form);
  const photo = await optionalPhoto(form, values.get("photo"));
  if (photo === null || !form.isConnected) return;
  const latest = currentRecords();
  const previous = latest.references.find(row => row.id === id);
  const ref = {id, zh: cleanText(values.get("zh"), 100), photo: photo ?? (values.has("clearPhoto") ? "" : previous?.photo ?? ""), updated: Date.now()};
  if (saveRecords({...latest, references: [ref, ...latest.references.filter(row => row.id !== id)]})) {
    vehicleDetails(id);
  } else {
    if (photo) discardUnreferencedPhotos([photo]);
    formError(form, "没有保存成功，之前的记录未改动。");
  }
}

async function saveGarageForm(form) {
  const id = form.dataset.id;
  const values = new FormData(form);
  const photo = await optionalPhoto(form, values.get("photo"));
  if (photo === null || !form.isConnected) return;
  const latest = currentRecords();
  const old = latest.garage.find(row => row.id === id);
  if (!old) {
    if (photo) discardUnreferencedPhotos([photo]);
    formError(form, "这条车库记录已经被移除。");
    return;
  }
  const tracker = values.get("tracker");
  const next = {
    ...old,
    photo: photo ?? (values.has("clearPhoto") ? "" : old.photo),
    location: cleanText(values.get("location"), 60),
    tracker: trackerOptions.includes(tracker) ? tracker : "",
    note: cleanText(values.get("note"), 800),
    updated: Date.now(),
  };
  for (const key of ["register", "sale"]) next[key] = values.get(key) === "" ? null : Number(values.get(key));
  if (saveRecords({...latest, garage: latest.garage.map(row => row.id === id ? next : row)})) {
    dialog.close();
    flash("车库记录已保存");
  } else {
    if (photo) discardUnreferencedPhotos([photo]);
    formError(form, "没有保存成功，之前的记录未改动。");
  }
}

function saveTipForm(form) {
  const values = new FormData(form);
  const title = cleanText(values.get("title"), 120);
  const urlInput = cleanText(values.get("url"), 2000);
  const url = safeLink(urlInput);
  if (!title || (urlInput && !url)) {
    formError(form, !title ? "请填写问题或标题。" : "请使用 http 或 https 链接。");
    return;
  }
  const id = form.dataset.id || (typeof crypto.randomUUID === "function" ? crypto.randomUUID() :
    "tip-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  const {cleanText: cleanBody, maskedText} = splitSpoilerSentences(values.get("answer"));
  const tip = {
    id, title, url, answer: cleanBody, masked: maskedText,
    tag: cleanText(values.get("tag"), 22),
    platform: values.get("platform"), updated: Date.now()
  };
  const latest = currentRecords();
  if (form.dataset.id && !latest.tips.some(row => row.id === id)) {
    formError(form, "这条笔记已经被删除。");
    return;
  }
  if (saveRecords({...latest, tips: [tip, ...latest.tips.filter(row => row.id !== id)]})) {
    $("tip-search").value = "";
    tipFilter = "mine";
    openTips.add("mine:" + id);
    renderTips();
    dialog.close();
    flash(maskedText ? "笔记已保存，疑似坐标/剧透段落已自动折叠。" : "笔记已保存");
  } else formError(form, "没有保存成功。请检查浏览器存储权限或空间。");
}

function renderCloudPanelMarkup() {
  const persistText = vault?.getPersistState?.() === "granted"
    ? "本机已获得持久存储保护"
    : "本机已启用 IndexedDB + localStorage 双保险";
  if (cloudMeta?.code) {
    const syncText = cloudStatus === "syncing"
      ? "正在与云端同步…"
      : cloudStatus === "conflict"
        ? "检测到云端有较新版本（版本 #" + (cloudConflictSnapshot?.remoteRevision ?? "?") + "），未覆盖任何数据。"
        : cloudStatus === "oversize"
          ? "文字存档超过 512 KB 云端上限，云备份未更新。请使用下方「导出本地备份」。"
          : cloudMeta.pending || cloudStatus === "pending"
            ? "本地有未上传改动，网络畅通后将自动同步。" + (cloudStatusDetail ? " " + cloudStatusDetail : "")
            : cloudMeta.lastSyncedAt
              ? "已同步（版本 #" + cloudMeta.revision + " · " + new Date(cloudMeta.lastSyncedAt).toLocaleString("zh-CN", {hour12: false}) + "）"
              : "已绑定恢复码，等待同步。";
    const conflictButtons = cloudStatus === "conflict"
      ? '<div class="dialog-actions"><button class="btn primary" data-action="cloud-resolve-merge">智能合并并同步（推荐）</button>' +
        '<button class="btn" data-action="cloud-resolve-push">用本机覆盖云端</button>' +
        '<button class="btn" data-action="cloud-resolve-pull">用云端替换本机</button></div>'
      : '';
    return '<div class="cloud-box" id="cloud-backup-panel">' +
      '<p class="dialog-copy"><strong>恢复码云备份（已开启 · 无需账号）</strong> · ' + persistText + '</p>' +
      '<p class="dialog-copy">换手机、换浏览器、微信误清缓存时，输入下方恢复码即可找回全部车库、枪械库、配件与心愿单（文字记录自动云同步；大尺寸截图仍仅存本机与手动 .ngbackup）。</p>' +
      '<div class="cloud-code-row"><code class="cloud-code">' + escapeHtml(cloudMeta.code) + '</code>' +
      '<button class="btn" data-action="cloud-copy">复制恢复码</button></div>' +
      '<p class="cloud-status' + (cloudStatus === "conflict" || cloudStatus === "error" || cloudStatus === "oversize" ? " warn" : "") + '">' + escapeHtml(syncText) + '</p>' +
      conflictButtons +
      '<div class="dialog-actions"><button class="btn" data-action="cloud-sync-now">立即同步</button>' +
      '<button class="btn" data-action="cloud-pull-now">从云端拉取合并</button>' +
      '<button class="btn danger" data-action="cloud-disconnect">解绑本机</button></div></div>';
  }
  return '<div class="cloud-box" id="cloud-backup-panel">' +
    '<p class="dialog-copy"><strong>恢复码云备份（免费 · 无需注册登录）</strong> · ' + persistText + '</p>' +
    '<p class="dialog-copy">手机后台杀进程、微信/应用内浏览器清理缓存或换设备时，可凭一串专属恢复码找回全部文字记录（车库、枪械库、配件清单、心愿单、自定义备注）。<strong>不存大尺寸截图</strong>，截图请用下方本地备份。</p>' +
    '<div class="dialog-actions"><button class="btn primary" data-action="cloud-enable">一键开启并生成恢复码</button></div>' +
    '<form id="cloud-restore-form" class="cloud-code-row" style="margin-top:8px">' +
    '<input id="cloud-code-input" name="code" maxlength="26" placeholder="已有恢复码？输入 NG-XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">' +
    '<button type="submit" class="btn">恢复并绑定</button></form>' +
    '<p id="cloud-feedback" class="cloud-status"></p></div>';
}

function refreshCloudPanel() {
  const existing = $("cloud-backup-panel");
  if (!existing) return;
  const wrapper = document.createElement("div");
  wrapper.innerHTML = renderCloudPanelMarkup();
  existing.replaceWith(wrapper.firstElementChild);
}

function backupDialog() {
  openDialog("备份与恢复",
    renderCloudPanelMarkup() +
    '<div class="cloud-box">' +
    '<p class="dialog-copy"><strong>本地文件备份（含原尺寸截图）</strong></p>' +
    '<p class="dialog-copy">导出完整存档（含车库、枪械库、配件、心愿单、补录资料和截图原文件）。导入时与当前记录增量合并，同一条记录取较新的一份，不清空现有内容。</p>' +
    '<div class="dialog-actions"><button class="btn primary" data-action="export">' + icon("backup") +
    '导出本地备份</button><button class="btn" data-action="import-pick">导入备份文件</button>' +
    '<input id="backup-input" type="file" accept=".ngbackup,.json,application/json" hidden></div>' +
    '<p id="backup-feedback" class="inline-alert" role="status"></p></div>');
}

function attachLocalPhotos(targetRecords, localSource) {
  if (!localSource) return targetRecords;
  const copyCol = (col) => {
    const localPhotoById = new Map((localSource[col] ?? []).filter(r => r?.photo).map(r => [r.id, r.photo]));
    return (targetRecords[col] ?? []).map(row => (!row.photo && localPhotoById.has(row.id)) ? {...row, photo: localPhotoById.get(row.id)} : row);
  };
  return {
    ...targetRecords,
    garage: copyCol("garage"),
    references: copyCol("references"),
    armory: copyCol("armory"),
  };
}

function mergeTombstoneMaps(a, b) {
  const out = {};
  for (const col of ["garage", "tips", "references", "wishlist", "armory", "weaponWishlist"]) {
    const merged = {...(a?.[col] ?? {})};
    for (const [id, ts] of Object.entries(b?.[col] ?? {})) {
      if (!merged[id] || ts > merged[id]) merged[id] = ts;
    }
    if (Object.keys(merged).length) out[col] = merged;
  }
  return out;
}

function mergeRecordRows(existing, incoming, {preserveLocalPhotos = false, tombstones = null} = {}) {
  const rows = new Map(existing.map(row => [row.id, row]));
  for (const row of incoming) {
    const old = rows.get(row.id);
    if (!old) {
      rows.set(row.id, row);
    } else if (row.updated > old.updated) {
      const photo = preserveLocalPhotos ? (row.photo || old.photo || "") : row.photo;
      rows.set(row.id, {...row, photo});
    } else if (preserveLocalPhotos && !old.photo && row.photo) {
      rows.set(row.id, {...old, photo: row.photo});
    }
  }
  if (tombstones) {
    for (const [id, row] of [...rows.entries()]) {
      const deletedAt = tombstones[id] || 0;
      if (deletedAt && deletedAt > (row.updated || 0)) rows.delete(id);
    }
  }
  return [...rows.values()];
}

function mergeRecordSets(base, incoming, {preserveLocalPhotos = false, respectTombstones = false} = {}) {
  const unreadable = new Map();
  for (const row of [...(base.unreadable ?? []), ...(incoming.unreadable ?? [])]) {
    unreadable.set(JSON.stringify(row), row);
  }
  const tombstones = respectTombstones
    ? mergeTombstoneMaps(base.tombstones, incoming.tombstones)
    : normalizeTombstones(incoming.tombstones);
  const mergeWishlist = (col) => {
    const set = new Set([...(base[col] ?? []), ...(incoming[col] ?? [])]);
    if (respectTombstones) {
      const delBase = base.tombstones?.[col] ?? {};
      const delInc = incoming.tombstones?.[col] ?? {};
      for (const id of [...set]) {
        const inBase = (base[col] ?? []).includes(id);
        const inInc = (incoming[col] ?? []).includes(id);
        if ((inBase && !inInc && delInc[id]) || (!inBase && inInc && delBase[id])) {
          set.delete(id);
        }
      }
    }
    return [...set];
  };
  return {
    version: 1,
    garage: mergeRecordRows(base.garage ?? [], incoming.garage ?? [], {preserveLocalPhotos, tombstones: respectTombstones ? tombstones.garage : null}),
    tips: mergeRecordRows(base.tips ?? [], incoming.tips ?? [], {preserveLocalPhotos: false, tombstones: respectTombstones ? tombstones.tips : null}),
    references: mergeRecordRows(base.references ?? [], incoming.references ?? [], {preserveLocalPhotos, tombstones: respectTombstones ? tombstones.references : null}),
    wishlist: mergeWishlist("wishlist"),
    armory: mergeRecordRows(base.armory ?? [], incoming.armory ?? [], {preserveLocalPhotos, tombstones: respectTombstones ? tombstones.armory : null}),
    weaponWishlist: mergeWishlist("weaponWishlist"),
    unreadable: [...unreadable.values()],
    tombstones,
  };
}

function scheduleCloudPush(delay = 1500) {
  if (!cloudMeta?.code || cloudStatus === "oversize") return;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    pushCloudNow({silent: true});
  }, delay);
}

async function pushCloudNow({force = false, silent = false, baseRevisionOverride = null} = {}) {
  if (!vault || !cloudMeta?.code) return false;
  if (!vaultHydrated) {
    scheduleCloudPush(300);
    return false;
  }
  if (cloudSyncInFlight) return false;
  const myGen = cloudBindGen;
  const myCode = cloudMeta.code;
  const sentLocalRev = currentLocalRev;
  const snapshot = currentRecords();
  const baseRevision = baseRevisionOverride != null ? baseRevisionOverride : (Number(cloudMeta.revision) || 0);

  cloudSyncInFlight = true;
  cloudStatus = "syncing";
  cloudStatusDetail = "";
  updateBackupReminder();
  refreshCloudPanel();
  let needsResync = false;
  try {
    const res = await vault.cloudPush(myCode, snapshot, baseRevision, force);
    if (myGen !== cloudBindGen || cloudMeta?.code !== myCode) return false;
    if (res.ok) {
      cloudRetryAttempt = 0;
      const stillDirty = currentLocalRev > sentLocalRev;
      needsResync = stillDirty;
      cloudMeta = {...cloudMeta, revision: res.revision, lastSyncedAt: Date.now(), pending: stillDirty};
      await vault.saveCloudMeta(cloudMeta);
      cloudStatus = stillDirty ? "pending" : "ok";
      cloudConflictSnapshot = null;
      markBackupSynced();
      refreshCloudPanel();
      if (!silent) flash("云端同步成功（版本 #" + res.revision + "）");
      return true;
    }
    const remoteRec = res.remoteRecords ?? res.records;
    const remoteRev = res.remoteRevision ?? res.revision;
    if (res.status === 409 && remoteRec) {
      cloudRetryAttempt = 0;
      cloudStatus = "conflict";
      cloudConflictSnapshot = {
        remoteRevision: remoteRev,
        remoteRecords: remoteRec,
        remoteUpdatedAt: res.remoteUpdatedAt ?? res.updatedAt ?? null,
      };
      updateBackupReminder();
      refreshCloudPanel();
      if (!silent) flash("云端有更新版本，请在备份弹窗中选择合并方式。");
      return false;
    }
    if (res.status === 413) {
      cloudRetryAttempt = 0;
      cloudMeta = {...cloudMeta, pending: false};
      await vault.saveCloudMeta(cloudMeta);
      cloudStatus = "oversize";
      cloudStatusDetail = res.error || "文字存档超过 512 KB 云端上限，云备份未更新。";
      updateBackupReminder();
      refreshCloudPanel();
      if (!silent) flash(cloudStatusDetail);
      return false;
    }
    cloudMeta = {...cloudMeta, pending: true};
    await vault.saveCloudMeta(cloudMeta);
    cloudStatus = res.unavailable ? "pending" : "error";
    cloudStatusDetail = res.error || "同步未完成";
    updateBackupReminder();
    refreshCloudPanel();
    if (!silent) flash(cloudStatusDetail);
    if ((res.unavailable || (res.status >= 500 && res.status < 600)) && cloudRetryAttempt < 3 && navigator.onLine !== false) {
      const backoff = 5000 * (3 ** cloudRetryAttempt);
      cloudRetryAttempt++;
      scheduleCloudPush(backoff);
    }
    return false;
  } finally {
    cloudSyncInFlight = false;
    if (needsResync && myGen === cloudBindGen && cloudMeta?.code === myCode) {
      scheduleCloudPush(400);
    }
  }
}

async function enableCloudBackup(button) {
  if (!vault) return;
  const feedback = $("cloud-feedback");
  if (button) button.disabled = true;
  if (feedback) feedback.textContent = "正在生成恢复码并首次上传…";
  const myGen = ++cloudBindGen;
  const sentLocalRev = currentLocalRev;
  try {
    const code = vault.generateRecoveryCode();
    const res = await vault.cloudPush(code, currentRecords(), 0, false);
    if (myGen !== cloudBindGen) return;
    if (!res.ok) {
      if (feedback) feedback.textContent = res.error || "开启失败，请稍后重试。";
      return;
    }
    const stillDirty = currentLocalRev > sentLocalRev;
    cloudRetryAttempt = 0;
    cloudMeta = {code, revision: res.revision, lastSyncedAt: Date.now(), pending: stillDirty};
    await vault.saveCloudMeta(cloudMeta);
    cloudStatus = stillDirty ? "pending" : "ok";
    cloudConflictSnapshot = null;
    markBackupSynced();
    refreshCloudPanel();
    flash("已开启云备份！请务必复制并保存你的恢复码。");
    if (stillDirty) scheduleCloudPush(400);
  } finally {
    if (button) button.disabled = false;
  }
}

async function pullCloudWithCode(rawCode, mode = "merge") {
  if (!vault) return;
  const feedback = $("cloud-feedback") || $("backup-feedback");
  const code = vault.normalizeCode(rawCode);
  if (!vault.isValidCode(code)) {
    const msg = "恢复码格式应为 NG-XXXX-XXXX-XXXX-XXXX（请核对是否完整复制）。";
    if (feedback) feedback.textContent = msg;
    else flash(msg);
    return;
  }
  if (feedback) feedback.textContent = "正在连接云端拉取存档…";
  const myGen = ++cloudBindGen;
  const res = await vault.cloudPull(code);
  if (myGen !== cloudBindGen) return;
  if (!res.ok) {
    const msg = res.error || "拉取失败，请检查恢复码是否正确。";
    if (feedback) feedback.textContent = msg;
    else flash(msg);
    return;
  }
  const remote = normalizeRecords(res.records, true);
  if (!remote) {
    const msg = "云端存档格式无法识别，本机记录未改动。";
    if (feedback) feedback.textContent = msg;
    else flash(msg);
    return;
  }
  // Compute final snapshot right before synchronous local commit using freshest local state.
  // Only apply local deletion tombstones when syncing an already-bound recovery code with non-empty local data;
  // restoring/binding a recovery code on an unbound or empty device must recover everything from the cloud snapshot.
  const wasSameBoundCode = cloudMeta?.code === code;
  const localNow = recordStoreUnreadable ? emptyRecords : currentRecords();
  const respectTombstones = Boolean(wasSameBoundCode && recordCount(localNow) > 0);
  const finalRecords = mode === "replace"
    ? attachLocalPhotos(remote, localNow)
    : mergeRecordSets(localNow, remote, {preserveLocalPhotos: true, respectTombstones});
  if (!saveRecords(finalRecords, true, {allowRecover: true, skipCloudPush: true})) {
    if (feedback) feedback.textContent = "本机写入失败，未能应用云端恢复。";
    return;
  }
  const shouldPushBack = mode === "merge" && recordCount(localNow) > 0;
  cloudRetryAttempt = 0;
  cloudMeta = {code, revision: res.revision, lastSyncedAt: Date.now(), pending: shouldPushBack};
  await vault.saveCloudMeta(cloudMeta);
  cloudStatus = shouldPushBack ? "pending" : "ok";
  cloudConflictSnapshot = null;
  updateBackupReminder();
  refreshCloudPanel();
  flash("已从云端恢复：车库 " + finalRecords.garage.length + " 辆、枪械库 " + finalRecords.armory.length + " 把");
  if (shouldPushBack) scheduleCloudPush(400);
}

async function resolveCloudConflict(strategy) {
  if (!cloudMeta?.code || !cloudConflictSnapshot) return;
  const snapshot = cloudConflictSnapshot;
  const remote = normalizeRecords(snapshot.remoteRecords, true);
  if (strategy === "push") {
    await pushCloudNow({force: true, silent: false, baseRevisionOverride: snapshot.remoteRevision});
    return;
  }
  if (!remote) return;
  const localNow = currentRecords();
  if (strategy === "pull") {
    const replaced = attachLocalPhotos(remote, localNow);
    if (!saveRecords(replaced, true, {allowRecover: true, skipCloudPush: true})) return;
    cloudRetryAttempt = 0;
    cloudMeta = {...cloudMeta, revision: snapshot.remoteRevision, lastSyncedAt: Date.now(), pending: false};
    await vault.saveCloudMeta(cloudMeta);
    cloudStatus = "ok";
    cloudConflictSnapshot = null;
    updateBackupReminder();
    refreshCloudPanel();
    flash("已用云端存档更新本机（保留了同车型/同枪械的本机截图）。");
    return;
  }
  const merged = mergeRecordSets(localNow, remote, {preserveLocalPhotos: true, respectTombstones: true});
  if (!saveRecords(merged, true, {allowRecover: true, skipCloudPush: true})) return;
  cloudRetryAttempt = 0;
  cloudMeta = {...cloudMeta, revision: snapshot.remoteRevision, pending: true};
  await vault.saveCloudMeta(cloudMeta);
  cloudConflictSnapshot = null;
  await pushCloudNow({force: false, silent: false, baseRevisionOverride: snapshot.remoteRevision});
}

async function disconnectCloudBackup() {
  if (!vault) return;
  cloudBindGen++;
  cloudRetryAttempt = 0;
  clearTimeout(cloudSyncTimer);
  cloudMeta = null;
  cloudStatus = "";
  cloudStatusDetail = "";
  cloudConflictSnapshot = null;
  await vault.saveCloudMeta(null);
  updateBackupReminder();
  refreshCloudPanel();
  flash("已解绑本机云备份（原恢复码在云端仍保留，可随时重新恢复）。");
}

function copyRecoveryCode() {
  if (!cloudMeta?.code) return;
  const code = cloudMeta.code;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(code).then(() => {
      flash("恢复码已复制，请粘贴到备忘录或微信收藏保存");
    }).catch(() => {
      flash("请手动长按上方恢复码复制：" + code);
    });
  } else {
    flash("请手动长按上方恢复码复制：" + code);
  }
}

async function exportBackup(button) {
  const feedback = $("backup-feedback");
  const stored = recordStoreUnreadable ? null : currentRecords();
  if (!stored) {
    feedback.textContent = "无法读取完整的本机存档，未导出空备份。原始数据未改动。";
    return;
  }
  const snapshot = {...stored, exportedAt: new Date().toISOString()};
  const originals = originalPhotoIds(snapshot);
  button.disabled = true;
  feedback.textContent = "正在生成备份…";
  try {
    let file;
    let missingIds = [];
    if (originals.size) {
      const result = await localPhotos.backup(snapshot, originals, {allowMissing: true});
      file = result instanceof Blob ? result : result.blob;
      missingIds = result instanceof Blob ? [] : (result.missing ?? result.missingIds ?? []);
    } else {
      file = new Blob([JSON.stringify(snapshot, null, 2)], {type: "application/json"});
    }
    if (!feedback.isConnected) return;
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "夜航车库-" + new Date().toLocaleDateString("sv-SE") + (originals.size ? ".ngbackup" : ".json");
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    markBackupSynced();
    feedback.textContent = missingIds.length
      ? "备份文件已生成（有 " + missingIds.length + " 张旧截图在本机缺失已跳过，所有文字记录已完整保留）。"
      : originals.size ? "备份文件已生成，包含原尺寸截图。" : "备份文件已生成。";
  } catch {
    feedback.textContent = "无法导出完整备份，请重试或开启上方恢复码云备份。现有记录未改动。";
  } finally {
    button.disabled = false;
  }
}

function mergeRecords(existing, incoming) {
  const rows = new Map(existing.map(row => [row.id, row]));
  for (const row of incoming) {
    const old = rows.get(row.id);
    if (!old || row.updated > old.updated) rows.set(row.id, row);
  }
  return [...rows.values()];
}

async function importBackup(file) {
  const feedback = $("backup-feedback");
  if (!file || !feedback) return;
  const staged = new Map();
  const picker = dialog.querySelector('[data-action="import-pick"]');
  picker.disabled = true;
  feedback.textContent = "正在读取备份…";
  try {
    const unpacked = await localPhotos.unpack(file);
    const imported = normalizeRecords(unpacked.records);
    if (!imported) throw new Error("invalid backup");
    for (const id of originalPhotoIds(imported)) {
      if (!unpacked.photos.has(id)) throw new Error("The backup is missing an original");
    }
    const existing = recordStoreUnreadable ? emptyRecords : currentRecords();
    for (const key of ["garage", "references", "armory"]) {
      const existingDates = new Map((existing[key] ?? []).map(row => [row.id, row.updated]));
      imported[key] = (imported[key] ?? []).filter(row => row.updated > (existingDates.get(row.id) ?? -1));
    }
    for (const id of originalPhotoIds(imported)) {
      staged.set(id, await localPhotos.storePhoto(unpacked.photos.get(id)));
    }
    if (!feedback.isConnected) return;
    for (const row of recordsWithPhotos(imported)) {
      if (staged.has(row?.photo)) row.photo = staged.get(row.photo);
    }
    const latest = recordStoreUnreadable ? emptyRecords : currentRecords();
    const merged = mergeRecordSets(latest, imported, {preserveLocalPhotos: false, respectTombstones: false});
    feedback.textContent = saveRecords(merged, true, {allowRecover: true}) ?
      "已合并：车库 " + merged.garage.length + " 辆、车心愿单 " + merged.wishlist.length + " 辆、枪械库 " + merged.armory.length + " 把、枪心愿单 " + merged.weaponWishlist.length + " 把。" :
      "没有导入成功，原有记录未被替换。";
  } catch {
    feedback.textContent = "无法读取完整备份。请选择夜航车库导出的 .ngbackup 或 JSON；现有记录未改动。";
  } finally {
    picker.disabled = false;
    discardUnreferencedPhotos(staged.values());
  }
}

function confirmDelete(kind, id) {
  const isGarage = kind === "garage";
  openDialog(isGarage ? "移出车库？" : "删除个人笔记？",
    '<p class="dialog-copy">' + (isGarage ? "这辆车的个人备注、停放车库、追踪器实测、截图和价格记录会一并移除。" : "这条个人笔记将从当前浏览器移除。") +
    '</p><div class="dialog-actions end"><button class="btn" data-action="' + (isGarage ? "garage-edit" : "tip-edit") +
    '" data-id="' + id + '">取消</button><button class="btn danger" data-action="delete-record" data-id="' + id +
    '" data-kind="' + kind + '">' + (isGarage ? "移出车库" : "删除笔记") + '</button></div>');
}

function deleteRecord(kind, id) {
  const latest = currentRecords();
  const key = kind === "garage" ? "garage" : "tips";
  if (saveRecords({...latest, [key]: latest[key].filter(row => row.id !== id)})) {
    if (!recordFor(id)) comparison.delete(id);
    renderVehicles();
    dialog.close();
    flash(key === "garage" ? "已移出车库" : "已删除个人笔记");
  }
}

function toggleComparison(id, inDialog) {
  if (comparison.has(id)) comparison.delete(id);
  else {
    if (comparison.size === 4) { flash("一次最多比较 4 辆车，请先取消一辆。"); return; }
    if (recordFor(id)) comparison.add(id);
  }
  if (inDialog) vehicleDetails(id);
  renderVehicles();
  flash(comparison.size ? "已选 " + comparison.size + " 辆车供对比" : "已取消对比选择");
}

function sortCatalog(order, toggle = false) {
  if (!["nameZh", "nameEn"].includes(order) && !Object.hasOwn(stats, order)) return;
  ascending = toggle ? !ascending : ["nameZh", "nameEn"].includes(order) || lowerFirst.has(order);
  $("vehicle-sort").value = order;
  pageLimit = batchSize;
  fullCatalog = true;
  renderVehicles();
}

const actions = {
  find: () => { go("catalog", true); $("vehicle-search").focus({preventScroll: true}); },
  "tip-new": () => editTip(),
  "tip-edit": id => editTip(id),
  "tip-filter": id => { tipFilter = id; renderTips(); },
  "vehicle-filter": id => { vehicleCategory = id; fullCatalog = true; pageLimit = batchSize; renderVehicles(); },
  "variant-filter": id => { variantFilter = id; fullCatalog = true; pageLimit = batchSize; renderVehicles(); },
  "cinema-filter": () => { cinemaOnly = !cinemaOnly; fullCatalog = true; pageLimit = batchSize; renderVehicles(); },
  "garage-tab": id => {
    garageTab = id;
    vehicleCategory = "all";
    variantFilter = "all";
    cinemaOnly = false;
    $("vehicle-search").value = "";
    $("game-photo-filter").value = "all";
    pageLimit = batchSize;
    renderVehicles();
  },
  "vehicle-reset-filters": () => {
    vehicleCategory = "all";
    variantFilter = "all";
    cinemaOnly = false;
    $("vehicle-search").value = "";
    $("game-photo-filter").value = "all";
    $("collection-filter").value = "all";
    pageLimit = batchSize;
    renderVehicles();
  },
  "vehicle-layout": id => { catalogueLayout = id; savePrefs(); renderVehicles(); },
  "catalog-all": () => { fullCatalog = true; pageLimit = batchSize; renderVehicles(); },
  more: () => { pageLimit += batchSize; renderVehicles(); },
  vehicle: id => vehicleDetails(id),
  "vehicle-photo": (id, button) => showVehiclePhoto(id, button.dataset.frame, button.dataset.return === "compare"),
  "edit-reference": id => editReference(id),
  "sort-by": (id, button) => {
    const group = button.closest(".quick-sort, .table-header").className;
    const restoreFocus = document.activeElement === button;
    sortCatalog(id, $("vehicle-sort").value === id);
    if (restoreFocus) document.querySelector('.' + group + ' [data-id="' + id + '"]')?.focus({preventScroll: true});
  },
  "sort-direction": () => sortCatalog($("vehicle-sort").value, true),
  "wish-toggle": (id, button) => toggleWishlist(id, dialog.contains(button)),
  "garage-add": id => addToGarage(id),
  "garage-edit": id => editGarage(id),
  "garage-remove-confirm": id => confirmDelete("garage", id),
  "tip-delete-confirm": id => confirmDelete("tip", id),
  "delete-record": (id, button) => deleteRecord(button.dataset.kind, id),
  "compare-toggle": (id, button) => toggleComparison(id, dialog.contains(button)),
  "compare-open": () => compareDetails(),
  "compare-clear": () => { comparison.clear(); renderVehicles(); dialog.close(); },
  backup: () => backupDialog(),
  export: (_, button) => exportBackup(button),
  "import-pick": () => $("backup-input").click(),
  "cloud-enable": (_, button) => enableCloudBackup(button),
  "cloud-copy": () => copyRecoveryCode(),
  "cloud-sync-now": () => pushCloudNow({force: false, silent: false}),
  "cloud-pull-now": () => cloudMeta?.code && pullCloudWithCode(cloudMeta.code, "merge"),
  "cloud-disconnect": () => disconnectCloudBackup(),
  "cloud-resolve-merge": () => resolveCloudConflict("merge"),
  "cloud-resolve-push": () => resolveCloudConflict("push"),
  "cloud-resolve-pull": () => resolveCloudConflict("pull"),
  refresh: () => refreshCatalog(true),
  sources: () => dataSources(),
  close: () => dialog.close(),
};

document.addEventListener("click", event => {
  const navigation = event.target.closest('.nav a, a.brand');
  if (navigation) {
    event.preventDefault();
    go(navigation.hash.slice(1), navigation.classList.contains("brand") === false);
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  if (Object.hasOwn(actions, button.dataset.action)) {
    actions[button.dataset.action](button.dataset.id, button);
  } else if (window.NG_WEAPONS_UI?.handleAction(button.dataset.action, button.dataset.id, button)) {
    return;
  }
});

document.addEventListener("submit", event => {
  if (event.target.id === "cloud-restore-form") {
    event.preventDefault();
    const code = new FormData(event.target).get("code");
    pullCloudWithCode(code, "merge");
    return;
  }
  if (event.target.id === "armory-form") {
    event.preventDefault();
    window.NG_WEAPONS_UI?.saveArmoryForm(event.target);
    return;
  }
  if (!["garage-form", "reference-form"].includes(event.target.id)) return;
  event.preventDefault();
  if (event.target.id === "garage-form") saveGarageForm(event.target);
  else saveReferenceForm(event.target);
});

document.addEventListener("change", event => {
  if (event.target.id === "backup-input") {
    importBackup(event.target.files[0]);
    event.target.value = "";
  } else if (event.target.id === "compare-diff-only") {
    compareDiffOnly = event.target.checked;
    dialog.querySelectorAll('.compare-table tr[data-same="true"]').forEach(tr => {
      tr.classList.toggle("same-row-hidden", compareDiffOnly);
    });
  } else if (event.target.classList.contains("att-check-input")) {
    event.target.closest(".att-item")?.classList.toggle("checked", event.target.checked);
  }
});

$("vehicle-search").addEventListener("input", () => { pageLimit = batchSize; renderVehicles(); });
$("vehicle-sort").addEventListener("change", event => sortCatalog(event.target.value));
$("game-photo-filter").addEventListener("change", () => { pageLimit = batchSize; renderVehicles(); });
$("collection-filter").addEventListener("change", () => { pageLimit = batchSize; renderVehicles(); });

function showImageStatus(event) {
  const picture = event.target;
  if (!(picture instanceof HTMLImageElement) || !picture.hasAttribute("data-game-image")) return;
  const failed = event.type === "error";
  picture.parentElement.classList.toggle("image-unavailable", failed);
  const size = picture.closest(".enlarged")?.querySelector("[data-image-size]");
  if (!size || !picture.parentElement.classList.contains("original-game-image")) return;
  if (failed) {
    size.textContent = "大图暂不可用。";
    return;
  }
  const {naturalWidth, naturalHeight} = picture;
  size.textContent = naturalWidth + " × " + naturalHeight +
    (naturalWidth >= 1280 && naturalHeight >= 720 ?
      (size.dataset.cropped === "official" ? " · 高清官方取帧裁图" :
        size.dataset.cropped === "gameplay" ? " · 高清实机裁图" : " · 高清原图") :
      " · 原始尺寸，未放大");
}

document.addEventListener("load", showImageStatus, true);
document.addEventListener("error", showImageStatus, true);

function hashView() {
  const name = location.hash.slice(1);
  if (name === "workspace") return view || "catalog";
  return ["garage", "weapons", "armory"].includes(name) ? name : "catalog";
}

window.addEventListener("popstate", () => useView(hashView()));
window.addEventListener("hashchange", () => useView(hashView()));
window.addEventListener("pageshow", () => hydrateVault(true));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    hydrateVault(true);
  } else if (cloudMeta?.code && cloudMeta.pending && cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
    pushCloudNow({silent: true});
  }
});
window.addEventListener("online", () => {
  if (cloudMeta?.code && cloudMeta.pending && cloudStatus !== "oversize") {
    cloudRetryAttempt = 0;
    scheduleCloudPush(400);
  }
});
window.addEventListener("storage", event => {
  if (event.key === null) {
    hydrateVault(true);
    return;
  }
  if (event.key === recordsKey && event.newValue != null) {
    const fresh = readRecordsForUse();
    if (fresh) {
      records = fresh;
      currentLocalRev = Math.max(currentLocalRev, Number(readStorage(revKey)) || Date.now());
      for (const id of comparison) if (!recordFor(id)) comparison.delete(id);
      renderVehicles();
      window.NG_WEAPONS_UI?.render();
      refreshPersonalPreviews();
      updateBackupReminder();
    }
  }
});

window.NG_BRIDGE = {
  $,
  icon,
  escapeHtml,
  cleanText,
  number,
  money,
  link,
  chip,
  field,
  screenshotField,
  formError,
  optionalPhoto,
  discardUnreferencedPhotos,
  openDialog,
  flash,
  dialog,
  localPhotos,
  armoryStorageOptions,
  renderLoreCard,
  makeSearchMatcher,
  getRecords: () => records,
  currentRecords,
  saveRecords,
  getView: () => view,
  getLayout: () => catalogueLayout,
  setLayout: next => { catalogueLayout = next; savePrefs(); },
  getCompareDiffOnly: () => compareDiffOnly,
  syncView: () => useView(hashView()),
};

const hero = $("hero-art");
hero.addEventListener("error", () => hero.parentElement.classList.add("hero-img-missing"));
if (hero.complete && !hero.naturalWidth) hero.parentElement.classList.add("hero-img-missing");

useCatalog();
useView(hashView());
refreshPersonalPreviews();
updateBackupReminder();
hydrateVault(false);
