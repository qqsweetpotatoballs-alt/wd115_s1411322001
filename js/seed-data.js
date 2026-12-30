/* 示範用的初始內容（圖片是原創的動漫風 SVG 插圖，放在 assets/seed/） */
window.TC = window.TC || {};

TC.seed = (function () {
  const H = 3600 * 1000;
  // meta：照片資訊（時間、地點、規格、構圖、手法）。同一個地點放了不同時間的照片，示範「時光對照」。
  const AP = { place: "台南市 · 安平觀夕平台", gps: { lat: 22.9937, lng: 120.1567 } };
  const RC = { place: "台中市 · 大慶車站旁平交道", gps: { lat: 24.119, lng: 120.648 } };
  const QJ = { place: "南投縣 · 清境農場山坡", gps: { lat: 24.057, lng: 121.162 } };
  const phone = (focal, ap, sh, iso) => ({ camera: "iPhone 15", focal, aperture: ap, shutter: sh, iso });
  const templates = [
    { author: "地瓜球", type: "image", image: "assets/seed/sunset-sea.png", text: "放學後騎車到海邊，夕陽剛好落進海裡。",
      meta: { ...AP, takenAt: "2026-06-12T17:42", timeOfDay: "傍晚", angle: "平視 · 遠景 · 橫幅", composition: ["三分法", "水平線構圖"], techniques: ["逆光", "黃金時刻"], category: ["風景", "夕陽", "海邊"], spec: phone("6.9mm", "f/2.2", "1/500s", "ISO 50"), ai: true, sources: { takenAt: "exif", place: "gps", angle: "ai", composition: "ai", techniques: "ai", category: "ai" } } },
    { author: "雨宮", type: "text", text: "高二那年的夏天，社團教室的電風扇一直喀喀響，大家還是待到很晚。" },
    { author: "星野", type: "image", image: "assets/seed/meteor.png", text: "那晚的流星雨，許了三個願望。",
      meta: { place: "南投縣 · 合歡山武嶺", gps: { lat: 24.137, lng: 121.276 }, takenAt: "2025-12-14T01:30", timeOfDay: "夜晚", angle: "仰角 · 大遠景 · 橫幅", composition: ["留白", "地景襯托"], techniques: ["長曝光", "腳架", "高 ISO"], category: ["星空", "夜景"], spec: { camera: "Sony A7 IV", lens: "FE 20mm F1.8 G", focal: "20mm", aperture: "f/1.8", shutter: "15s", iso: "ISO 3200" }, ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "阿楓", type: "image", image: "assets/seed/sakura-hill.png", text: "畢業典禮那天，山坡上的櫻花全開了。",
      meta: { ...QJ, takenAt: "2026-02-20T15:05", timeOfDay: "下午", angle: "低角度 · 中景 · 橫幅", composition: ["三分法", "前景襯托"], techniques: ["順光", "低角度"], category: ["花卉", "風景", "春天"], spec: phone("6.9mm", "f/1.6", "1/1000s", "ISO 40"), ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "夕陽社", type: "text", text: "如果能回到某一天，我想回到第一次上台唱歌的那個下午。" },
    { author: "小鳴", type: "image", image: "assets/seed/rail-crossing.png", text: "平交道的鈴聲響起，等車的時候天空變成橘色。",
      meta: { ...RC, takenAt: "2025-10-02T17:31", timeOfDay: "傍晚", angle: "平視 · 中景 · 橫幅", composition: ["引導線", "剪影"], techniques: ["逆光", "剪影"], category: ["街景", "夕陽", "鐵道"], spec: { camera: "Fujifilm X100V", focal: "23mm", aperture: "f/5.6", shutter: "1/250s", iso: "ISO 160" }, ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "路人甲", type: "image", image: "assets/seed/summer-cloud.png", text: "超大的積雨雲和一整片向日葵。",
      meta: { place: "花蓮縣 · 富里向日葵田", takenAt: "2025-07-20T14:10", timeOfDay: "下午", angle: "低角度 · 遠景 · 橫幅", composition: ["天地二分", "前景襯托"], techniques: ["偏光鏡", "順光"], category: ["風景", "天空", "夏天"], spec: phone("2.2mm", "f/2.2", "1/2000s", "ISO 32"), ai: true, sources: {} } },
    { author: "月見", type: "text", text: "謝謝那時候陪我走回家的你。" },
    { author: "雨宮", type: "image", image: "assets/seed/classroom.png", text: "空無一人的教室，窗簾被風吹起來。",
      meta: { place: "學校 · 三年二班教室", takenAt: "2026-05-30T16:20", timeOfDay: "下午", angle: "平視 · 中景 · 橫幅", composition: ["框景", "一點透視"], techniques: ["窗光", "曝光補償 -0.7"], category: ["校園", "室內"], spec: phone("6.9mm", "f/1.6", "1/120s", "ISO 125"), ai: true, sources: {} } },
    { author: "星野", type: "image", image: "assets/seed/night-city.png", text: "加班回家的路上，城市還亮著。",
      meta: { place: "台北市 · 信義區", takenAt: "2026-04-08T22:48", timeOfDay: "夜晚", angle: "俯角 · 大遠景 · 橫幅", composition: ["對角線", "層次"], techniques: ["夜景模式", "手持穩定"], category: ["夜景", "城市"], spec: phone("6.9mm", "f/1.6", "1/8s", "ISO 1250"), ai: true, sources: {} } },
    { author: "地瓜球", type: "text", text: "今天也有好好吃飯，給明天的自己一點勇氣。" },
    { author: "阿楓", type: "text", text: "期末週加油！熬過去就是寒假了。" },
    // ---- 同一個地點、不同時間 ----
    { author: "路人甲", type: "image", image: "assets/seed/sea-noon.png", text: "中午的安平好藍，海風超大。",
      meta: { ...AP, takenAt: "2024-08-03T12:10", timeOfDay: "中午", angle: "平視 · 遠景 · 橫幅", composition: ["水平線構圖", "留白"], techniques: ["順光", "偏光鏡"], category: ["風景", "海邊"], spec: phone("6.9mm", "f/1.6", "1/4000s", "ISO 32"), ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "星野", type: "image", image: "assets/seed/sea-night.png", text: "聖誕夜的海邊，月亮代替了夕陽。",
      meta: { ...AP, takenAt: "2025-12-24T20:15", timeOfDay: "夜晚", angle: "平視 · 遠景 · 橫幅", composition: ["三分法", "水平線構圖"], techniques: ["長曝光", "腳架"], category: ["夜景", "海邊", "星空"], spec: { camera: "Sony A7 IV", focal: "24mm", aperture: "f/4", shutter: "8s", iso: "ISO 400" }, ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "月見", type: "image", image: "assets/seed/rail-morning.png", text: "早上第一班車之前，平交道好安靜。",
      meta: { ...RC, takenAt: "2026-03-15T06:52", timeOfDay: "清晨", angle: "平視 · 中景 · 橫幅", composition: ["引導線", "留白"], techniques: ["柔光", "高調"], category: ["街景", "鐵道"], spec: phone("6.9mm", "f/1.6", "1/250s", "ISO 64"), ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "晚風", type: "image", image: "assets/seed/rail-night.png", text: "下雨的晚上，號誌燈的光暈好漂亮。",
      meta: { ...RC, takenAt: "2026-11-20T21:40", timeOfDay: "夜晚", angle: "平視 · 中景 · 橫幅", composition: ["引導線", "剪影"], techniques: ["夜景模式", "雨天反光"], category: ["街景", "夜景", "鐵道"], spec: phone("6.9mm", "f/1.6", "1/15s", "ISO 2000"), ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "雨宮", type: "image", image: "assets/seed/sakura-summer.png", text: "暑假再回來，櫻花樹變成一大片綠蔭。",
      meta: { ...QJ, takenAt: "2025-07-28T10:20", timeOfDay: "上午", angle: "低角度 · 中景 · 橫幅", composition: ["三分法", "天地二分"], techniques: ["順光"], category: ["風景", "夏天"], spec: phone("6.9mm", "f/1.6", "1/2000s", "ISO 32"), ai: true, sources: { takenAt: "exif", place: "gps" } } },
    { author: "貓咪同學", type: "image", image: "assets/seed/sakura-winter.png", text: "寒流來的早上，整片山坡都結霜了。",
      meta: { ...QJ, takenAt: "2026-01-10T07:35", timeOfDay: "清晨", angle: "低角度 · 中景 · 橫幅", composition: ["三分法", "留白"], techniques: ["曝光補償 +1", "高調"], category: ["風景", "冬天"], spec: phone("6.9mm", "f/1.6", "1/1000s", "ISO 50"), ai: true, sources: { takenAt: "exif", place: "gps" } } }
  ];

  const visitorNames = ["路過的旅人", "貓咪同學", "晚風", "流星", "便利商店店員", "社團學弟"];
  const visitorLines = [
    "剛剛也在這條走廊上，留下一點點痕跡。",
    "今天的晚霞好漂亮，分享給大家。",
    "第一次來這裡，好像回到了學生時代。",
    "希望大家期末都順利！",
    "這張是很久以前拍的，終於找到地方放了。"
  ];

  function makePosts() {
    const now = Date.now();
    return templates.map((t, i) => ({
      id: "seed_" + i,
      uid: "seed_" + t.author,
      author: t.author,
      type: t.type,
      text: t.text,
      image: t.image || "",
      meta: t.meta || null,
      createdAt: now - (i * 5 + 1) * H,
      updatedAt: now - (i * 5 + 1) * H,
      seed: true
    }));
  }

  // 攝影交流留言（示範）
  const commentSeeds = [
    [0, "星野", "構圖", "地平線壓在下 1/3，天空的漸層整個出來了，好會！"],
    [0, "小鳴", "提問", "請問逆光的時候是點哪裡對焦？我拍都一片黑。"],
    [0, "地瓜球", "手法", "點天空亮的地方再把曝光往下拉一點，夕陽顏色就會留住～"],
    [12, "地瓜球", "共鳴", "原來中午的安平長這樣！我只看過傍晚的。"],
    [13, "路人甲", "器材", "8 秒曝光是用腳架嗎？手機有辦法嗎？"],
    [13, "星野", "器材", "我用小腳架。手機可以開夜景模式，靠在欄杆上也行。"],
    [5, "月見", "共鳴", "我也拍過同一個平交道！早上跟傍晚完全不一樣。"],
    [16, "阿楓", "共鳴", "我畢業那天拍的就是這棵樹，夏天居然這麼綠。"],
    [2, "雨宮", "後製", "星空有後製嗎？顏色好乾淨。"]
  ];
  function makeComments() {
    const now = Date.now();
    return commentSeeds.map(([i, author, tag, text], k) => ({
      id: "seedc_" + k, postId: "seed_" + i, uid: "seed_" + author, author, tag, text, createdAt: now - (40 - k * 3) * H, seed: true
    }));
  }

  function visitorPost() {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const withImage = Math.random() < 0.55;
    const imgs = templates.filter(t => t.image);
    const name = pick(visitorNames);
    return {
      uid: "visitor_" + name,
      author: name,
      type: withImage ? "image" : "text",
      image: withImage ? pick(imgs).image : "",
      text: pick(visitorLines)
    };
  }

    // 私訊對象（示範用的其他使用者）
  const demoUsers = () => ["星野", "雨宮", "阿楓", "小鳴", "月見", "路人甲"].map(n => ({ uid: "seed_" + n, name: n, demo: true }));
  // 新帳號收到的示範私訊
  function welcomeMessage(u) {
    const t = templates.find(x => x.image === "assets/seed/sea-night.png");
    return {
      uid: "seed_星野", author: "星野", to: u.uid, toName: u.name, type: "image", image: t.image,
      text: "嗨！這張是聖誕夜在安平拍的月亮，只寄給你看。歡迎加入～", meta: t.meta, read: false,
      createdAt: Date.now() - 60 * 1000, seed: true
    };
  }

  return { templates, makePosts, makeComments, visitorPost, demoUsers, welcomeMessage };
})();
