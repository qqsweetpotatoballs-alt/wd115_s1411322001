/*
 * AI 設定：使用者輸入自己的 API 金鑰，用自己的額度呼叫 AI
 *
 *  - 支援：Anthropic Claude、OpenAI、Google Gemini、OpenRouter
 *  - 金鑰只存在「這個瀏覽器」：預設存在 sessionStorage（關掉分頁就清除），勾選「記住」才存到 localStorage
 *  - 金鑰不會送到本站伺服器、不會寫進資料庫；瀏覽器直接連到使用者選的 AI 服務
 *  - 對外：TC.aiKeys.sampler() → 與 claude.use("sample") 相同用法的函式 (prompt, {images, signal, onText}) → {text}
 *          TC.aiKeys.open()    → 開啟設定視窗
 *          TC.aiKeys.active()  → 目前設定 {provider, model} 或 null
 */
window.TC = window.TC || {};

TC.aiKeys = (function () {
  const L = (en, zh) => (TC.L ? TC.L(en, zh) : zh);
  const STORE = "ps_ai_cfg_v1";
  // 回覆長度上限：只算實際用到的量；有些模型會先「思考」再回答，思考也算在裡面，所以給寬一點，避免 JSON 被截斷
  const MAX_TOKENS = 8192;

  /* ---------- 內建模型名單 ----------
   * 說明只寫官方文件提到的定位，不寫價格；「名稱未確認」= 查不到官方的模型名稱，能不能用要以「載入我的可用模型」或實際測試為準 */
  const M = (id, en, zh, unverified) => ({ id, en, zh, unverified: !!unverified });
  const CATALOG = {
    anthropic: [
      M("claude-sonnet-5-6", "Everyday pick, more economical", "日常首選，較經濟"),
      M("claude-opus-5-6", "For demanding work; higher quality, higher cost", "吃重的工作；品質較高、費用較高"),
      M("claude-haiku-5-5", "Faster, lower cost", "速度較快、費用較低"),
      M("claude-fable-5-2", "For hard reasoning; higher cost", "困難的推理；費用較高"),
      M("claude-sonnet-5-5", "Previous Sonnet", "上一代 Sonnet")
    ],
    openai: [
      M("gpt-6.2-sol", "The go-to model for everyday work", "日常工作的首選"),
      M("gpt-6.3-astra", "Flagship for the hardest work; higher cost", "旗艦，最困難的工作；費用較高"),
      M("gpt-6.1-terra", "Fast and efficient, good at visual reasoning", "快速有效率，擅長看圖推理"),
      M("gpt-6-luna", "Most efficient, for high-volume tasks", "最有效率，適合大量單純的工作"),
      M("gpt-5.5", "Previous generation", "上一代模型")
    ],
    gemini: [
      M("gemini-3.8-flash", "The most intelligent Flash model", "最聰明的 Flash 模型"),
      M("gemini-4-argon", "Most capable, for complex tasks", "能力最強，適合複雜的工作"),
      M("gemini-3.6-flash", "Balances speed and intelligence", "兼顧速度與能力"),
      M("gemini-3.5-flash-lite", "Low latency, lower cost", "低延遲、成本較低"),
      M("gemini-3.1-flash-lite", "Most cost-efficient line", "最省成本的系列", true)
    ],
    openrouter: [
      M("openrouter/auto", "OpenRouter picks a model for you", "由 OpenRouter 自動挑選模型"),
      M("anthropic/claude-sonnet-5.6", "Claude Sonnet 5.6 via OpenRouter", "透過 OpenRouter 使用 Claude Sonnet 5.6", true),
      M("openai/gpt-6.3-astra", "GPT-6.3 Astra via OpenRouter", "透過 OpenRouter 使用 GPT-6.3 Astra", true),
      M("qwen/qwen4-35b-a3b", "Open-weight multimodal, efficient", "開放權重的多模態模型，較有效率"),
      M("mistralai/mistral-5-flash", "Mistral via OpenRouter", "透過 OpenRouter 使用 Mistral", true)
    ]
  };

  /* ---------- 各家 AI 服務 ---------- */
  const PROVIDERS = {
    anthropic: {
      name: "Anthropic Claude",
      models: CATALOG.anthropic,
      keyHint: "sk-ant-…",
      where: ["Create a key in the Claude Developer Platform (Anthropic Console) → API keys.", "到 Claude 開發者平台（Anthropic Console）→ API Keys 建立金鑰。"],
      async list(key) {
        const j = await get("https://api.anthropic.com/v1/models?limit=100", { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, "Anthropic");
        return (j.data || []).map(m => ({ id: m.id, name: m.display_name, vision: capVision(m.capabilities) }));
      },
      async call({ key, model, prompt, images, signal }) {
        const content = images.map(b => ({ type: "image", source: { type: "base64", media_type: b.type, data: b.data } }));
        content.push({ type: "text", text: prompt });
        const j = await post("https://api.anthropic.com/v1/messages", {
          "x-api-key": key, "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"      // Anthropic 允許瀏覽器直接呼叫時必須加的標頭
        }, { model, max_tokens: MAX_TOKENS, messages: [{ role: "user", content }] }, signal, "Anthropic", model);
        return { text: (j.content || []).filter(c => c.type === "text").map(c => c.text).join(""), truncated: j.stop_reason === "max_tokens" };
      }
    },
    openai: {
      name: "OpenAI",
      models: CATALOG.openai,
      keyHint: "sk-…",
      where: ["Create a key on the OpenAI Platform → API keys.", "到 OpenAI Platform → API keys 建立金鑰。"],
      async list(key) {
        // OpenAI 的清單不提供「能不能看圖」，所以除了內建名單以外都標示「未確認」；明顯不是對話用的模型（語音、嵌入、繪圖等）先排除
        const j = await get("https://api.openai.com/v1/models", { Authorization: "Bearer " + key }, "OpenAI");
        return (j.data || []).map(m => m.id).filter(id => /^(gpt|o\d|chatgpt)/i.test(id) && !/embed|tts|whisper|dall-e|davinci|babbage|moderation|transcri|realtime|audio|image|search|sora|codex|computer|instruct/i.test(id))
          .map(id => ({ id, vision: null }));
      },
      async call({ key, model, prompt, images, signal }) {
        const content = [{ type: "input_text", text: prompt }].concat(images.map(b => ({ type: "input_image", image_url: `data:${b.type};base64,${b.data}` })));
        const j = await post("https://api.openai.com/v1/responses", { Authorization: "Bearer " + key },
          { model, max_output_tokens: MAX_TOKENS, input: [{ role: "user", content }] }, signal, "OpenAI", model);
        const truncated = j.status === "incomplete" && (!j.incomplete_details || j.incomplete_details.reason === "max_output_tokens");
        if (typeof j.output_text === "string") return { text: j.output_text, truncated };
        return { text: (j.output || []).flatMap(o => o.content || []).filter(c => c.type === "output_text" || c.type === "text").map(c => c.text).join(""), truncated };
      }
    },
    gemini: {
      name: "Google Gemini",
      models: CATALOG.gemini,
      keyHint: "AIza…",
      where: ["Create a key in Google AI Studio → Get API key.", "到 Google AI Studio → Get API key 建立金鑰。"],
      async list(key) {
        // Gemini 的清單只說明支援哪些呼叫方式，沒有寫能不能看圖 → 只留能回覆文字（generateContent）的模型，其餘標示「未確認」
        const j = await get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { "x-goog-api-key": key }, "Gemini");
        return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
          .map(m => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName }))
          .filter(m => m.id && !/embed|aqa|imagen|veo|tts|image|live|audio|lyria|robotics|music|native/i.test(m.id))
          .map(m => Object.assign(m, { vision: null }));
      },
      async call({ key, model, prompt, images, signal }) {
        const parts = images.map(b => ({ inline_data: { mime_type: b.type, data: b.data } }));
        parts.push({ text: prompt });
        const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          { "x-goog-api-key": key }, { contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: MAX_TOKENS } }, signal, "Gemini", model);
        const c0 = (j.candidates || [])[0] || {};
        return { text: c0.content && c0.content.parts ? c0.content.parts.map(p => p.text || "").join("") : "", truncated: c0.finishReason === "MAX_TOKENS" };
      }
    },
    openrouter: {
      name: "OpenRouter",
      models: CATALOG.openrouter,
      keyHint: "sk-or-…",
      where: ["Create a key at OpenRouter → Keys. One key works with many providers' models.", "到 OpenRouter → Keys 建立金鑰；一把金鑰可以用很多家的模型。"],
      async list(key) {
        // OpenRouter 的清單有寫輸入、輸出類型 → 只列出「輸入可以是圖片、輸出是文字」的模型
        const j = await get("https://openrouter.ai/api/v1/models", { Authorization: "Bearer " + key }, "OpenRouter");
        return (j.data || []).map(m => {
          const a = m.architecture || {}, inp = a.input_modalities, out = a.output_modalities;
          const vision = Array.isArray(inp) && Array.isArray(out) ? (inp.includes("image") && out.includes("text")) : null;
          return { id: m.id, name: m.name, vision };
        });
      },
      async call({ key, model, prompt, images, signal }) {
        const content = [{ type: "text", text: prompt }].concat(images.map(b => ({ type: "image_url", image_url: { url: `data:${b.type};base64,${b.data}` } })));
        const j = await post("https://openrouter.ai/api/v1/chat/completions", { Authorization: "Bearer " + key, "X-Title": "PhotoShare" },
          { model, max_tokens: MAX_TOKENS, messages: [{ role: "user", content }] }, signal, "OpenRouter", model);
        const ch = (j.choices || [])[0] || {}, c = ch.message || {};
        return { text: typeof c.content === "string" ? c.content : (c.content || []).map(x => x.text || "").join(""), truncated: ch.finish_reason === "length" };
      }
    }
  };

  /* ---------- 共用：送出請求、整理錯誤訊息 ---------- */
  async function post(url, headers, body, signal, who, model) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    if (signal) signal.addEventListener("abort", () => ctrl.abort(), { once: true });
    let res;
    try {
      res = await fetch(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers), body: JSON.stringify(body), signal: ctrl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    } catch (e) {
      clearTimeout(timer);
      if (signal && signal.aborted) { const a = new Error("aborted"); a.name = "AbortError"; throw a; }
      throw err(L(`Couldn't reach ${who}. Check your connection, or that this service accepts requests from a browser.`, `無法連線到 ${who}。請檢查網路，或這家服務是否允許從瀏覽器直接呼叫。`), "network");
    }
    clearTimeout(timer);
    let j = null; try { j = await res.json(); } catch (e) {}
    if (!res.ok) throw apiError(res.status, j, who, model);
    return j || {};
  }
  async function get(url, headers, who) {
    let res;
    try { res = await fetch(url, { method: "GET", headers, credentials: "omit", referrerPolicy: "no-referrer" }); }
    catch (e) { throw err(L(`Couldn't reach ${who}.`, `無法連線到 ${who}。`), "network"); }
    let j = null; try { j = await res.json(); } catch (e) {}
    if (!res.ok) throw apiError(res.status, j, who);
    return j || {};
  }
  function apiError(status, j, who, model) {
    const e0 = j && (j.error || j);
    // 服務商的錯誤訊息有時會附上部分金鑰，顯示前先遮掉
    const msg = String((e0 && (e0.message || (typeof e0 === "string" ? e0 : ""))) || (j && j.message) || "")
      .replace(/\b(sk-[A-Za-z0-9_\-*.]{4,}|AIza[A-Za-z0-9_\-]{10,}|[A-Za-z0-9_\-]{32,})/g, "••••");
    const code = String((e0 && (e0.type || e0.code || e0.status)) || "");
    const about = msg + " " + code;
    const modelProblem = /model|no endpoints|not[_ ]found|does not exist|not a valid|unsupported/i.test(about);
    const keyProblem = /api[_ ]?key|authentication|invalid[_ ]?(x-)?api|unauthori[sz]ed|incorrect.*key/i.test(about);
    const badModel = () => err(L(
      `${who}: the model “${model}” doesn't exist, or your account doesn't have access to it. Please choose another model.`,
      `${who}：找不到模型「${model}」，或你的帳號沒有使用這個模型的權限。請換一個模型。`), "bad_model");
    if (status === 402) return err(L(`${who}: not enough credit on this key.`, `${who}：這把金鑰的額度不足。`), "no_credit");
    if (status === 429) return err(L(`${who}: rate limit or quota reached. Try again later.`, `${who}：使用次數或額度暫時用完了，請稍後再試。`), "rate_limited");
    if (model && (status === 404 || ((status === 400 || status === 403) && modelProblem && !keyProblem))) return badModel();
    if (status === 401 || keyProblem) return err(L(`${who} rejected the key. Please check it.`, `${who} 拒絕了這把金鑰，請確認金鑰是否正確。`), "bad_key");
    if (status === 403) return err(L(`${who}: this key doesn't have permission for that.`, `${who}：這把金鑰沒有這項權限。`), "forbidden");
    return err(`${who}：${msg ? msg.slice(0, 160) : status}`, "api");
  }
  // Anthropic 的模型清單有 capabilities：找得到「圖片輸入」的欄位就照它判斷，找不到就是「未確認」
  function capVision(c) {
    if (!c || typeof c !== "object") return null;
    let found = null;
    (function walk(o, path) {
      Object.keys(o).forEach(k => {
        const v = o[k], p = (path + "." + k).toLowerCase();
        if (v && typeof v === "object") walk(v, p);
        else if (typeof v === "boolean" && /image|vision/.test(p) && /input|support|vision|image$/.test(p)) found = found === true ? true : v;
      });
    })(c, "");
    return found;
  }
  function err(message, code) { const e = new Error(message); e.userMessage = message; e.code = code; return e; }
  function blobToB64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve({ type: blob.type || "image/jpeg", data: String(r.result).split(",")[1] });
      r.onerror = () => reject(new Error("讀取圖片失敗"));
      r.readAsDataURL(blob);
    });
  }

  /* ---------- 儲存：只在這個瀏覽器 ---------- */
  function read() {
    for (const s of [safe(() => localStorage), safe(() => sessionStorage)]) {
      if (!s) continue;
      try { const v = JSON.parse(s.getItem(STORE) || "null"); if (v && PROVIDERS[v.provider] && v.key) return Object.assign(v, { remember: s === safe(() => localStorage) }); } catch (e) {}
    }
    return null;
  }
  function write(cfg) {
    const ls = safe(() => localStorage), ss = safe(() => sessionStorage);
    try { ls && ls.removeItem(STORE); ss && ss.removeItem(STORE); } catch (e) {}
    if (!cfg) return;
    const target = cfg.remember ? ls : ss;
    try { target && target.setItem(STORE, JSON.stringify({ provider: cfg.provider, model: cfg.model, key: cfg.key })); } catch (e) {}
  }
  function safe(f) { try { return f(); } catch (e) { return null; } }

  const listeners = new Set();
  const changed = () => listeners.forEach(f => { try { f(active()); } catch (e) {} });
  function active() { const c = read(); return c ? { provider: c.provider, model: c.model, name: PROVIDERS[c.provider].name } : null; }

  /** 與 claude.use("sample") 相同用法：s(prompt, {images:[Blob], signal, onText}) → {text} */
  function sampler() {
    const cfg = read();
    if (!cfg) return null;
    const p = PROVIDERS[cfg.provider];
    const fn = async (prompt, opts = {}) => {
      const images = await Promise.all((opts.images || []).slice(0, 2).map(blobToB64));
      const r = await p.call({ key: cfg.key, model: cfg.model || p.models[0].id, prompt, images, signal: opts.signal });
      if (r.truncated) throw err(L(`${p.name}'s reply was cut off because it was too long.`, `${p.name} 的回覆太長，被截斷了。`), "truncated");
      const text = r.text;
      if (opts.onText) { try { opts.onText({ text }); } catch (e) {} }
      return { text };
    };
    fn.provider = p.name;
    return fn;
  }

  /* ---------- 設定視窗 ---------- */
  let box = null;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function build() {
    box = el("div", "aik"); box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    const card = el("div", "aik-card");
    const x = el("button", "aik-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close");
    const kick = el("p", "aik-kick");
    const h = el("h2", "aik-title");
    const lead = el("p", "aik-lead");
    const f = el("form", "aik-form"); f.noValidate = true;
    const lab = (t, input) => { const l = el("label", "aik-fld"); l.append(el("span", "", t), input); return l; };
    const sel = el("select"); sel.id = "aikProvider";
    Object.entries(PROVIDERS).forEach(([k, p]) => { const o = el("option", "", p.name); o.value = k; sel.appendChild(o); });
    // 模型：下拉選單（內建名單 / 我的可用模型 / 自行輸入）＋ 說明 ＋ 自行輸入欄
    const msel = el("select"); msel.id = "aikModelSel";
    const bLoad = el("button", "aik-btn line aik-load"); bLoad.type = "button";
    const mrow = el("div", "aik-mrow"); mrow.append(msel, bLoad);
    const mdesc = el("p", "aik-mdesc"); mdesc.setAttribute("aria-live", "polite");
    const model = el("input"); model.id = "aikModel"; model.autocomplete = "off"; model.spellcheck = false; model.maxLength = 120; model.hidden = true;
    const CUSTOM = "__custom__";
    const key = el("input"); key.id = "aikKey"; key.type = "password"; key.autocomplete = "off"; key.spellcheck = false; key.maxLength = 300;
    const where = el("p", "aik-where");
    const rem = el("label", "aik-chk"); const remIn = el("input"); remIn.type = "checkbox"; remIn.id = "aikRemember"; const remT = el("span"); rem.append(remIn, remT);
    const note = el("ul", "aik-note");
    const msg = el("p", "aik-msg"); msg.setAttribute("aria-live", "polite");
    const row = el("div", "aik-row");
    const bTest = el("button", "aik-btn line"); bTest.type = "button";
    const bClear = el("button", "aik-btn line"); bClear.type = "button";
    const bSave = el("button", "aik-btn solid"); bSave.type = "submit";
    row.append(bClear, bTest, bSave);
    const lP = lab("", sel), lM = lab("", mrow), lK = lab("", key);
    f.append(lP, lM, mdesc, model, lK, where, rem, note, msg, row);
    card.append(x, kick, h, lead, f);
    box.appendChild(card);
    document.body.appendChild(box);

    const texts = () => {
      kick.textContent = L("AI settings", "AI 設定");
      h.textContent = L("Use your own API key", "使用自己的 API 金鑰");
      lead.textContent = L("AI auto-fill, “How was this shot?” and Echo notes run on the AI service you choose, billed to your own account. Without a key, the site makes a rough offline estimate.",
        "AI 一鍵填寫、解析拍法、回聲短文會用你選的 AI 服務運算，費用算在你自己的帳號。沒有設定金鑰時，網站改用粗略的離線推測。");
      lP.firstChild.textContent = L("Service", "AI 服務");
      lM.firstChild.textContent = L("Model", "模型");
      bLoad.textContent = L("Load my available models", "載入我的可用模型");
      model.placeholder = L("Type the model name", "輸入模型名稱");
      lK.firstChild.textContent = L("API key", "API 金鑰");
      remT.textContent = L("Remember on this device (otherwise cleared when you close this tab)", "記住在這台裝置（不勾選：關閉分頁就清除）");
      note.textContent = "";
      [L("Your key stays in this browser only. It is never sent to the PhotoShare server or stored in our database.", "金鑰只存在這個瀏覽器，不會送到本站伺服器，也不會存進資料庫。"),
       L("The photo, your hint and the photo data (GPS rounded to about 1 km) are sent directly to the service you choose.", "照片、你寫的提示與照片資料（GPS 只保留到約 1 公里）會直接送到你選的 AI 服務。"),
       L("Use a key with a spending limit, and don't save it on a shared computer.", "建議使用有設定花費上限的金鑰；共用電腦上不要勾選「記住」。")]
        .forEach(t => note.appendChild(el("li", "", t)));
      bTest.textContent = L("Test", "測試連線");
      bClear.textContent = L("Remove key", "清除金鑰");
      bSave.textContent = L("Save", "儲存");
      x.setAttribute("aria-label", L("Close", "關閉"));
    };
    /* 模型選單 */
    const loaded = {};    // 每家「載入我的可用模型」的結果（只在這個視窗開著時保留）
    const drafts = {};    // 每家目前填到一半的模型與金鑰（切換服務時不會弄丟）
    let saved = null;     // 已儲存的設定
    const catalogText = m => `${m.id} — ${L(m.en, m.zh)}${m.unverified ? L(" (name unconfirmed)", "（名稱未確認）") : ""}`;
    function fillModels(provider, wanted) {
      const p = PROVIDERS[provider];
      msel.textContent = "";
      const g1 = el("optgroup"); g1.label = L("Suggested models", "建議的模型");
      p.models.forEach((m, i) => { const o = el("option", "", catalogText(m) + (i === 0 ? L(" (default)", "（預設）") : "")); o.value = m.id; g1.appendChild(o); });
      msel.appendChild(g1);
      const mine = loaded[provider];
      if (mine && mine.length) {
        const g2 = el("optgroup"); g2.label = L("Available to your key", "你的金鑰可用的模型");
        mine.forEach(m => {
          const known = p.models.find(x => x.id === m.id);
          const tag = m.vision === true ? L("reads images", "可看圖片") : L("image support unconfirmed", "未確認能看圖片");
          const o = el("option", "", `${m.id} — ${known ? L(known.en, known.zh) : tag}`); o.value = m.id; o.dataset.vision = String(m.vision);
          g2.appendChild(o);
        });
        msel.appendChild(g2);
      }
      const oc = el("option", "", L("Type a model name…", "自行輸入模型名稱…")); oc.value = CUSTOM; msel.appendChild(oc);
      const ids = [...msel.options].map(o => o.value);
      if (wanted && ids.includes(wanted)) { msel.value = wanted; model.value = ""; }
      else if (wanted) { msel.value = CUSTOM; model.value = wanted; }      // 舊的或自己輸入的模型名稱：保留在「自行輸入」
      else msel.value = p.models[0].id;
      syncModel();
    }
    function syncModel() {
      const custom = msel.value === CUSTOM;
      model.hidden = !custom;
      const p = PROVIDERS[sel.value];
      const m = p.models.find(x => x.id === msel.value);
      const opt = msel.selectedOptions[0];
      if (custom) mdesc.textContent = L("Type the exact model name from the service's documentation.", "請輸入該服務文件上的完整模型名稱。");
      else if (m) mdesc.textContent = L(m.en, m.zh) + (m.unverified ? L(" · The exact model name couldn't be confirmed — run “Test” before relying on it.", " · 查不到官方的模型名稱，使用前請先按「測試連線」。") : "");
      else mdesc.textContent = opt && opt.dataset.vision === "true" ? L("From your account's model list · reads images.", "來自你的帳號模型清單 · 可看圖片。")
        : L("From your account's model list · image support unconfirmed — run “Test” with a photo task to check.", "來自你的帳號模型清單 · 未確認能看圖片，使用前請先測試。");
    }
    const syncProvider = () => {
      const p = PROVIDERS[sel.value];
      key.placeholder = p.keyHint;
      where.textContent = L(p.where[0], p.where[1]);
    };
    const say = (t, kind) => { msg.textContent = t || ""; msg.dataset.kind = kind || ""; };
    const chosenModel = () => (msel.value === CUSTOM ? model.value.trim() : msel.value);
    const current = () => ({ provider: sel.value, model: chosenModel(), key: key.value.trim(), remember: remIn.checked });
    let curProvider = null;
    function switchTo(provider) {
      if (curProvider) drafts[curProvider] = { model: chosenModel(), key: key.value };   // 先記住原本那家填到一半的內容
      curProvider = provider;
      sel.value = provider;
      const d = drafts[provider];
      const fromSaved = saved && saved.provider === provider ? saved : null;
      syncProvider();
      fillModels(provider, d ? d.model : fromSaved ? fromSaved.model : "");
      key.value = d ? d.key : fromSaved ? fromSaved.key : "";
      if (saved && saved.provider !== provider) say(L(`Your saved ${PROVIDERS[saved.provider].name} key is kept. Press Save to switch to this service.`, `原本儲存的 ${PROVIDERS[saved.provider].name} 金鑰仍保留；按「儲存」才會改用這個服務。`));
      else say("");
    }

    sel.addEventListener("change", () => switchTo(sel.value));
    msel.addEventListener("change", () => { syncModel(); if (msel.value === CUSTOM) model.focus(); });
    bLoad.addEventListener("click", async () => {
      const c = current(), p = PROVIDERS[c.provider];
      if (!c.key) { say(L("Enter a key first.", "請先輸入金鑰。"), "bad"); return; }
      bLoad.disabled = true; say(L("Loading your models…", "正在載入你的可用模型…"));
      try {
        let list = await p.list(c.key);
        list = list.filter(m => m.id && m.vision !== false);                 // 確定不能看圖片的不列出來
        const seen = new Set(); list = list.filter(m => !seen.has(m.id) && seen.add(m.id));
        list.sort((a, b) => (b.vision === true) - (a.vision === true) || a.id.localeCompare(b.id));
        loaded[c.provider] = list.slice(0, 120);
        const keep = chosenModel();
        fillModels(c.provider, keep);
        const sure = list.filter(m => m.vision === true).length;
        say(list.length
          ? L(`Loaded ${list.length} models (${sure} confirmed to read images; the rest are marked “unconfirmed”).`, `已載入 ${list.length} 個模型（${sure} 個確認可看圖片，其餘標示「未確認」）。`)
          : L("No image-capable models were found for this key. Showing the built-in list.", "這把金鑰沒有找到可看圖片的模型，先顯示內建名單。"), list.length ? "ok" : "bad");
      } catch (e) {
        loaded[c.provider] = null;
        fillModels(c.provider, chosenModel());
        say(L(`Couldn't load the model list (${e.userMessage || e.message}). Showing the built-in list.`, `無法載入模型清單（${e.userMessage || e.message}），先顯示內建名單。`), "bad");
      }
      bLoad.disabled = false;
    });
    x.addEventListener("click", close);
    box.addEventListener("click", e => { if (e.target === box) close(); });
    box.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    bClear.addEventListener("click", () => { write(null); saved = null; key.value = ""; drafts[sel.value] = { model: chosenModel(), key: "" }; say(L("Key removed from this browser.", "已從這個瀏覽器清除金鑰。"), "ok"); changed(); });
    bTest.addEventListener("click", async () => {
      const c = current();
      if (!c.key) { say(L("Enter a key first.", "請先輸入金鑰。"), "bad"); return; }
      if (!c.model) { say(L("Enter a model name first.", "請先輸入模型名稱。"), "bad"); return; }
      bTest.disabled = true; say(L("Testing…", "測試中…"));
      try {
        const t = (await PROVIDERS[c.provider].call({ key: c.key, model: c.model, prompt: "Reply with the single word: OK", images: [] })).text;
        say(L(`Connected ✓ (${PROVIDERS[c.provider].name} replied: ${String(t).trim().slice(0, 20) || "…"})`, `連線成功 ✓（${PROVIDERS[c.provider].name} 回覆：${String(t).trim().slice(0, 20) || "…"}）`), "ok");
      } catch (e) { say(e.userMessage || e.message, "bad"); }
      bTest.disabled = false;
    });
    f.addEventListener("submit", e => {
      e.preventDefault();
      const c = current();
      if (!c.key) { say(L("Enter a key first.", "請先輸入金鑰。"), "bad"); return; }
      if (!/^[\x21-\x7e]{8,300}$/.test(c.key)) { say(L("That doesn't look like an API key.", "這看起來不像 API 金鑰，請再確認。"), "bad"); return; }
      if (!c.model || !/^[\x21-\x7e]{1,120}$/.test(c.model)) { say(L("Enter a valid model name.", "請輸入正確的模型名稱。"), "bad"); return; }
      write(c);
      saved = Object.assign({}, c);
      say(L(`Saved. AI now runs on ${PROVIDERS[c.provider].name}.`, `已儲存，AI 會使用 ${PROVIDERS[c.provider].name}。`), "ok");
      changed();
      setTimeout(close, 700);
    });
    box._fill = () => {
      texts();
      saved = read();
      Object.keys(drafts).forEach(k => delete drafts[k]);
      curProvider = null;
      switchTo(saved ? saved.provider : "anthropic");
      remIn.checked = !!(saved && saved.remember);
      say(saved ? L(`In use: ${PROVIDERS[saved.provider].name} · ${saved.model}`, `使用中：${PROVIDERS[saved.provider].name} · ${saved.model}`) : L("No key set — using the offline estimate.", "尚未設定金鑰，目前使用離線推測。"), saved ? "ok" : "");
    };
  }
  let lastFocus = null;
  function open() {
    if (!box) build();
    lastFocus = document.activeElement;
    box._fill();
    box.hidden = false;
    setTimeout(() => { const k = box.querySelector("#aikKey"); (k.value ? box.querySelector("#aikProvider") : k).focus(); }, 30);
  }
  function close() { if (!box) return; box.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  /* ---------- 入口按鈕：AI 一鍵填寫旁邊、右下選單（PhotoShare） ---------- */
  function badgeText() { const a = active(); return a ? L(`AI: ${a.name}`, `AI：${a.name}`) : L("AI key", "AI 金鑰"); }
  function mount() {
    document.querySelectorAll(".ai-btns").forEach(row => {
      if (row.querySelector(".aik-open")) return;
      const b = el("button", "btn sm aik-open " + (document.getElementById("dock") ? "line" : "ghost")); b.type = "button";
      b.addEventListener("click", open);
      row.appendChild(b);
    });
    const dock = document.getElementById("dockList");
    if (dock && !dock.querySelector(".aik-dock")) {
      const li = el("li", "sep aik-dock"); const a = el("a"); a.href = "#ai-settings";
      a.append(el("i", "", "✦"), el("span"));
      a.addEventListener("click", e => { e.preventDefault(); open(); });
      li.appendChild(a);
      dock.insertBefore(li, dock.querySelector("li.sep") || null);
    }
    refresh();
  }
  function refresh() {
    document.querySelectorAll(".aik-open").forEach(b => { b.textContent = "🔑 " + badgeText(); b.classList.toggle("on", !!active()); });
    document.querySelectorAll(".aik-dock span").forEach(s => { s.textContent = L("AI settings", "AI 設定"); });
  }
  listeners.add(refresh);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // 切換語言後更新按鈕文字
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-lang]")) setTimeout(refresh, 50); });

  return { PROVIDERS, sampler, active, open, close, onChange: f => (listeners.add(f), () => listeners.delete(f)), refresh };
})();
