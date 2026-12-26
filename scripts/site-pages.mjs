import {
  configs, escapeHtml as e, imageMarkup, bannerSizes, detailPath, filterPath, formatMetric,
} from "./catalog-shared.mjs";

const pageInfo = {
  vehicles: ["查车", "每一辆车，都有来历", "车辆图鉴", "搜名称、现实原型或影视作品"],
  weapons: ["查枪", "挑一把顺手的，其余交给夜晚", "枪械图鉴", "搜名称、现实原型或影视作品"],
  culture: ["夜航文化志", "夜航文化志", "夜航文化志"],
};
const siteTitle = "夜航车库 · GTA VI 无剧透伴玩手册";
const overview = "不剧透、不破衡的 GTA VI 双语车辆、枪械资料与文化故事。";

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

function pictureStage(type, row) {
  if (!row.media) return '<div class="detail-no-photo">暂无可展示的游戏图</div>';
  const [path, width, height] = row.media;
  const image = imageMarkup(row.media, row.zh + " 游戏展示图",
    "(max-width: 700px) calc(100vw - 54px), (max-width: 1280px) 52vw, 670px", "high");
  const photo = row.photos.find(item => item.path);
  return '<figure class="detail-picture ' + (type === "weapons" ? 'weapon-art' : '') + '">' +
    '<a class="picture-link" href="' + e(path) + '" data-original data-width="' + width + '" data-height="' + height +
    '" data-name="' + e(row.zh) + '" aria-label="查看原始大图：' + e(row.zh) + '">' + image + '</a>' +
    '<figcaption>查看原始大图 · ' + width + ' × ' + height + ' · ' + e(photo.label) +
    (photo.credit ? ' · ' + e(photo.credit) : '') +
    ' ' + link(photo.source, "图片出处") + ' ' + link(photo.original, "上游原图") +
    ' ' + link(photo.creditUrl, "原视频") + ' ' + link(photo.licenceUrl, "图像许可") + '</figcaption></figure>';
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

export function detailBody(type, row, family, indexPath) {
  const configuration = configs[type];
  const {culture, appearances = []} = row;
  const base = family.find(entry => entry.slug === row.baseSlug);
  const variants = family.filter(entry => entry.slug !== row.slug && entry !== base);
  const linkedFamily = row.baseSlug || row.slug;
  const baseLabel = type === "vehicles" ? "基础款" : "常规款";
  const statRows = Object.entries(configuration.metrics).map(([key, metric]) => {
    const [url, source] = row.sources?.[key] ?? [];
    const value = row.prices?.[key] || formatMetric(type, row, key);
    return '<div><dt>' + e(metric.full) + '</dt><dd>' + e(value) + ' ' + link(url, source) + '</dd></div>';
  }).join("");
  const factRows = row.facts.map(([label, value]) =>
    '<div><dt>' + e(label) + '</dt><dd>' + e(value) + '</dd></div>').join("");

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
        <div class="detail-media">${pictureStage(type, row)}${additionalPhotos(row)}</div>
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

export function cultureBody(data, art) {
  const featured = [
    ["vehicles", "karin-futo-85"], ["vehicles", "canis-mesa"], ["vehicles", "grotti-cheetah-95"],
    ["vehicles", "annis-elegy-90"], ["weapons", "klose-k17"], ["weapons", "duke-1992"],
  ];
  const stories = featured.map(([type, slug]) => {
    const row = data[type].find(entry => entry.slug === slug);
    if (!row) return "";
    const {culture} = row;
    return '<article class="panel culture-story' + (culture.movies.length ? ' is-cinema' : '') + '"><h3>' +
      route(detailPath(type, slug), row.zh) + '</h3><p class="model-alias">' + e(row.name) + '</p><p>' +
      e(culture.icon || row.prototype) + '</p>' + (culture.movies.length ?
        '<ul class="movie-links">' + movieLinks(type, culture.movies) + '</ul>' : '') + '</article>';
  }).join("");

  const index = key => Object.keys(configs).map(type => {
    const values = [...new Set(data[type].flatMap(row => key === "brand" ? [row.brand] :
      row.culture.movies.map(movie => movie.title)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
    return '<details class="detail-extra"><summary>' + pageInfo[type][2] + ' · ' + values.length + '</summary><div class="related-links">' +
      values.map(value => route(filterPath(type, key, value), value)).join("") + '</div></details>';
  }).join("");

  return `<main class="wrap culture-page" id="workspace" data-page="culture">
    ${banner("culture", art)}
    <section class="panel detail-section culture-evidence">
      <h2>怎么看关联证据</h2>
      <dl><div><dt>现实原型</dt><dd>对应型号：资料指向具体型号。综合设计：参考多种型号。造型参照：只比较外观，不能锁定型号。</dd></div>
      <div><dt>影视文化</dt><dd>确切出镜：原型型号确实入镜。同系列：同平台、不同年款或型号。文化联想：题材、台词或风格的呼应。</dd></div>
      <div><dt>厂牌命名</dt><dd>未见可核的厂方出处时，按社区解读标注。</dd></div></dl>
    </section>
    <section class="culture-featured"><h2>从熟悉的画面读起</h2><div class="culture-grid">${stories}</div></section>
    <section class="panel detail-section"><h2>按厂牌找故事</h2>${index("brand")}</section>
    <section class="panel detail-section"><h2>按影视作品找图鉴</h2>${index("movie")}</section>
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
