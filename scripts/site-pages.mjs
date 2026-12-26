import {
  configs, escapeHtml as e, imageMarkup, bannerSizes, detailPath, filterPath, formatMetric,
} from "./catalog-shared.mjs";

const pageInfo = {
  vehicles: ["查车", "每一辆车，都有来历", "车辆图鉴", "搜名称、现实原型或影视作品"],
  weapons: ["枪械道具", "挑一件顺手的，其余交给夜晚", "枪械与道具图鉴", "搜名称、现实原型或影视作品"],
  culture: ["夜航文化志", "夜色之外，现实回声", "夜航文化志"],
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

function movieLinks(type, movies) {
  return movies.map(({title, level, text}) =>
    '<li><strong>' + e(level) + '</strong> ' + route(filterPath(type, "movie", title), "《" + title + "》") +
    (text ? '<p>' + e(text) + '</p>' : '') + '</li>').join("");
}

function brandLink(type, row) {
  return row.brand ? route(filterPath(type, "brand", row.brand), row.brandZh || row.brand) : "";
}

function publicImageMarkup(media, alt, sizes, priority = "lazy") {
  if (!media?.variants?.length) return "";
  const srcset = media.variants.map(v => v.url + " " + v.width + "w").join(", ");
  const fallback = media.variants[Math.min(1, media.variants.length - 1)].url;
  const attrs = priority === "high" ? ' fetchpriority="high"' : priority === "eager" ? "" : ' loading="lazy"';
  return '<img src="' + e(fallback) + '" srcset="' + e(srcset) + '" sizes="' + e(sizes) + '" width="' +
    media.width + '" height="' + media.height + '" alt="' + e(alt) + '" decoding="async"' + attrs + '>';
}

function banner(type, media) {
  const mobileSources = media[3].slice(0, 2).map(([width, hash]) => "/static/" + hash + ".webp " + width + "w").join(", ");
  const desktop = [...media.slice(0, 3), media[3].slice(-2)];
  const html = '<section class="hero hero-' + type + '" aria-labelledby="hero-title">' +
    '<picture><source media="(max-width: 700px)" sizes="calc(100vw - 28px)" srcset="' + mobileSources + '">' +
    imageMarkup(desktop, "", bannerSizes, "high").replace("<img ", '<img class="hero-art" ') + "</picture>" +
    '<div class="hero-content"><h1 id="hero-title">' + e(pageInfo[type][1]) + '</h1></div></section>';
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
        <button class="btn small" type="button" data-action="compare-open" aria-label="${compare}" disabled>对比 <span data-compare-count>0</span>/4</button>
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

function sliderMarkup(item, name, {sizes, compact = false} = {}) {
  const reality = item.reality;
  const imgSizes = sizes || "(max-width: 700px) calc(100vw - 44px), 860px";
  const gameImg = publicImageMarkup(item.game, name + " 游戏实机画面", imgSizes, "eager");
  const realImg = publicImageMarkup(reality.media, reality.caption || name + " 现实原型实拍", imgSizes, "eager");
  const hotspotBtns = item.hotspots.map((point, idx) =>
    '<button type="button" class="hotspot-pill" data-action="hotspot-select" data-idx="' + idx + '" aria-pressed="' + (idx === 0) + '">' +
    '<span class="hotspot-part">' + e(point.part) + '</span>' + e(point.label) + '</button>'
  ).join("");
  const hotspotNotes = item.hotspots.map((point, idx) =>
    '<p class="hotspot-note" data-hotspot-note="' + idx + '"' + (idx === 0 ? '' : ' hidden') + '>' + e(point.note) + '</p>'
  ).join("");
  const licence = link(reality.licenceUrl, reality.licence) || e(reality.licence);
  return '<div class="compare-stage' + (compact ? ' is-compact' : '') + '" data-ba-slider style="--split:50%">' +
    '<div class="ba-viewport">' +
      '<div class="ba-layer ba-real">' + realImg + '<span class="ba-tag ba-tag-right">现实 · ' + e(reality.caption) + '</span></div>' +
      '<div class="ba-layer ba-game">' + gameImg + '<span class="ba-tag ba-tag-left">游戏 · ' + e(name) + '</span></div>' +
      '<div class="ba-divider" aria-hidden="true"><span class="ba-knob">⇄</span></div>' +
      '<input class="ba-range" type="range" min="0" max="100" value="50" aria-label="拖动对比游戏画面与现实原型">' +
    '</div>' +
    '<div class="ba-bar">' +
      '<div class="ba-presets" role="group" aria-label="快捷切换画面">' +
        '<button type="button" class="chip" data-action="ba-preset" data-val="100">看游戏</button>' +
        '<button type="button" class="chip" data-action="ba-preset" data-val="50" aria-pressed="true">对半</button>' +
        '<button type="button" class="chip" data-action="ba-preset" data-val="0">看现实</button>' +
      '</div>' +
      '<span class="ba-meta">' + e(item.era) + ' · ' + e(item.relation) + '</span>' +
    '</div>' +
    '<div class="hotspot-box">' +
      '<p class="ba-hook">' + e(item.hook) + '</p>' +
      '<div class="hotspot-pills" role="group" aria-label="视觉辨识锚点">' + hotspotBtns + '</div>' +
      hotspotNotes +
    '</div>' +
    '<p class="ba-credit">现实图：' + e(reality.credit) + ' · ' + licence + ' · ' + link(reality.url, "Commons 出处") +
    ' · <a class="source" href="' + e(reality.media.original) + '" data-original data-name="' + e(reality.caption) +
    '" data-width="' + reality.media.width + '" data-height="' + reality.media.height + '">查看现实原图</a>' +
    (compact ? '' : ' · ' + route(detailPath(item.type, item.slug), "进入词条 →", "source")) + '</p>' +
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
    '" data-name="' + e(row.zh) + '" aria-label="查看原始大图：' + e(row.zh) + '">' + image + '</a>' +
    '<figcaption>查看原始大图 · ' + width + ' × ' + height + ' · ' + e(photo.label) +
    (photo.credit ? ' · ' + e(photo.credit) : '') +
    ' ' + link(photo.source, "图片出处") + ' ' + link(photo.original, "上游原图") +
    ' ' + link(photo.creditUrl, "原视频") + ' ' + link(photo.licenceUrl, "图像许可") + '</figcaption></figure>';

  if (!comparison || comparison.status !== "ready" || !comparison.reality?.media) {
    return gameFigure;
  }
  return '<div class="detail-stage-wrap">' +
    '<div class="stage-tabs" role="tablist" aria-label="切换视图">' +
      '<button type="button" class="chip" role="tab" data-action="detail-stage" data-mode="game" aria-pressed="true">游戏实机</button>' +
      '<button type="button" class="chip" role="tab" data-action="detail-stage" data-mode="compare" aria-pressed="false">⇄ 游戏与现实拉杆对照</button>' +
    '</div>' +
    gameFigure +
    '<div data-stage-pane="compare" hidden><template data-compare-template>' +
      sliderMarkup(comparison, row.zh, {sizes: "(max-width: 700px) calc(100vw - 54px), 670px", compact: true}) +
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
  const source = link(photo.url, "Wikimedia Commons 原图");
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

export function detailBody(type, row, family, indexPath, comparison = null) {
  const configuration = configs[type];
  const {culture, appearances = []} = row;
  const base = family.find(entry => entry.slug === row.baseSlug);
  const variants = family.filter(entry => entry.slug !== row.slug && entry !== base);
  const linkedFamily = row.baseSlug || row.slug;
  const baseLabel = type === "vehicles" ? "基础款" : "常规款";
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
    <div class="breadcrumbs">${route(configuration.path, "返回" + pageInfo[type][0])}${row.brand ? " / " + brandLink(type, row) : ""}</div>
    <article class="panel detail-lead${row.unique ? " is-standout" : ""}${culture.movies.length ? " is-cinema" : ""}">
      <header class="detail-heading">
        <div><p class="detail-kicker">${e(row.classLabel)}${row.unique ? " · " + e(row.variant || configuration.unique) : ""}</p>
        <h1>${e(row.zh)}</h1>${row.zh !== row.name ? '<p class="detail-alias">' + e(row.name) + (row.communityName ? " · 中文名为社区参考" : "") + '</p>' : ""}</div>
        <div class="detail-actions">
          <button class="btn small" data-action="compare-toggle" data-id="${e(row.slug)}" data-name="${e(row.zh)}" aria-pressed="false">加入对比</button>
          <button class="btn small" data-action="compare-open" aria-label="${type === "vehicles" ? "车型对比" : "枪械对比"}" disabled>对比 <span data-compare-count>0</span>/4</button>
        </div>
      </header>
      <div class="detail-intro">
        <div class="detail-media">${pictureStage(type, row, comparison)}${additionalPhotos(row)}</div>
        <div class="rapid-read">
          <section class="story-step"><h2>游戏里是什么</h2>
            <p>${brandLink(type, row)} ${e(row.classLabel)} · ${e(row.variant || (row.unique ? configuration.unique : configuration.standard))}。${base ? " 对应" + baseLabel + "为 " + route(detailPath(type, base.slug), base.zh) + "。" : ""}${appearances.length ? ' <a href="#appearances">' + appearances.length + " 套原厂外观</a>。" : ""}</p>
          </section>
          <section class="story-step"><h2>现实中像什么</h2>
            ${row.prototype ? '<p><strong>' + e(row.prototypeLevel) + '：</strong>' + e(row.prototype) + '</p>' : '<p>尚无可靠的具体原型资料。</p>'}
            ${culture.icon ? '<p>' + e(culture.icon) + '</p>' : ""}
            ${link(row.prototypeSource, "原型考据来源")}${prototypeFigure(row.prototypePhoto)}
          </section>
          <section class="story-step"><h2>在哪里见过 · 文化故事</h2>
            ${culture.inherited ? '<p class="muted">以下文化关联沿用基础款原型，不代表此变体曾出镜。</p>' : ""}
            ${culture.movies.length ? '<ul class="movie-links">' + movieLinks(type, culture.movies) + '</ul>' : ""}
            ${culture.movieNote ? '<p>' + e(culture.movieNote) + '</p>' : ""}
            ${culture.brandNote || culture.naming ? '<p><strong>厂牌与命名 · 社区解读</strong> ' + e([culture.brandNote, culture.naming].filter(Boolean).join(" ")) + '</p>' : ""}
            ${!culture.movies.length && !culture.brandNote && !culture.naming && !culture.movieNote ? '<p>暂无可引用的影视或命名考据。</p>' : ""}
            ${route("/culture/", "浏览夜航文化志")}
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

export function cultureBody(data, art, indexPath, culture) {
  const rowLookup = new Map([
    ...data.vehicles.map(row => ["vehicles/" + row.slug, row]),
    ...data.weapons.map(row => ["weapons/" + row.slug, row]),
  ]);

  // Zone 1: 4 Immersive Curated Themes
  const themePosters = culture.themes.map((theme, idx) =>
    '<button type="button" class="theme-poster" data-action="theme-select" data-id="' + e(theme.id) + '" aria-pressed="' + (idx === 0) + '">' +
      publicImageMarkup(theme.cover, "", "(max-width: 700px) 46vw, 290px", idx < 2 ? "eager" : "lazy") +
      '<span class="theme-poster-copy"><strong>' + e(theme.title) + '</strong><span>' + e(theme.subtitle) + '</span></span>' +
    '</button>'
  ).join("");

  const themeGrids = culture.themes.map((theme, idx) => {
    const cards = theme.items.map(item => {
      const row = rowLookup.get(item.type + "/" + item.slug);
      if (!row) return "";
      const img = row.media ? imageMarkup(row.media, "", "(max-width: 700px) 46vw, 370px", "lazy") : "";
      const hasCinema = Boolean(item.movie?.title);
      return '<article class="exhibit-card' + (row.unique ? ' is-standout' : '') + (hasCinema ? ' is-cinema' : '') + '">' +
        '<a class="exhibit-art' + (item.type === "weapons" ? ' weapon-art' : '') + '" data-route href="' + detailPath(item.type, item.slug) + '">' +
          (img || '<span class="empty-art">暂无图</span>') +
          '<span class="era-badge">' + e(item.era) + '</span>' +
        '</a>' +
        '<div class="exhibit-body">' +
          '<a class="model-title" data-route href="' + detailPath(item.type, item.slug) + '">' + e(row.zh) + '</a>' +
          '<p class="exhibit-hook">' + e(item.hook) + '</p>' +
          '<div class="exhibit-tags">' +
            '<span class="mini-tag">' + e(item.relation) + '</span>' +
            (hasCinema ? route(filterPath(item.type, "movie", item.movie.title), "《" + item.movie.title + "》", "mini-tag cinema-tag") : "") +
          '</div>' +
        '</div>' +
      '</article>';
    }).join("");
    return '<div class="exhibit-grid" data-theme-panel="' + e(theme.id) + '"' + (idx === 0 ? '' : ' hidden') + '>' + cards + '</div>';
  }).join("");

  // Zone 2: Interactive Game <-> Real-Life Slider Exhibition
  const readyComparisons = culture.comparisons.filter(item => item.status === "ready" && item.reality?.media);
  const compareThumbs = readyComparisons.map((item, idx) => {
    const row = rowLookup.get(item.type + "/" + item.slug);
    const title = row?.zh || item.slug;
    const thumb = publicImageMarkup(item.game, "", "130px", idx < 6 ? "eager" : "lazy");
    return '<button type="button" class="slider-thumb" data-action="slider-pick" data-id="' + e(item.slug) + '" aria-pressed="' + (idx === 0) + '">' +
      '<span class="slider-thumb-img' + (item.type === "weapons" ? ' weapon-art' : '') + '">' + thumb + '</span>' +
      '<span>' + e(title) + '</span></button>';
  }).join("");

  const sliderPanels = readyComparisons.map((item, idx) => {
    const row = rowLookup.get(item.type + "/" + item.slug);
    const name = row?.zh || item.slug;
    const content = sliderMarkup(item, name, {sizes: "(max-width: 700px) calc(100vw - 44px), 860px"});
    // Mount first slider directly; keep remaining panels inside <template> so only active slider images load on demand!
    return '<div class="slider-panel" data-slider-panel="' + e(item.slug) + '"' + (idx === 0 ? '' : ' hidden') + '>' +
      (idx === 0 ? content : '<template>' + content + '</template>') + '</div>';
  }).join("");

  // Zone 3: Visual Brand Wall
  const regions = ["全部", ...new Set(culture.brands.map(b => b.region))];
  const brandFilters =
    '<div class="filters" role="group" aria-label="厂牌分类">' +
      '<button type="button" class="chip" data-action="brand-kind" data-id="all" aria-pressed="true">全部 · ' + culture.brands.length + '</button>' +
      '<button type="button" class="chip" data-action="brand-kind" data-id="vehicles" aria-pressed="false">车厂</button>' +
      '<button type="button" class="chip" data-action="brand-kind" data-id="weapons" aria-pressed="false">枪厂</button>' +
      '<span class="view-divider" aria-hidden="true"></span>' +
      regions.map((region, idx) =>
        '<button type="button" class="chip" data-action="brand-region" data-id="' + e(region) + '" aria-pressed="' + (idx === 0) + '">' + e(region) + '</button>'
      ).join("") +
    '</div>';

  const brandTiles = culture.brands.map(brand => {
    const realText = brand.realBrand.length ? brand.realBrand.slice(0, 2).join(" / ") : "待核实";
    const thumb = brand.sampleMedia
      ? '<span class="brand-thumb' + (brand.kind === "weapons" ? ' weapon-art' : '') + '">' + publicImageMarkup(brand.sampleMedia, "", "96px", "lazy") + '</span>'
      : '<span class="brand-thumb brand-monogram" aria-hidden="true">' + e(brand.name.slice(0, 2).toUpperCase()) + '</span>';
    return '<a class="brand-tile" data-route data-brand-kind="' + e(brand.kind) + '" data-brand-region="' + e(brand.region) +
      '" href="' + filterPath(brand.kind, "brand", brand.name) + '" title="' + e(brand.note) + '">' +
      thumb +
      '<div class="brand-tile-info">' +
        '<div class="brand-pair"><strong>' + e(brand.name) + '</strong><span class="brand-arrow">⇄</span><span class="brand-real">' + e(realText) + '</span></div>' +
        '<div class="brand-sub"><span class="brand-punch">' + e(brand.punchline) + '</span><span class="brand-count">' + brand.count + ' 款</span></div>' +
      '</div>' +
    '</a>';
  }).join("");

  // Movie quick tags (compact visual bar)
  const moviePills = ["vehicles", "weapons"].flatMap(type => {
    const titles = [...new Set(data[type].flatMap(row => row.culture.movies.map(m => m.title)))].sort((a, b) => a.localeCompare(b, "zh-CN"));
    return titles.map(title => route(filterPath(type, "movie", title), "《" + title + "》", "mini-tag cinema-tag"));
  }).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture" data-culture-index="${e(indexPath)}">
    ${banner("culture", art)}
    <nav class="culture-jump-bar" aria-label="文化展馆分区">
      <a href="#zone-themes" class="chip" aria-pressed="true">逛专题 · 4 馆</a>
      <a href="#zone-compare" class="chip">⇄ 实拍拉杆对照 · ${readyComparisons.length} 组</a>
      <a href="#zone-brands" class="chip">厂牌铭牌墙 · ${culture.brands.length} 家</a>
      <details class="legend-popover"><summary class="chip">证据分级</summary>
        <div class="legend-card">
          <p><strong>原型：</strong>对应型号 / 综合设计 / 造型参照</p>
          <p><strong>影视：</strong>确切出镜 / 同系列 / 文化联想</p>
          <p><strong>厂牌：</strong>未见厂方出处均标社区解读</p>
        </div>
      </details>
    </nav>

    <section class="exhibit-section" id="zone-themes" aria-labelledby="themes-title">
      <header class="section-head"><h2 id="themes-title">逛专题</h2><p class="muted">按年代、地域与文化脉络直接看图挑车</p></header>
      <div class="theme-posters" role="tablist" aria-label="策展专题">${themePosters}</div>
      ${themeGrids}
    </section>

    <section class="panel exhibit-section" id="zone-compare" aria-labelledby="compare-title">
      <header class="section-head"><h2 id="compare-title">游戏 ⇄ 现实对照台</h2><p class="muted">拖动滑杆，一眼看清游戏造型与现实原型的呼应（${readyComparisons.length} 组高清实拍）</p></header>
      <div class="slider-strip" role="tablist" aria-label="选择对照车型或枪械">${compareThumbs}</div>
      ${sliderPanels}
    </section>

    <section class="panel exhibit-section" id="zone-brands" aria-labelledby="brands-title">
      <header class="section-head"><h2 id="brands-title">虚构厂牌 ⇄ 现实大厂</h2><p class="muted">点铭牌直达该厂全系图鉴</p></header>
      ${brandFilters}
      <div class="brand-wall" id="brand-wall">${brandTiles}</div>
    </section>

    <section class="panel detail-section" aria-labelledby="movies-title">
      <h2 id="movies-title">按影视作品直达</h2>
      <div class="movie-cloud">${moviePills}</div>
    </section>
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
