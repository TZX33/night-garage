(() => {
  "use strict";
  const B = window.NG_BRIDGE;
  const rawBundle = window.NIGHT_GARAGE_WEAPONS;
  if (!B || !rawBundle?.entries) return;

  const {
    $, icon, escapeHtml, cleanText, money, link, chip, field, screenshotField,
    formError, optionalPhoto, discardUnreferencedPhotos, openDialog, flash, dialog,
    localPhotos, armoryStorageOptions, getRecords, currentRecords, saveRecords,
  } = B;

  // Official class -> [Chinese subclass label, 9-group category key]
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
  };

  // 9 symmetrical filter pills matching the Vehicle Garage rhythm
  const categories = [
    ["all", "全部"],
    ["pistol", "手枪·左轮"],
    ["smg", "冲锋枪"],
    ["rifle", "步枪"],
    ["shotgun", "霰弹枪"],
    ["sniper", "狙击枪"],
    ["heavy", "机枪·重武器"],
    ["melee", "近战"],
    ["throwable", "投掷"],
  ];

  const slotLabels = {
    sidearm: "副武器槽",
    longarm: "长枪槽",
    melee: "近战",
    throwable: "投掷",
  };

  // 5 real GTA VI weapon metrics for cards, table columns, and quick-sort bar
  const metricDefs = {
    damage: {label: "伤害", full: "伤害（0–10）", unit: "", higher: true},
    accuracy: {label: "精准", full: "精准度（0–10）", unit: "", higher: true},
    range: {label: "射程", full: "射程（0–10）", unit: "", higher: true},
    clipSize: {label: "弹容", full: "弹匣容量（发）", unit: " 发", higher: true},
    price: {label: "枪店价", full: "枪店参考价", unit: "$", higher: false},
    attCount: {label: "可改项", full: "可改配件大类数", unit: " 类", higher: true},
  };
  const quickKeys = ["damage", "accuracy", "range", "clipSize", "price"];

  const sortGroups = [
    ["基础排序", [["default", "默认（常规优先）"], ["nameZh", "中文名"], ["nameEn", "英文名"]]],
    ["核心性能", [["damage", "伤害"], ["accuracy", "精准"], ["range", "射程"], ["clipSize", "弹容"], ["attCount", "可改配件数"]]],
    ["价格", [["price", "枪店参考价"]]],
  ];

  // Community Chinese search aliases for effortless lookup
  const searchAliases = [
    ["格洛克", "glock"], ["沙鹰", "desert eagle"], ["沙漠之鹰", "desert eagle"],
    ["伯莱塔", "beretta"], ["大狙", "sniper"], ["狙", "sniper"], ["喷子", "shotgun"],
    ["霰弹", "shotgun"], ["微冲", "smg"], ["冲锋", "smg"], ["乌兹", "uzi"],
    ["手雷", "frag grenade"], ["手榴弹", "frag grenade"], ["粘弹", "sticky bomb"],
    ["燃烧瓶", "molotov"], ["火箭筒", "rocket launcher"], ["榴弹", "grenade launcher"],
    ["泰瑟", "taser"], ["电击", "stun gun"], ["蟒蛇", "python"], ["左轮", "revolver"],
    ["卡宾", "m4a1"], ["猎枪", "shotgun"], ["指虎", "brass knuckles"], ["球棒", "bat"],
  ];

  const weapons = new Map();
  const baseWeapons = new Map();
  const uniqueWeapons = new Map();
  let spoilerCount = 0;

  for (const item of rawBundle.entries) {
    const row = {
      ...item,
      attCount: Array.isArray(item.attachments) ? item.attachments.length : 0,
      classZh: weaponClasses[item.class]?.[0] || item.class,
      catKey: weaponClasses[item.class]?.[1] || "rifle",
    };
    weapons.set(row.slug, row);
    if (row.isUnique) uniqueWeapons.set(row.slug, row);
    else baseWeapons.set(row.slug, row);
    if (row.spoiler) spoilerCount++;
  }

  let wCategory = "all";
  let wVariant = "all"; // all | base | unique
  let wSlot = "all";    // all | sidearm | longarm
  let wCinemaOnly = false;
  let showSpoilers = false;
  let armoryTab = "owned"; // owned | wishlist
  let wSort = "default";
  let wAsc = true;
  let wPageLimit = 48;
  const wBatch = 48;
  const wComparison = new Set();

  // Populate sort select
  $("weapon-sort").innerHTML = sortGroups.map(([group, list]) =>
    '<optgroup label="' + group + '">' +
    list.map(([k, lbl]) => '<option value="' + k + '">' + lbl + '</option>').join("") +
    '</optgroup>'
  ).join("");

  function isWeaponWishlisted(slug) {
    return (getRecords().weaponWishlist ?? []).includes(slug);
  }

  function armoryEntry(slug) {
    return (getRecords().armory ?? []).find(r => r.id === slug) || null;
  }

  function recordForWeapon(slug) {
    const base = weapons.get(slug);
    const local = armoryEntry(slug);
    if (!base) {
      if (!local && !isWeaponWishlisted(slug)) return null;
      return {
        slug,
        name: local?.name || slug,
        nameZh: local?.name || slug,
        class: "Other",
        classZh: "历史收藏",
        catKey: "other",
        manufacturer: "",
        manufacturerZh: "",
        damage: null,
        accuracy: null,
        range: null,
        clipSize: null,
        price: null,
        caliber: "",
        fireMode: "",
        slot: "",
        attachments: [],
        attCount: 0,
        realLife: "",
        realLifeZh: "",
        edition: "standard",
        isUnique: false,
        baseSlug: "",
        baseName: "",
        spoiler: false,
        acquireSafe: "历史存档条目（当前图鉴未收录该 ID）",
        unlockRaw: "",
        image: "",
        imageFromBase: false,
        sourceUrl: "",
        local,
      };
    }
    return {...base, local};
  }

  function formatMetric(row, key) {
    const val = row[key];
    if (val == null || val === "") return "—";
    if (key === "price") return money(val);
    if (key === "clipSize") return val + " 发";
    if (key === "attCount") return val > 0 ? val + " 类" : "不可改";
    return String(val);
  }

  function personalWeaponPhoto(local, size = "thumb") {
    if (!local?.photo) return "";
    if (localPhotos.isId(local.photo)) return localPhotos.view(local.photo)?.[size] || "";
    return local.photo;
  }

  function weaponThumb(row) {
    const personal = personalWeaponPhoto(row.local);
    const src = personal || row.image;
    const badge = row.spoiler
      ? '<span class="standout-corner" style="background:#4a1d1deb;color:#ffc4ba;border-color:#8a4343">剧情</span>'
      : row.isUnique
      ? '<span class="standout-corner">★ 独特</span>'
      : "";
    const subTag = personal
      ? '<span>我的图</span>'
      : (row.imageFromBase ? '<span>同型参考</span>' : '');
    if (src) {
      return '<button class="model-icon model-thumb weapon-thumb" data-action="weapon" data-id="' + row.slug +
        '" aria-label="查看 ' + escapeHtml(row.nameZh) + ' 详情"><img data-game-image src="' + escapeHtml(src) +
        '" alt="" loading="lazy" decoding="async">' + badge + subTag + '</button>';
    }
    return '<button class="model-icon no-vehicle-photo" data-action="weapon" data-id="' + row.slug +
      '" aria-label="查看 ' + escapeHtml(row.nameZh) + ' 详情">' + icon("weapon") + '<small>暂缺图</small></button>';
  }

  function weaponWishButton(row) {
    const wished = isWeaponWishlisted(row.slug);
    return '<button class="square' + (wished ? ' wish-on' : '') + '" data-action="weapon-wish-toggle" data-id="' + row.slug +
      '" aria-pressed="' + wished + '" aria-label="' + (wished ? '移出枪械心愿单：' : '加入枪械心愿单：') + escapeHtml(row.nameZh) +
      '" title="' + (wished ? '已在心愿单（点击取消）' : '加入心愿单') + '">' + icon("star") + '</button>';
  }

  function weaponArmoryButton(row) {
    const owned = Boolean(row.local);
    return '<button class="square' + (owned ? ' on' : '') + '" data-action="' + (owned ? 'armory-edit' : 'armory-add') +
      '" data-id="' + row.slug + '" aria-label="' + (owned ? '编辑枪械库记录：' : '加入我的枪械库：') + escapeHtml(row.nameZh) +
      '" title="' + (owned ? '已在我的枪械库（点击编辑配件与备注）' : '加入我的枪械库') + '">' + icon(owned ? "edit" : "plus") + '</button>';
  }

  function canCompareWeapon(row) {
    return Boolean(row && (!row.spoiler || showSpoilers));
  }

  function weaponCompareButton(row) {
    if (!canCompareWeapon(row)) {
      return '<button class="square" disabled aria-label="展开剧情枪后可对比：' + escapeHtml(row.nameZh) +
        '" title="当前已隐藏剧情枪，展开后可加入对比">' + icon("compare") + '</button>';
    }
    const selected = wComparison.has(row.slug);
    return '<button class="square' + (selected ? ' on' : '') + '" data-action="weapon-compare-toggle" data-id="' + row.slug +
      '" aria-pressed="' + selected + '" aria-label="' + (selected ? '取消对比：' : '加入对比：') + escapeHtml(row.nameZh) +
      '" title="' + (selected ? '已选对比（点击取消）' : '加入对比（最多 4 把）') + '">' + icon("compare") + '</button>';
  }

  function formatAttSummary(local) {
    if (!local?.attachments) return "";
    const items = Object.entries(local.attachments)
      .filter(([, v]) => v && v.on)
      .map(([cat, v]) => v.note ? cat + ":" + v.note : cat);
    return items.length ? "已装配件：" + items.join(" · ") : "";
  }

  function weaponLoreFor(row) {
    const lore = window.NIGHT_GARAGE_LORE;
    if (!lore) return null;
    const own = lore.weapons?.[row.slug] || null;
    const inheritedEntry = !own && row.isUnique && row.baseSlug ? lore.weapons?.[row.baseSlug] || null : null;
    const entry = own || inheritedEntry;
    const brandNote = lore.weaponBrands?.[row.manufacturer] || "";
    if (!entry && !brandNote) return null;
    return {
      brand: row.manufacturerZh || row.manufacturer || "",
      brandNote,
      naming: entry?.naming || "",
      icon: entry?.icon || "",
      movies: entry?.movies || [],
      movieNote: entry?.movieNote || "",
      inherited: Boolean(inheritedEntry),
      directCinema: Boolean(!row.isUnique && own?.movies?.length),
    };
  }

  function weaponRowMarkup(row) {
    const activeKey = quickKeys.includes(wSort) ? wSort : null;
    const loreInfo = weaponLoreFor(row);
    const pills = ['<span class="pill-tag">' + escapeHtml(row.classZh) + '</span>'];
    if (row.spoiler) pills.push('<span class="pill-tag crimson">剧情枪</span>');
    else if (row.edition === "ultimate") pills.push('<span class="pill-tag gold">终极版</span>');
    else if (row.isUnique) pills.push('<span class="pill-tag gold">独特变体</span>');
    if (loreInfo?.directCinema) pills.push('<span class="pill-tag cinema">影视同款</span>');
    if (row.slot === "sidearm" || row.slot === "longarm") {
      pills.push('<span class="pill-tag">' + slotLabels[row.slot] + '</span>');
    }
    if (row.fireMode) pills.push('<span>' + escapeHtml(row.fireMode) + '</span>');
    if (row.caliber) pills.push('<span>' + escapeHtml(row.caliber) + '</span>');
    if (row.local?.storage) pills.push('<span class="pill-tag amber">' + escapeHtml(row.local.storage) + '</span>');

    const aliasLine = row.nameZh !== row.name
      ? '<div class="model-alias">' + escapeHtml(row.name) + (row.manufacturerZh ? ' · ' + escapeHtml(row.manufacturerZh) : '') + '</div>'
      : (row.manufacturerZh ? '<div class="model-alias">' + escapeHtml(row.manufacturerZh) + '</div>' : '');

    const protoLine = row.realLifeZh
      ? '<div class="model-prototype">原型：' + escapeHtml(row.realLifeZh) + '</div>'
      : (row.baseName ? '<div class="model-prototype">基于：' + escapeHtml(weapons.get(row.baseSlug)?.nameZh || row.baseName) + '</div>' : '');

    const attLine = formatAttSummary(row.local);
    const noteLine = row.local?.note ? '<div class="row-note muted">备注：' + escapeHtml(row.local.note) + '</div>' : '';

    const metricCells = quickKeys.map(k => {
      const txt = formatMetric(row, k);
      const isEmpty = txt === "—";
      return '<div class="value' + (isEmpty ? ' empty' : '') + (activeKey === k ? ' active-value' : '') + '">' +
        '<span class="mobile-label">' + metricDefs[k].label + '</span>' + escapeHtml(txt) + '</div>';
    }).join("");

    const sortExtra = wSort === "attCount"
      ? '<div class="model-sorted-value">可改配件大类：<strong>' + formatMetric(row, "attCount") + '</strong></div>'
      : '';

    return '<article class="vehicle-row' + (row.isUnique ? ' is-standout' : '') + (loreInfo?.directCinema ? ' is-cinema' : '') + '">' +
      '<div class="model">' + weaponThumb(row) + '<div class="model-info">' +
      '<button class="model-title" data-action="weapon" data-id="' + row.slug + '">' + escapeHtml(row.nameZh) + '</button>' +
      aliasLine + protoLine + sortExtra +
      '<div class="model-meta">' + pills.join("") + '</div>' +
      (attLine ? '<div class="weapon-att-summary">' + escapeHtml(attLine) + '</div>' : '') +
      noteLine +
      '</div></div>' +
      metricCells +
      '<div class="row-actions">' + weaponWishButton(row) + weaponArmoryButton(row) + weaponCompareButton(row) + '</div>' +
      '</article>';
  }

  function renderArmoryTabs(isArmory) {
    const bar = $("armory-tabs-bar");
    if (!isArmory) {
      bar.hidden = true;
      return;
    }
    const recs = getRecords();
    bar.hidden = false;
    bar.innerHTML =
      chip("已入库（" + (recs.armory?.length ?? 0) + "）", "armory-tab", "owned", armoryTab === "owned") +
      chip("心愿单（" + (recs.weaponWishlist?.length ?? 0) + "）", "armory-tab", "wishlist", armoryTab === "wishlist", "amber");
  }

  function sortWeaponsList(list) {
    const dir = wAsc ? 1 : -1;
    const cmpText = (a, b) => a.localeCompare(b, "zh-Hans-CN", {numeric: true, sensitivity: "base"});
    return [...list].sort((a, b) => {
      if (wSort === "default") {
        // Non-spoiler base weapons first, then unique non-spoiler, then spoiler; within each group by Chinese name
        const rank = x => (x.spoiler ? 2 : x.isUnique ? 1 : 0);
        const r = (rank(a) - rank(b)) * dir;
        if (r !== 0) return r;
        return cmpText(a.nameZh, b.nameZh) * dir;
      }
      if (wSort === "nameZh") return cmpText(a.nameZh, b.nameZh) * dir;
      if (wSort === "nameEn") return a.name.localeCompare(b.name, "en", {numeric: true, sensitivity: "base"}) * dir;
      const av = a[wSort];
      const bv = b[wSort];
      const aNull = av == null || av === "";
      const bNull = bv == null || bv === "";
      if (aNull && bNull) return cmpText(a.nameZh, b.nameZh);
      if (aNull) return 1; // Always keep missing values at the bottom
      if (bNull) return -1;
      if (av !== bv) return (av - bv) * dir;
      return cmpText(a.nameZh, b.nameZh);
    });
  }

  function setWeaponSort(nextKey, toggle = false) {
    if (toggle) {
      wAsc = !wAsc;
    } else {
      wSort = nextKey;
      // Numeric performance stats default to high->low; price & names default to low->high / A->Z
      if (["damage", "accuracy", "range", "clipSize", "attCount"].includes(nextKey)) wAsc = false;
      else wAsc = true;
    }
    $("weapon-sort").value = wSort;
    wPageLimit = wBatch;
    renderWeapons();
  }

  function renderWeapons() {
    const view = B.getView();
    if (view !== "weapons" && view !== "armory") return;
    const isArmory = view === "armory";
    const layout = B.getLayout();
    renderArmoryTabs(isArmory);

    const queryRaw = $("weapon-search").value.trim();
    const matchesSearch = queryRaw && B.makeSearchMatcher(queryRaw, searchAliases);
    const colFilter = $("weapon-collection-filter").value;

    const recs = getRecords();
    let pool;
    if (isArmory) {
      const ids = armoryTab === "owned" ? (recs.armory ?? []).map(r => r.id) : (recs.weaponWishlist ?? []);
      pool = ids.map(recordForWeapon).filter(Boolean);
    } else {
      pool = [...weapons.values()].map(w => recordForWeapon(w.slug));
    }

    // Apply spoiler filter (unless in armory where user explicitly saved the item)
    const afterSpoiler = pool.filter(row => isArmory || showSpoilers || !row.spoiler);

    // Count categories after spoiler & search & collection
    const afterBaseFilters = afterSpoiler.filter(row => {
      if (wVariant === "base" && row.isUnique) return false;
      if (wVariant === "unique" && !row.isUnique) return false;
      if (wSlot !== "all" && row.slot !== wSlot) return false;
      const lore = weaponLoreFor(row);
      if (wCinemaOnly && !lore?.directCinema) return false;
      if (!isArmory) {
        if (colFilter === "wish" && !isWeaponWishlisted(row.slug)) return false;
        if (colFilter === "owned" && !row.local) return false;
      }
      return !matchesSearch || matchesSearch([
        row.nameZh, row.name, row.manufacturer, row.manufacturerZh,
        row.classZh, row.class, row.realLife, row.realLifeZh,
        row.caliber, row.fireMode, row.baseName,
      ].join(" "), [
        ...(lore?.movies ?? []), lore?.movieNote, lore?.brandNote, lore?.naming,
        lore?.directCinema ? "影视同款 电影" : "",
        row.local?.storage, row.local?.note, formatAttSummary(row.local),
      ].join(" "));
    });

    // Render 9 symmetrical category chips
    const catCounts = {};
    for (const row of afterBaseFilters) catCounts[row.catKey] = (catCounts[row.catKey] || 0) + 1;
    $("weapon-filters").innerHTML = categories.map(([key, label]) => {
      const cnt = key === "all" ? afterBaseFilters.length : (catCounts[key] || 0);
      return chip(label + (cnt ? " " + cnt : ""), "weapon-filter", key, wCategory === key);
    }).join("");

    // Render view toggles + variant + slot + cinema + spoiler switch
    const baseCnt = afterSpoiler.filter(r => !r.isUnique).length;
    const uniqCnt = afterSpoiler.filter(r => r.isUnique).length;
    const wCinemaTotal = afterSpoiler.filter(r => weaponLoreFor(r)?.directCinema).length;
    $("weapon-view-toggles").innerHTML =
      chip("卡片图鉴", "weapon-layout", "gallery", layout === "gallery") +
      chip("参数表格", "weapon-layout", "table", layout === "table") +
      '<span class="view-divider" aria-hidden="true"></span>' +
      chip("全部 " + afterSpoiler.length, "weapon-variant", "all", wVariant === "all") +
      chip("常规款 " + baseCnt, "weapon-variant", "base", wVariant === "base") +
      chip("独特变体 " + uniqCnt, "weapon-variant", "unique", wVariant === "unique", "amber") +
      '<span class="view-divider" aria-hidden="true"></span>' +
      chip("不限槽位", "weapon-slot", "all", wSlot === "all") +
      chip("副武器", "weapon-slot", "sidearm", wSlot === "sidearm") +
      chip("长枪", "weapon-slot", "longarm", wSlot === "longarm") +
      (!isArmory && wCinemaTotal
        ? '<span class="view-divider" aria-hidden="true"></span>' +
          chip("影视同款 " + wCinemaTotal, "weapon-cinema-toggle", "toggle", wCinemaOnly, "cinema")
        : '') +
      (!isArmory
        ? '<span class="view-divider" aria-hidden="true"></span>' +
          '<button class="chip spoiler-chip" data-action="weapon-spoiler-toggle" aria-pressed="' + showSpoilers + '">' +
          (showSpoilers ? '已展开剧情枪（' + spoilerCount + '）' : '显示剧情枪（' + spoilerCount + '）') + '</button>'
        : '');

    $("weapon-collection-filter").parentElement.hidden = isArmory;

    const visible = afterBaseFilters.filter(row => wCategory === "all" || row.catKey === wCategory);
    const sorted = sortWeaponsList(visible);
    const slice = sorted.slice(0, wPageLimit);

    // Sort direction button text
    const dirBtn = $("weapon-sort-direction");
    if (wSort === "default") {
      dirBtn.textContent = wAsc ? "默认" : "倒序";
    } else if (["nameZh", "nameEn"].includes(wSort)) {
      dirBtn.textContent = wAsc ? "A–Z" : "Z–A";
    } else {
      dirBtn.textContent = wAsc ? "低→高" : "高→低";
    }

    // Enforce spoiler barrier on compare selection
    if (!showSpoilers) {
      for (const s of [...wComparison]) {
        if (weapons.get(s)?.spoiler) wComparison.delete(s);
      }
    }

    // Update compare button
    $("weapon-compare-count").textContent = wComparison.size;
    $("weapon-compare-open").disabled = wComparison.size < 2;

    // Summary + 5 quick-sort chips
    const quickBar = '<div class="quick-sort" role="group" aria-label="按枪械指标快捷排序">' +
      quickKeys.map(k =>
        '<button class="metric-header" data-action="weapon-sort-by" data-id="' + k + '" aria-pressed="' + (wSort === k) + '">' +
        metricDefs[k].label + (wSort === k ? (wAsc ? " ↑" : " ↓") : "") + '</button>'
      ).join("") + '</div>';

    const summaryEl = $("weapon-summary");
    summaryEl.classList.toggle("show-quick-sort", layout === "gallery");
    summaryEl.innerHTML =
      '<span>' + (isArmory
        ? (armoryTab === "owned" ? "已入库 " : "心愿单 ") + '<strong>' + sorted.length + '</strong> 件'
        : '匹配 <strong>' + sorted.length + '</strong> 件' + (!showSpoilers ? '（已隐藏 ' + spoilerCount + ' 把剧情枪）' : '')) +
      '</span>' +
      (wComparison.size ? '<span>对比栏已选 ' + wComparison.size + ' / 4 把</span>' : '') +
      quickBar;

    // Table header + rows
    const listEl = $("weapon-list");
    listEl.className = layout === "gallery" ? "vehicle-gallery-layout" : "";

    if (!sorted.length) {
      const hasActiveFilters = Boolean(queryRaw || wCategory !== "all" || wVariant !== "all" || wSlot !== "all" || wCinemaOnly || (!isArmory && colFilter !== "all"));
      listEl.innerHTML = isArmory && !pool.length
        ? '<div class="empty-state"><strong>' + (armoryTab === "owned" ? "我的枪械库还是空的" : "枪械心愿单还是空的") +
          '</strong><span>去「查枪」挑一把顺手的武器，点 ＋ 入库或 ★ 收藏心愿单。</span></div>'
        : '<div class="empty-state"><strong>' + (isArmory ? "当前筛选条件下没有匹配的收藏" : "没有找到匹配的武器") +
          '</strong><span>' + (hasActiveFilters
            ? '试试放宽关键词或分类条件。<br><button class="link-btn" data-action="weapon-reset-filters">重置全部筛选</button>'
            : '试试更短的关键词，或切回「全部」分类与槽位筛选。') + '</span></div>';
      $("weapon-footer").innerHTML = '<span>所有数据均不含剧透坐标与破衡攻略。</span>';
      return;
    }

    const tableHeader = '<div class="table-header">' +
      '<button class="metric-header" data-action="weapon-sort-by" data-id="nameZh" aria-pressed="' + (wSort === "nameZh") + '">武器</button>' +
      quickKeys.map(k =>
        '<button class="metric-header" data-action="weapon-sort-by" data-id="' + k + '" aria-pressed="' + (wSort === k) + '">' +
        metricDefs[k].label + (wSort === k ? (wAsc ? " ↑" : " ↓") : "") + '</button>'
      ).join("") +
      '<span>操作</span></div>';

    listEl.innerHTML = tableHeader + '<div class="vehicle-rows">' + slice.map(weaponRowMarkup).join("") + '</div>';

    const remaining = sorted.length - slice.length;
    $("weapon-footer").innerHTML =
      '<span>显示 ' + slice.length + ' / ' + sorted.length + ' 件</span>' +
      (remaining > 0 ? '<button class="link-btn" data-action="weapon-more">加载更多（剩余 ' + remaining + ' 件）</button>' :
        '<span>点击任意武器可看口径、可改配件大类与原型枪。</span>');
  }

  function weaponDetails(slug) {
    const row = recordForWeapon(slug);
    if (!row) return;
    const wished = isWeaponWishlisted(slug);
    const owned = Boolean(row.local);
    const inCmp = wComparison.has(slug);
    const personalSrc = personalWeaponPhoto(row.local, "full");
    const imgSrc = personalSrc || row.image;

    const stage = imgSrc
      ? '<div class="weapon-detail-stage"><img src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(row.nameZh) + '"></div>' +
        '<p class="photo-credit">' + (personalSrc ? '你的自拍游戏截图' :
          row.imageFromBase ? '暂缺该独特变体独立图，当前展示对应基础款外形作参考。' :
          'GTA VI 武器图鉴参考图 · Data: GTA Town（已本地离线封装）') + '</p>'
      : '<p class="dialog-copy media-missing">暂无站内武器参考图，你也可以在「我的枪械库」上传自己的游戏截图。</p>';

    const facts = [
      ["官方中文名", '<strong>' + escapeHtml(row.nameZh) + '</strong> · ' + escapeHtml(row.name)],
      ["武器分类", escapeHtml(row.classZh) + (row.slot && slotLabels[row.slot] ? ' · ' + slotLabels[row.slot] : '')],
      row.manufacturerZh ? ["游戏厂牌", escapeHtml(row.manufacturerZh) + (row.manufacturer !== row.manufacturerZh ? '（' + escapeHtml(row.manufacturer) + '）' : '')] : null,
      row.realLifeZh ? ["现实原型", '<strong>' + escapeHtml(row.realLifeZh) + '</strong>' + (row.realLife !== row.realLifeZh ? ' <span class="muted">(' + escapeHtml(row.realLife) + ')</span>' : '')] : null,
      row.caliber ? ["弹药口径", escapeHtml(row.caliber)] : null,
      row.fireMode ? ["射击模式", escapeHtml(row.fireMode)] : null,
      row.baseSlug ? ["对应基础款", '<button class="link-btn" data-action="weapon" data-id="' + row.baseSlug + '">' + escapeHtml(weapons.get(row.baseSlug)?.nameZh || row.baseName) + '</button>'] : null,
      ["获取方式", escapeHtml(row.acquireSafe)],
    ].filter(Boolean);

    const metricCards = quickKeys.map(k =>
      '<div class="metric"><span>' + metricDefs[k].label + '</span><strong>' + escapeHtml(formatMetric(row, k)) + '</strong></div>'
    ).join("");

    // Official attachments list (highlighting installed ones if owned)
    let attSection = "";
    if (row.attachments.length) {
      const savedAtts = row.local?.attachments || {};
      attSection = '<div class="field-set"><strong>可改装配件大类（共 ' + row.attachments.length + ' 类）</strong>' +
        '<div class="att-badges">' + row.attachments.map(cat => {
          const rec = savedAtts[cat];
          const isOn = Boolean(rec && (rec.on || rec.note));
          return '<span class="att-badge' + (isOn ? ' on' : '') + '">' +
            (isOn ? '✓ ' : '') + escapeHtml(cat) + (rec?.note ? '：' + escapeHtml(rec.note) : '') + '</span>';
        }).join("") + '</div></div>';
    } else if (row.isUnique) {
      attSection = '<p class="dialog-copy">该武器为固定涂装/固定参数独特变体，不支持武装国度配件改装。</p>';
    }

    // Personal armory summary if owned
    let personalHtml = "";
    if (owned) {
      const parts = [];
      if (row.local.storage) parts.push("存放位置：" + escapeHtml(row.local.storage));
      if (row.local.pricePaid != null) parts.push("实付入手价：" + money(row.local.pricePaid));
      personalHtml = '<div class="field-set"><strong>我的枪械库记录</strong>' +
        (parts.length ? '<p class="dialog-copy">' + parts.join(" · ") + '</p>' : '') +
        (row.local.note ? '<p class="details-note">' + escapeHtml(row.local.note) + '</p>' : '<p class="dialog-copy">还没有写手感备注，可点下方编辑补充配件与心得。</p>') +
        '</div>';
    }

    // Folded raw unlock note (strictly spoiler-protected)
    const rawUnlock = row.unlockRaw
      ? '<details class="spoiler-fold"><summary>展开上游原文获取说明（可能含章节/任务名剧透）</summary><p>' + escapeHtml(row.unlockRaw) + '</p></details>'
      : '';

    const actionBar = '<div class="dialog-actions">' +
      '<button class="btn' + (wished ? ' primary' : '') + '" data-action="weapon-wish-toggle" data-id="' + slug + '">' +
      icon("star") + (wished ? '已在心愿单' : '加入心愿单') + '</button>' +
      '<button class="btn' + (owned ? '' : ' primary') + '" data-action="' + (owned ? 'armory-edit' : 'armory-add') + '" data-id="' + slug + '">' +
      icon(owned ? "edit" : "plus") + (owned ? '编辑配件与记录' : '加入我的枪械库') + '</button>' +
      (canCompareWeapon(row)
        ? '<button class="btn" data-action="weapon-compare-toggle" data-id="' + slug + '">' +
          icon("compare") + (inCmp ? '移出对比' : '加入对比') + '</button>'
        : '<button class="btn" disabled title="展开剧情枪后可参与对比">' + icon("compare") + '展开剧情枪后可对比</button>') +
      (row.sourceUrl ? link(row.sourceUrl, "Data: GTA Town") : '') +
      '</div>';

    openDialog(row.nameZh + (row.nameZh !== row.name ? " · " + row.name : ""),
      stage +
      '<dl class="vehicle-facts">' + facts.map(([dt, dd]) => '<dt>' + dt + '</dt><dd>' + dd + '</dd>').join("") + '</dl>' +
      '<div class="metrics">' + metricCards + '</div>' +
      (B.renderLoreCard ? B.renderLoreCard(weaponLoreFor(row)) : '') +
      attSection + personalHtml + rawUnlock + actionBar);
  }

  function compareWeaponsDialog() {
    const rows = [...wComparison].map(recordForWeapon).filter(row => canCompareWeapon(row));
    if (rows.length < 2) {
      if (dialog.open) dialog.close();
      return;
    }
    const diffOnly = B.getCompareDiffOnly();
    const compareRows = [
      ["classZh", "武器分类", null],
      ["slot", "携带槽位", null],
      ["damage", "伤害（0–10）", "max"],
      ["accuracy", "精准（0–10）", "max"],
      ["range", "射程（0–10）", "max"],
      ["clipSize", "弹匣容量", "max"],
      ["price", "枪店参考价", "min"],
      ["attCount", "可改配件大类", "max"],
      ["fireMode", "射击模式", null],
      ["caliber", "弹药口径", null],
      ["realLifeZh", "现实原型", null],
      ["acquireSafe", "获取状态", null],
    ];

    const bodyHtml = compareRows.map(([key, label, bestMode]) => {
      const texts = rows.map(r => {
        if (key === "slot") return slotLabels[r.slot] || "—";
        if (Object.hasOwn(metricDefs, key)) return formatMetric(r, key);
        return r[key] || "—";
      });
      const nums = rows.map(r => typeof r[key] === "number" ? r[key] : null);
      const validNums = nums.filter(v => v != null);
      let bestVal = null;
      if (bestMode && validNums.length >= 2) {
        const distinct = new Set(validNums);
        if (distinct.size > 1) {
          bestVal = bestMode === "max" ? Math.max(...validNums) : Math.min(...validNums);
        }
      }
      const allSame = new Set(texts).size === 1;
      const cells = rows.map((r, i) => {
        const isBest = bestVal != null && nums[i] === bestVal;
        return '<td' + (isBest ? ' class="best-val"' : '') + '>' + escapeHtml(texts[i]) + '</td>';
      }).join("");
      return '<tr data-same="' + allSame + '"' + (allSame && diffOnly ? ' class="same-row-hidden"' : '') +
        '><th>' + label + '</th>' + cells + '</tr>';
    }).join("");

    const headCols = rows.map(r => {
      const img = personalWeaponPhoto(r.local) || r.image;
      const thumb = img
        ? '<button class="model-icon model-thumb weapon-thumb compare-photo" data-action="weapon" data-id="' + r.slug + '"><img src="' + escapeHtml(img) + '" alt=""></button>'
        : '<div class="compare-photo-missing">' + icon("weapon") + '</div>';
      return '<th>' + thumb +
        '<button class="model-title" data-action="weapon" data-id="' + r.slug + '">' + escapeHtml(r.nameZh) + '</button>' +
        (r.nameZh !== r.name ? '<span class="model-alias">' + escapeHtml(r.name) + '</span>' : '') +
        '<button class="link-btn" data-action="weapon-compare-toggle" data-id="' + r.slug + '">移出</button></th>';
    }).join("");

    openDialog("枪械并排对比（" + rows.length + " 把）",
      '<div class="compare-toolbar">' +
      '<label class="diff-toggle"><input id="compare-diff-only" type="checkbox"' + (diffOnly ? ' checked' : '') + '>仅看差异项</label>' +
      '<span class="muted">绿色高亮为当前组最优值（价格取更低）</span></div>' +
      '<div class="compare-scroll"><table class="compare-table"><thead><tr><th>维度</th>' + headCols + '</tr></thead><tbody>' +
      bodyHtml + '</tbody></table></div>' +
      '<div class="dialog-actions end"><button type="button" class="btn" data-action="weapon-compare-clear">清空对比</button>' +
      '<button type="button" class="btn primary" data-action="close">关闭</button></div>', true);
  }

  function toggleWeaponWishlist(slug, inDialog = false) {
    const latest = currentRecords();
    const list = latest.weaponWishlist ?? [];
    const exists = list.includes(slug);
    const weaponWishlist = exists ? list.filter(x => x !== slug) : [slug, ...list];
    if (saveRecords({...latest, weaponWishlist})) {
      if (inDialog && dialog.open) weaponDetails(slug);
      flash(exists ? "已移出枪械心愿单" : "已加入枪械心愿单");
    }
  }

  function addToArmory(slug) {
    const row = weapons.get(slug);
    const latest = currentRecords();
    if (!row) return;
    if ((latest.armory ?? []).some(r => r.id === slug)) {
      editArmory(slug);
      return;
    }
    const entry = {
      id: slug,
      name: row.nameZh || row.name,
      storage: row.slot === "sidearm" || row.slot === "longarm" ? "随身主力" : "",
      pricePaid: null,
      attachments: {},
      note: "",
      photo: "",
      updated: Date.now(),
    };
    if (saveRecords({...latest, armory: [entry, ...(latest.armory ?? [])]})) {
      if (dialog.open) weaponDetails(slug);
      flash("已加入我的枪械库，点编辑可勾选配件");
    }
  }

  function editArmory(slug) {
    const row = weapons.get(slug);
    const saved = (currentRecords().armory ?? []).find(r => r.id === slug);
    if (!row || !saved) return;

    let attBlock = "";
    if (row.attachments.length) {
      const savedAtts = saved.attachments || {};
      attBlock = '<div class="field-set"><strong>已装配件清单（按官方可改大类勾选，可选填具体型号/涂装）</strong>' +
        '<div class="att-grid">' + row.attachments.map((cat, idx) => {
          const rec = savedAtts[cat] || {on: false, note: ""};
          const checked = Boolean(rec.on);
          return '<div class="att-item' + (checked ? ' checked' : '') + '">' +
            '<label class="att-check"><input class="att-check-input" type="checkbox" name="att_on_' + idx + '"' +
            (checked ? ' checked' : '') + ' value="1"><span>' + escapeHtml(cat) + '</span></label>' +
            '<input class="att-note-input" type="text" name="att_note_' + idx + '" maxlength="80" value="' +
            escapeHtml(rec.note || "") + '" placeholder="型号/备注（选填）">' +
            '<input type="hidden" name="att_key_' + idx + '" value="' + escapeHtml(cat) + '">' +
            '</div>';
        }).join("") + '</div></div>';
    } else {
      attBlock = '<p class="dialog-copy">该武器为固定配置 / 不可改装，无配件改装项。</p>';
    }

    openDialog("编辑枪械库记录",
      '<form id="armory-form" class="stack" data-id="' + slug + '" data-att-count="' + row.attachments.length + '">' +
      '<p class="dialog-copy"><strong>' + escapeHtml(row.nameZh) + '</strong>' +
      (row.nameZh !== row.name ? ' · ' + escapeHtml(row.name) : '') + '</p>' +
      '<div class="two">' +
      field("存放状态", '<select name="storage">' + armoryStorageOptions.map(opt =>
        '<option value="' + opt + '"' + (saved.storage === opt ? ' selected' : '') + '>' + (opt || "未标注") + '</option>'
      ).join("") + '</select>') +
      field("实付入手价（$，选填）", '<input name="pricePaid" type="number" min="0" max="999999999" step="1" value="' +
        (saved.pricePaid ?? "") + '" placeholder="' + (row.price != null ? '参考价：' + row.price : '例如：2900') + '">') +
      '</div>' +
      attBlock +
      field("手感与使用备注（选填）", '<textarea name="note" maxlength="800" placeholder="例如：中距离点射极稳、装消音后潜行顺手">' +
        escapeHtml(saved.note) + '</textarea>') +
      screenshotField(saved.photo) +
      '<p class="inline-alert" role="alert" hidden></p>' +
      '<div class="dialog-actions end">' +
      '<button type="button" class="btn danger" data-action="armory-remove-confirm" data-id="' + slug + '">移出枪械库</button>' +
      '<button type="submit" class="btn primary">保存记录</button></div></form>',
      row.attachments.length > 0);
  }

  async function saveArmoryForm(form) {
    const slug = form.dataset.id;
    const values = new FormData(form);
    const photo = await optionalPhoto(form, values.get("photo"));
    if (photo === null || !form.isConnected) return;
    const latest = currentRecords();
    const old = (latest.armory ?? []).find(r => r.id === slug);
    if (!old) {
      if (photo) discardUnreferencedPhotos([photo]);
      formError(form, "这条枪械库记录已经被移除。");
      return;
    }
    const attCount = Number(form.dataset.attCount) || 0;
    const attachments = {};
    for (let i = 0; i < attCount; i++) {
      const k = cleanText(values.get("att_key_" + i), 32);
      if (!k) continue;
      const on = values.has("att_on_" + i);
      const note = cleanText(values.get("att_note_" + i), 80);
      if (on || note) attachments[k] = {on, note};
    }
    const storageVal = values.get("storage");
    const rawPrice = values.get("pricePaid");
    const pricePaid = rawPrice === "" ? null : Number(rawPrice);
    if (pricePaid != null && (!Number.isFinite(pricePaid) || pricePaid < 0 || pricePaid > 999_999_999)) {
      formError(form, "请输入有效的入手价金额。");
      return;
    }
    const next = {
      ...old,
      storage: armoryStorageOptions.includes(storageVal) ? storageVal : "",
      pricePaid,
      attachments,
      note: cleanText(values.get("note"), 800),
      photo: photo ?? (values.has("clearPhoto") ? "" : old.photo),
      updated: Date.now(),
    };
    if (saveRecords({...latest, armory: (latest.armory ?? []).map(r => r.id === slug ? next : r)})) {
      dialog.close();
      flash("枪械库记录已保存");
    } else {
      if (photo) discardUnreferencedPhotos([photo]);
      formError(form, "没有保存成功，之前的记录未改动。");
    }
  }

  function confirmRemoveArmory(slug) {
    openDialog("移出枪械库？",
      '<p class="dialog-copy">这把武器的存放状态、已勾选配件清单、实付价、备注与自拍截图会一并移除。</p>' +
      '<div class="dialog-actions end">' +
      '<button class="btn" data-action="armory-edit" data-id="' + slug + '">取消</button>' +
      '<button class="btn danger" data-action="armory-remove" data-id="' + slug + '">移出枪械库</button></div>');
  }

  function removeArmory(slug) {
    const latest = currentRecords();
    if (saveRecords({...latest, armory: (latest.armory ?? []).filter(r => r.id !== slug)})) {
      dialog.close();
      flash("已移出我的枪械库");
    }
  }

  function toggleWeaponCompare(slug, inDialog = false) {
    const target = weapons.get(slug);
    if (!canCompareWeapon(target)) {
      wComparison.delete(slug);
      renderWeapons();
      flash("当前已隐藏剧情枪，展开后才可加入对比");
      return;
    }
    if (wComparison.has(slug)) wComparison.delete(slug);
    else {
      if (wComparison.size >= 4) { flash("一次最多对比 4 把枪，请先取消一把。"); return; }
      wComparison.add(slug);
    }
    if (inDialog) {
      if (dialog.querySelector(".compare-table")) compareWeaponsDialog();
      else weaponDetails(slug);
    }
    renderWeapons();
    flash(wComparison.size ? "已选 " + wComparison.size + " 把枪供对比" : "已取消对比选择");
  }

  const weaponActions = {
    "weapon-filter": id => { wCategory = id; wPageLimit = wBatch; renderWeapons(); },
    "weapon-variant": id => { wVariant = id; wPageLimit = wBatch; renderWeapons(); },
    "weapon-slot": id => { wSlot = id; wPageLimit = wBatch; renderWeapons(); },
    "weapon-cinema-toggle": () => { wCinemaOnly = !wCinemaOnly; wPageLimit = wBatch; renderWeapons(); },
    "weapon-spoiler-toggle": () => {
      showSpoilers = !showSpoilers;
      if (!showSpoilers) {
        for (const s of [...wComparison]) {
          if (weapons.get(s)?.spoiler) wComparison.delete(s);
        }
      }
      wPageLimit = wBatch;
      renderWeapons();
    },
    "weapon-reset-filters": () => {
      wCategory = "all";
      wVariant = "all";
      wSlot = "all";
      wCinemaOnly = false;
      $("weapon-search").value = "";
      $("weapon-collection-filter").value = "all";
      wPageLimit = wBatch;
      renderWeapons();
    },
    "weapon-layout": id => { B.setLayout(id); renderWeapons(); },
    "armory-tab": id => {
      armoryTab = id;
      wCategory = "all";
      wVariant = "all";
      wSlot = "all";
      wCinemaOnly = false;
      wPageLimit = wBatch;
      renderWeapons();
    },
    "weapon-more": () => { wPageLimit += wBatch; renderWeapons(); },
    "weapon-sort-by": id => setWeaponSort(id, wSort === id),
    "weapon-sort-direction": () => setWeaponSort(wSort, true),
    weapon: id => weaponDetails(id),
    "weapon-wish-toggle": (id, btn) => toggleWeaponWishlist(id, dialog.contains(btn)),
    "armory-add": id => addToArmory(id),
    "armory-edit": id => editArmory(id),
    "armory-remove-confirm": id => confirmRemoveArmory(id),
    "armory-remove": id => removeArmory(id),
    "weapon-compare-toggle": (id, btn) => toggleWeaponCompare(id, dialog.contains(btn)),
    "weapon-compare-open": () => compareWeaponsDialog(),
    "weapon-compare-clear": () => { wComparison.clear(); renderWeapons(); dialog.close(); flash("已清空枪械对比"); },
  };

  $("weapon-search").addEventListener("input", () => { wPageLimit = wBatch; renderWeapons(); });
  $("weapon-sort").addEventListener("change", e => setWeaponSort(e.target.value));
  $("weapon-collection-filter").addEventListener("change", () => { wPageLimit = wBatch; renderWeapons(); });

  window.NG_WEAPONS_UI = {
    onView(view, changed) {
      if (changed) {
        wCategory = "all";
        wVariant = "all";
        wSlot = "all";
        wCinemaOnly = false;
        wPageLimit = wBatch;
        $("weapon-search").value = "";
        $("weapon-collection-filter").value = "all";
        wSort = "default";
        wAsc = true;
        $("weapon-sort").value = "default";
      }
      const isArmory = view === "armory";
      $("weapon-title").textContent = isArmory ? "我的枪械库" : "枪械图鉴";
      $("weapon-subtitle").textContent = isArmory
        ? "管理已入库枪械与心愿单，记录随身/后备箱存放状态、配件改装与实战手感。"
        : "共 " + weapons.size + " 件（" + baseWeapons.size + " 常规基础 + " + uniqueWeapons.size + " 独特变体），默认隐藏 " + spoilerCount + " 把剧情剧透枪。";
      $("weapon-icon").innerHTML = icon(isArmory ? "armory" : "weapon");
      renderWeapons();
    },
    render: renderWeapons,
    handleAction(action, id, button) {
      if (!Object.hasOwn(weaponActions, action)) return false;
      weaponActions[action](id, button);
      return true;
    },
    saveArmoryForm,
  };

  // If page opened directly on #weapons or #armory, render immediately
  if (B.getView() === "weapons" || B.getView() === "armory") {
    B.syncView();
  }
})();
