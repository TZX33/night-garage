# 夜航文化志 · 数据与构建交接

## 接入方式

文化页 `/culture/` 的 `#workspace[data-culture-index]` 提供带内容哈希的 JSON 地址。需要时再读取它，不要硬编码文件名，也不要在查车或枪械道具首屏预取。旧的文化页布局没改版；浏览文化页本身也不会自动请求索引或原型照片。现有详情和图鉴地址不变，第二入口为「枪械道具」但仍用 `/weapons/`。

| JSON | 字段与用法 |
| --- | --- |
| 根节点 | `schemaVersion: 1`，含 `entries`、`comparisons`、`themes`、`brands` |
| 媒体对象 | `{original, width, height, variants: [{width, url}]}`；优先用 variants 组装 `srcset`。点开原图才请求 original。路径均为站内根路径 |
| entries | `entries.vehicles[slug]` / `entries.weapons[slug]` → `{hook, hookKind}`。hook 12–16 字；`curated` 是专题或道具专写，`category` 是按类别统一的视觉提示，不是逐条考证 |
| comparisons | `{type, slug, era, relation, evidence, evidenceUrl, hook, status, game, reality, hotspots}`。relation 为「对应型号 / 综合设计 / 造型参照」；不是官方授权或逐项等同声明 |
| reality | `{media, caption, credit, licence, licenceUrl, url, modification}`。`url` 为 Commons 文件页。展示图片时一起展示作者、许可、出处和站内派生说明，尤其是 BY-SA。不要把站外候选当成已入库 |
| hotspots | `[{part, label, note}]`；每组 2 个，`part` 是可见部位名，短签最多 12 字，不是假定两个画面的固定位置。根据最终裁切摆放，或者先用文字短签 |
| themes | `{id, title, subtitle, cover, items}`；items 是 `{type, slug, era, hook, movie, relation, evidence}`。`movie` 为 `{title, level, text}` 或 null；把确切出镜、同系列和文化联想区分开 |
| brands | `{kind, name, realBrand, region, punchline, note, count, sampleSlug, sampleMedia}`。realBrand 是数组，空数组表示未核实；sampleMedia 是缩略媒体对象或 null。73 个车厂、22 个武器厂均有铭牌；Arras、枪械 Coil 暂无可核实的代表图，不借用别厂图片 |

`status === "ready"` 才能渲染滑动对照；`pending-photo` 的 `reality.media` 是 null，可只展示已存在的游戏图，或暂时不放入对照台。全部候选都是已核对 Commons 作者、许可和文件页的实拍出处；待采集图尚未在本机回读原图。所有实际入库的原图在离线构建时生成 WebP，按原图尺寸限制生成 400 / 640 / 960 / 1440 / 1920 像素宽派生，不放大原图。

## 24 组对照清单

| 状态 | 游戏 ID | 现实图片主体 |
| --- | --- | --- |
| 已入库 | karin-futo-85 | Toyota Corolla Levin GT-APEX（AE86） |
| 已入库 | albany-primo | Pontiac Bonneville SE（1987） |
| 已入库 | benefactor-xls | Mercedes-Benz GL-Class（X166） |
| 已入库 | bravado-bison | Dodge Ram 1500 Rumble Bee（车系造型参照） |
| 已入库 | bravado-buffalo-07 | Dodge Charger SRT8（2007） |
| 已入库 | bravado-buffalo-19 | Dodge Charger SXT（2019） |
| 已入库 | bravado-youga-74 | Dodge Tradesman（1974） |
| 已入库 | declasse-granger | Chevrolet Suburban（2007） |
| 已入库 | maibatsu-sanchez | Yamaha YZ450F |
| 待采集 | grotti-cheetah-95 | Ferrari Testarossa |
| 待采集 | annis-elegy-90 | Nissan Skyline GT-R（BNR32） |
| 待采集 | canis-mesa | Jeep Wrangler YJ（1995） |
| 待采集 | pfister-comet-88 | Porsche 911 Turbo（930） |
| 待采集 | vapid-dominator-65 | Ford Mustang 硬顶（1965） |
| 待采集 | bravado-gauntlet-custom-69 | Dodge Challenger R/T（1970） |
| 待采集 | maibatsu-penumbra-ff-97 | Mitsubishi Eclipse 2.0（1997） |
| 待采集 | classique-stallion-68 | Oldsmobile Cutlass 双门硬顶（1968） |
| 待采集 | dinka-blista-85 | Honda CR-X（第一代） |
| 待采集 | imponte-phoenix-77 | Pontiac Firebird Trans Am（1977） |
| 待采集 | declasse-mamba-gt-64 | Shelby Cobra Daytona Coupe（1964） |
| 待采集 | klose-k17 | Glock 17 |
| 待采集 | duke-1992 | Colt M1911（沿用原站 slug） |
| 待采集 | fairview-kalinga-50 | Desert Eagle（综合造型的部分对照） |
| 待采集 | kozlov-kz-59 | AKM（原站 ID，不是 kozlov-ak） |

待采集照片的文件名、作者和许可见 [data/prototype-comparisons.mjs](data/prototype-comparisons.mjs)；既有实拍许可见 [vehicle-references.js](vehicle-references.js)。在可访问 Commons 的环境运行 `node scripts/fetch-prototypes.mjs`（也可追加一个或多个待采集 ID），它用官方原图入口、遇错误停止、不覆盖本地已入库原图。也可手动把 Commons JPEG 原图保存为 `assets/prototypes/<slug>-hd.jpg`。重跑构建后确认输出为 `24/24`，再逐张复核图中部位和实际展示。在当前环境，直连 DNS 失败，指定的本地代理连接失败，因此未验证远程下载及后续 15 张派生图。

## P0 来源与持续审阅

- [data/equipment.mjs](data/equipment.mjs) 含 20 个新增公开条目，覆盖信号枪、篮球/排球/网球装备、飞盘、钓鱼竿、功能装备、铝制球棒等；已有恐龙主题球棒补入基础款关系。物品清单的参考价格不当作枪店价格。Wortham W-22、Pocketblast DSG、Coil Shocker 没有未经许可就替用的独立图。
- [data/vehicle-review.mjs](data/vehicle-review.mjs) 为首批审阅及冲突来源，连同既有公开快照透出 13 辆勤务变体「不可登记」。Bison 1800 的登记费、售价区间与载物来自 GTABase；座位数与旧记录有分歧，不参与数值排序。Youga '74、Dominator '65 的座位数和 Primo 的驱动形式也保留分歧。无法核实的值保持空缺或「未核实」，不把基础款的规格套给勤务版。
- [scripts/review-upstream.mjs](scripts/review-upstream.mjs) 用法：`node scripts/review-upstream.mjs snapshot.json`。支持旧格式 `{updated, entries}`，以及把同格式分到 `{vehicles, weapons, equipment}`。每行至少有 `slug, name, spoiler:false`；可带 `class, manufacturer, baseSlug` 和上游字段。只有明确设置 `complete:true` 的新分组才检查缺项；旧车辆快照保留基础款缺项检查。旧日期在报告标记 `olderSnapshot`。身份不一致单列，不直接生成字段更新；未明确非剧透的候选排除。它只生成审阅报告，不入库、不联网、不输出解锁原文。

## 验证入口

`npm run build` 先构建静态站并扫描实际发布目录，再运行 Playwright。本机受限模式可用 `NIGHT_GARAGE_SINGLE_PROCESS=1 npm run build`。新增四组覆盖：传动轴双语搜索和排序；登记和道具规格；文化索引、图片许可与首屏请求隔离；上游身份与字段差分及剧透排除。待采集照片不计入本地已通过的图像验证。
