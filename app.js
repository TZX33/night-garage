import {
  configs, escapeHtml as e, imageMarkup, detailPath, cardSizes, formatMetric, makeSearchMatcher, weaponSearchAliases,
} from "./catalog-shared.mjs";

const BATCH = 20;
const SESSION_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const indexes = new Map();
const documents = new Map();
const selections = {vehicles: new Set(), weapons: new Set()};
const selectionNames = {vehicles: new Map(), weapons: new Map()};
const differenceOnly = {vehicles: false, weapons: false};
const layout = {vehicles: "gallery", weapons: "gallery"};
const dialog = document.getElementById("dialog");
const dialogTitle = document.getElementById("dialog-title");
const dialogBody = document.getElementById("dialog-body");
const backToTopBtn = document.getElementById("back-to-top");
let main = document.getElementById("workspace");
let currentUrl = new URL(location.href);
let catalog;
let cultureState = null;
let navigation = 0;
let routeSeq = 1;
let currentRouteId = 1;
let currentFrom = null;
let inPageHashDepth = 0;
let toastTimer;
let compareType;
let demoObserver;
let activeDemoRaf = 0;

if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const byId = id => document.getElementById(id);
const catalogType = () => main.dataset.kind || main.dataset.page;
const selection = () => selections[catalogType()];

function unpackIndex({columns, metrics, rows}) {
  return rows.map(values => {
    const row = Object.fromEntries(columns.map((key, i) => [key, values[i]]).filter(([, value]) => value != null));
    row.metrics = Object.fromEntries(metrics.map((key, i) => [key, row.metrics[i]]).filter(([, value]) => value != null));
    return row;
  });
}

function getIndex(node) {
  const path = node.dataset.index;
  if (!indexes.has(path)) {
    const request = fetch(path).then(response => {
      if (!response.ok) throw new Error("图鉴资料未能载入");
      return response.json();
    }).then(unpackIndex).catch(error => {
      indexes.delete(path);
      throw error;
    });
    indexes.set(path, request);
  }
  return indexes.get(path);
}

function chip(label, action, value, active) {
  return `<button class="chip" data-action="${action}" data-id="${e(value)}" aria-pressed="${active}">${e(label)}</button>`;
}

function sortOptions(config) {
  return config.sorts.map(([group, options]) => `<optgroup label="${e(group)}">${options.map(option => {
    const [key, label] = Array.isArray(option) ? option : [option, config.metrics[option].full];
    return `<option value="${e(key)}">${e(label)}</option>`;
  }).join("")}</optgroup>`).join("");
}

function ensureCompareDock() {
  let dock = document.getElementById("compare-dock");
  if (!dock) {
    dock = document.createElement("aside");
    dock.id = "compare-dock";
    dock.className = "compare-dock";
    dock.setAttribute("aria-label", "快捷对比托盘");
    dock.hidden = true;
    document.body.append(dock);
  }
  return dock;
}

function syncDockHeight() {
  const dock = document.getElementById("compare-dock");
  if (!dock || dock.hidden) {
    document.documentElement.style.setProperty("--dock-height", "0px");
    return;
  }
  const height = Math.ceil(dock.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--dock-height", `${height + 16}px`);
}

function renderCompareDock() {
  const dock = ensureCompareDock();
  const type = catalogType();
  const chosen = selections[type];
  if (!chosen || chosen.size === 0) {
    dock.hidden = true;
    dock.innerHTML = "";
    document.body.classList.remove("has-compare-dock");
    syncDockHeight();
    return;
  }
  const namesMap = selectionNames[type];
  const pills = [...chosen].map(slug =>
    `<span class="dock-pill"><span>${e(namesMap.get(slug) || slug)}</span>` +
    `<button type="button" data-action="dock-remove" data-id="${e(slug)}" aria-label="移出 ${e(namesMap.get(slug) || slug)}">×</button></span>`
  ).join("");
  dock.innerHTML =
    `<div class="dock-inner">` +
      `<div class="dock-pills">${pills}</div>` +
      `<div class="dock-actions">` +
        `<button type="button" class="btn small primary" data-action="compare-open" aria-label="打开当前对比"${chosen.size < 2 ? " disabled" : ""}>立即对比 ${chosen.size}/4</button>` +
        `<button type="button" class="chip" data-action="compare-clear" aria-label="清空当前对比">清空</button>` +
      `</div>` +
    `</div>`;
  dock.hidden = false;
  document.body.classList.add("has-compare-dock");
  requestAnimationFrame(syncDockHeight);
}

function setCompareButtons() {
  const chosen = selection();
  if (!chosen) {
    renderCompareDock();
    return;
  }
  main.querySelectorAll("[data-compare-count]").forEach(node => { node.textContent = chosen.size; });
  main.querySelectorAll('[data-action="compare-open"]').forEach(button => { button.disabled = chosen.size < 2; });
  main.querySelectorAll('[data-action="compare-toggle"]').forEach(button => {
    const active = chosen.has(button.dataset.id);
    button.setAttribute("aria-pressed", active);
    button.setAttribute("aria-label", (active ? "移出对比：" : "加入对比：") + button.dataset.name);
    button.textContent = active ? "已对比" : "加入对比";
  });
  renderCompareDock();
}

function compareButton(row) {
  return `<button type="button" class="chip compare-toggle" data-action="compare-toggle" data-id="${e(row.slug)}" data-name="${e(row.zh)}" aria-pressed="false">加入对比</button>`;
}

// List cards render image as a direct detail link, plus delegated whole-card click on the article.
function cardVisual(row, type, img, priority, sizes) {
  const path = detailPath(type, row.slug);
  if (!img) return `<a class="card-art empty-art" data-route href="${path}" tabindex="-1">${e(row.imageStatus || "暂无游戏图")}</a>`;
  return `<a class="card-art${type === "weapons" ? " weapon-art" : ""}" data-route href="${path}" tabindex="-1" aria-hidden="true">${imageMarkup(img, "", sizes, priority)}</a>`;
}

// Comparison dialog thumbnails still open in-page zoom with a "返回对比" button.
function compareVisual(row, type, img, sizes) {
  if (!img) return "";
  const [original, width, height] = img;
  return `<a class="card-art${type === "weapons" ? " weapon-art" : ""}" href="${e(original)}" data-original data-name="${e(row.zh)}" data-width="${width}" data-height="${height}" aria-label="放大查看：${e(row.zh)}">${imageMarkup(img, "", sizes, "lazy")}</a>`;
}

function priceOrMetric(type, row, key) {
  return row.prices?.[key] || formatMetric(type, row, key);
}

function renderRow(state, row, i) {
  const {type, config, order} = state;
  const isTable = layout[type] === "table";
  const priority = i === 0 ? "high" : i === 1 ? "eager" : "lazy";
  const movie = row.movies?.[0];
  const leadCopy = row.hook || row.prototype;
  const summary = [leadCopy, movie ? `《${movie}》` : ""].filter(Boolean).join(" · ");
  const path = detailPath(type, row.slug);
  const names = `<a class="model-title" data-route href="${path}">${e(row.listZh || row.zh)}</a>` +
    (row.zh !== row.name ? `<span class="model-alias">${e(row.listEn || row.name)}</span>` : "");
  const metrics = (isTable ? config.table : config.metrics[order] ? [order] : []).map(key =>
    `<span class="catalog-value"><span>${e(config.metrics[key].label)}</span> ${e(priceOrMetric(type, row, key))}</span>`).join("");

  return `<article class="catalog-row${row.unique ? " is-standout" : ""}${row.movies?.length ? " is-cinema" : ""}" data-card-slug="${e(row.slug)}" data-card-href="${path}">
    ${cardVisual(row, type, row.media, priority, isTable ? "82px" : cardSizes)}
    <div class="catalog-identity">${names}
      <p class="catalog-meta">${e(row.classLabel)}${row.unique ? ' · <span class="catalog-variant">' + e(row.variant || config.unique) + "</span>" : ""}${row.appearanceCount ? ` · <span class="catalog-trim-note">${row.appearanceCount} 套原厂外观</span>` : ""}</p>
      ${summary ? `<p class="catalog-highlight">${e(summary)}</p>` : ""}
    </div>
    ${metrics ? '<div class="catalog-values">' + metrics + '</div>' : ""}
    <div class="catalog-actions">${compareButton(row)}</div>
  </article>`;
}

function compareRowsByOrder(a, b, order, ascending) {
  const dir = ascending ? 1 : -1;
  const chineseKey = row => (row.listZh || row.zh).replace(/^['’]\d+\s*/, "").replace(/^[\p{P}\p{S}\s]+/u, "");
  const nameOrder = chineseKey(a).localeCompare(chineseKey(b), "zh-CN", {numeric: true, sensitivity: "base"});
  if (order === "default") {
    const rank = row => row.defaultRank ?? (Number(Boolean(row.unique)) + (["melee", "throwable", "equipment"].includes(row.category) ? 2 : 0));
    return (rank(a) - rank(b) || nameOrder) * dir;
  }
  if (order === "nameZh") return nameOrder * dir;
  if (order === "nameEn") return a.name.replace(/^'\d+ /, "").localeCompare(b.name.replace(/^'\d+ /, ""), "en", {numeric: true, sensitivity: "base"}) * dir;
  const aValue = a.metrics[order];
  const bValue = b.metrics[order];
  const hasA = typeof aValue === "number";
  const hasB = typeof bValue === "number";
  if (hasA !== hasB) return hasA ? -1 : 1;
  const numberOrder = hasA ? (aValue - bValue) * dir : 0;
  const lowPriceOrder = order === "saleValue" && a.saleValueLow != null && b.saleValueLow != null ?
    (a.saleValueLow - b.saleValueLow) * dir : 0;
  return numberOrder || lowPriceOrder || nameOrder;
}

function matchingRows(state) {
  const {type, rows, query, brand, movie, family, category, variant, cinema, slot, order, ascending} = state;
  const matches = makeSearchMatcher(query, type === "weapons" ? weaponSearchAliases : [["研磨", "炎魔"], ["岩魔", "炎魔"]]);
  return rows.filter(row => {
    if (category !== "all" && row.category !== category) return false;
    if (variant !== "all" && Boolean(row.unique) !== (variant === "unique")) return false;
    if (slot !== "all" && row.slotKey !== slot) return false;
    if (brand && row.brand !== brand) return false;
    if (movie && !row.movies?.includes(movie)) return false;
    if (family && row.slug !== family && row.baseSlug !== family) return false;
    if (cinema && !row.movies?.length) return false;
    return matches([row.name, row.zh, row.classLabel, row.brand, row.brandZh, row.prototype, row.search].filter(Boolean).join(" "),
      [row.movies?.join(" "), row.cultureSearch].filter(Boolean).join(" "));
  }).sort((a, b) => compareRowsByOrder(a, b, order, ascending));
}

function renderCatalog() {
  const state = catalog;
  const {type, config, category, variant, cinema, slot, order, ascending, limit} = state;
  const rows = matchingRows(state);
  const shown = rows.slice(0, limit);
  byId("catalog-categories").innerHTML = config.categories.map(([value, label]) =>
    chip(label, "category", value, category === value)).join("");
  const options = [
    chip("图鉴", "layout", "gallery", layout[type] === "gallery"), chip("参数表", "layout", "table", layout[type] === "table"),
    '<span class="view-divider" aria-hidden="true"></span>',
    chip("全部版本", "variant", "all", variant === "all"), chip(config.standard, "variant", "standard", variant === "standard"),
    chip(config.unique, "variant", "unique", variant === "unique"), chip("影视关联", "cinema", "toggle", cinema),
  ];
  if (type === "weapons") {
    options.push('<span class="view-divider" aria-hidden="true"></span>',
      chip("不限槽位", "slot", "all", slot === "all"), chip("副武器", "slot", "sidearm", slot === "sidearm"),
      chip("长枪", "slot", "longarm", slot === "longarm"));
  }
  byId("catalog-controls").innerHTML = options.join("");
  const byName = ["default", "nameZh", "nameEn"].includes(order);
  const direction = main.querySelector('[data-action="sort-direction"]');
  direction.textContent = byName ? (ascending ? "A–Z" : "Z–A") : (ascending ? "升序" : "降序");
  byId("catalog-sort").value = order;
  const filter = state.brand || (state.movie ? "《" + state.movie + "》" : "") ||
    (state.family ? "同系列 · " + (state.rows.find(row => row.slug === state.family)?.zh || state.family) : "");
  byId("catalog-summary").innerHTML = `<strong>${rows.length} ${config.noun}</strong>` +
    (filter ? `<span>筛选：${e(filter)}</span><button class="link-btn" data-action="reset">清除筛选</button>` : "") +
    '<div class="quick-sort" role="group" aria-label="按指标排序">' +
    config.quick.map(key => chip(config.metrics[key].label, "order", key, order === key)).join("") + '</div>';
  const list = byId("catalog-list");
  list.className = layout[type] === "table" ? "catalog-table" : "catalog-grid";
  list.innerHTML = shown.length ? shown.map((row, i) => renderRow(state, row, i)).join("") :
    '<p class="empty-state">没有找到符合条件的条目。试试中英文名、原型名，或放宽筛选。</p>';
  list.removeAttribute("aria-busy");
  const footer = byId("catalog-footer");
  footer.hidden = rows.length <= shown.length;
  footer.innerHTML = footer.hidden ? "" :
    `<span>已显示 ${shown.length} / ${rows.length}</span><button class="btn small" data-action="more">显示更多</button>`;
  setCompareButtons();
}

// =========================================================================
// Culture Page Controllers (Compare Auto-Demo, Brands & Movies Pagination)
// =========================================================================

function cancelAutoDemo() {
  if (activeDemoRaf) {
    cancelAnimationFrame(activeDemoRaf);
    activeDemoRaf = 0;
  }
}

function dismissSliderHint(slider) {
  slider?.classList.add("has-interacted");
  cancelAutoDemo();
}

function runSliderAutoDemo(slider) {
  if (!slider || slider.dataset.demoDone === "1") return;
  if (slider.dataset.compareMode !== "slider") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  slider.dataset.demoDone = "1";
  const start = performance.now();
  const duration = 1350;
  const step = now => {
    if (!slider.isConnected || slider.classList.contains("has-interacted") || slider.dataset.compareMode !== "slider") {
      activeDemoRaf = 0;
      return;
    }
    const t = Math.min(1, (now - start) / duration);
    // Smooth sine sweep: 50 -> 28 -> 72 -> 50
    const split = 50 - Math.sin(t * Math.PI * 2) * 22 * (1 - t * 0.15);
    slider.style.setProperty("--split", split.toFixed(1) + "%");
    const range = slider.querySelector(".ba-range");
    if (range) range.value = String(Math.round(split));
    if (t < 1) activeDemoRaf = requestAnimationFrame(step);
    else {
      slider.style.setProperty("--split", "50%");
      if (range) range.value = "50";
      activeDemoRaf = 0;
    }
  };
  activeDemoRaf = requestAnimationFrame(step);
}

function observeAutoDemo() {
  cancelAutoDemo();
  if (demoObserver) {
    demoObserver.disconnect();
    demoObserver = null;
  }
  const targets = [...main.querySelectorAll('[data-ba-slider][data-ba-autodemo="true"]')];
  if (!targets.length) return;
  if (!("IntersectionObserver" in window)) {
    runSliderAutoDemo(targets[0]);
    return;
  }
  demoObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
        runSliderAutoDemo(entry.target);
        demoObserver?.unobserve(entry.target);
      }
    }
  }, {threshold: [0.35]});
  targets.forEach(node => demoObserver.observe(node));
}

function setCompareMode(slider, mode) {
  if (!slider) return;
  cancelAutoDemo();
  slider.dataset.compareMode = mode;
  slider.querySelectorAll('[data-action="ba-layout"]').forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
  });
  const sliderPane = slider.querySelector(".ba-slider-pane");
  const sidePane = slider.querySelector(".ba-side-pane");
  if (sliderPane) sliderPane.hidden = mode !== "slider";
  if (sidePane) sidePane.hidden = mode !== "side";
}

function activateComparePanel(slug, {scrollToStage = false} = {}) {
  const panels = [...main.querySelectorAll("[data-slider-panel]")];
  if (!panels.length) return;
  const target = panels.find(p => p.dataset.sliderPanel === slug) || panels[0];
  const activeSlug = target.dataset.sliderPanel;
  const activeIdx = Number(target.dataset.sliderIdx || 0);
  if (cultureState) cultureState.sliderSlug = activeSlug;

  panels.forEach(panel => {
    const active = panel === target;
    panel.hidden = !active;
    if (active) {
      const tpl = panel.querySelector("template");
      if (tpl) tpl.replaceWith(tpl.content);
    }
  });
  const strip = main.querySelector(".slider-strip");
  main.querySelectorAll('[data-action="slider-pick"]').forEach(btn => {
    const active = btn.dataset.id === activeSlug;
    btn.setAttribute("aria-pressed", String(active));
    if (active && strip) {
      const left = Math.max(0, btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2);
      strip.scrollTo({left, behavior: "smooth"});
    }
  });
  const titleEl = byId("compare-current-title");
  const counterEl = byId("compare-counter");
  if (titleEl) titleEl.textContent = target.dataset.sliderTitle || activeSlug;
  if (counterEl) counterEl.textContent = `${activeIdx + 1} / ${panels.length}`;
  if (scrollToStage) {
    const pager = main.querySelector(".compare-pager");
    if (pager) pager.scrollIntoView({behavior: "smooth", block: "start"});
  }
}

function stepComparePanel(dir) {
  const panels = [...main.querySelectorAll("[data-slider-panel]")];
  if (!panels.length) return;
  const currentIdx = Math.max(0, panels.findIndex(p => !p.hidden));
  const nextIdx = (currentIdx + dir + panels.length) % panels.length;
  activateComparePanel(panels[nextIdx].dataset.sliderPanel);
}

function applyBrandList() {
  const wall = byId("brand-wall");
  if (!wall || !cultureState) return;
  const {brandQuery = "", brandKind = "all", brandRegion = "全部", brandLimit = 18} = cultureState;
  const featuredPanel = byId("featured-brands-strip");
  if (featuredPanel) featuredPanel.hidden = Boolean(brandQuery || brandKind !== "all" || brandRegion !== "全部");

  const matcher = makeSearchMatcher(brandQuery);
  const tiles = [...wall.querySelectorAll(".brand-tile")];
  const matched = tiles.filter(tile => {
    const okKind = brandKind === "all" || tile.dataset.brandKind === brandKind;
    const okRegion = brandRegion === "全部" || tile.dataset.brandRegion === brandRegion;
    const okQuery = !brandQuery || matcher(tile.dataset.brandSearch || "");
    return okKind && okRegion && okQuery;
  });
  const matchedSet = new Set(matched.slice(0, brandLimit));
  tiles.forEach(tile => { tile.hidden = !matchedSet.has(tile); });

  const countEl = byId("brand-match-count");
  if (countEl) countEl.textContent = matched.length ? `匹配 ${matched.length} 家厂牌` : "没有找到匹配厂牌";

  let empty = wall.querySelector(".empty-state");
  if (!matched.length) {
    if (!empty) {
      empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "没有找到符合条件的厂牌，试试输入英文厂名或现实大厂名（如 Ferrari / Porsche / Grotti）。";
      wall.append(empty);
    }
  } else if (empty) {
    empty.remove();
  }

  const pager = byId("brand-pager");
  if (pager) {
    const shownCount = Math.min(matched.length, brandLimit);
    pager.hidden = matched.length <= shownCount;
    pager.innerHTML = pager.hidden ? "" :
      `<span>已显示 ${shownCount} / ${matched.length} 家</span><button type="button" class="btn small" data-action="brand-more">显示更多厂牌</button>`;
  }
}

function applyMovieList() {
  const grid = byId("movie-grid");
  if (!grid || !cultureState) return;
  const {movieQuery = "", movieFilter = "all", movieLimit = 18} = cultureState;
  const matcher = makeSearchMatcher(movieQuery);
  const cards = [...grid.querySelectorAll(".movie-card")];
  const matched = cards.filter(card => {
    const levels = (card.dataset.movieLevels || "").split("|");
    const okFilter = movieFilter === "all" ||
      (movieFilter === "cross" ? card.dataset.movieCross === "1" : levels.includes(movieFilter));
    const okQuery = !movieQuery || matcher(card.dataset.movieSearch || "");
    return okFilter && okQuery;
  });
  const visibleSet = new Set(matched.slice(0, movieLimit));
  cards.forEach(card => { card.hidden = !visibleSet.has(card); });

  const countEl = byId("movie-match-count");
  if (countEl) countEl.textContent = matched.length ? `匹配 ${matched.length} 部作品` : "没有找到匹配的影视作品";

  let empty = grid.querySelector(".empty-state");
  if (!matched.length) {
    if (!empty) {
      empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "没有找到匹配的影视作品，试试片名关键字或切换证据等级筛选。";
      grid.append(empty);
    }
  } else if (empty) {
    empty.remove();
  }

  const pager = byId("movie-pager");
  if (pager) {
    const shownCount = Math.min(matched.length, movieLimit);
    pager.hidden = matched.length <= shownCount;
    pager.innerHTML = pager.hidden ? "" :
      `<span>已显示 ${shownCount} / ${matched.length} 部</span><button type="button" class="btn small" data-action="movie-more">显示更多作品</button>`;
  }
}

function applyCollectionPagination() {
  const grid = byId("collection-grid");
  const pager = byId("collection-pager");
  if (!grid || !pager || !cultureState) return;
  const cards = [...grid.querySelectorAll(".exhibit-card")];
  const limit = cultureState.collectionLimit || 24;
  cards.forEach((card, idx) => { card.hidden = idx >= limit; });
  const shown = Math.min(cards.length, limit);
  pager.hidden = cards.length <= shown;
  pager.innerHTML = pager.hidden ? "" :
    `<span>已显示 ${shown} / ${cards.length} 款</span><button type="button" class="btn small" data-action="collection-more">显示更多条目</button>`;
}

// =========================================================================
// History Snapshot & Unified Back Restoration
// =========================================================================

function currentPageLabel() {
  const page = main.dataset.page;
  if (page === "vehicles") return "查车";
  if (page === "weapons") return "枪械道具";
  if (page === "culture") {
    const custom = main.dataset.cultureLabel;
    if (custom) return custom;
    const view = main.dataset.cultureView;
    if (view === "themes") return "专题故事";
    if (view === "compare") return "游戏与现实";
    if (view === "brands") return "厂牌彩蛋";
    if (view === "movies") return "影视名场面";
    return "夜航文化志";
  }
  return main.querySelector("h1")?.textContent?.trim() || "上一页";
}

function currentNavHref() {
  const active = document.querySelector('.nav a[aria-current="page"]');
  if (active) return active.getAttribute("href");
  const type = catalogType();
  return configs[type]?.path || "/culture/";
}

function captureAnchor() {
  const topOffset = (document.getElementById("site-top")?.getBoundingClientRect().height || 54) + 8;
  const candidates = main.querySelectorAll("[data-card-slug], [data-brand-slug], [data-movie-slug]");
  for (const el of candidates) {
    if (el.hidden) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom > topOffset) {
      if (el.dataset.cardSlug) return {attr: "data-card-slug", val: el.dataset.cardSlug, top: rect.top, width: Math.round(rect.width)};
      if (el.dataset.brandSlug) return {attr: "data-brand-slug", val: el.dataset.brandSlug, top: rect.top, width: Math.round(rect.width)};
      if (el.dataset.movieSlug) return {attr: "data-movie-slug", val: el.dataset.movieSlug, top: rect.top, width: Math.round(rect.width)};
    }
  }
  return null;
}

function captureSnapshot() {
  const snapshot = {
    scroll: window.scrollY,
    vw: window.innerWidth,
    anchor: captureAnchor(),
  };
  if (catalog) {
    const {type, config, rows, ...filters} = catalog;
    snapshot.filters = {...filters, layout: layout[type]};
  }
  if (cultureState) {
    const saved = {...cultureState};
    const activePanel = main.querySelector(".slider-panel:not([hidden]) [data-ba-slider]");
    if (activePanel) {
      saved.compareMode = activePanel.dataset.compareMode || "slider";
      saved.split = activePanel.querySelector(".ba-range")?.value || "50";
      saved.hotspotIdx = activePanel.querySelector('.hotspot-pill[aria-pressed="true"]')?.dataset.idx || "0";
      saved.demoDone = activePanel.dataset.demoDone === "1" || activePanel.classList.contains("has-interacted");
    }
    snapshot.culture = saved;
  }
  return snapshot;
}

function restorePosition(snapshot) {
  if (!snapshot) {
    window.scrollTo({top: 0, behavior: "instant"});
    return;
  }
  if (snapshot.anchor) {
    const el = main.querySelector(`[${snapshot.anchor.attr}="${CSS.escape(snapshot.anchor.val)}"]`);
    if (el && !el.hidden) {
      const rect = el.getBoundingClientRect();
      const layoutChanged = Math.abs(Math.round(rect.width) - (snapshot.anchor.width || Math.round(rect.width))) > 2 ||
        Math.abs(window.innerWidth - (snapshot.vw || window.innerWidth)) > 2;
      if (layoutChanged) {
        window.scrollTo({top: Math.max(0, window.scrollY + rect.top - snapshot.anchor.top), behavior: "instant"});
        return;
      }
    }
  }
  window.scrollTo({top: snapshot.scroll || 0, behavior: "instant"});
}

function updateSmartBackLinks() {
  const state = history.state;
  if (state?.sessionId === SESSION_ID && state?.from?.label) {
    currentFrom = state.from;
  } else if (state?.sessionId === SESSION_ID && !state?.from) {
    currentFrom = null;
  }
  const hasTrustedSource = Boolean(currentFrom?.label);
  main.querySelectorAll('[data-action="smart-back"]').forEach(link => {
    if (hasTrustedSource) {
      link.textContent = "← 返回" + currentFrom.label;
      link.dataset.canBack = "true";
    } else {
      link.textContent = "← " + (link.dataset.fallbackLabel || "返回");
      link.dataset.canBack = "false";
    }
  });
}

function updateTopNavHighlight(url) {
  const fromNav = currentFrom?.navHref || null;
  let active;
  if (url.pathname.startsWith("/culture")) active = "/culture/";
  else if (main.dataset.page === "detail" && fromNav === "/culture/") active = "/culture/";
  else active = configs[catalogType()]?.path || "/culture/";

  document.querySelectorAll(".nav a").forEach(link => {
    if (link.getAttribute("href") === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function updateScrollUi() {
  const y = window.scrollY;
  document.body.classList.toggle("is-scrolled", y > 12);
  if (backToTopBtn) {
    const editing = document.activeElement?.matches("input, textarea, select");
    const threshold = Math.max(420, window.innerHeight * 0.72);
    backToTopBtn.hidden = y < threshold || dialog.open || Boolean(editing);
  }
}

async function mount(url, focus = false, snapshot = null) {
  const node = main;
  const page = node.dataset.page;
  const config = configs[page];
  catalog = null;
  cultureState = null;

  const rootHero = node.querySelector("#root-hero");
  if (rootHero) rootHero.replaceWith(rootHero.content);
  if (focus) {
    node.tabIndex = -1;
    node.focus({preventScroll: true});
  }
  updateSmartBackLinks();
  updateTopNavHighlight(url);
  setCompareButtons();

  if (page === "culture") {
    const saved = snapshot?.culture ?? {};
    const view = node.dataset.cultureView;
    if (view === "brands") {
      cultureState = {
        brandQuery: saved.brandQuery || "",
        brandKind: saved.brandKind || "all",
        brandRegion: saved.brandRegion || "全部",
        brandLimit: saved.brandLimit || 18,
      };
      const input = byId("brand-search");
      if (input) input.value = cultureState.brandQuery;
      node.querySelectorAll('[data-action="brand-kind"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === cultureState.brandKind)));
      node.querySelectorAll('[data-action="brand-region"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === cultureState.brandRegion)));
      applyBrandList();
    } else if (view === "movies") {
      cultureState = {
        movieQuery: saved.movieQuery || "",
        movieFilter: saved.movieFilter || "all",
        movieLimit: saved.movieLimit || 18,
      };
      const input = byId("movie-search");
      if (input) input.value = cultureState.movieQuery;
      node.querySelectorAll('[data-action="movie-filter"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === cultureState.movieFilter)));
      applyMovieList();
    } else if (view === "brand-detail") {
      cultureState = {collectionLimit: saved.collectionLimit || 24};
      applyCollectionPagination();
    } else if (view === "compare") {
      cultureState = {sliderSlug: saved.sliderSlug || ""};
      if (cultureState.sliderSlug) activateComparePanel(cultureState.sliderSlug);
      const activeSlider = node.querySelector(".slider-panel:not([hidden]) [data-ba-slider]");
      if (activeSlider && saved.compareMode) {
        setCompareMode(activeSlider, saved.compareMode);
        if (saved.split != null) updateBaSlider(activeSlider, saved.split);
        if (saved.demoDone) {
          activeSlider.dataset.demoDone = "1";
          activeSlider.classList.add("has-interacted");
        }
        if (saved.hotspotIdx != null) {
          activeSlider.querySelectorAll('[data-action="hotspot-select"]').forEach(btn =>
            btn.setAttribute("aria-pressed", String(btn.dataset.idx === String(saved.hotspotIdx))));
          activeSlider.querySelectorAll("[data-hotspot-note]").forEach(note => {
            note.hidden = note.dataset.hotspotNote !== String(saved.hotspotIdx);
          });
        }
      }
      observeAutoDemo();
    }
    updateScrollUi();
    return;
  }

  if (page === "detail") {
    observeAutoDemo();
    updateScrollUi();
    return;
  }

  if (!config) {
    updateScrollUi();
    return;
  }

  try {
    const rows = await getIndex(node);
    if (main !== node) return;
    const params = url.searchParams;
    const savedFilters = snapshot?.filters ?? null;
    if (savedFilters?.layout) layout[page] = savedFilters.layout;
    catalog = {
      type: page, config, rows,
      query: params.get("q")?.slice(0, 100) || "", brand: params.get("brand") || "",
      movie: params.get("movie") || "", family: params.get("family") || "",
      category: "all", variant: "all", slot: "all", cinema: false,
      order: config.defaultSort, ascending: true, limit: BATCH,
      ...(savedFilters || {}),
    };
    byId("catalog-search").value = catalog.query;
    byId("catalog-sort").innerHTML = sortOptions(config);
    renderCatalog();
    updateScrollUi();
  } catch {
    if (main !== node) return;
    const list = byId("catalog-list");
    list.removeAttribute("aria-busy");
    list.innerHTML = '<div class="empty-state"><strong>图鉴暂时没能载入</strong><button class="link-btn" data-action="retry">重新载入</button></div>';
  }
}

function showError() {
  flash("资料暂时没能载入，请重试。");
}

function flash(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
}

function openDialog(title, content, css) {
  dialog.className = css;
  dialogTitle.textContent = title;
  dialogBody.innerHTML = content;
  if (!dialog.open) dialog.showModal();
  updateScrollUi();
}

function openOriginal(link) {
  const name = link.dataset.name || "高清大图";
  const dimensions = link.dataset.width && link.dataset.height ?
    ` width="${e(link.dataset.width)}" height="${e(link.dataset.height)}"` : "";
  const fromComparison = dialog.open && Boolean(compareType);
  compareType = undefined;
  openDialog(name + " · 高清大图",
    `<img class="original-image" src="${e(link.getAttribute("href"))}" alt="${e(name)}"${dimensions}>` +
    (fromComparison ? '<div class="dialog-actions end"><button class="btn small" data-action="compare-open">返回对比</button></div>' : ""),
    "wide original-dialog");
}

async function openComparison() {
  const node = main;
  const type = catalogType();
  const chosen = selection();
  if (!chosen || chosen.size < 2) return;
  let index;
  try {
    index = await getIndex(node);
  } catch {
    showError();
    return;
  }
  if (main !== node || chosen.size < 2) return;
  compareType = type;
  const rows = [...chosen].map(slug => index.find(row => row.slug === slug)).filter(Boolean);
  const metrics = Object.entries(configs[type].metrics).map(([key, def]) => [def.full, key, def.best]);
  const specs = [["分类", "classLabel", null], ...metrics, ["现实原型", "prototype", null]];
  if (type === "weapons") specs.push(["携带槽位", "slot", null], ["射击模式", "fireMode", null], ["弹药口径", "caliber", null]);
  const body = specs.map(([label, key, best]) => {
    const texts = rows.map(row => configs[type].metrics[key] ? priceOrMetric(type, row, key) : row[key] || "—");
    const values = rows.map(row => row.metrics[key]);
    const numbers = values.filter(value => typeof value === "number");
    const winning = best && new Set(numbers).size > 1 ? Math[best](...numbers) : null;
    const same = new Set(texts).size === 1;
    return `<tr data-same="${same}"${same && differenceOnly[type] ? ' class="same-row-hidden"' : ""}><th scope="row">${e(label)}</th>` +
      texts.map((value, i) => `<td${winning != null && values[i] === winning ? ' class="best-val"' : ""}>${e(value)}</td>`).join("") + "</tr>";
  }).join("");
  const heading = rows.map(row => '<th scope="col">' +
    compareVisual(row, type, row.media, "150px") +
    `<a class="model-title" data-route href="${detailPath(type, row.slug)}">${e(row.zh)}</a>` +
    `<button class="link-btn" data-action="compare-remove" data-id="${row.slug}">移出</button></th>`).join("");

  openDialog(type === "vehicles" ? "车型对比" : "枪械对比",
    `<div class="compare-toolbar"><label class="diff-toggle"><input type="checkbox" id="compare-diff-only"${differenceOnly[type] ? " checked" : ""}>仅看差异</label>
    <span class="muted">绿色表示该项组内最优；价格、用时、刹停与转弯半径取较低值。</span></div>
    <div class="compare-scroll" tabindex="0" aria-label="横向滚动查看对比"><table class="compare-table">
    <thead><tr><th scope="col">指标</th>${heading}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="dialog-actions end"><button class="btn" data-action="compare-clear">清空对比</button></div>`, "wide");
}

function toggleCompare(slug, name) {
  const type = catalogType();
  const chosen = selection();
  if (!chosen) return;
  if (chosen.has(slug)) {
    chosen.delete(slug);
    selectionNames[type].delete(slug);
  } else if (chosen.size < 4) {
    chosen.add(slug);
    if (name) selectionNames[type].set(slug, name);
  } else {
    flash("最多对比 4 项，请先移出一项。");
    return;
  }
  setCompareButtons();
}

function updateBaSlider(slider, rawVal) {
  const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
  slider.style.setProperty("--split", val + "%");
  const range = slider.querySelector(".ba-range");
  if (range && Number(range.value) !== val) range.value = String(val);
  slider.querySelectorAll('[data-action="ba-preset"]').forEach(btn => {
    btn.setAttribute("aria-pressed", String(Number(btn.dataset.val) === val));
  });
}

async function navigate(url, {pop = false} = {}) {
  const request = ++navigation;
  let fromInfo = null;
  if (!pop) {
    const snap = captureSnapshot();
    fromInfo = {label: currentPageLabel(), navHref: currentNavHref()};
    history.replaceState({...(history.state || {}), sessionId: SESSION_ID, snapshot: snap}, "");
  }
  main.setAttribute("aria-busy", "true");
  try {
    let html = documents.get(url.pathname);
    if (!html) {
      const response = await fetch(url.pathname, {headers: {Accept: "text/html"}});
      if (!response.ok) throw new Error("页面未找到");
      html = await response.text();
      documents.set(url.pathname, html);
    }
    if (request !== navigation) return;
    const parsed = document.createElement("template");
    parsed.innerHTML = html;
    const next = parsed.content.querySelector("main#workspace");
    if (!next) throw new Error("不是图鉴页面");
    if (dialog.open) dialog.close();
    if (!pop) {
      const nextRouteId = ++routeSeq;
      currentRouteId = nextRouteId;
      currentFrom = fromInfo;
      inPageHashDepth = 0;
      history.pushState({sessionId: SESSION_ID, routeId: nextRouteId, from: fromInfo, hashDepth: 0}, "", url);
    } else {
      currentRouteId = history.state?.routeId || currentRouteId;
      currentFrom = history.state?.sessionId === SESSION_ID ? (history.state?.from || null) : null;
      inPageHashDepth = history.state?.hashDepth || 0;
    }
    currentUrl = url;
    main.replaceWith(next);
    main = next;
    document.title = parsed.content.querySelector("title").textContent;
    for (const selector of ['meta[name="description"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:image"]']) {
      const existing = document.head.querySelector(selector);
      const update = parsed.content.querySelector(selector);
      if (existing && update) existing.content = update.content;
      else if (existing) existing.remove();
      else if (update) document.head.append(update);
    }
    const popSnapshot = pop ? history.state?.snapshot : null;
    await mount(url, !pop, popSnapshot);
    if (request !== navigation) return;
    const anchor = url.hash && byId(decodeURIComponent(url.hash.slice(1)));
    if (anchor) anchor.scrollIntoView();
    else if (pop) requestAnimationFrame(() => { restorePosition(popSnapshot); updateScrollUi(); });
    else { window.scrollTo({top: 0, behavior: "instant"}); updateScrollUi(); }
  } catch {
    if (request !== navigation) return;
    if (pop) location.reload();
    else location.assign(url);
  } finally {
    if (request === navigation) main.removeAttribute("aria-busy");
  }
}

function handleAction(button) {
  const {action, id} = button.dataset;
  switch (action) {
    case "close": dialog.close(); return;
    case "back-to-top":
      window.scrollTo({top: 0, behavior: "smooth"});
      return;
    case "compare-toggle": toggleCompare(id, button.dataset.name); return;
    case "dock-remove": toggleCompare(id); return;
    case "compare-open": openComparison(); return;
    case "compare-clear":
      if (selection()) {
        selection().clear();
        selectionNames[catalogType()]?.clear();
      }
      setCompareButtons();
      if (dialog.open) dialog.close();
      return;
    case "compare-remove":
      toggleCompare(id);
      if (selection().size < 2) dialog.close();
      else openComparison();
      return;
    case "retry": mount(currentUrl); return;
    case "slider-pick":
      activateComparePanel(id, {scrollToStage: true});
      return;
    case "slider-step":
      stepComparePanel(Number(button.dataset.dir || 1));
      return;
    case "ba-layout": {
      const slider = button.closest("[data-ba-slider]");
      setCompareMode(slider, button.dataset.mode);
      return;
    }
    case "ba-preset": {
      const slider = button.closest("[data-ba-slider]");
      if (slider) {
        dismissSliderHint(slider);
        updateBaSlider(slider, button.dataset.val);
      }
      return;
    }
    case "hotspot-select": {
      const box = button.closest(".hotspot-box");
      if (!box) return;
      const idx = button.dataset.idx;
      box.querySelectorAll('[data-action="hotspot-select"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.idx === idx)));
      box.querySelectorAll("[data-hotspot-note]").forEach(note => {
        note.hidden = note.dataset.hotspotNote !== idx;
      });
      return;
    }
    case "detail-stage": {
      const wrap = button.closest(".detail-stage-wrap");
      if (!wrap) return;
      const mode = button.dataset.mode;
      wrap.querySelectorAll('[data-action="detail-stage"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode)));
      wrap.querySelectorAll("[data-stage-pane]").forEach(pane => {
        const active = pane.dataset.stagePane === mode;
        pane.hidden = !active;
        if (active && mode === "compare") {
          const tpl = pane.querySelector("template[data-compare-template]");
          if (tpl) tpl.replaceWith(tpl.content);
          const slider = pane.querySelector("[data-ba-slider]");
          if (slider) runSliderAutoDemo(slider);
        }
      });
      return;
    }
    case "brand-kind":
      if (!cultureState) return;
      cultureState.brandKind = id;
      cultureState.brandLimit = 18;
      main.querySelectorAll('[data-action="brand-kind"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      applyBrandList();
      return;
    case "brand-region":
      if (!cultureState) return;
      cultureState.brandRegion = id;
      cultureState.brandLimit = 18;
      main.querySelectorAll('[data-action="brand-region"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      applyBrandList();
      return;
    case "brand-more":
      if (!cultureState) return;
      cultureState.brandLimit = (cultureState.brandLimit || 18) + 18;
      applyBrandList();
      return;
    case "movie-filter":
      if (!cultureState) return;
      cultureState.movieFilter = id;
      cultureState.movieLimit = 18;
      main.querySelectorAll('[data-action="movie-filter"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      applyMovieList();
      return;
    case "movie-more":
      if (!cultureState) return;
      cultureState.movieLimit = (cultureState.movieLimit || 18) + 18;
      applyMovieList();
      return;
    case "collection-more":
      if (!cultureState) return;
      cultureState.collectionLimit = (cultureState.collectionLimit || 24) + 24;
      applyCollectionPagination();
      return;
  }
  if (!catalog) return;
  switch (action) {
    case "category": catalog.category = id; break;
    case "variant": catalog.variant = id; break;
    case "slot": catalog.slot = id; break;
    case "cinema": catalog.cinema = !catalog.cinema; break;
    case "layout": layout[catalog.type] = id; break;
    case "sort-direction": catalog.ascending = !catalog.ascending; break;
    case "order": setOrder(id); break;
    case "more": catalog.limit += BATCH; renderCatalog(); return;
    case "reset": navigate(new URL(configs[catalog.type].path, location.origin)); return;
    default: return;
  }
  catalog.limit = BATCH;
  renderCatalog();
  if (!button.isConnected) main.querySelector(`[data-action="${action}"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll: true});
}

function setOrder(order) {
  if (catalog.order === order) catalog.ascending = !catalog.ascending;
  else {
    catalog.order = order;
    catalog.ascending = configs[catalog.type].metrics[order]?.best !== "max";
  }
}

const legacyRoot = {"#garage": "/", "#catalog": "/", "#armory": "/weapons/", "#weapons": "/weapons/"};
const legacyCulture = {
  "#zone-themes": "/culture/themes/",
  "#zone-compare": "/culture/compare/",
  "#zone-brands": "/culture/brands/",
  "#zone-movies": "/culture/movies/",
};

function redirectLegacy() {
  const path = location.pathname;
  if (path === "/" || path === "/index.html") {
    const destination = legacyRoot[location.hash];
    if (destination) {
      location.replace(destination + location.search);
      return true;
    }
  }
  if (path === "/culture/" || path === "/culture/index.html") {
    const destination = legacyCulture[location.hash];
    if (destination) {
      location.replace(destination);
      return true;
    }
  }
  return false;
}

if (!window.NIGHT_GARAGE_REDIRECT && !redirectLegacy()) {
  if (!history.state?.sessionId) {
    history.replaceState({...(history.state || {}), sessionId: SESSION_ID, routeId: currentRouteId, hashDepth: 0}, "");
  }
  mount(currentUrl);

  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (button) {
      handleAction(button);
      return;
    }
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

    const smartBack = event.target.closest('a[data-action="smart-back"]');
    if (smartBack) {
      event.preventDefault();
      if (smartBack.dataset.canBack === "true") {
        history.go(-(1 + inPageHashDepth));
      } else {
        navigate(new URL(smartBack.dataset.fallback || smartBack.href, location.origin));
      }
      return;
    }

    const original = event.target.closest("a[data-original]");
    if (original) {
      event.preventDefault();
      openOriginal(original);
      return;
    }
    const link = event.target.closest("a[data-route]");
    if (link) {
      if (link.origin !== location.origin || link.target) return;
      const url = new URL(link.href);
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
      event.preventDefault();
      navigate(url);
      return;
    }
    if (event.target.closest("a, button, input, select, summary")) return;
    const card = event.target.closest("[data-card-href]");
    if (card && !window.getSelection?.().toString()) {
      event.preventDefault();
      navigate(new URL(card.dataset.cardHref, location.origin));
    }
  });

  document.addEventListener("pointerdown", event => {
    if (event.target.classList.contains("ba-range")) {
      dismissSliderHint(event.target.closest("[data-ba-slider]"));
    }
  });

  document.addEventListener("input", event => {
    if (event.target.classList.contains("ba-range")) {
      const slider = event.target.closest("[data-ba-slider]");
      if (slider) {
        dismissSliderHint(slider);
        updateBaSlider(slider, event.target.value);
      }
      return;
    }
    if (event.target.id === "brand-search" && cultureState) {
      cultureState.brandQuery = event.target.value.trim();
      cultureState.brandLimit = 18;
      applyBrandList();
      return;
    }
    if (event.target.id === "movie-search" && cultureState) {
      cultureState.movieQuery = event.target.value.trim();
      cultureState.movieLimit = 18;
      applyMovieList();
      return;
    }
    if (event.target.id !== "catalog-search" || !catalog) return;
    catalog.query = event.target.value.trim();
    catalog.limit = BATCH;
    renderCatalog();
  });

  document.addEventListener("change", event => {
    if (event.target.id === "compare-diff-only" && compareType) {
      differenceOnly[compareType] = event.target.checked;
      dialogBody.querySelectorAll('tr[data-same="true"]').forEach(row =>
        row.classList.toggle("same-row-hidden", event.target.checked));
    } else if (event.target.id === "catalog-sort" && catalog) {
      setOrder(event.target.value);
      catalog.limit = BATCH;
      renderCatalog();
    }
  });

  document.addEventListener("toggle", event => {
    const detail = event.target;
    if (!detail.open || !detail.matches("details[data-deferred-image]")) return;
    const template = detail.querySelector("template");
    if (template) template.replaceWith(template.content);
  }, true);

  dialog.addEventListener("close", () => {
    if (!dialog.open) dialogBody.replaceChildren();
    updateScrollUi();
  });

  window.addEventListener("scroll", updateScrollUi, {passive: true});
  window.addEventListener("resize", () => { syncDockHeight(); updateScrollUi(); }, {passive: true});
  document.addEventListener("focusin", updateScrollUi);
  document.addEventListener("focusout", () => setTimeout(updateScrollUi, 60));

  window.addEventListener("popstate", () => {
    if (redirectLegacy()) return;
    const url = new URL(location.href);
    if (url.pathname !== currentUrl.pathname || url.search !== currentUrl.search) {
      navigate(url, {pop: true});
    } else if (history.state?.sessionId === SESSION_ID && history.state?.routeId === currentRouteId) {
      inPageHashDepth = history.state.hashDepth || 0;
    }
  });
  window.addEventListener("hashchange", () => {
    if (redirectLegacy()) return;
    if (location.pathname === currentUrl.pathname && location.search === currentUrl.search) {
      if (!history.state || history.state.sessionId !== SESSION_ID) {
        inPageHashDepth++;
        history.replaceState({
          sessionId: SESSION_ID, routeId: currentRouteId, from: currentFrom, hashDepth: inPageHashDepth,
        }, "");
      } else if (history.state.routeId === currentRouteId) {
        inPageHashDepth = history.state.hashDepth || 0;
      }
    }
  });
}
