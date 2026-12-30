/*
 * 資料層：統一的 API，背後有兩種實作
 *   - FirebaseAdapter：Firebase Authentication + Cloud Firestore（onSnapshot 即時監聽）
 *   - LocalAdapter   ：瀏覽器本機示範（localStorage + BroadcastChannel 跨分頁即時同步）
 *
 * 對外 API（TC.data）：
 *   init() → Promise
 *   mode            'firebase' | 'local'
 *   目前登入者      {uid, name, email} 或 null
 *   on(event, cb)   event: 'auth' | 'posts' | 'logs'，回傳取消函式
 *   register({name,email,password}) / login({email,password}) / logout()
 *   addPost({type,text,image,meta}) / updatePost(id,{text,image,meta}) / deletePost(id)
 *   addComment({postId,text,tag}) / deleteComment(id)      攝影交流留言
 *   sendMessage({to,toName,type,text,image,meta}) / deleteMessage(id) / markRead(id)   指定給某人的私訊
 *   directory() → Promise<[{uid,name}]>                   可以寄私訊的對象
 *   公開投稿與交流留言一律匿名：不儲存暱稱，畫面上只顯示「匿名 / 你 / 旅人 A」
 *   meta：照片資訊 {takenAt, timeOfDay, place, gps, spec, angle, composition[], techniques[], category[], ai, sources}
 *   simulateVisitor()   （只在示範模式）
 */
window.TC = window.TC || {};

(function () {
  const cfg = TC.config;

  /* ---------- 共用：事件 ---------- */
  const listeners = { auth: new Set(), posts: new Set(), logs: new Set(), comments: new Set(), messages: new Set() };
  const last = { auth: null, posts: null, logs: null, comments: null, messages: null };
  function emit(type, value) {
    last[type] = value;
    listeners[type].forEach(cb => { try { cb(value); } catch (e) { console.error(e); } });
  }
  function on(type, cb) {
    listeners[type].add(cb);
    if (last[type] !== null || type === "auth") cb(last[type]);
    return () => listeners[type].delete(cb);
  }
  const fail = msg => { const e = new Error(msg); e.userMessage = msg; return e; };

  /* ---------- 匿名：畫面拿到的公開資料不帶任何作者識別 ----------
   * 投稿 → {id,type,text,image,meta,createdAt,updatedAt,edited, mine}
   * 交流留言 → {id,postId,text,tag,createdAt, alias,isAuthor, mine}
   *   alias：同一則投稿底下同一人的代號（用來排「旅人 A / B」），換一則投稿就完全不同，無法跨投稿比對
   *   isAuthor：留言者是不是這張照片的作者（Firebase 模式由安全規則驗證）
   * 私訊不是公開內容，照舊帶寄件人與收件人，另外加上 mine。 */
  const pubPost = (p, mine) => ({ id: p.id, type: p.type, text: p.text || "", image: p.image || "", meta: p.meta || null,
    createdAt: p.createdAt, updatedAt: p.updatedAt || p.createdAt, edited: !!p.edited, mine: !!mine, seed: !!p.seed });
  const pubComment = (c, mine) => ({ id: c.id, postId: c.postId, text: c.text || "", tag: c.tag || "共鳴", createdAt: c.createdAt,
    alias: c.alias || "", isAuthor: !!c.isAuthor, mine: !!mine });
  async function sha(str) {
    try {
      const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
      return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("").slice(0, 12);
    } catch (e) { return fnv(str); }
  }
  function fnv(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }
  const randKey = () => { try { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, "0")).join(""); } catch (e) { return Math.random().toString(36).slice(2) + Date.now().toString(36); } };

  /* 照片資訊：只留下已知欄位，限制長度，避免存進奇怪的資料 */
  const s = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const list = v => (Array.isArray(v) ? v : []).map(x => s(String(x), 16)).filter(Boolean).slice(0, 6);
  /* 地點隱私：預設只公開到縣市；使用者勾選「公開詳細地點」才保留完整地點。GPS 一律不儲存。 */
  function placeCity(place) {
    const p = String(place || "").trim();
    if (!p) return "";
    const zh = p.match(/^[^·・,，\s]{1,4}?[市縣]/);
    if (zh) return zh[0];
    const parts = p.split(/[·・]/).map(x => x.trim()).filter(Boolean);
    if (parts.length > 1) return parts[0];
    if (/,/.test(p) && !/[\u3400-\u9fff]/.test(p)) return p.split(",").pop().trim();   // 英文 "Xinyi District, Taipei" → "Taipei"
    return parts[0] || p;
  }
  TC.placeCity = placeCity;
  function cleanMeta(m) {
    if (!m || typeof m !== "object") return null;
    const spec = {};
    ["camera", "lens", "focal", "focal35", "aperture", "shutter", "iso"].forEach(k => { const v = s(m.spec && m.spec[k], 40); if (v) spec[k] = v; });
    const out = {
      takenAt: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(m.takenAt || "") ? m.takenAt : "",
      timeOfDay: s(m.timeOfDay, 8), place: m.placeDetail ? s(m.place, 40) : s(placeCity(m.place), 40), angle: s(m.angle, 40),
      composition: list(m.composition), techniques: list(m.techniques), category: list(m.category),
      spec, ai: !!m.ai, sources: {}
    };
    if (m.placeDetail && out.place) out.placeDetail = true;
    // GPS 座標不寫進資料庫（只在瀏覽器裡暫時拿來幫 AI 判斷地點）
    if (m.sources && typeof m.sources === "object") Object.keys(m.sources).slice(0, 12).forEach(k => { out.sources[s(k, 16)] = s(m.sources[k], 8); });
    const has = out.takenAt || out.place || out.angle || out.composition.length || out.techniques.length || out.category.length || Object.keys(spec).length;
    return has ? out : null;
  }
  function validatePost({ type, text, image, meta }) {
    text = (text || "").trim();
    if (text.length > cfg.maxTextLength) throw fail(`留言最多 ${cfg.maxTextLength} 個字`);
    if (type === "image" && !image) throw fail("請先選一張圖片");
    if (type === "text" && !text) throw fail("請寫點什麼再投稿");
    return { type, text, image: type === "image" ? image : "", meta: type === "image" ? cleanMeta(meta) : null };
  }
  const TAGS = ["構圖", "光線", "手法", "器材", "後製", "提問", "共鳴"];
  function validateComment({ postId, text, tag }) {
    text = (text || "").trim();
    if (!postId) throw fail("找不到這張照片");
    if (!text) throw fail("請寫點什麼");
    if (text.length > 200) throw fail("交流留言最多 200 個字");
    return { postId, text, tag: TAGS.includes(tag) ? tag : "共鳴" };
  }
  function validateAccount({ name, email, password }, isRegister) {
    email = (email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail("請輸入正確的 Email");
    if (!password || password.length < 6) throw fail("密碼至少 6 個字元");
    if (isRegister) {
      name = (name || "").trim();
      if (!name) throw fail("請輸入暱稱");
      if (name.length > 16) throw fail("暱稱最多 16 個字");
    }
    return { name, email, password };
  }

  /* =====================================================================
   *  本機示範模式
   * ===================================================================== */
  function createLocalAdapter() {
    const K = { users: "tc_users_v2", posts: "tc_posts_v4", logs: "tc_logs_v2", session: "tc_session_v2", comments: "tc_comments_v4", messages: "tc_messages_v4" };
    const mem = {};
    let lsOK = false;
    try { localStorage.setItem("tc_probe", "1"); localStorage.removeItem("tc_probe"); lsOK = true; } catch (e) { lsOK = false; }

    const db = {
      get(k, d) {
        if (k in mem) return mem[k];
        if (lsOK) {
          try { const raw = localStorage.getItem(k); if (raw != null) { mem[k] = JSON.parse(raw); return mem[k]; } } catch (e) {}
        }
        return d;
      },
      set(k, v) {
        if (lsOK) {
          try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return false; }
        }
        mem[k] = v;
        return true;
      },
      forget() { if (lsOK) Object.keys(mem).forEach(k => delete mem[k]); }
    };
    // 登入狀態存在 sessionStorage：每個分頁可以登入不同帳號，方便示範「兩個用戶」
    const sess = {
      v: undefined,
      get() {
        if (this.v !== undefined) return this.v;
        try { this.v = JSON.parse(sessionStorage.getItem(K.session) || "null"); } catch (e) { this.v = null; }
        return this.v;
      },
      set(v) { this.v = v; try { sessionStorage.setItem(K.session, JSON.stringify(v)); } catch (e) {} }
    };

    const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    function save(k, v) {
      if (!db.set(k, v)) throw fail("瀏覽器的儲存空間滿了，請先刪除幾張舊的圖片投稿");
    }

    async function hashPw(pw, salt) {
      try {
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
        const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" }, key, 256);
        return "pbkdf2$" + Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
      } catch (e) {
        let h = 2166136261;
        const s = salt + ":" + pw;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return "fnv$" + (h >>> 0).toString(16);
      }
    }

    let channel = null;
    const A = {
      mode: "local",
      user: null,

      async init() {
        if (db.get(K.posts, null) === null) db.set(K.posts, TC.seed.makePosts());
        if (db.get(K.comments, null) === null) db.set(K.comments, TC.seed.makeComments());
        A.user = sess.get();
        try {
          channel = new BroadcastChannel("time-corridor");
          channel.onmessage = () => { db.forget(); A.emitData(); };
        } catch (e) { channel = null; }
        window.addEventListener("storage", e => {
          if (e.key && Object.values(K).includes(e.key)) { db.forget(); A.emitData(); }
        });
        emit("auth", A.user);
        A.emitData();
      },

      emitData() {
        // 本機示範：瀏覽器內部記得是誰發的，但交給畫面的資料一律去掉作者
        const me = A.user ? A.user.uid : null;
        const raw = db.get(K.posts, []).slice().sort((a, b) => b.createdAt - a.createdAt);
        const owner = {}; raw.forEach(p => { owner[p.id] = p.uid; });
        emit("posts", raw.map(p => pubPost(p, me && p.uid === me)));
        const logs = A.user
          ? db.get(K.logs, []).filter(l => l.uid === A.user.uid).sort((a, b) => b.at - a.at).slice(0, 40)
          : [];
        emit("logs", logs);
        emit("comments", db.get(K.comments, []).slice().sort((a, b) => a.createdAt - b.createdAt)
          .map(c => pubComment({ ...c, alias: fnv(c.uid + "|" + c.postId), isAuthor: owner[c.postId] === c.uid }, me && c.uid === me)));
        const msgs = A.user
          ? db.get(K.messages, []).filter(m => m.to === A.user.uid || m.uid === A.user.uid).sort((a, b) => b.createdAt - a.createdAt)
              .map(m => ({ ...m, mine: m.uid === A.user.uid }))
          : [];
        emit("messages", msgs);
      },
      changed() {
        A.emitData();
        if (channel) { try { channel.postMessage("changed"); } catch (e) {} }
      },
      log(action, detail) {
        if (!A.user) return;
        const logs = db.get(K.logs, []);
        logs.push({ id: rid("l_"), uid: A.user.uid, action, detail, at: Date.now() });
        db.set(K.logs, logs.slice(-400));
      },
      setUser(u) {
        A.user = u ? { uid: u.uid, name: u.name, email: u.email } : null;
        sess.set(A.user);
        emit("auth", A.user);
      },

      async register(input) {
        const { name, email, password } = validateAccount(input, true);
        const users = db.get(K.users, {});
        if (users[email]) throw fail("這個 Email 已經註冊過了，請直接登入");
        const salt = rid("s_");
        const u = { uid: rid("u_"), name, email, salt, hash: await hashPw(password, salt), createdAt: Date.now() };
        users[email] = u;
        save(K.users, users);
        A.setUser(u);
        A.log("register", "建立帳號");
        // 示範：新帳號會收到一則「星野」寄來的私訊，方便看「給我的訊息」
        const w = TC.seed.welcomeMessage(u);
        if (w) db.set(K.messages, db.get(K.messages, []).concat({ id: rid("m_"), ...w }));
        A.changed();
      },
      async login(input) {
        const { email, password } = validateAccount(input, false);
        const u = db.get(K.users, {})[email];
        if (!u || (await hashPw(password, u.salt)) !== u.hash) throw fail("Email 或密碼不正確");
        A.setUser(u);
        A.log("login", "登入");
        A.changed();
      },
      async logout() {
        A.log("logout", "登出");
        A.setUser(null);
        A.changed();
      },

      async addPost(input) {
        if (!A.user) throw fail("請先登入");
        const p = validatePost(input);
        const now = Date.now();
        const post = { id: rid("p_"), uid: A.user.uid, ...p, createdAt: now, updatedAt: now };   // 公開投稿不存暱稱（匿名）
        const list = db.get(K.posts, []).concat(post);
        save(K.posts, list);
        A.log("create", p.type === "image" ? "新增圖片" : "新增留言");
        A.changed();
        return { id: post.id };
      },
      async updatePost(id, patch) {
        if (!A.user) throw fail("請先登入");
        const list = db.get(K.posts, []).map(x => ({ ...x }));
        const post = list.find(x => x.id === id);
        if (!post) throw fail("找不到這則投稿，可能已被刪除");
        if (post.uid !== A.user.uid) throw fail("只能編輯自己的投稿");
        const next = validatePost({ type: post.type, text: patch.text, image: patch.image || post.image, meta: patch.meta !== undefined ? patch.meta : post.meta });
        Object.assign(post, next, { updatedAt: Date.now(), edited: true });
        save(K.posts, list);
        A.log("update", "編輯投稿");
        A.changed();
      },
      async deletePost(id) {
        if (!A.user) throw fail("請先登入");
        const list = db.get(K.posts, []);
        const post = list.find(x => x.id === id);
        if (!post) return;
        if (post.uid !== A.user.uid) throw fail("只能刪除自己的投稿");
        save(K.posts, list.filter(x => x.id !== id));
        db.set(K.comments, db.get(K.comments, []).filter(c => c.postId !== id));
        A.log("delete", "刪除投稿");
        A.changed();
      },
      async addComment(input) {
        if (!A.user) throw fail("請先登入");
        const c = validateComment(input);
        const all = db.get(K.comments, []).concat({ id: rid("c_"), uid: A.user.uid, ...c, createdAt: Date.now() });
        save(K.comments, all.slice(-600));
        A.log("comment", "攝影交流留言");
        A.changed();
      },
      async deleteComment(id) {
        if (!A.user) throw fail("請先登入");
        const all = db.get(K.comments, []);
        const c = all.find(x => x.id === id);
        if (!c) return;
        if (c.uid !== A.user.uid) throw fail("只能刪除自己的留言");
        save(K.comments, all.filter(x => x.id !== id));
        A.changed();
      },
      /* ---- 私訊：只有寄件人和收件人看得到 ---- */
      async sendMessage(input) {
        if (!A.user) throw fail("請先登入");
        if (!input.to) throw fail("請選擇要寄給誰");
        if (input.to === A.user.uid) throw fail("不能寄給自己");
        const p = validatePost(input);
        const m = { id: rid("m_"), uid: A.user.uid, author: A.user.name, to: input.to, toName: String(input.toName || "").slice(0, 16), ...p, read: false, createdAt: Date.now() };
        save(K.messages, db.get(K.messages, []).concat(m).slice(-300));
        A.log("message", "寄出私訊給 " + m.toName);
        A.changed();
        return m;
      },
      async deleteMessage(id) {
        if (!A.user) throw fail("請先登入");
        const all = db.get(K.messages, []);
        const m = all.find(x => x.id === id);
        if (!m) return;
        if (m.uid !== A.user.uid && m.to !== A.user.uid) throw fail("沒有權限");
        save(K.messages, all.filter(x => x.id !== id));
        A.changed();
      },
      async markRead(id) {
        if (!A.user) return;
        const all = db.get(K.messages, []).map(x => ({ ...x }));
        const m = all.find(x => x.id === id && x.to === A.user.uid);
        if (!m || m.read) return;
        m.read = true;
        db.set(K.messages, all);
        A.changed();
      },
      async directory() {
        const users = Object.values(db.get(K.users, {})).map(u => ({ uid: u.uid, name: u.name }));
        const demo = TC.seed.demoUsers();
        return users.concat(demo.filter(d => !users.some(u => u.name === d.name)))
          .filter(u => !A.user || u.uid !== A.user.uid);
      },
      async simulateVisitor() {
        const v = TC.seed.visitorPost();
        const now = Date.now();
        const list = db.get(K.posts, []).concat({ id: rid("p_"), ...v, createdAt: now, updatedAt: now });
        save(K.posts, list);
        A.changed();
      }
    };
    return A;
  }

  /* =====================================================================
   *  Firebase 模式（compat SDK，免打包工具，直接用 <script> 載入）
   * ===================================================================== */
  // Firebase SDK 的完整性雜湊（SRI）：檔案若被竄改，瀏覽器會拒絕執行
  const SDK_SRI = {
    "firebase-app-compat.js": "sha256-KsPwUaqMNX8FDBi2qNV4Z/We2FthlJrPIRQhOVgfXMQ=",
    "firebase-auth-compat.js": "sha256-REvkyei7TRbSd4F3uzX8rQ97WzknqB5glaSXi60yRXI=",
    "firebase-firestore-compat.js": "sha256-oPdfryMK6T4WGGJbidMkl/7TIOrnkCJ8BqrOT8En2a4="
  };
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      const file = src.split("/").pop();
      if (SDK_SRI[file]) { s.integrity = SDK_SRI[file]; s.crossOrigin = "anonymous"; }
      s.src = src; s.onload = resolve; s.onerror = () => reject(new Error("無法載入 " + src));
      document.head.appendChild(s);
    });
  }

  function createFirebaseAdapter() {
    let fb, auth, fs, unsubPosts = null, unsubLogs = null, unsubMsgs = [], unsubOwn = [];
    // 公開資料（posts / comments）完全不含作者；「哪些是我的」另外從只有本人讀得到的 postOwners / commentOwners 取得
    let rawPosts = [], rawComments = [], myPosts = new Set(), myComments = new Set(), anonKey = "";
    const emitPosts = () => emit("posts", rawPosts.map(p => pubPost(p, myPosts.has(p.id))));
    const emitComments = () => emit("comments", rawComments.map(c => pubComment(c, myComments.has(c.id))));
    const v = cfg.firebaseSdkVersion;
    // 從 jsDelivr 載入官方 npm 套件裡的 compat 版本（版本固定，才能對應上面的 SRI 雜湊）
    const base = `https://cdn.jsdelivr.net/npm/firebase@${v}/`;
    const errMap = {
      "auth/email-already-in-use": "這個 Email 已經註冊過了，請直接登入",
      "auth/invalid-email": "請輸入正確的 Email",
      "auth/weak-password": "密碼至少 6 個字元",
      "auth/invalid-credential": "Email 或密碼不正確",
      "auth/wrong-password": "Email 或密碼不正確",
      "auth/user-not-found": "Email 或密碼不正確",
      "auth/too-many-requests": "嘗試太多次了，請稍後再試",
      "permission-denied": "沒有權限執行這個動作"
    };
    const wrap = e => fail(errMap[e && e.code] || (e && e.userMessage) || "發生錯誤，請稍後再試");
    const ts = x => (x && typeof x.toMillis === "function") ? x.toMillis() : (typeof x === "number" ? x : Date.now());

    const A = {
      mode: "firebase",
      user: null,

      async init() {
        await loadScript(base + "firebase-app-compat.js");
        await loadScript(base + "firebase-auth-compat.js");
        await loadScript(base + "firebase-firestore-compat.js");
        fb = window.firebase;
        fb.initializeApp(cfg.firebase);
        auth = fb.auth();
        fs = fb.firestore();

        // 即時監聽：任何人新增 / 編輯 / 刪除，所有開著網頁的人都會立刻收到
        unsubPosts = fs.collection("posts").orderBy("createdAt", "desc").limit(80)
          .onSnapshot(snap => {
            rawPosts = snap.docs.map(d => {
              const x = d.data({ serverTimestamps: "estimate" });
              return { id: d.id, type: x.type, text: x.text || "", image: x.image || "",
                meta: x.meta || null, createdAt: ts(x.createdAt), updatedAt: ts(x.updatedAt), edited: !!x.edited };
            });
            emitPosts();
          }, err => { console.error(err); emit("posts", last.posts || []); });

        // 攝影交流留言：同樣即時監聽（只有代號 alias 與「是否作者」，沒有 uid）
        fs.collection("comments").orderBy("createdAt", "desc").limit(400)
          .onSnapshot(snap => {
            rawComments = snap.docs.map(d => {
              const x = d.data({ serverTimestamps: "estimate" });
              return { id: d.id, postId: x.postId, text: x.text || "", tag: x.tag || "共鳴", alias: x.alias || "", isAuthor: !!x.isAuthor, createdAt: ts(x.createdAt) };
            }).reverse();
            emitComments();
          }, () => emit("comments", last.comments || []));

        await new Promise(resolve => {
          let first = true;
          auth.onAuthStateChanged(u => {
            A.user = u ? { uid: u.uid, name: u.displayName || u.email.split("@")[0], email: u.email } : null;
            emit("auth", A.user);
            A.watchOwn();
            A.loadAnonKey();
            A.watchLogs();
            A.watchMessages();
            if (first) { first = false; resolve(); }
          });
        });
      },

      /* 只有本人讀得到的擁有者資料 → 標出「我的」投稿與留言 */
      watchOwn() {
        unsubOwn.forEach(f => f()); unsubOwn = [];
        myPosts = new Set(); myComments = new Set();
        emitPosts(); emitComments();
        if (!A.user) return;
        const uid = A.user.uid;
        unsubOwn.push(fs.collection("postOwners").where("uid", "==", uid).onSnapshot(s => { myPosts = new Set(s.docs.map(d => d.id)); emitPosts(); }, e => console.warn(e)));
        unsubOwn.push(fs.collection("commentOwners").where("uid", "==", uid).onSnapshot(s => { myComments = new Set(s.docs.map(d => d.id)); emitComments(); }, e => console.warn(e)));
      },
      /* 每個帳號一把只有自己讀得到的隨機鑰匙，用來算留言代號；別人拿不到鑰匙，就無法由 uid 反推代號 */
      async loadAnonKey() {
        anonKey = "";
        if (!A.user) return;
        const ref = fs.collection("users").doc(A.user.uid);
        try {
          const d = await ref.get();
          anonKey = (d.exists && d.data().anonKey) || "";
          if (!anonKey) { anonKey = randKey(); await ref.set({ anonKey }, { merge: true }); }
        } catch (e) { console.warn(e); }
      },
      watchLogs() {
        if (unsubLogs) { unsubLogs(); unsubLogs = null; }
        if (!A.user) { emit("logs", []); return; }
        unsubLogs = fs.collection("users").doc(A.user.uid).collection("logs").orderBy("at", "desc").limit(40)
          .onSnapshot(snap => emit("logs", snap.docs.map(d => {
            const x = d.data({ serverTimestamps: "estimate" });
            return { id: d.id, action: x.action, detail: x.detail, at: ts(x.at) };
          })), () => emit("logs", []));
      },
      watchMessages() {
        unsubMsgs.forEach(f => f()); unsubMsgs = [];
        if (!A.user) { emit("messages", []); return; }
        const box = { in: [], out: [] };
        const map = d => { const x = d.data({ serverTimestamps: "estimate" }); return { id: d.id, ...x, createdAt: ts(x.createdAt), mine: x.uid === A.user.uid }; };
        const push = () => emit("messages", box.in.concat(box.out).sort((a, b) => b.createdAt - a.createdAt));
        unsubMsgs.push(fs.collection("messages").where("to", "==", A.user.uid).onSnapshot(s => { box.in = s.docs.map(map); push(); }, () => {}));
        unsubMsgs.push(fs.collection("messages").where("uid", "==", A.user.uid).onSnapshot(s => { box.out = s.docs.map(map); push(); }, () => {}));
      },
      log(action, detail) {
        if (!A.user) return Promise.resolve();
        return fs.collection("users").doc(A.user.uid).collection("logs")
          .add({ action, detail, at: fb.firestore.FieldValue.serverTimestamp() }).catch(() => {});
      },

      async register(input) {
        const { name, email, password } = validateAccount(input, true);
        try {
          const cred = await auth.createUserWithEmailAndPassword(email, password);
          await cred.user.updateProfile({ displayName: name });
          // 密碼由 Firebase Authentication 雜湊保存，Firestore 只放個人資料
          anonKey = randKey();
          await fs.collection("users").doc(cred.user.uid).set({
            name, email, postCount: 0, anonKey, createdAt: fb.firestore.FieldValue.serverTimestamp()
          });
          // 公開的「名片」：只有暱稱，讓別人可以選你當私訊收件人
          await fs.collection("profiles").doc(cred.user.uid).set({ name });
          A.user = { uid: cred.user.uid, name, email };
          emit("auth", A.user);
          await A.log("register", "建立帳號");
        } catch (e) { throw wrap(e); }
      },
      async login(input) {
        const { email, password } = validateAccount(input, false);
        try { await auth.signInWithEmailAndPassword(email, password); await A.log("login", "登入"); }
        catch (e) { throw wrap(e); }
      },
      async logout() { await A.log("logout", "登出"); await auth.signOut(); },

      async addPost(input) {
        if (!A.user) throw fail("請先登入");
        const p = validatePost(input);
        const FV = fb.firestore.FieldValue;
        try {
          // 公開投稿完全不存作者；擁有者寫在 postOwners（只有本人讀得到），兩筆一起寫入
          const ref = fs.collection("posts").doc();
          const batch = fs.batch();
          batch.set(fs.collection("postOwners").doc(ref.id), { uid: A.user.uid });
          batch.set(ref, { ...p, createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() });
          await batch.commit();
          myPosts.add(ref.id);
          fs.collection("users").doc(A.user.uid).set({ postCount: FV.increment(1) }, { merge: true }).catch(() => {});
          A.log("create", p.type === "image" ? "新增圖片" : "新增留言");
          return { id: ref.id };
        } catch (e) { throw wrap(e); }
      },
      async updatePost(id, patch) {
        if (!A.user) throw fail("請先登入");
        const cur = (last.posts || []).find(x => x.id === id);
        if (!cur) throw fail("找不到這則投稿，可能已被刪除");
        if (!myPosts.has(id)) throw fail("只能編輯自己的投稿");
        const next = validatePost({ type: cur.type, text: patch.text, image: patch.image || cur.image, meta: patch.meta !== undefined ? patch.meta : cur.meta });
        try {
          await fs.collection("posts").doc(id).update({ ...next, edited: true, updatedAt: fb.firestore.FieldValue.serverTimestamp() });
          A.log("update", "編輯投稿");
        } catch (e) { throw wrap(e); }
      },
      async deletePost(id) {
        if (!A.user) throw fail("請先登入");
        try {
          if (!myPosts.has(id)) throw fail("只能刪除自己的投稿");
          const batch = fs.batch();
          batch.delete(fs.collection("posts").doc(id));
          batch.delete(fs.collection("postOwners").doc(id));
          await batch.commit();
          fs.collection("users").doc(A.user.uid).set({ postCount: fb.firestore.FieldValue.increment(-1) }, { merge: true }).catch(() => {});
          A.log("delete", "刪除投稿");
        } catch (e) { throw wrap(e); }
      },
      async addComment(input) {
        if (!A.user) throw fail("請先登入");
        const c = validateComment(input);
        try {
          if (!anonKey) await A.loadAnonKey();
          const ref = fs.collection("comments").doc();
          const batch = fs.batch();
          batch.set(fs.collection("commentOwners").doc(ref.id), { uid: A.user.uid });
          batch.set(ref, { ...c, alias: await sha(anonKey + "|" + c.postId), isAuthor: myPosts.has(c.postId),
            createdAt: fb.firestore.FieldValue.serverTimestamp() });
          await batch.commit();
          myComments.add(ref.id);
          A.log("comment", "攝影交流留言");
        } catch (e) { throw wrap(e); }
      },
      async deleteComment(id) {
        if (!A.user) throw fail("請先登入");
        if (!myComments.has(id)) throw fail("只能刪除自己的留言");
        try {
          const batch = fs.batch();
          batch.delete(fs.collection("comments").doc(id));
          batch.delete(fs.collection("commentOwners").doc(id));
          await batch.commit();
        } catch (e) { throw wrap(e); }
      },
      async sendMessage(input) {
        if (!A.user) throw fail("請先登入");
        if (!input.to || input.to === A.user.uid) throw fail("請選擇要寄給誰");
        const p = validatePost(input);
        try {
          // 寄件人、收件人的名稱都以 profiles 為準（安全規則會核對，不能冒名）
          const meRef = fs.collection("profiles").doc(A.user.uid);
          let meSnap = await meRef.get();
          if (!meSnap.exists) { await meRef.set({ name: A.user.name }); meSnap = await meRef.get(); }
          const toSnap = await fs.collection("profiles").doc(input.to).get();
          if (!toSnap.exists) throw fail("找不到這位收件人");
          await fs.collection("messages").add({ uid: A.user.uid, author: meSnap.data().name, to: input.to, toName: toSnap.data().name, ...p, read: false, createdAt: fb.firestore.FieldValue.serverTimestamp() });
          A.log("message", "寄出私訊");
        } catch (e) { throw wrap(e); }
      },
      async deleteMessage(id) { try { await fs.collection("messages").doc(id).delete(); } catch (e) { throw wrap(e); } },
      async markRead(id) { try { await fs.collection("messages").doc(id).update({ read: true }); } catch (e) {} },
      async directory() {
        try {
          const s = await fs.collection("profiles").limit(100).get();
          return s.docs.map(d => ({ uid: d.id, name: d.data().name })).filter(u => !A.user || u.uid !== A.user.uid);
        } catch (e) { return []; }
      }
    };
    return A;
  }

  /* =====================================================================
   *  對外介面
   * ===================================================================== */
  let adapter = null;
  const hasFirebaseConfig = () => !!(cfg.firebase && cfg.firebase.apiKey && cfg.firebase.projectId);

  TC.data = {
    get mode() { return adapter ? adapter.mode : "none"; },
    get user() { return adapter ? adapter.user : null; },
    fallbackReason: "",
    on,
    async init() {
      if (hasFirebaseConfig()) {
        try {
          adapter = createFirebaseAdapter();
          await adapter.init();
          return;
        } catch (e) {
          console.warn("Firebase 無法使用，改用本機示範模式：", e);
          TC.data.fallbackReason = "Firebase 連線失敗，已改用本機示範模式";
        }
      }
      adapter = createLocalAdapter();
      await adapter.init();
    },
    register: x => adapter.register(x),
    login: x => adapter.login(x),
    logout: () => adapter.logout(),
    addPost: x => adapter.addPost(x),
    updatePost: (id, x) => adapter.updatePost(id, x),
    deletePost: id => adapter.deletePost(id),
    addComment: x => adapter.addComment(x),
    deleteComment: id => adapter.deleteComment(id),
    commentTags: TAGS,
    sendMessage: x => adapter.sendMessage(x),
    deleteMessage: id => adapter.deleteMessage(id),
    markRead: id => adapter.markRead(id),
    directory: () => adapter.directory(),
    simulateVisitor: () => adapter.simulateVisitor ? adapter.simulateVisitor() : Promise.resolve(),
    imageOptions() {
      // 本機模式存空間有限，所以壓得更小
      return adapter && adapter.mode === "local" ? { maxSide: 900, maxChars: 260000 } : { maxSide: 1280, maxChars: 700000 };
    }
  };
})();
