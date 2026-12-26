import {readFileSync, existsSync} from "node:fs";
import {join} from "node:path";
import {runInNewContext} from "node:vm";
import {classes, ratingFields, labFields, coreComparison, weaponClasses, slotLabels} from "./catalog-shared.mjs";
import {equipmentEntries, equipmentUpdated, equipmentUpdates} from "../data/equipment.mjs";
import {reviewedBaseVehicles, vehicleEvidenceUpdates, vehicleSpecDisputes} from "../data/vehicle-review.mjs";

const driveShaftListNames = {
  "driveshaft-banshee": ["女妖", "Banshee"],
  "driveshaft-journey": ["安旅者", "Journey"],
  "driveshaft-hustler": ["赫斯勒", "Hustler"],
  "driveshaft-sovereign": ["君主", "Sovereign"],
  "driveshaft-marshall": ["马绍尔", "Marshall"],
  "driveshaft-gauntlet": ["铁腕", "Gauntlet"],
  "driveshaft-devanity": ["虚华", "Devanity"],
  "driveshaft-youga": ["游侠", "Youga"],
};

const sourceNames = [
  "catalog", "standout-catalog", "vehicle-references", "game-vehicle-evidence",
  "vehicle-source-supplement", "fusion-data", "game-covers", "weapons-catalog", "culture-lore",
];

const priceSamples = {
  "albany-primo": {sale: 600, register: 2250, source: "https://howtovideogame.com/gta-6-car-sell-values/"},
  "bravado-bison-3800": {sale: 3515, register: 13500, source: "https://howtovideogame.com/gta-6-car-sell-values/"},
  "karin-futo-85": {sale: 1430, register: 4750, source: "https://www.clevr.tools/gta-6/car-values"},
};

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

export function loadCatalog(root) {
  const window = {};
  for (const name of sourceNames) {
    runInNewContext(readFileSync(join(root, name + ".js"), "utf8"), {window}, {filename: name + ".js"});
  }
  const {
    GARAGE_CATALOG: catalog, GARAGE_STANDOUT_CATALOG: standoutBundle,
    GARAGE_REFERENCES: referenceById, GARAGE_GAME_EVIDENCE: gameEvidenceById,
    GARAGE_SOURCE_SUPPLEMENT: supplementById, GARAGE_FUSION_PATCH: fusionPatch,
    GARAGE_LOCAL_COVERS: localCovers, NIGHT_GARAGE_WEAPONS: weaponBundle,
    NIGHT_GARAGE_LORE: lore,
  } = window;
  const valid = row => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug) && Object.hasOwn(classes, row.class);
  const baseVehicles = new Map(catalog.entries.filter(valid).map(row => [row.slug, {...row, isStandout: false}]));
  const vehicles = new Map(baseVehicles);
  for (const row of standoutBundle.entries.filter(valid)) {
    if (!vehicles.has(row.slug)) vehicles.set(row.slug, {...row, isStandout: true});
  }
  function recordFor(id) {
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
        disputes: {},
        reviewedCover: null,
        aliases: fusionPatch.aliases?.[id] ?? [],
        appearances: [],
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
    const evidence = {...gameEvidenceById[id], ...vehicleEvidenceUpdates[id]};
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
        ...model, ref, evidence, supp, disputes, reviewedCover, aliases, appearances,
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
      merged.priceSamples = sample;
      for (const key of Object.keys(disputes)) merged[key] = null;
      return merged;
    }
    return null;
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
    return !photo.custom && !photo.baseFallback && isFullHdPhoto(photo);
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

  function cargoEvidence(row) {
    if (row.cargo == null) return "";
    if (row.isStandout) return [row.gtabase, "GTABase 特别版规格"];
    const {scanSpecs: scan, garageGuide: guide} = row.supp;
    if (scan?.cargo != null) return [scan.source, scan.cargoSourceLabel || "游戏扫描卡转录"];
    if (row.evidence.cargo != null) return [row.evidence.gtabase, "GTABase 载物数据"];
    if (row.ref.cargo != null) return [row.ref.cargoSource, "载物参考来源"];
    if (row.supp.cargo != null) return [row.supp.cargoSource, row.supp.cargoFromScan ? "实机截图来源" : "社区载物参考"];
    if (guide?.cargo != null) return [guide.source, "Leonida Cars 载物参考"];
    return [row.evidence.gtabossCargo?.cargoSource, "GTA Boss 载物参考"];
  }


  const local = path => typeof path === "string" && path.startsWith("assets/") && existsSync(join(root, path));
  const baseWeapons = weaponBundle.entries.filter(row => !row.spoiler);
  const spoilers = weaponBundle.entries.filter(row => row.spoiler);
  const unlockTexts = weaponBundle.entries.map(row => row.unlockRaw).filter(Boolean);
  if (spoilers.length !== 18 || unlockTexts.length !== 183 || baseWeapons.length !== 193) {
    throw new Error("上游枪械快照有变动，请先重审剧透标记和解锁原文，再更新公开构建基准。");
  }
  const existingWeaponIds = new Set(weaponBundle.entries.map(row => row.slug));
  for (const row of equipmentEntries) {
    if (row.spoiler !== false || row.unlockRaw || existingWeaponIds.has(row.slug)) {
      throw new Error("道具扩展含未审记录或重复 ID：" + row.slug);
    }
    existingWeaponIds.add(row.slug);
  }
  const weaponRows = [...baseWeapons.map(row => ({...row, ...equipmentUpdates[row.slug]})), ...equipmentEntries];

  // Confirmed links describe the real-world model on screen, never the fictional game asset.
  // Unreviewed associations stay at the lowest evidence level.
  const cinemaEvidence = {
    "canis-mesa": {"侏罗纪公园": ["同系列", "红灰涂装的影片车辆关联 Jeep Wrangler 车系，不把不同代次当作同一款。"]},
    "karin-futo-85": {"头文字D": ["同系列", "作品里的主角座驾是 AE86 Trueno；图鉴这款更接近固定灯的 Levin。"]},
    "annis-elegy-90": {"头文字D": ["确切出镜", "中里毅驾驶的黑色车是日产 Skyline GT-R R32。"], "速度与激情": ["同系列", "关联的是 Skyline GT-R 车系，不将不同世代混作同一款。"]},
    "maibatsu-penumbra-ff-97": {"速度与激情": ["确切出镜", "首作的绿色二代 Eclipse 是综合原型之一。"]},
    "grotti-cheetah-95": {"迈阿密风云": ["确切出镜", "剧中的白色 Testarossa 是综合原型之一；不是 F512 M。"]},
    "vapid-dominator-65": {"007": ["同系列", "《金手指》出现初代野马敞篷；现有资料不足以锁定与游戏相同的年款。"], "疾速追杀": ["同系列", "经典野马车系关联，不是同一具体年款与车身。"]},
    "klose-k17": {"疾速追杀": ["同系列", "关联格洛克平台，不把不同型号当成 K17 原型的确切出镜。"], "虎胆龙威 2": ["文化联想", "关联影片中的「塑料手枪」台词，不能据此确认画面里的型号。"]},
  };

  function cultureFor(type, slug, baseSlug, brand) {
    const own = lore[type]?.[slug];
    const inherited = !own && Boolean(lore[type]?.[baseSlug]);
    const entry = own ?? lore[type]?.[baseSlug];
    const brands = type === "vehicles" ? lore.vehicleBrands : lore.weaponBrands;
    const movies = (entry?.movies ?? []).map(title => {
      const [level, text] = cinemaEvidence[inherited ? baseSlug : slug]?.[title] ?? ["文化联想", ""];
      return {title, level: inherited && level === "确切出镜" ? "同系列" : level, text};
    });
    return {
      brandNote: brands?.[brand] ?? "", naming: entry?.naming ?? "", icon: entry?.icon ?? "",
      movies, movieNote: entry?.movieNote ?? "", inherited,
    };
  }

  function galleryFor(row) {
    const seen = new Set();
    return cataloguePhotos(row).filter(photo => {
      if (!photo.full || seen.has(photo.full)) return false;
      seen.add(photo.full);
      return true;
    }).map(photo => ({
      path: local(photo.full) ? photo.full : "",
      url: photo.full, source: photo.source, original: photo.original, width: photo.width, height: photo.height,
      label: photo.baseFallback ? "基础款外观参考" : photo.kind === "Studio Vehicle Render" ? "棚拍展示图" :
        photo.standoutIndependent ? "特别版独立图" : photo.custom ? "改装外观参考" : "游戏画面",
      credit: photo.credit, creditUrl: photo.creditUrl, licenceUrl: photo.licenceUrl,
    }));
  }

  function vehicleEntry(row) {
    const zh = row.supp.gameZh || row.supp.officialZh || row.supp.zh || row.ref.zh || row.supp.labZh;
    const prototype = prototypeSummary(row).replace(/^造型参照：/, "");
    const prototypeLevel = row.supp.prototypeStyleOnly || !row.prototype ? "造型参照" :
      /[;；/]|\s(?:and|及)\s/i.test(row.prototype) ? "综合设计" :
        row.supp.reviewedPrototype || row.real_life || row.ref.realLife ? "对应型号" : "造型参照";
    const metrics = {};
    const sources = {};
    for (const key of coreComparison) {
      const price = row.prices?.[key];
      const dispute = row.disputes?.[key];
      const value = dispute || (key === "cargo" && row.cargoDisputed) ? "待核" :
        row.unshownRatingsSource && ratingFields.includes(key) ? "未展示" : row[key];
      if (value != null) metrics[key] = value;
      if (dispute) sources[key] = [dispute.url, dispute.label || "冲突证据"];
      else if (price?.source) sources[key] = [price.source, price.label];
      else if (key === "cargo" && row.cargo != null) sources[key] = cargoEvidence(row);
      else if (key === "seats" && value != null) {
        const fromScan = row.supp.scanSpecs?.seats != null;
        sources[key] = fromScan ? [row.supp.scanSpecs.source, "游戏扫描卡转录"] :
          [row.isStandout ? row.gtabase : row.url, row.isStandout ? "GTABase" : "GTA Town / 上游车型资料"];
      }
      else if (key === "top_speed_mph" && value != null) sources[key] = [row.url, "GTA Town 实测"];
      else if (ratingFields.includes(key) && row.reviewedRatingsSource) sources[key] = [row.reviewedRatingsSource, "评分来源"];
      else if (key in labFields && row.supp.labSource) sources[key] = [row.supp.labSource, "实验室换算"];
    }
    const prices = Object.fromEntries(Object.entries(row.prices ?? {}).filter(([, value]) => value).map(([key, value]) => [
      key, "GTA$ " + value.low.toLocaleString("zh-CN") +
        (value.high > value.low ? "–" + value.high.toLocaleString("zh-CN") : ""),
    ]));
    const photo = row.ref.photo;
    const prototypePath = "assets/prototypes/" + row.slug + "-hd.jpg";
    const baseSlug = vehicles.has(row.baseSlug) ? row.baseSlug : "";
    const [listZh, listEn] = driveShaftListNames[row.slug] ?? [];
    const photos = galleryFor(row);
    const registerFee = row.prices.registerFee;
    const sale = row.prices.saleValue;
    const registration = row.unregistrable === true ? "unregistrable" :
      registerFee?.source && registerFee.label === "GTABase" ? "registrable" : "unknown";
    const registrationSource = row.unregistrable === true ? row.evidence.gtabase : registerFee?.source;
    const reviewed = reviewedBaseVehicles.has(row.slug) || row.unregistrable === true || Object.hasOwn(vehicleSpecDisputes, row.slug);
    const facts = [];
    if (reviewed || registration !== "unknown") facts.push(["可登记状态",
      {unregistrable: "不可登记", registrable: "可登记", unknown: "待核"}[registration], registrationSource, "登记资料来源"]);
    if (registration === "unregistrable") {
      if (!registerFee) metrics.registerFee = "不适用";
      if (!sale && row.isServiceVariant) metrics.saleValue = "未核实";
    }
    const differences = vehicleSpecDisputes[row.slug] ?? {};
    for (const [field, conflict] of Object.entries(differences)) {
      const original = row[field];
      if (original == null || original === conflict.candidate) continue;
      if (field === "seats") {
        metrics.seats = "待核：" + original + " / " + conflict.candidate + " 座";
        sources.seats = [conflict.url, "GTABase 对照"];
      }
      if (field === "drivetrain") facts.push(["驱动形式", "待核：" + original + " / " + conflict.candidate, conflict.url, "GTABase 对照"]);
    }
    if (!facts.some(([label]) => label === "驱动形式") && (row.drivetrain || reviewed)) {
      const driveSource = row.isStandout ? row.gtabase : row.drivetrain && (
        row.evidence.drivetrain === row.drivetrain ? row.evidence.gtabase : row.url);
      facts.push(["驱动形式", row.drivetrain || "未核实", driveSource, "车型资料"]);
    }
    if (reviewed) {
      for (const key of ["cargo", "seats", "registerFee", "saleValue"]) {
        if (metrics[key] == null && !prices[key]) metrics[key] = "未核实";
      }
    }
    if (sale) facts.push(["出售参考类型", sale.isRange ? "车况区间" : sale.isFixedStandout ? "特别版固定估值" : "单点参考", sale.source, sale.label]);
    if (sale?.isRange && row.priceSamples?.sale != null) {
      facts.push(["出售单点样本", "GTA$ " + row.priceSamples.sale.toLocaleString("zh-CN") + "（不替代区间）", row.priceSamples.source, "社区记录"]);
    }
    return {
      slug: row.slug, name: row.name, zh: zh || row.name,
      sourceClass: row.class, sourceType: row.type,
      listZh, listEn, defaultRank: row.isStandout ? 3 : photos.some(photo => photo.path) ? (photos.some(photo => photo.path && photo.width >= 1280) ? 0 : 1) : 2,
      nameSource: row.supp.gameZhSource || row.supp.officialZhSource || row.supp.zhSource || row.ref.zhSource || row.supp.labSource,
      communityName: Boolean(zh && !row.supp.gameZh && !row.supp.officialZh),
      classLabel: classes[row.class][0], category: classes[row.class][1],
      brand: row.manufacturer || "", brandZh: "", unique: row.isStandout,
      variant: row.standoutSetZh || row.editionZh || "", baseSlug,
      prototype, prototypeLevel, prototypeSource: prototypeSource(row),
      prototypePhoto: photo && local(prototypePath) ? {
        path: prototypePath, ...photo,
        ...(row.slug === "bravado-bison" && {caption: "Dodge Ram 1500 Rumble Bee（车系造型参照）"}),
      } : null,
      culture: cultureFor("vehicles", row.slug, baseSlug, row.manufacturer),
      aliases: [...row.aliases, row.supp.officialZh, row.supp.zh, row.supp.labZh, row.ref.zh, row.baseName, row.class].filter(Boolean),
      appearances: row.appearances.map(({id, zh, en, price}) => ({id, zh, en, price})),
      metrics, prices, saleValueLow: row.saleValueLow, sources, photos,
      offsitePhoto: row.ref.offsiteHd?.url || row.supp.menuPhotoUrl,
      source: row.url, secondarySource: row.evidence.gtabase,
      facts, registration, registrationSource, drivetrain: differences.drivetrain ? null : row.drivetrain,
      priceEvidence: {registerFee, saleValue: sale, saleSample: row.priceSamples?.sale != null ?
        {value: row.priceSamples.sale, source: row.priceSamples.source} : null},
      reviewed,
    };
  }

  function weaponEntry(row) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)) throw new Error("无效枪械 ID");
    const [classLabel, category] = weaponClasses[row.class] ?? [row.class, "rifle"];
    const baseSlug = weaponRows.some(base => base.slug === row.baseSlug) ? row.baseSlug : "";
    const prototype = [...new Set([row.realLifeZh, row.realLife].filter(Boolean))].join(" · ");
    const prototypeLevel = /[;；/]|\s(?:and|及)\s/i.test(row.realLife ?? "") ? "综合设计" :
      /style|based on|inspired|unknown|fictional|类似|风格|原型不明/i.test(prototype) ? "造型参照" : "对应型号";
    const metrics = Object.fromEntries(["damage", "accuracy", "range", "clipSize", "price"]
      .filter(key => typeof row[key] === "number").map(key => [key, row[key]]));
    const isProp = category === "equipment" || category === "melee";
    if (row.attachments || isProp) metrics.attCount = isProp ? "不适用" : row.attachments.length;
    if (isProp) for (const key of ["accuracy", "range", "clipSize"]) metrics[key] = "不适用";
    return {
      slug: row.slug, name: row.name, zh: row.nameZh || row.name, classLabel, category,
      sourceClass: row.class,
      brand: row.manufacturer || "", brandZh: row.manufacturerZh || "", unique: row.isUnique,
      baseSlug, prototype, prototypeLevel, prototypeSource: row.reviewSource || row.sourceUrl,
      culture: cultureFor("weapons", row.slug, baseSlug, row.manufacturer),
      aliases: [row.class, row.baseName, row.caliber, row.fireMode].filter(Boolean),
      slot: row.slot || "", itemValue: row.itemValue, facts: [
        ["携带槽位", slotLabels[row.slot]], ["射击模式", row.fireMode], ["弹药口径", row.caliber],
        ["图鉴说明", row.description, row.reviewSource || row.sourceUrl, "核验来源"],
        ["100% 收集要求", row.required === false ? "不计入" : "", row.sourceUrl, "GTABase"],
        ["物品清单参考", row.itemValue != null ? "GTA$ " + row.itemValue : "", row.valueSource, "物品清单"],
      ].filter(([, value]) => value),
      attachments: row.attachments ?? [], metrics,
      sources: row.slug === "pocketblast-dsg" ? {clipSize: [row.reviewSource, "GTABase"]} : {},
      imageStatus: row.imageStatus, secondarySource: row.reviewSource,
      photos: local(row.image) ? [{path: row.image, baseFallback: Boolean(row.imageFromBase), label: row.imageFromBase ? "基础款外观参考" : "游戏展示图", source: row.sourceUrl}] : [],
      source: row.sourceUrl,
    };
  }

  return {
    vehicles: [...vehicles.keys()].map(id => vehicleEntry(recordFor(id))),
    weapons: weaponRows.map(weaponEntry),
    updated: {vehicles: [catalog.updated, standoutBundle.updated].sort().at(-1), weapons: [weaponBundle.updated, equipmentUpdated].sort().at(-1)},
    spoilers, unlockTexts,
  };
}
