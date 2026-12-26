import {
  configs, escapeHtml as e, imageMarkup, detailPath, cardSizes, formatMetric, makeSearchMatcher, weaponSearchAliases,
} from "./catalog-shared.mjs";

const BATCH = 20;
const indexes = new Map();
const documents = new Map();
const selections = {vehicles: new Set(), weapons: new Set()};
const selectionNames = {vehicles: new Map(), weapons: new Map()};
const differenceOnly = {vehicles: false, weapons: false};
const layout = {vehicles: "gallery", weapons: "gallery"};
const brandFilter = {kind: "all", region: "全部"};
const dialog = document.getElementById("dialog");
const dialogTitle = document.getElementById("dialog-title");
const dialogBody = document.getElementById("dialog-body");
let main = document.getElementById("workspace");
let currentUrl = new URL(location.href);
let catalog;
let navigation = 0;
let toastTimer;
let compareType;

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

function renderCompareDock() {
  const dock = ensureCompareDock();
  const type = catalogType();
  const chosen = selections[type];
  if (!chosen || chosen.size === 0) {
    dock.hidden = true;
    dock.innerHTML = "";
    document.body.classList.remove("has-compare-dock");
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
  return `<button class="chip compare-toggle" data-action="compare-toggle" data-id="${e(row.slug)}" data-name="${e(row.zh)}" aria-pressed="false">加入对比</button>`;
}

function visual(row, type, img, priority, sizes) {
  const path = detailPath(type, row.slug);
  if (!img) return `<a class="card-art empty-art" data-route href="${path}">${e(row.imageStatus || "暂无游戏图")}</a>`;
  const [original, width, height] = img;
  return `<a class="card-art${type === "weapons" ? " weapon-art" : ""}" href="${e(original)}" data-original data-name="${e(row.zh)}" data-width="${width}" data-height="${height}" aria-label="查看原始大图：${e(row.zh)}">${imageMarkup(img, "", sizes, priority)}</a>`;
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
  const names = `<a class="model-title" data-route href="${detailPath(type, row.slug)}">${e(row.listZh || row.zh)}</a>` +
    (row.zh !== row.name ? `<span class="model-alias">${e(row.listEn || row.name)}</span>` : "");
  const metrics = (isTable ? config.table : config.metrics[order] ? [order] : []).map(key =>
    `<span class="catalog-value"><span>${e(config.metrics[key].label)}</span> ${e(priceOrMetric(type, row, key))}</span>`).join("");

  return `<article class="catalog-row${row.unique ? " is-standout" : ""}${row.movies?.length ? " is-cinema" : ""}">
    ${visual(row, type, row.media, priority, isTable ? "82px" : cardSizes)}
    <div class="catalog-identity">${names}
      <p class="catalog-meta">${e(row.classLabel)}${row.unique ? ' · <span class="catalog-variant">' + e(row.variant || config.unique) + "</span>" : ""}
      ${row.appearanceCount ? ` · <a data-route href="${detailPath(type, row.slug)}#appearances">${row.appearanceCount} 套原厂外观</a>` : ""}</p>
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

function showError() {
  flash("资料暂时没能载入，请重试。");
}

async function mount(url, focus = false, savedFilters) {
  const node = main;
  const page = node.dataset.page;
  const config = configs[page];
  catalog = null;
  const rootHero = node.querySelector("#root-hero");
  if (rootHero) rootHero.replaceWith(rootHero.content);
  if (focus) {
    node.tabIndex = -1;
    node.focus({preventScroll: true});
  }
  setCompareButtons();
  if (!config) return;

  try {
    const rows = await getIndex(node);
    if (main !== node) return;
    const params = url.searchParams;
    catalog = {
      type: page, config, rows,
      query: params.get("q")?.slice(0, 100) || "", brand: params.get("brand") || "",
      movie: params.get("movie") || "", family: params.get("family") || "",
      category: "all", variant: "all", slot: "all", cinema: false,
      order: config.defaultSort, ascending: true, limit: BATCH,
      ...savedFilters,
    };
    byId("catalog-search").value = catalog.query;
    byId("catalog-sort").innerHTML = sortOptions(config);
    renderCatalog();
  } catch {
    if (main !== node) return;
    const list = byId("catalog-list");
    list.removeAttribute("aria-busy");
    list.innerHTML = '<div class="empty-state"><strong>图鉴暂时没能载入</strong><button class="link-btn" data-action="retry">重新载入</button></div>';
  }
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
}

function openOriginal(link) {
  const name = link.dataset.name || "游戏图片";
  const dimensions = link.dataset.width && link.dataset.height ?
    ` width="${e(link.dataset.width)}" height="${e(link.dataset.height)}"` : "";
  const fromComparison = dialog.open && Boolean(compareType);
  compareType = undefined;
  openDialog(name + " · 原始大图",
    `<img class="original-image" src="${e(link.getAttribute("href"))}" alt="${e(name)}"${dimensions}>
    <div class="dialog-actions end">${fromComparison ? '<button class="btn small" data-action="compare-open">返回对比</button>' : ""}<a class="btn small" href="${e(link.getAttribute("href"))}" target="_blank" rel="noopener">在新标签页打开原图</a></div>`,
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
    (row.media ? visual(row, type, row.media, "lazy", "150px") : "") +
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

function applyBrandFilters() {
  const wall = byId("brand-wall");
  if (!wall) return;
  wall.querySelectorAll(".brand-tile").forEach(tile => {
    const okKind = brandFilter.kind === "all" || tile.dataset.brandKind === brandFilter.kind;
    const okRegion = brandFilter.region === "全部" || tile.dataset.brandRegion === brandFilter.region;
    tile.hidden = !(okKind && okRegion);
  });
}

async function navigate(url, {pop = false} = {}) {
  const request = ++navigation;
  if (!pop) {
    const {type, config, rows, ...filters} = catalog ?? {};
    history.replaceState({scroll: window.scrollY, filters: type ? filters : null}, "");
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
    // Parsing in a template keeps any images inert until this route actually wins.
    const parsed = document.createElement("template");
    parsed.innerHTML = html;
    const next = parsed.content.querySelector("main#workspace");
    if (!next) throw new Error("不是图鉴页面");
    if (dialog.open) dialog.close();
    if (!pop) history.pushState({}, "", url);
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
    const active = configs[catalogType()]?.path || "/culture/";
    document.querySelectorAll(".nav a").forEach(link => {
      if (link.getAttribute("href") === active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    await mount(url, !pop, pop ? history.state?.filters : undefined);
    if (request !== navigation) return;
    const anchor = url.hash && byId(decodeURIComponent(url.hash.slice(1)));
    if (anchor) anchor.scrollIntoView();
    else window.scrollTo(0, pop ? (history.state?.scroll || 0) : 0);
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
    case "theme-select":
      main.querySelectorAll('[data-action="theme-select"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      main.querySelectorAll("[data-theme-panel]").forEach(panel => {
        panel.hidden = panel.dataset.themePanel !== id;
      });
      return;
    case "slider-pick": {
      main.querySelectorAll('[data-action="slider-pick"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      main.querySelectorAll("[data-slider-panel]").forEach(panel => {
        const active = panel.dataset.sliderPanel === id;
        panel.hidden = !active;
        if (active) {
          const tpl = panel.querySelector("template");
          if (tpl) tpl.replaceWith(tpl.content);
        }
      });
      return;
    }
    case "ba-preset": {
      const slider = button.closest("[data-ba-slider]");
      if (slider) updateBaSlider(slider, button.dataset.val);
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
        }
      });
      return;
    }
    case "brand-kind":
      brandFilter.kind = id;
      main.querySelectorAll('[data-action="brand-kind"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      applyBrandFilters();
      return;
    case "brand-region":
      brandFilter.region = id;
      main.querySelectorAll('[data-action="brand-region"]').forEach(btn =>
        btn.setAttribute("aria-pressed", String(btn.dataset.id === id)));
      applyBrandFilters();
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

const legacy = {"#garage": "/", "#catalog": "/", "#armory": "/weapons/", "#weapons": "/weapons/"};
function redirectLegacy() {
  const path = location.pathname === "/" || location.pathname === "/index.html";
  const destination = path && legacy[location.hash];
  if (!destination) return false;
  location.replace(destination + location.search);
  return true;
}

if (!window.NIGHT_GARAGE_REDIRECT && !redirectLegacy()) {
  mount(currentUrl);

  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (button) {
      handleAction(button);
      return;
    }
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const original = event.target.closest("a[data-original]");
    if (original) {
      event.preventDefault();
      openOriginal(original);
      return;
    }
    const link = event.target.closest("a[data-route]");
    if (!link || link.origin !== location.origin || link.target) return;
    const url = new URL(link.href);
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    event.preventDefault();
    navigate(url);
  });

  document.addEventListener("input", event => {
    if (event.target.classList.contains("ba-range")) {
      const slider = event.target.closest("[data-ba-slider]");
      if (slider) updateBaSlider(slider, event.target.value);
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
  });

  window.addEventListener("popstate", () => {
    if (redirectLegacy()) return;
    const url = new URL(location.href);
    if (url.pathname !== currentUrl.pathname || url.search !== currentUrl.search) {
      navigate(url, {pop: true});
    }
  });
  window.addEventListener("hashchange", redirectLegacy);
}
