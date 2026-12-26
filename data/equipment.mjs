// Only reviewed, non-story identities and descriptive fields enter the public catalog.
const gtabase = "https://www.gtabase.com/gta-6/weapons/";
const itemList = "https://leonidapedia.wiki/catalog/other-items";
const meleeList = gtabase + "best-machine-guns/?class=melee";

export const equipmentUpdated = "2026-12-26";
export const equipmentEntries = [
  {slug: "arras-flasher", name: "Arras Flasher", nameZh: "阿拉斯信号枪", class: "Flare Gun", manufacturer: "Arras", manufacturerZh: "阿拉斯",
    slot: "sidearm", attachments: [], sourceUrl: gtabase + "arras-flasher", description: "信号用途的短枪，GTABase 未公布具体性能数值。", required: false},
  ...[
    ["basketball", "Basketball", "篮球", "带弧形球缝的运动用球。", gtabase, 20],
    ["tennis-racket", "Tennis Racket", "网球拍", "椭圆拍框与交织网线，用于网球练习。", "https://www.magicgameworld.com/gta-6-tennis-racket-waterfront-courts/", 15],
    ["volleyball", "Volleyball", "排球", "分片拼接的运动用球。", "https://gta.mtwildwood.net/weapons/volleyball/", 15],
    ["football", "Football", "美式橄榄球", "与图鉴已有的迷你款分列。", gtabase + "football"],
    ["wheee-disc", "Wheee Disc", "Wheee 飞盘", "圆盘形运动道具。", itemList, 25],
    ["tennis-ball", "Tennis Ball", "网球", "独立于球拍的练习用球。", itemList, 5],
    ["golf-ball", "Golf Ball", "高尔夫球", "独立于球杆的小球。", itemList, 5],
    ["fishing-rod", "Fishing Rod", "钓鱼竿", "细长竿身与渔线轮构成的垂钓装备。", "https://thegta.wiki/wiki/weapons-in-gta-vi/"],
    ["binoculars", "Binoculars", "双筒望远镜", "并排双镜筒的观察装备。", itemList, 50],
    ["camera", "Camera", "相机", "游戏内物品清单单列的拍摄道具。", itemList],
    ["gas-can", "Gas Can", "油桶", "带把手的便携燃油容器。", gtabase],
    ["parachute", "Parachute", "降落伞", "以伞包形式携带的空中装备。", itemList, 300],
    ["metal-detector", "Metal Detector", "金属探测器", "长杆末端带探头的探测道具。", itemList, 25],
  ].map(([slug, name, nameZh, description, sourceUrl, itemValue]) => ({
    slug, name, nameZh, class: "Equipment", description, sourceUrl, itemValue,
    ...(itemValue != null && {valueSource: itemList}),
  })),
  ...[
    ["aluminum-bat", "Aluminum Bat", "铝制球棒", "铝制近战球棒；来源将它单列，不当作木棒换色。", gtabase + "comparison/?weapon1=aluminum-bat&weapon2=brontasaurus-bat"],
    ["mallet", "Mallet", "木槌", "物品清单单列的槌类道具。", itemList],
    ["chefs-knife", "Chef's Knife", "厨师刀", "厨房刀具，在资料中单列为近战道具。", meleeList],
    ["cleaver", "Cleaver", "斩切刀", "宽刀面的近战道具。", meleeList],
    ["club-hammer", "Club Hammer", "短柄方头锤", "与图鉴已有的锤和长柄大锤分列。", meleeList],
    ["fillet-knife", "Fillet Knife", "鱼片刀", "窄刀面的近战道具。", meleeList],
  ].map(([slug, name, nameZh, description, sourceUrl, baseSlug]) => ({
    slug, name, nameZh, class: "Melee", slot: "melee", description, sourceUrl,
    ...(baseSlug && {baseSlug, isUnique: true, baseName: "Baseball Bat"}),
  })),
].map(row => ({...row, spoiler: false}));

export const equipmentUpdates = {
  "brontasaurus-bat": {
    baseSlug: "baseball-bat", baseName: "Baseball Bat", description: "带恐龙主题设计的独特棒球棒。",
    reviewSource: gtabase + "comparison/?weapon1=aluminum-bat&weapon2=brontasaurus-bat",
  },
  "mini-football": {class: "Equipment", slot: "", description: "与普通橄榄球分列的迷你运动道具。", reviewSource: itemList},
  "golf-club": {class: "Equipment", slot: "", description: "长杆身，末端带高尔夫杆头。", reviewSource: itemList},
  "wortham-w-22": {imageStatus: "暂无经核可展示的独立游戏图", reviewSource: "https://www.gtabase.com/weapons/gta-6/wortham-w22"},
  "pocketblast-dsg": {manufacturer: "Deever Tech", manufacturerZh: "迪弗科技", clipSize: 30, imageStatus: "暂无经核可展示的独立游戏图", reviewSource: gtabase + "pocketblast-dsg"},
  "coil-shocker": {imageStatus: "暂无经核可展示的独立游戏图", reviewSource: gtabase},
  "fairview-kalinga-50": {realLife: "FK BRNO / Desert Eagle hybrid", realLifeZh: "FK BRNO 与沙漠之鹰的综合造型", reviewSource: gtabase + "kalinga-50"},
  "klose-k17": {realLife: "Glock 17 / SIG Sauer P320", realLifeZh: "格洛克 17／SIG Sauer P320", reviewSource: "https://www.gtabase.com/weapons/gta-6/klose-k17"},
};
