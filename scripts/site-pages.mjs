import {
  configs, escapeHtml as e, imageMarkup, bannerSizes, detailPath, filterPath, formatMetric,
} from "./catalog-shared.mjs";

const pageInfo = {
  vehicles: ["查车", "每一辆车，都有来历", "车辆图鉴", "搜名称、现实原型或影视作品", "夜航车库 · GTA VI 无剧透伴玩手册"],
  weapons: ["枪械道具", "挑一件顺手的，其余交给夜晚", "枪械与道具图鉴", "搜名称、现实原型或影视作品", "夜航车库 · 枪械与随身道具图鉴"],
  culture: ["夜航文化志", "夜色之外，现实回声", "夜航文化志", "", "夜航文化志 · 无剧透背景考据"],
};
const siteTitle = "夜航车库 · GTA VI 无剧透伴玩手册";
const overview = "不剧透、不破衡的 GTA VI 双语车辆、枪械道具资料与文化故事。";
const barMetrics = new Set(["speed", "acceleration", "handling", "offroad", "strength", "damage", "accuracy", "range"]);

function link(url, label) {
  return /^https:\/\//i.test(url ?? "") && label ?
    '<a class="source" href="' + e(url) + '" target="_blank" rel="noopener">' + e(label) + '</a>' : "";
}

function route(path, label, css = "") {
  return '<a data-route href="' + e(path) + '"' + (css ? ' class="' + css + '"' : "") + '>' + e(label) + '</a>';
}

function smartBackLink(fallbackPath, fallbackLabel, defaultBackText) {
  return '<a class="back-link" data-action="smart-back" data-fallback="' + e(fallbackPath) +
    '" data-fallback-label="' + e(fallbackLabel) + '" href="' + e(fallbackPath) + '">← ' + e(defaultBackText) + '</a>';
}

function publicImageMarkup(media, alt, sizes, priority = "lazy") {
  if (!media?.variants?.length) return "";
  const srcset = media.variants.map(v => v.url + " " + v.width + "w").join(", ");
  const fallback = media.variants[Math.min(1, media.variants.length - 1)].url;
  const attrs = priority === "high" ? ' fetchpriority="high"' : priority === "eager" ? "" : ' loading="lazy"';
  return '<img src="' + e(fallback) + '" srcset="' + e(srcset) + '" sizes="' + e(sizes) + '" width="' +
    media.width + '" height="' + media.height + '" alt="' + e(alt) + '" decoding="async"' + attrs + '>';
}

function evidenceClass(level) {
  if (level === "确切出镜") return "ev-exact";
  if (level === "同系列") return "ev-series";
  return "ev-lore";
}

function banner(type, media) {
  const mobileSources = media[3].slice(0, 2).map(([width, hash]) => "/static/" + hash + ".webp " + width + "w").join(", ");
  const desktop = [...media.slice(0, 3), media[3].slice(-2)];
  const kicker = pageInfo[type][4];
  const html = '<section class="hero hero-' + type + '" aria-labelledby="hero-title">' +
    '<picture><source media="(max-width: 700px)" sizes="calc(100vw - 28px)" srcset="' + mobileSources + '">' +
    imageMarkup(desktop, "", bannerSizes, "high").replace("<img ", '<img class="hero-art" ') + "</picture>" +
    '<div class="hero-content">' +
      '<p class="hero-kicker">' + e(kicker) + '</p>' +
      '<h1 id="hero-title">' + e(pageInfo[type][1]) + '</h1>' +
    '</div></section>';
  // The old #armory/#weapons URLs share the root document. Keep its image inert until
  // the entry script has ruled out a redirect, so neither old URL downloads both banners.
  return type === "vehicles" ? '<template id="root-hero">' + html + '</template>' : html;
}

export function entryBody(type, dataPath, count, updated, art) {
  const [, , heading, placeholder] = pageInfo[type];
  const compare = type === "vehicles" ? "车型对比" : "枪械对比";
  return `<main class="wrap" id="workspace" data-page="${type}" data-index="${dataPath}">
    ${banner(type, art)}
    <section class="panel" aria-labelledby="catalog-title">
      <header class="panel-head">
        <div><h2 id="catalog-title">${heading}</h2><p>${count} 款 · 数据快照 ${updated}</p></div>
        <button class="btn small" type="button" data-action="compare-open" aria-label="${compare}" disabled><span>对比 <span data-compare-count>0</span>/4</span></button>
      </header>
      <div class="vehicle-controls">
        <div class="vehicle-search-row">
          <label class="search"><span class="sr-only">搜索${heading}</span><input id="catalog-search" type="search" placeholder="${placeholder}" maxlength="100"></label>
          <label class="select"><span class="sr-only">排序</span><select id="catalog-sort"></select></label>
          <button class="btn small sort-direction" data-action="sort-direction" aria-label="切换排序方向">升序</button>
        </div>
        <div class="filters" id="catalog-categories" role="group" aria-label="分类"></div>
        <div class="filters" id="catalog-controls" role="group" aria-label="图鉴显示方式与版本"></div>
      </div>
      <div class="list-summary" id="catalog-summary" role="status"></div>
      <div id="catalog-list" aria-busy="true"><p class="empty-state">载入图鉴…</p></div>
      <footer class="panel-footer" id="catalog-footer" hidden></footer>
    </section>
    <noscript><p class="empty-state">开启 JavaScript 后可搜索、筛选与对比。</p></noscript>
  </main>`;
}

function sliderMarkup(item, name, {sizes, compact = false, autoDemo = false} = {}) {
  const reality = item.reality;
  const imgSizes = sizes || "(max-width: 700px) calc(100vw - 44px), 860px";
  const sideSizes = "(max-width: 700px) calc(100vw - 44px), 440px";
  const gameImg = publicImageMarkup(item.game, name + " 游戏实机画面", imgSizes, "eager");
  const realImg = publicImageMarkup(reality.media, reality.caption || name + " 现实原型实拍", imgSizes, "eager");
  const gameSideImg = publicImageMarkup(item.game, name + " 游戏实机画面", sideSizes, "eager");
  const realSideImg = publicImageMarkup(reality.media, reality.caption || name + " 现实原型实拍", sideSizes, "eager");
  const defaultMode = item.compareMode === "side" ? "side" : "slider";
  const hotspotBtns = item.hotspots.map((point, idx) =>
    '<button type="button" class="hotspot-pill" data-action="hotspot-select" data-idx="' + idx + '" aria-pressed="' + (idx === 0) + '">' +
    '<span class="hotspot-part">' + e(point.part) + '</span>' + e(point.label) + '</button>'
  ).join("");
  const hotspotNotes = item.hotspots.map((point, idx) =>
    '<p class="hotspot-note" data-hotspot-note="' + idx + '"' + (idx === 0 ? '' : ' hidden') + '>' + e(point.note) + '</p>'
  ).join("");
  const licence = link(reality.licenceUrl, reality.licence) || e(reality.licence);

  return '<div class="compare-stage' + (compact ? ' is-compact' : '') + '" data-ba-slider data-compare-mode="' + defaultMode + '"' +
    (autoDemo && defaultMode === "slider" ? ' data-ba-autodemo="true"' : '') + ' style="--split:50%">' +
    '<div class="ba-mode-row">' +
      '<div class="ba-mode-switch" role="group" aria-label="切换对照方式">' +
        '<button type="button" class="chip" data-action="ba-layout" data-mode="slider" aria-pressed="' + (defaultMode === "slider") + '">⇄ 拉杆叠图</button>' +
        '<button type="button" class="chip" data-action="ba-layout" data-mode="side" aria-pressed="' + (defaultMode === "side") + '">◫ 并排对照</button>' +
      '</div>' +
      '<span class="ba-angle-note">' + (defaultMode === "slider" ? "同视角实拍 · 支持左右拖动" : "拍摄角度不同 · 默认并排对比") + '</span>' +
    '</div>' +
    '<div class="ba-slider-pane"' + (defaultMode === "slider" ? '' : ' hidden') + '>' +
      '<div class="ba-viewport">' +
        '<div class="ba-layer ba-real">' + realImg + '<span class="ba-tag ba-tag-right">现实原型</span></div>' +
        '<div class="ba-layer ba-game">' + gameImg + '<span class="ba-tag ba-tag-left">游戏实机</span></div>' +
        '<div class="ba-divider" aria-hidden="true"><span class="ba-knob">⇄</span></div>' +
        '<span class="ba-drag-hint" aria-hidden="true">← 左右拖动对比 →</span>' +
        '<input class="ba-range" type="range" min="0" max="100" value="50" aria-label="拖动对比游戏画面与现实原型">' +
      '</div>' +
      '<div class="ba-bar">' +
        '<div class="ba-presets" role="group" aria-label="快捷切换画面">' +
          '<button type="button" class="chip" data-action="ba-preset" data-val="100">看游戏</button>' +
          '<button type="button" class="chip" data-action="ba-preset" data-val="50" aria-pressed="true">对半</button>' +
          '<button type="button" class="chip" data-action="ba-preset" data-val="0">看现实</button>' +
        '</div>' +
        '<span class="ba-meta">' + e(reality.caption) + ' · ' + e(item.era) + ' · ' + e(item.relation) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="ba-side-pane"' + (defaultMode === "side" ? '' : ' hidden') + '>' +
      '<div class="ba-side-grid">' +
        '<figure class="ba-side-card' + (item.type === "weapons" ? ' weapon-art' : '') + '">' + gameSideImg +
          '<figcaption><span class="ba-side-badge">游戏实机</span> ' + e(name) + '</figcaption></figure>' +
        '<figure class="ba-side-card">' + realSideImg +
          '<figcaption><span class="ba-side-badge is-real">现实原型</span> ' + e(reality.caption) + '</figcaption></figure>' +
      '</div>' +
      '<div class="ba-bar"><span class="ba-meta">' + e(item.era) + ' · ' + e(item.relation) + '</span></div>' +
    '</div>' +
    '<div class="hotspot-box">' +
      '<p class="ba-hook">' + e(item.hook) + '</p>' +
      '<div class="hotspot-pills" role="group" aria-label="视觉辨识看点">' + hotspotBtns + '</div>' +
      hotspotNotes +
    '</div>' +
    '<p class="ba-credit">现实图：' + e(reality.credit) + ' · ' + licence + ' · ' + link(reality.url, "Commons 出处") +
    ' · <a class="source" href="' + e(reality.media.original) + '" data-original data-name="' + e(reality.caption) +
    '" data-width="' + reality.media.width + '" data-height="' + reality.media.height + '">站内放大现实图</a>' +
    (compact ? '' : ' · ' + route(detailPath(item.type, item.slug), "查看完整词条 →", "source")) + '</p>' +
  '</div>';
}

function pictureStage(type, row, comparison) {
  if (!row.media) return '<div class="detail-no-photo">' + e(row.imageStatus || "暂无可展示的游戏图") + '</div>';
  const [path, width, height] = row.media;
  const image = imageMarkup(row.media, row.zh + " 游戏展示图",
    "(max-width: 700px) calc(100vw - 54px), (max-width: 1280px) 52vw, 670px", "high");
  const photo = row.photos.find(item => item.path);
  const gameFigure = '<figure class="detail-picture ' + (type === "weapons" ? 'weapon-art' : '') + '" data-stage-pane="game">' +
    '<a class="picture-link" href="' + e(path) + '" data-original data-width="' + width + '" data-height="' + height +
    '" data-name="' + e(row.zh) + '" aria-label="站内放大查看：' + e(row.zh) + '">' + image +
    '<span class="zoom-badge" aria-hidden="true">放大查看</span></a>' +
    '<figcaption>' + width + ' × ' + height + ' · ' + e(photo.label) +
    (photo.credit ? ' · ' + e(photo.credit) : '') +
    ' ' + link(photo.source, "图片出处") +
    ' ' + link(photo.creditUrl, "原视频") + ' ' + link(photo.licenceUrl, "图像许可") + '</figcaption></figure>';

  if (!comparison || comparison.status !== "ready" || !comparison.reality?.media) {
    return gameFigure;
  }
  return '<div class="detail-stage-wrap">' +
    '<div class="stage-tabs" role="tablist" aria-label="切换视图">' +
      '<button type="button" class="chip" role="tab" data-action="detail-stage" data-mode="game" aria-pressed="true">游戏实机</button>' +
      '<button type="button" class="chip" role="tab" data-action="detail-stage" data-mode="compare" aria-pressed="false">⇄ 游戏与现实</button>' +
    '</div>' +
    gameFigure +
    '<div data-stage-pane="compare" hidden><template data-compare-template>' +
      sliderMarkup(comparison, row.zh, {sizes: "(max-width: 700px) calc(100vw - 54px), 670px", compact: true, autoDemo: true}) +
    '</template></div>' +
  '</div>';
}

function additionalPhotos(row) {
  const first = row.photos.find(item => item.path);
  const extra = row.photos.filter(item => item !== first).map((photo, i) => '<li>' +
    (photo.path ? '<a href="/' + e(photo.path) + '" data-original data-name="' + e(row.zh) + '">' +
      e(photo.label) + ' ' + (i + 1) + '</a>' : link(photo.url, photo.label)) + ' ' +
    (photo.credit ? e(photo.credit) + ' ' : '') + link(photo.source, "图片出处") + '</li>').join("");
  const offsite = link(row.offsitePhoto, "站外图片参考");
  return extra || offsite ? '<details class="detail-extra"><summary>更多游戏图片</summary><ul>' + extra +
    (offsite ? "<li>" + offsite + "</li>" : "") + '</ul></details>' : "";
}

function prototypeFigure(photo) {
  if (!photo) return "";
  const source = link(photo.url, "Wikimedia Commons 出处");
  const licence = link(photo.licenceUrl, photo.licence) || e(photo.licence);
  return '<details class="detail-extra prototype-image" data-deferred-image><summary>展开现实原型照片</summary>' +
    '<template><img src="/' + e(photo.path) + '" alt="' + e(photo.caption) + '" decoding="async"' +
    (photo.width && photo.height ? ' width="' + e(photo.width) + '" height="' + e(photo.height) + '"' : "") +
    '></template><p class="photo-credit">' + [e(photo.caption), e(photo.credit), licence, source].filter(Boolean).join(" · ") +
    '</p></details>';
}

function trimDetail(row) {
  return '<article id="' + e(row.id) + '" class="appearance"><strong>' + e(row.zh) + '</strong><span>' +
    e(row.en) + '</span>' + (row.price ? '<small>游戏内外观价格 ' + e(row.price) + '</small>' : "") + '</article>';
}

export function detailBody(type, row, family, indexPath, comparison = null, lookups = {}) {
  const configuration = configs[type];
  const {culture, appearances = []} = row;
  const base = family.find(entry => entry.slug === row.baseSlug);
  const variants = family.filter(entry => entry.slug !== row.slug && entry !== base);
  const linkedFamily = row.baseSlug || row.slug;
  const baseLabel = type === "vehicles" ? "基础款" : "常规款";
  const brandSlug = lookups.brandSlugByKey?.get(type + "/" + row.brand);
  const movieSlugByTitle = lookups.movieSlugByTitle ?? new Map();

  const brandCatalogLink = row.brand ? route(filterPath(type, "brand", row.brand), row.brandZh || row.brand) : "";
  const movieListHtml = culture.movies.map(({title, level, text}) => {
    const mSlug = movieSlugByTitle.get(title);
    const target = mSlug ? "/culture/movies/" + mSlug + "/" : filterPath(type, "movie", title);
    return '<li><span class="ev-pill ' + evidenceClass(level) + '">' + e(level) + '</span> ' +
      route(target, "《" + title + "》") + (text ? '<p>' + e(text) + '</p>' : '') + '</li>';
  }).join("");

  const statRows = Object.entries(configuration.metrics).map(([key, metric]) => {
    const [url, source] = row.sources?.[key] ?? [];
    const rawNum = row.metrics?.[key];
    const value = row.prices?.[key] || formatMetric(type, row, key);
    const pct = barMetrics.has(key) && typeof rawNum === "number" ? Math.max(4, Math.min(100, Math.round(rawNum * 10))) : null;
    const bar = pct != null ? '<div class="stat-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' : "";
    return '<div' + (pct != null ? ' class="has-bar"' : '') + '><dt>' + e(metric.full) + '</dt><dd>' + e(value) + ' ' + link(url, source) + bar + '</dd></div>';
  }).join("");
  const factRows = row.facts.map(([label, value, url, source]) =>
    '<div><dt>' + e(label) + '</dt><dd>' + e(value) + ' ' + link(url, source) + '</dd></div>').join("");

  return `<main class="wrap detail-page" id="workspace" data-page="detail" data-kind="${type}" data-index="${indexPath}" data-slug="${e(row.slug)}">
    <div class="breadcrumbs">${smartBackLink(configuration.path, "浏览" + pageInfo[type][0], "返回" + pageInfo[type][0])}${row.brand ? ' <span class="crumb-sep">/</span> ' + brandCatalogLink : ""}</div>
    <article class="panel detail-lead${row.unique ? " is-standout" : ""}${culture.movies.length ? " is-cinema" : ""}">
      <header class="detail-heading">
        <div><p class="detail-kicker">${e(row.classLabel)}${row.unique ? " · " + e(row.variant || configuration.unique) : ""}</p>
        <h1>${e(row.zh)}</h1>${row.zh !== row.name ? '<p class="detail-alias">' + e(row.name) + (row.communityName ? " · 中文名为社区参考" : "") + '</p>' : ""}</div>
        <div class="detail-actions">
          <button class="btn small" data-action="compare-toggle" data-id="${e(row.slug)}" data-name="${e(row.zh)}" aria-pressed="false">加入对比</button>
          <button class="btn small" data-action="compare-open" aria-label="${type === "vehicles" ? "车型对比" : "枪械对比"}" disabled><span>对比 <span data-compare-count>0</span>/4</span></button>
        </div>
      </header>
      <div class="detail-intro">
        <div class="detail-media">${pictureStage(type, row, comparison)}${additionalPhotos(row)}</div>
        <div class="rapid-read">
          <section class="story-step"><h2>游戏里是什么</h2>
            <p>${brandCatalogLink} ${e(row.classLabel)} · ${e(row.variant || (row.unique ? configuration.unique : configuration.standard))}。${base ? " 对应" + baseLabel + "为 " + route(detailPath(type, base.slug), base.zh) + "。" : ""}${appearances.length ? ' <a href="#appearances">' + appearances.length + " 套原厂外观</a>。" : ""}</p>
          </section>
          <section class="story-step"><h2>现实中像什么</h2>
            ${row.prototype ? '<p><strong>' + e(row.prototypeLevel) + '：</strong>' + e(row.prototype) + '</p>' : '<p>尚无可靠的具体原型资料。</p>'}
            ${culture.icon ? '<p>' + e(culture.icon) + '</p>' : ""}
            ${link(row.prototypeSource, "原型考据来源")}${prototypeFigure(row.prototypePhoto)}
          </section>
          <section class="story-step"><h2>在哪里见过 · 文化故事</h2>
            ${culture.inherited ? '<p class="muted">以下文化关联沿用基础款原型，不代表此变体曾出镜。</p>' : ""}
            ${culture.movies.length ? '<ul class="movie-links">' + movieListHtml + '</ul>' : ""}
            ${culture.movieNote ? '<p>' + e(culture.movieNote) + '</p>' : ""}
            ${culture.brandNote || culture.naming ? '<p><strong>厂牌与命名 · 社区解读</strong> ' + e([culture.brandNote, culture.naming].filter(Boolean).join(" ")) + '</p>' : ""}
            ${!culture.movies.length && !culture.brandNote && !culture.naming && !culture.movieNote ? '<p>暂无可引用的影视或命名考据。</p>' : ""}
            <p class="story-foot-links">${brandSlug ? route("/culture/brands/" + brandSlug + "/", "查看 " + row.brand + " 厂牌彩蛋 →") + " · " : ""}${route("/culture/", "进入夜航文化志 →")}</p>
          </section>
        </div>
      </div>
    </article>
    ${appearances.length ? '<section class="panel detail-section" id="appearances"><h2>原厂外观套件 · ' + appearances.length +
      ' 套</h2><p class="muted">同一车型的外观配置，不另算车型。</p><nav class="appearance-jumps" aria-label="选择原厂外观">' +
      appearances.map(item => '<a href="#' + e(item.id) + '">' + e(item.zh) + '</a>').join("") +
      '</nav><div class="appearance-grid">' + appearances.map(trimDetail).join("") + '</div></section>' : ""}
    ${family.length > 1 ? '<section class="panel detail-section"><h2>同系列' + (type === "vehicles" ? "车型" : "枪械") + '与版本' +
      '</h2><div class="related-links">' + (base ? route(detailPath(type, base.slug), baseLabel + " · " + base.zh) : "") +
      variants.slice(0, 12).map(entry => route(detailPath(type, entry.slug), entry.zh)).join("") +
      route(filterPath(type, "family", linkedFamily), "筛选整个系列（" + family.length + "）") + '</div></section>' : ""}
    <section class="panel detail-section" aria-labelledby="specs-title">
      <h2 id="specs-title">详细参数</h2><dl class="spec-grid">${factRows}${statRows}</dl>
      ${row.attachments?.length ? '<p class="attachment-list"><strong>可改配件类别：</strong>' + e(row.attachments.join("、")) + '</p>' : ""}
      <p class="photo-credit">${link(row.source, "图鉴数据来源")} ${link(row.secondarySource, "补充来源")} ${link(row.nameSource, "中文名称来源")}</p>
    </section>
  </main>`;
}

// =========================================================================
// Culture Section: Short Hub + 4 Independent Channels + Detail Pages
// =========================================================================

function cultureSubnav(active, culture) {
  const readyCount = culture.comparisons.filter(item => item.status === "ready" && item.reality?.media).length;
  const items = [
    ["themes", "/culture/themes/", "专题故事", culture.themes.length],
    ["compare", "/culture/compare/", "游戏与现实", readyCount],
    ["brands", "/culture/brands/", "厂牌彩蛋", culture.brands.length],
    ["movies", "/culture/movies/", "影视名场面", culture.movies.length],
  ];
  return '<nav class="culture-subnav" aria-label="文化志栏目切换">' +
    route("/culture/", "← 文化志总览", "subnav-home") +
    '<div class="subnav-pills">' +
      items.map(([key, href, label, count]) =>
        '<a data-route href="' + href + '" class="chip"' + (active === key ? ' aria-current="page" aria-pressed="true"' : '') + '>' +
        e(label) + '<span class="pill-count">' + count + '</span></a>'
      ).join("") +
    '</div>' +
  '</nav>';
}

export function cultureHubBody(data, art, indexPath, culture) {
  const readyComparisons = culture.comparisons.filter(item => item.status === "ready" && item.reality?.media);
  const rowLookup = new Map([
    ...data.vehicles.map(row => ["vehicles/" + row.slug, row]),
    ...data.weapons.map(row => ["weapons/" + row.slug, row]),
  ]);

  const hubCards = [
    {
      href: "/culture/themes/",
      title: "专题故事",
      badge: culture.themes.length + " 期策展",
      desc: "按年代、地域与城市文化脉络逛名车与经典道具，每期独立阅读。",
      media: culture.themes[0].cover,
    },
    {
      href: "/culture/compare/",
      title: "游戏与现实",
      badge: readyComparisons.length + " 组实拍",
      desc: "同视角拉杆叠看、不同角度并排细看，一眼读懂原型呼应。",
      media: readyComparisons[0]?.game || culture.themes[1].cover,
    },
    {
      href: "/culture/brands/",
      title: "厂牌彩蛋",
      badge: culture.brands.length + " 家厂牌",
      desc: "精选热门厂牌 + 搜索与筛选，拆解游戏厂牌命名梗与现实大厂。",
      media: culture.brands.find(b => b.name === "Pfister")?.sampleMedia || rowLookup.get("vehicles/pfister-comet-88")?.media,
    },
    {
      href: "/culture/movies/",
      title: "影视名场面",
      badge: culture.movies.filter(m => m.entryKind !== "topic").length + " 部作品",
      desc: "按影片与文化脉络聚合车与枪，清晰区分确切出镜、同系列与文化联想。",
      media: rowLookup.get("vehicles/vapid-dominator-65")?.media || rowLookup.get("vehicles/canis-mesa")?.media || culture.movies[0]?.cover,
    },
  ];

  const cardsHtml = hubCards.map((card, idx) => {
    const imgHtml = Array.isArray(card.media)
      ? imageMarkup(card.media, "", "(max-width: 700px) calc(100vw - 32px), 580px", idx < 2 ? "eager" : "lazy")
      : publicImageMarkup(card.media, "", "(max-width: 700px) calc(100vw - 32px), 580px", idx < 2 ? "eager" : "lazy");
    return '<a class="hub-card" data-route href="' + card.href + '">' +
      '<span class="hub-card-bg">' + imgHtml + '</span>' +
      '<span class="hub-card-content">' +
        '<span class="hub-badge">' + e(card.badge) + '</span>' +
        '<strong>' + e(card.title) + '</strong>' +
        '<span class="hub-desc">' + e(card.desc) + '</span>' +
        '<span class="hub-go">进入栏目 →</span>' +
      '</span>' +
    '</a>';
  }).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="hub" data-culture-index="${e(indexPath)}">
    ${banner("culture", art)}
    <section class="culture-hub-section" aria-label="夜航文化志四大栏目">
      <div class="culture-hub-grid">${cardsHtml}</div>
    </section>
    <details class="culture-legend-strip">
      <summary>关于文化志的考据证据分级（点击展开）</summary>
      <div class="legend-inline">
        <p><strong>原型对照：</strong>区分「对应型号」「综合设计」与「造型参照」，不强行把拼合设计写成单一真车。</p>
        <p><strong>影视关联：</strong>严格区分「确切出镜」「同系列」与「文化联想」，仅指现实原型出镜而非游戏资产。</p>
        <p><strong>厂牌考据：</strong>未见官方明示的厂牌谐音与原型联想均标为社区解读。</p>
      </div>
    </details>
  </main>`;
}

export function cultureThemesBody(culture, indexPath) {
  const cards = culture.themes.map((theme, idx) =>
    '<a class="theme-story-card" data-route href="/culture/themes/' + e(theme.id) + '/">' +
      '<span class="theme-story-cover">' +
        publicImageMarkup(theme.cover, "", "(max-width: 700px) calc(100vw - 32px), 560px", idx < 2 ? "eager" : "lazy") +
        '<span class="theme-story-count">第 ' + (idx + 1) + ' 期 · ' + theme.items.length + ' 件精选</span>' +
      '</span>' +
      '<span class="theme-story-body">' +
        '<strong>' + e(theme.title) + '</strong>' +
        '<span class="theme-story-sub">' + e(theme.subtitle) + '</span>' +
        '<span class="theme-story-lead">' + e(theme.lead) + '</span>' +
        '<span class="hub-go">进入专题故事 →</span>' +
      '</span>' +
    '</a>'
  ).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="themes" data-culture-index="${e(indexPath)}">
    ${cultureSubnav("themes", culture)}
    <header class="channel-head">
      <div><h1>专题故事</h1><p class="muted">全部 ${culture.themes.length} 期主题策展 · 点选任意一期进入完整图文专题</p></div>
    </header>
    <div class="theme-story-grid">${cards}</div>
  </main>`;
}

export function cultureThemeDetailBody(data, culture, theme, indexPath, movieSlugByTitle) {
  const rowLookup = new Map([
    ...data.vehicles.map(row => ["vehicles/" + row.slug, row]),
    ...data.weapons.map(row => ["weapons/" + row.slug, row]),
  ]);
  const idx = culture.themes.findIndex(t => t.id === theme.id);
  const otherThemes = culture.themes.filter(t => t.id !== theme.id);

  const cards = theme.items.map((item, i) => {
    const row = rowLookup.get(item.type + "/" + item.slug);
    if (!row) return "";
    const img = row.media ? imageMarkup(row.media, "", "(max-width: 700px) 46vw, 370px", i < 4 ? "eager" : "lazy") : "";
    const hasCinema = Boolean(item.movie?.title);
    const mSlug = hasCinema ? movieSlugByTitle.get(item.movie.title) : null;
    const movieHref = mSlug ? "/culture/movies/" + mSlug + "/" : null;
    const href = detailPath(item.type, item.slug);
    return '<article class="exhibit-card' + (row.unique ? ' is-standout' : '') + (hasCinema ? ' is-cinema' : '') + '" data-card-slug="' + e(item.slug) + '" data-card-href="' + href + '">' +
      '<a class="exhibit-art' + (item.type === "weapons" ? ' weapon-art' : '') + '" data-route href="' + href + '" tabindex="-1">' +
        (img || '<span class="empty-art">暂无图</span>') +
        '<span class="era-badge">' + e(item.era) + '</span>' +
      '</a>' +
      '<div class="exhibit-body">' +
        '<a class="model-title" data-route href="' + href + '">' + e(row.zh) + '</a>' +
        '<p class="exhibit-hook">' + e(item.hook) + '</p>' +
        '<div class="exhibit-tags">' +
          '<span class="mini-tag">' + e(item.relation) + '</span>' +
          (movieHref ? route(movieHref, "《" + item.movie.title + "》", "mini-tag cinema-tag") : "") +
        '</div>' +
      '</div>' +
    '</article>';
  }).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="theme-detail" data-culture-label="专题：${e(theme.title)}" data-culture-index="${e(indexPath)}">
    <div class="breadcrumbs">${smartBackLink("/culture/themes/", "专题故事", "返回专题故事")} <span class="crumb-sep">/</span> ${route("/culture/", "夜航文化志")}</div>
    <article class="panel story-lead-banner">
      <div class="story-lead-media">${publicImageMarkup(theme.cover, theme.title, "(max-width: 700px) calc(100vw - 32px), 480px", "high")}</div>
      <div class="story-lead-copy">
        <p class="detail-kicker">专题故事 · 第 ${idx + 1} 期 · 共 ${theme.items.length} 件</p>
        <h1>${e(theme.title)}</h1>
        <p class="story-lead-sub">${e(theme.subtitle)}</p>
        <p class="story-lead-text">${e(theme.lead)}</p>
      </div>
    </article>
    <section class="exhibit-section" aria-label="本期精选条目">
      <div class="exhibit-grid">${cards}</div>
    </section>
    <section class="panel detail-section">
      <h2>继续逛其他专题</h2>
      <div class="related-links">${otherThemes.map(t => route("/culture/themes/" + t.id + "/", t.title + " · " + t.subtitle)).join("")}</div>
    </section>
  </main>`;
}

export function cultureCompareBody(data, culture, indexPath) {
  const rowLookup = new Map([
    ...data.vehicles.map(row => ["vehicles/" + row.slug, row]),
    ...data.weapons.map(row => ["weapons/" + row.slug, row]),
  ]);
  const readyComparisons = culture.comparisons.filter(item => item.status === "ready" && item.reality?.media);
  const sliderCount = readyComparisons.filter(i => i.compareMode === "slider").length;
  const sideCount = readyComparisons.length - sliderCount;

  const compareThumbs = readyComparisons.map((item, idx) => {
    const row = rowLookup.get(item.type + "/" + item.slug);
    const title = row?.zh || item.slug;
    const thumb = publicImageMarkup(item.game, "", "130px", idx < 6 ? "eager" : "lazy");
    const modeLabel = item.compareMode === "slider" ? "拉杆" : "并排";
    return '<button type="button" class="slider-thumb" data-action="slider-pick" data-id="' + e(item.slug) + '" data-idx="' + idx + '" aria-pressed="' + (idx === 0) + '">' +
      '<span class="slider-thumb-img' + (item.type === "weapons" ? ' weapon-art' : '') + '">' + thumb +
        '<span class="thumb-mode">' + modeLabel + '</span>' +
      '</span>' +
      '<span>' + e(title) + '</span></button>';
  }).join("");

  const sliderPanels = readyComparisons.map((item, idx) => {
    const row = rowLookup.get(item.type + "/" + item.slug);
    const name = row?.zh || item.slug;
    const content = sliderMarkup(item, name, {
      sizes: "(max-width: 700px) calc(100vw - 44px), 860px",
      autoDemo: idx === 0,
    });
    return '<div class="slider-panel" data-slider-panel="' + e(item.slug) + '" data-slider-title="' + e(name) + '" data-slider-idx="' + idx + '"' + (idx === 0 ? '' : ' hidden') + '>' +
      (idx === 0 ? content : '<template>' + content + '</template>') + '</div>';
  }).join("");

  const firstTitle = rowLookup.get(readyComparisons[0].type + "/" + readyComparisons[0].slug)?.zh || readyComparisons[0].slug;

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="compare" data-culture-label="游戏与现实" data-culture-index="${e(indexPath)}">
    ${cultureSubnav("compare", culture)}
    <header class="channel-head">
      <div>
        <h1>游戏与现实</h1>
        <p class="muted">共 ${readyComparisons.length} 组高清实拍（${sliderCount} 组同视角拉杆叠图 · ${sideCount} 组异视角并排对照，均可自由切换）</p>
      </div>
    </header>
    <section class="panel exhibit-section" aria-label="游戏与现实对照展区">
      <div class="compare-pager">
        <strong id="compare-current-title">${e(firstTitle)}</strong>
        <div class="compare-pager-ctrl">
          <span class="muted" id="compare-counter">1 / ${readyComparisons.length}</span>
          <button type="button" class="chip" data-action="slider-step" data-dir="-1" aria-label="上一组">‹ 上一组</button>
          <button type="button" class="chip" data-action="slider-step" data-dir="1" aria-label="下一组">下一组 ›</button>
        </div>
      </div>
      ${sliderPanels}
      <div class="compare-picker-block">
        <p class="picker-label">切换其他对照条目（共 ${readyComparisons.length} 组）</p>
        <div class="slider-strip" role="tablist" aria-label="选择对照车型或枪械">${compareThumbs}</div>
      </div>
    </section>
  </main>`;
}

export function cultureBrandsBody(culture, indexPath) {
  const regions = ["全部", ...new Set(culture.brands.map(b => b.region))];
  const featured = culture.brands.filter(b => b.featured);

  const renderTile = (brand, eager = false) => {
    const realText = brand.realBrand.length ? brand.realBrand.slice(0, 2).join(" / ") : "待核实";
    const thumb = brand.sampleMedia
      ? '<span class="brand-thumb' + (brand.kind === "weapons" ? ' weapon-art' : '') + '">' + publicImageMarkup(brand.sampleMedia, "", "96px", eager ? "eager" : "lazy") + '</span>'
      : '<span class="brand-thumb brand-monogram" aria-hidden="true">' + e(brand.name.slice(0, 2).toUpperCase()) + '</span>';
    const searchText = (brand.searchText || [brand.name, brand.realBrand.join(" "), brand.punchline, brand.region].join(" ")).toLowerCase();
    return '<a class="brand-tile" data-route data-brand-slug="' + e(brand.slug) + '" data-brand-kind="' + e(brand.kind) +
      '" data-brand-region="' + e(brand.region) + '" data-brand-search="' + e(searchText) +
      '" href="/culture/brands/' + e(brand.slug) + '/">' +
      thumb +
      '<div class="brand-tile-info">' +
        '<div class="brand-pair"><strong>' + e(brand.name) + '</strong><span class="brand-arrow">⇄</span><span class="brand-real">' + e(realText) + '</span></div>' +
        '<div class="brand-sub"><span class="brand-punch">' + e(brand.punchline) + '</span><span class="brand-count">' + brand.count + ' 款</span></div>' +
      '</div>' +
    '</a>';
  };

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="brands" data-culture-label="厂牌彩蛋" data-culture-index="${e(indexPath)}">
    ${cultureSubnav("brands", culture)}
    <header class="channel-head">
      <div><h1>厂牌彩蛋</h1><p class="muted">${culture.brands.length} 家虚构车厂与枪厂 · 点任意厂牌在文化志内看命名梗与全系条目</p></div>
    </header>
    <section class="panel exhibit-section" aria-labelledby="all-brands-title">
      <div class="section-head"><h2 id="all-brands-title">查厂牌 · 搜与筛</h2><span class="muted" id="brand-match-count">共 ${culture.brands.length} 家</span></div>
      <div class="culture-controls">
        <label class="search"><span class="sr-only">搜索游戏厂牌或现实品牌</span><input id="brand-search" type="search" placeholder="搜游戏厂牌或现实大厂，如 Grotti / Ferrari / 保时捷" maxlength="60"></label>
        <div class="filters" role="group" aria-label="厂牌分类">
          <button type="button" class="chip" data-action="brand-kind" data-id="all" aria-pressed="true">全部 · ${culture.brands.length}</button>
          <button type="button" class="chip" data-action="brand-kind" data-id="vehicles" aria-pressed="false">车厂</button>
          <button type="button" class="chip" data-action="brand-kind" data-id="weapons" aria-pressed="false">枪厂</button>
          <span class="view-divider" aria-hidden="true"></span>
          ${regions.map((region, idx) =>
            '<button type="button" class="chip" data-action="brand-region" data-id="' + e(region) + '" aria-pressed="' + (idx === 0) + '">' + e(region) + '</button>'
          ).join("")}
        </div>
      </div>
      <div class="featured-brands-strip" id="featured-brands-strip">
        <p class="picker-label">热门经典厂牌（点选直达故事与全系）</p>
        <div class="featured-brand-chips">${featured.map(b =>
          '<a class="chip featured-brand-chip" data-route href="/culture/brands/' + e(b.slug) + '/"><strong>' + e(b.name) + '</strong><span>' + e(b.realBrand[0] || b.punchline) + '</span></a>'
        ).join("")}</div>
      </div>
      <div class="brand-wall" id="brand-wall" data-page-size="18">${culture.brands.map(b => renderTile(b, false)).join("")}</div>
      <footer class="panel-footer culture-pager" id="brand-pager" hidden></footer>
    </section>
  </main>`;
}

export function cultureBrandDetailBody(data, culture, brand, indexPath) {
  const rows = data[brand.kind]
    .filter(row => row.brand === brand.name)
    .sort((a, b) => Number(Boolean(a.unique)) - Number(Boolean(b.unique)) || (a.listZh || a.zh).localeCompare(b.listZh || b.zh, "zh-CN"));
  const realText = brand.realBrand.length ? brand.realBrand.join(" / ") : "待核实";
  const kindLabel = brand.kind === "vehicles" ? "车厂" : "枪械与道具厂";
  const catalogName = brand.kind === "vehicles" ? "查车" : "枪械道具";

  const cards = rows.map((row, i) => {
    const img = row.media ? imageMarkup(row.media, "", "(max-width: 700px) 46vw, 370px", i < 4 ? "eager" : "lazy") : "";
    const hook = culture.entries[brand.kind]?.[row.slug]?.hook || row.prototype || "";
    const href = detailPath(brand.kind, row.slug);
    return '<article class="exhibit-card' + (row.unique ? ' is-standout' : '') + (row.culture.movies.length ? ' is-cinema' : '') + '" data-card-slug="' + e(row.slug) + '" data-card-href="' + href + '">' +
      '<a class="exhibit-art' + (brand.kind === "weapons" ? ' weapon-art' : '') + '" data-route href="' + href + '" tabindex="-1">' +
        (img || '<span class="empty-art">暂无图</span>') +
        '<span class="era-badge">' + e(row.classLabel) + '</span>' +
      '</a>' +
      '<div class="exhibit-body">' +
        '<a class="model-title" data-route href="' + href + '">' + e(row.listZh || row.zh) + '</a>' +
        (row.zh !== row.name ? '<span class="model-alias">' + e(row.listEn || row.name) + '</span>' : '') +
        (hook ? '<p class="exhibit-hook">' + e(hook) + '</p>' : '') +
      '</div>' +
    '</article>';
  }).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="brand-detail" data-culture-label="厂牌：${e(brand.name)}" data-culture-index="${e(indexPath)}">
    <div class="breadcrumbs">${smartBackLink("/culture/brands/", "厂牌彩蛋", "返回厂牌彩蛋")} <span class="crumb-sep">/</span> ${route("/culture/", "夜航文化志")}</div>
    <article class="panel brand-detail-head">
      <div class="brand-detail-meta">
        <p class="detail-kicker">${e(kindLabel)} · ${e(brand.region)} · ${e(brand.punchline)}</p>
        <h1>${e(brand.name)} <span class="brand-eq">⇄</span> <span class="brand-real-title">${e(realText)}</span></h1>
        <p class="story-lead-text">${e(brand.note)}</p>
        <div class="brand-detail-actions">
          ${route(filterPath(brand.kind, "brand", brand.name), "去" + catalogName + "按参数对比该厂全部 " + rows.length + " 款 →", "btn small")}
        </div>
      </div>
    </article>
    <section class="exhibit-section" aria-label="该厂牌收录条目">
      <div class="section-head"><h2>收录条目 · 共 ${rows.length} 款</h2><span class="muted">点任意卡片查看详情，返回仍留在此厂牌页</span></div>
      <div class="exhibit-grid" id="collection-grid" data-page-size="24">${cards}</div>
      <footer class="panel-footer culture-pager" id="collection-pager" hidden></footer>
    </section>
  </main>`;
}

export function cultureMoviesBody(culture, indexPath) {
  const exactCount = culture.movies.filter(m => m.levels.includes("确切出镜")).length;
  const seriesCount = culture.movies.filter(m => m.levels.includes("同系列")).length;
  const loreCount = culture.movies.filter(m => m.levels.includes("文化联想")).length;
  const crossCount = culture.movies.filter(m => m.crossType).length;
  const workCount = culture.movies.filter(m => m.entryKind !== "topic").length;
  const topicCount = culture.movies.length - workCount;

  const cards = culture.movies.map((movie, idx) => {
    const img = movie.cover
      ? publicImageMarkup(movie.cover, "", "(max-width: 700px) 46vw, 360px", idx < 6 ? "eager" : "lazy")
      : '<span class="empty-art">暂无封面</span>';
    const counts = [
      movie.vehicleCount ? movie.vehicleCount + " 辆车" : "",
      movie.weaponCount ? movie.weaponCount + " 件枪械道具" : "",
    ].filter(Boolean).join(" · ");
    const displayTitle = movie.entryKind === "topic" ? movie.title : "《" + movie.title + "》";
    const searchText = (movie.searchText || movie.title).toLowerCase();
    return '<a class="movie-card" data-route data-movie-slug="' + e(movie.slug) +
      '" data-movie-levels="' + e(movie.levels.join("|")) + '" data-movie-cross="' + (movie.crossType ? "1" : "0") +
      '" data-movie-search="' + e(searchText) + '" href="/culture/movies/' + e(movie.slug) + '/">' +
      '<span class="movie-card-art">' + img +
        '<span class="ev-pill ' + evidenceClass(movie.topLevel) + '">' + (movie.entryKind === "topic" ? "文化主题" : e(movie.topLevel)) + '</span>' +
      '</span>' +
      '<span class="movie-card-body">' +
        '<strong>' + e(displayTitle) + '</strong>' +
        '<span class="movie-card-meta">' + e(counts) + '</span>' +
      '</span>' +
    '</a>';
  }).join("");

  const subCopy = topicCount
    ? `${workCount} 部影视作品与 ${topicCount} 项文化主题（已合并车与枪重复条目）· 点任意卡片在文化志内集中浏览`
    : `共 ${workCount} 部影视作品（已合并车与枪重复片名）· 点任意作品在文化志内集中浏览`;

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="movies" data-culture-label="影视名场面" data-culture-index="${e(indexPath)}">
    ${cultureSubnav("movies", culture)}
    <header class="channel-head">
      <div><h1>影视名场面</h1><p class="muted">${e(subCopy)}</p></div>
    </header>
    <section class="panel exhibit-section" aria-label="影视作品索引">
      <div class="culture-controls">
        <label class="search"><span class="sr-only">搜索影视作品或关联车型</span><input id="movie-search" type="search" placeholder="搜中英文片名或车型，如 疾速追杀 / Miami Vice / 头文字D" maxlength="60"></label>
        <div class="filters" role="group" aria-label="按证据等级筛选">
          <button type="button" class="chip" data-action="movie-filter" data-id="all" aria-pressed="true">全部 · ${culture.movies.length}</button>
          <button type="button" class="chip" data-action="movie-filter" data-id="确切出镜" aria-pressed="false">含确切出镜 · ${exactCount}</button>
          <button type="button" class="chip" data-action="movie-filter" data-id="同系列" aria-pressed="false">含同系列 · ${seriesCount}</button>
          <button type="button" class="chip" data-action="movie-filter" data-id="文化联想" aria-pressed="false">含文化联想 · ${loreCount}</button>
          <button type="button" class="chip" data-action="movie-filter" data-id="cross" aria-pressed="false">车与枪皆有 · ${crossCount}</button>
        </div>
      </div>
      <p class="muted movie-summary-line" id="movie-match-count">共 ${culture.movies.length} 项索引</p>
      <div class="movie-grid" id="movie-grid" data-page-size="18">${cards}</div>
      <footer class="panel-footer culture-pager" id="movie-pager" hidden></footer>
    </section>
  </main>`;
}

export function cultureMovieDetailBody(culture, movie, indexPath) {
  const vehicles = movie.items.filter(it => it.type === "vehicles");
  const weapons = movie.items.filter(it => it.type === "weapons");

  const renderItemCard = (item, i) => {
    const img = item.media
      ? publicImageMarkup(item.media, "", "(max-width: 700px) 46vw, 370px", i < 4 ? "eager" : "lazy")
      : '<span class="empty-art">暂无图</span>';
    const href = detailPath(item.type, item.slug);
    return '<article class="exhibit-card is-cinema' + (item.unique ? ' is-standout' : '') + '" data-card-slug="' + e(item.slug) + '" data-card-href="' + href + '">' +
      '<a class="exhibit-art' + (item.type === "weapons" ? ' weapon-art' : '') + '" data-route href="' + href + '" tabindex="-1">' +
        img +
        '<span class="era-badge ev-badge ' + evidenceClass(item.level) + '">' + e(item.level) + '</span>' +
      '</a>' +
      '<div class="exhibit-body">' +
        '<a class="model-title" data-route href="' + href + '">' + e(item.zh) + '</a>' +
        '<span class="model-alias">' + e(item.classLabel) + (item.prototype ? ' · ' + e(item.prototype) : '') + '</span>' +
        (item.text ? '<p class="exhibit-hook">' + e(item.text) + '</p>' : '') +
        (item.inherited ? '<p class="exhibit-note muted">沿用基础款原型关联，不代表该变体曾出镜</p>' : '') +
      '</div>' +
    '</article>';
  };

  const counts = [
    vehicles.length ? vehicles.length + " 辆车" : "",
    weapons.length ? weapons.length + " 件枪械道具" : "",
  ].filter(Boolean).join(" · ");

  const displayTitle = movie.entryKind === "topic" ? movie.title : "《" + movie.title + "》";
  const kickerKind = movie.entryKind === "topic" ? "文化主题档案" : "影视关联档案";

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-view="movie-detail" data-culture-label="${e(displayTitle)}" data-culture-index="${e(indexPath)}">
    <div class="breadcrumbs">${smartBackLink("/culture/movies/", "影视名场面", "返回影视名场面")} <span class="crumb-sep">/</span> ${route("/culture/", "夜航文化志")}</div>
    <article class="panel brand-detail-head">
      <div class="brand-detail-meta">
        <p class="detail-kicker">${kickerKind} · <span class="ev-pill ${evidenceClass(movie.topLevel)}">最高等级：${e(movie.topLevel)}</span> · ${e(counts)}</p>
        <h1>${e(displayTitle)}</h1>
        <p class="story-lead-text">下列条目均按现实原型或流行文化线索关联；仅标注「确切出镜」代表现实原型具体型号曾在该作品登场，「同系列」与「文化联想」不夸大为已证实名场面。</p>
        <div class="brand-detail-actions">
          ${vehicles.length ? route(filterPath("vehicles", "movie", movie.title), "去查车筛选该片车辆 →", "btn small") : ""}
          ${weapons.length ? route(filterPath("weapons", "movie", movie.title), "去枪械道具筛选该片条目 →", "btn small") : ""}
        </div>
      </div>
    </article>
    ${vehicles.length ? '<section class="exhibit-section"><h2>关联车辆 · ' + vehicles.length + ' 辆</h2><div class="exhibit-grid">' + vehicles.map(renderItemCard).join("") + '</div></section>' : ''}
    ${weapons.length ? '<section class="exhibit-section"><h2>关联枪械与道具 · ' + weapons.length + ' 件</h2><div class="exhibit-grid">' + weapons.map(renderItemCard).join("") + '</div></section>' : ''}
  </main>`;
}

export function renderShell(template, {type, body, stylesheet, app, title, description, socialImage, entryScript}) {
  const tokens = {
    TITLE: e(title ? title + " | " + siteTitle : siteTitle),
    DESCRIPTION: e(description || overview),
    OPEN_GRAPH_IMAGE: socialImage ? '<meta property="og:image" content="' + e(socialImage) + '">' : "",
    STYLESHEET: stylesheet, APP: app, MAIN: body, ENTRY_SCRIPT: entryScript || "",
    VEHICLE_CURRENT: type === "vehicles" ? ' aria-current="page"' : "",
    WEAPON_CURRENT: type === "weapons" ? ' aria-current="page"' : "",
    CULTURE_CURRENT: type === "culture" ? ' aria-current="page"' : "",
  };
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => tokens[key]);
}
