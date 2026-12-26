// Hotspots use named visual parts rather than guessing percentages across two images.
const licences = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
};

function commons(slug, file, caption, credit, licence) {
  return {
    path: "assets/prototypes/" + slug + "-hd.jpg",
    url: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file.replaceAll(" ", "_")),
    caption, credit, licence, licenceUrl: licences[licence],
  };
}

const current = [
  ["karin-futo-85", "1980 年代", "对应型号", "方灯短尾一眼认出八十年代轻跑", [
    ["车头", "矩形固定灯", "照片是固定灯的 Levin，不是翻灯 Trueno。"],
    ["侧面", "双门短尾", "观察车门与后侧窗形成的紧凑比例。"],
  ]],
  ["albany-primo", "1980 年代", "造型参照", "平直腰线拉长规整的四门车身", [
    ["侧面", "平直腰线", "注意由前到后的水平车身线。"],
    ["车尾", "矩形尾灯", "从后方观察平直的灯组与行李厢盖。"],
  ]],
  ["benefactor-xls", "2010 年代", "对应型号", "宽格栅高车身搭出豪华越野气场", [
    ["车头", "宽横格栅", "前脸的宽横条与大灯共同拉宽车头。"],
    ["侧面", "后三角窗", "从车窗延伸线看长车身比例。"],
  ]],
  ["bravado-bison", "2000–2010 年代", "造型参照", "高车头四门短货斗勾勒美式皮卡", [
    ["车头", "竖直车鼻", "宽车头与高位车盖是这一类皮卡的识别点。"],
    ["侧面", "四门短斗", "对照双排车厢与后货斗的相对长度。"],
  ]],
  ["bravado-buffalo-07", "2000 年代", "对应型号", "大嘴格栅配上厚实的四门肌肉身", [
    ["车头", "十字格栅", "现实款的格栅分区比游戏车更明确。"],
    ["侧面", "高肩线", "车门上缘收紧了窗带比例。"],
  ]],
  ["bravado-buffalo-19", "2010 年代", "对应型号", "细长灯眉衬出贴地的四门姿态", [
    ["车头", "窄灯宽口", "灯组与中部格栅排成一条横线。"],
    ["侧面", "短尾高肩", "观察后车门如何过渡到后轮拱。"],
  ]],
  ["bravado-youga-74", "1970 年代", "对应型号", "方盒车厢接短车鼻的复古厢车", [
    ["车头", "短车鼻", "车头相对大厢体显得很短。"],
    ["侧面", "大块厢体", "笔直车顶和垂直车尾组成方盒。"],
  ]],
  ["declasse-granger", "2000 年代", "对应型号", "长车顶带大侧窗的全尺寸越野车", [
    ["侧面", "长后侧窗", "最后一段侧窗还能延伸到后轮之后。"],
    ["车头", "分层灯组", "比较车灯与格栅的横向分层。"],
  ]],
  ["maibatsu-sanchez", "2000–2010 年代", "造型参照", "高泥挡大辐条轮是越野摩托脸", [
    ["车头", "高位泥挡", "泥挡明显离开前轮，留下醒目的间隙。"],
    ["车轮", "辐条前轮", "大直径前轮和细辐条比外壳更醒目。"],
  ]],
].map(([slug, era, relation, hook, hotspots]) => ({
  type: "vehicles", slug, era, relation, hook, hotspots,
}));

const sourced = [
  ["vehicles", "grotti-cheetah-95", "1980–1990 年代", "综合设计", "低楔车鼻配横向鳍片宽尾跑车", [
    ["车门", "平行进气鳍", "从车门后半部找横向并列的鳍片。"],
    ["车头", "低矮楔面", "与车侧一样，高度从车头向座舱抬升。"],
  ], "061 - Ferrari Testarossa - Flickr - Price-Photography.jpg", "Ferrari Testarossa", "Michael Price", "CC BY 2.0"],
  ["vehicles", "annis-elegy-90", "1990 年代", "对应型号", "低平车头配方灯的日系双门跑车", [
    ["车头", "横向方灯", "矩形灯贴着低矮车盖边缘排开。"],
    ["侧面", "双门肩线", "观察低车顶与高些的后轮拱。"],
  ], "Nissan SKYLINE GT-R (BNR32) front.JPG", "Nissan Skyline GT-R（BNR32）", "Tokumeigakarinoaoshima", "CC0"],
  ["vehicles", "canis-mesa", "1980–1990 年代", "造型参照", "方寸车身配外抛轮拱的硬派越野", [
    ["侧面", "外抛轮眉", "比较轮拱包边怎样突出车身。"],
    ["车头", "竖向格栅", "YJ 用矩形灯，仅比对车系特征，不锁定游戏原型代次。"],
  ], "1995 Jeep Wrangler YJ (Front Left).jpg", "Jeep Wrangler YJ（1995，车系参照）", "Jim Epler", "CC BY 2.0"],
  ["vehicles", "pfister-comet-88", "1980 年代", "造型参照", "圆灯隆起车鼻接着一条溜背弧线", [
    ["车头", "独立圆灯", "看两侧抬高的翼子板与较低中段。"],
    ["侧面", "弧形车顶", "从挡风玻璃沿车顶看到后盖。"],
  ], "Porsche 911 Turbo (930) (16467074812).jpg", "Porsche 911 Turbo（930，车系参照）", "Jacob Frey 4A", "CC BY 2.0"],
  ["vehicles", "vapid-dominator-65", "1960 年代", "造型参照", "圆灯长鼻和三段尾灯都像初代野马", [
    ["车头", "圆灯长鼻", "两颗圆灯框住横向格栅；这不是按敞篷年款作一对一比对。"],
    ["侧面", "长车头短尾", "比较前轮、车门和尾厢在侧面的比例。"],
  ], "AutoClásica 2011. Ford Mustang hardtop 1965.jpg", "Ford Mustang hardtop（1965）", "Beatrice Murch", "CC BY 2.0"],
  ["vehicles", "bravado-gauntlet-custom-69", "1970 年代初", "造型参照", "四圆灯连宽格栅拉满经典肌肉感", [
    ["车头", "四颗圆灯", "比较格栅两端成对的灯与包边。"],
    ["侧面", "隆起后肩", "侧面线条在后轮上向上拱。"],
  ], "1970 Dodge Challenger R-T (24654813301).jpg", "Dodge Challenger R/T（1970，第一代）", "Jeremy from Sydney, Australia", "CC BY 2.0"],
  ["vehicles", "maibatsu-penumbra-ff-97", "1990 年代", "综合设计", "弧形灯和流线车顶照出九十年代", [
    ["车头", "细弧灯组", "注意灯组顺着翼子板斜向延伸。"],
    ["侧面", "弧形车顶", "从侧窗顶线辨认第二代 Eclipse 的视觉线索。"],
  ], "1997 Mitsubishi Eclipse 2.0 02.jpg", "Mitsubishi Eclipse 2.0（1997，第二代）", "Rutger van der Maar", "CC BY 2.0"],
  ["vehicles", "classique-stallion-68", "1960–1970 年代", "综合设计", "双格栅长鼻带出美系双门肌肉线", [
    ["车头", "分体格栅", "看格栅中断处如何与两侧灯组组合。"],
    ["侧面", "宽厚后肩", "照片为 Cutlass，只对照综合设计的一部分。"],
  ], "1968 Olds Cutlass 2door front.jpg", "Oldsmobile Cutlass 双门硬顶（1968）", "CZmarlin — Christopher Ziemnowicz", "Public domain"],
  ["vehicles", "dinka-blista-85", "1980 年代", "对应型号", "短轴掀背配黑色窗带的轻巧小车", [
    ["侧面", "短轴掀背", "紧凑的两轴间距加上斜后窗。"],
    ["车头", "横排方灯", "低平车鼻与窄灯组排成一条水平线。"],
  ], "Honda CRX (4902484477).jpg", "Honda CR-X（第一代）", "dave_7", "CC BY 2.0"],
  ["vehicles", "imponte-phoenix-77", "1970 年代", "对应型号", "长鼻车头双分格配低矮宽车身", [
    ["车头", "分体车鼻", "左右分区的灯和车鼻是比较重点。"],
    ["侧面", "低顶长鼻", "前轮和座舱之间留出很长一段比例。"],
  ], "1977 Pontiac Firebird Trans Am.jpg", "Pontiac Firebird Trans Am（1977）", "Calreyn88", "CC BY-SA 4.0"],
  ["vehicles", "declasse-mamba-gt-64", "1960 年代", "对应型号", "圆灯长翼子板加截尾的古典赛车", [
    ["车头", "低鼻圆灯", "车鼻中央低，两侧翼子板拱起。"],
    ["车尾", "短截车尾", "侧面穹顶后迅速折向截平的尾部。"],
  ], "Shelby Cobra Daytona Coupe (Simeone) 03.jpg", "Shelby Cobra Daytona Coupe（1964）", "Peter & Laila", "CC BY 2.0"],
  ["weapons", "klose-k17", "1980 年代起", "造型参照", "方顶套筒和方护圈的现代线条", [
    ["上部", "平直套筒", "以照片中朴素的直线结构比对游戏的上缘造型。"],
    ["下部", "方形护圈", "比较护圈正面与握把外轮廓；不据此认定所有细节来自同一型号。"],
  ], "Glock 17 (6825676904).jpg", "Glock 17（外形参照）", "Askild Antonsen", "CC BY 2.0"],
  ["weapons", "duke-1992", "1910–1920 年代", "造型参照", "细长套筒接斜握把的老派线条", [
    ["上部", "细长套筒", "比较套筒高度与长度，而不按图认定具体批次。"],
    ["下部", "斜握把", "观察握把倾向与侧板形状。"],
  ], "Colt M1911 (6971799429).jpg", "Colt M1911（家族参照）", "handvapensamlingen", "CC BY 2.0"],
  ["weapons", "fairview-kalinga-50", "1980 年代起", "综合设计", "厚实前段和棱角勾出宽大轮廓", [
    ["前段", "楔形棱角", "对照前段的外轮廓，不把整个混合设计等同于沙漠之鹰。"],
    ["上部", "厚实上缘", "注意侧面高而长的块状轮廓。"],
  ], "Desert Eagle beside a box of Speer 325 Grain HP.jpg", "Desert Eagle（综合设计的部分参照，灰度版）", "DeepThunder；Hohum（灰度处理）", "CC BY-SA 3.0"],
  ["weapons", "kozlov-kz-59", "1950–1960 年代", "对应型号", "木纹长托配弯匣勾出经典剪影", [
    ["下部", "弧形轮廓", "对照画面里的弧形下缘和机身的折角。"],
    ["后段", "木纹长托", "比较木托与黑色机身之间的色块反差。"],
  ], "AKM rifle Bulgarian Special Forces.jpg", "AKM（外形参照）", "Ivan 6", "CC BY-SA 4.0"],
].map(([type, slug, era, relation, hook, hotspots, ...photo]) => ({
  type, slug, era, relation, hook, hotspots, photo: commons(slug, ...photo),
}));

// Pairs verified from actual game/real photos to share a matching 3/4 camera direction default to interactive slider;
// opposite-facing or different-angle shots default to side-by-side so users compare shapes honestly without distortion.
const matchedSliderSlugs = new Set([
  "bravado-buffalo-07",
  "benefactor-xls",
  "declasse-granger",
  "bravado-youga-74",
  "grotti-cheetah-95",
  "bravado-buffalo-19",
  "bravado-gauntlet-custom-69",
  "declasse-mamba-gt-64",
]);

const displayPriority = [
  "bravado-buffalo-07",
  "benefactor-xls",
  "declasse-granger",
  "bravado-youga-74",
  "grotti-cheetah-95",
  "bravado-buffalo-19",
  "bravado-gauntlet-custom-69",
  "declasse-mamba-gt-64",
];

export const comparisonPlan = [...current, ...sourced]
  .map(item => ({
    ...item,
    compareMode: matchedSliderSlugs.has(item.slug) ? "slider" : "side",
    hotspots: item.hotspots.map(([part, label, note]) => ({part, label, note})),
  }))
  .sort((a, b) => {
    const ai = displayPriority.indexOf(a.slug);
    const bi = displayPriority.indexOf(b.slug);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    return 0;
  });
