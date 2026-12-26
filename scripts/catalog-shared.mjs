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
  ["名称", [["default", "默认（基础款 / 视觉精选优先）"], ["nameZh", "车型名称（中文）"], ["nameEn", "英文原名（A–Z）"]]],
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

const weaponClasses = {
  Pistol: ["手枪", "pistol"],
  Revolver: ["左轮手枪", "pistol"],
  "Stun Gun": ["电击枪", "pistol"],
  SMG: ["冲锋枪", "smg"],
  "Assault Rifle": ["突击步枪", "rifle"],
  "Tactical Rifle": ["战术步枪", "rifle"],
  "Small Game Rifle": ["小口径步枪", "rifle"],
  Shotgun: ["霰弹枪", "shotgun"],
  Sniper: ["狙击枪", "sniper"],
  "Machine Gun": ["轻机枪", "heavy"],
  Launcher: ["发射器", "heavy"],
  Melee: ["近战武器", "melee"],
  Throwable: ["投掷物", "throwable"],
  "Flare Gun": ["信号枪", "pistol"],
  Equipment: ["道具·装备", "equipment"],
};

const weaponCategories = [
  ["all", "全部"],
  ["pistol", "手枪·左轮"],
  ["smg", "冲锋枪"],
  ["rifle", "步枪"],
  ["shotgun", "霰弹枪"],
  ["sniper", "狙击枪"],
  ["heavy", "机枪·重武器"],
  ["melee", "近战"],
  ["throwable", "投掷"],
  ["equipment", "道具·装备"],
];

const slotLabels = {
  sidearm: "副武器槽",
  longarm: "长枪槽",
  melee: "近战",
  throwable: "投掷",
};

const metricDefs = {
  damage: {label: "伤害", full: "伤害（0–10）", unit: "", higher: true},
  accuracy: {label: "精准", full: "精准度（0–10）", unit: "", higher: true},
  range: {label: "射程", full: "射程（0–10）", unit: "", higher: true},
  clipSize: {label: "弹容", full: "弹匣容量（发）", unit: " 发", higher: true},
  price: {label: "枪店价", full: "枪店参考价", unit: "$", higher: false},
  attCount: {label: "可改项", full: "可改配件大类数", unit: " 类", higher: true},
};
const quickKeys = ["damage", "accuracy", "range", "clipSize", "price"];

const weaponSortGroups = [
  ["基础排序", [["default", "默认（常规枪械优先）"], ["nameZh", "中文名"], ["nameEn", "英文名"]]],
  ["核心性能", [["damage", "伤害"], ["accuracy", "精准"], ["range", "射程"], ["clipSize", "弹容"], ["attCount", "可改配件数"]]],
  ["价格", [["price", "枪店参考价"]]],
];

const weaponSearchAliases = [
  ["格洛克", "glock"], ["沙鹰", "desert eagle"], ["沙漠之鹰", "desert eagle"],
  ["伯莱塔", "beretta"], ["大狙", "sniper"], ["狙", "sniper"], ["喷子", "shotgun"],
  ["霰弹", "shotgun"], ["微冲", "smg"], ["冲锋", "smg"], ["乌兹", "uzi"],
  ["手雷", "frag grenade"], ["手榴弹", "frag grenade"], ["粘弹", "sticky bomb"],
  ["燃烧瓶", "molotov"], ["火箭筒", "rocket launcher"], ["榴弹", "grenade launcher"],
  ["泰瑟", "taser"], ["电击", "stun gun"], ["蟒蛇", "python"], ["左轮", "revolver"],
  ["卡宾", "m4a1"], ["猎枪", "shotgun"], ["指虎", "brass knuckles"], ["球棒", "bat"],
];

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

const vehicleMetrics = Object.fromEntries(coreComparison.map(key => [key, {
  label: stats[key][1], full: stats[key][0],
  best: neutralCompareFields.has(key) ? null : lowerFirst.has(key) ? "min" : "max",
}]));
const weaponMetrics = Object.fromEntries(Object.entries(metricDefs).map(([key, metric]) => [
  key, {...metric, best: metric.higher ? "max" : "min"},
]));
const configs = {
  vehicles: {
    path: "/", noun: "辆", categories: Object.entries(categories), sorts: sortGroups,
    metrics: vehicleMetrics, table: tableFields, quick: quickSortFields, defaultSort: "default",
    standard: "基础款", unique: "特别版",
  },
  weapons: {
    path: "/weapons/", noun: "件", categories: weaponCategories, sorts: weaponSortGroups,
    metrics: weaponMetrics, table: quickKeys, quick: quickKeys, defaultSort: "default",
    standard: "常规款", unique: "独特变体",
  },
};

function formatMetric(type, row, key) {
  const value = row.metrics[key];
  if (value == null) return "—";
  if (typeof value === "string") return value;
  if (priceFields[key] || key === "price") return "GTA$ " + value.toLocaleString("zh-CN");
  const units = {top_speed_mph: " km/h", cargo: " 格", seats: " 座", weightKg: " kg", fuelLiters: " L", gears: " 挡", clipSize: " 发", attCount: " 类"};
  if (key === "top_speed_mph") return (value * 1.609344).toFixed(1) + units[key];
  if (units[key]) return value.toLocaleString("zh-CN") + units[key];
  if (labFields[key]) return value.toFixed(2) + " " + labFields[key][2];
  return ["roadScore", "offroadScore"].includes(key) ? value.toLocaleString("zh-CN") : value.toFixed(1);
}

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, token =>
  ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[token]);

function imageMarkup(media, alt, sizes, priority = "lazy") {
  if (!media) return "";
  const [original, width, height, variants] = media;
  const path = hash => "/static/" + hash + ".webp";
  const fallback = variants?.[Math.min(1, variants.length - 1)];
  const chosen = fallback ? path(fallback[1]) : original;
  const responsive = fallback ? ' srcset="' + variants.map(([w, hash]) => path(hash) + " " + w + "w").join(", ") +
    '" sizes="' + escapeHtml(sizes) + '"' : "";
  return '<img src="' + escapeHtml(chosen) + '"' + responsive +
    ' alt="' + escapeHtml(alt) + '" width="' + width + '" height="' + height +
    '" loading="' + (priority === "lazy" ? "lazy" : "eager") + '" decoding="async"' +
    (priority === "high" ? ' fetchpriority="high"' : "") + '>';
}

const detailPath = (type, slug) => "/" + type + "/" + slug + "/";
const filterPath = (type, key, value) => configs[type].path + "?" + new URLSearchParams({[key]: value});
const cardSizes = "(max-width: 550px) calc((100vw - 54px) / 2), (max-width: 980px) calc((100vw - 90px) / 3), (max-width: 1280px) calc((100vw - 124px) / 3), 365px";
const bannerSizes = "(max-width: 700px) calc(100vw - 28px), (max-width: 980px) calc(100vw - 36px), (max-width: 1280px) calc(100vw - 64px), 1216px";

export {
  classes, ratingFields, labFields, priceFields, coreComparison, weaponClasses, slotLabels, weaponSearchAliases,
  configs, formatMetric, makeSearchMatcher, escapeHtml, imageMarkup, detailPath, filterPath, cardSizes, bannerSizes,
};
