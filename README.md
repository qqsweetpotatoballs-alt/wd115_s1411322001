# PhotoShare：如何連接 AI 的 API key

PhotoShare 是匿名分享照片與回憶的網站。網站的 AI 功能由**使用者自己的 API key** 運算，沒有 API key 也能正常使用網站。

- 網站：https://photoshare-a1fc3.web.app
- 專案：https://github.com/qqsweetpotatoballs-alt/wd115_s1411322001

## 為什麼要用自己的 API key

其他使用者在自己的裝置上，無法使用作者環境中的 AI。API key 的用量超過額度後需要付費，而本網站沒有另外支付這筆費用，因此不提供共用的 API key，改由使用者選擇自己的 AI 服務。

| | 有 API key | 沒有 API key |
| --- | --- | --- |
| 一鍵填寫照片資訊 | AI 辨識照片內容 | 離線推測，只看照片資料、亮度與比例 |
| 解析這張怎麼拍 | AI 分析構圖、光線與手法 | 依已填寫的資訊整理 |
| Echoes 回聲短文 | AI 比較同一地點的不同時間 | 固定格式的短文 |
| 投稿、留言、私訊 | 可以使用 | 可以使用 |

## 連接步驟

1. 開啟網站，右上角可以切換中文。
2. 開啟「AI 設定」：點投稿頁 AI 按鈕旁的「AI 金鑰」，或從右下選單進入。
3. 選擇 **AI 服務**。
4. 選擇**模型**。每家內建 5 個，也可以自行輸入模型名稱。
5. 貼上 **API key**。取得方式見下一節。
6. 按「**測試連線**」，看到「連線成功」後再按「**儲存**」。
7. 回到投稿頁選一張照片，按「AI 一鍵填寫」。

「**載入我的可用模型**」會用你的 key 查詢該服務目前可用的模型。填好 key 之後才能使用。

「測試連線」只確認 key 和模型能回覆文字，不代表這個模型能看圖片。

> 使用自己的電腦或手機時，才勾選「記住在這台裝置」。

## 取得 API key

請到官方網站建立。key 通常只會完整顯示一次，請立即存到安全的地方。

### Anthropic Claude

1. 登入 [Claude Console](https://platform.claude.com/)。
2. 開啟 [API keys](https://platform.claude.com/keys/api-keys)，按「Create key」。如果先出現其他連接方式，選「Somewhere else」。
3. 替 key 命名並設定到期時間。**Scope 請選單一 workspace**，不要選 Organization，因為本網站不會送出選擇 workspace 所需的資料。
4. API 使用預付額度，可以在 [Billing](https://platform.claude.com/spending/billing) 購買。

### OpenAI

1. 登入 OpenAI Platform，開啟 [API keys](https://platform.openai.com/api-keys) 建立 key。官方說明建立前需要驗證手機號碼。
2. 如果有限制 key 的權限，必須允許使用 Responses API；要使用「載入我的可用模型」，也必須允許讀取模型清單。
3. 預付額度可以在帳單頁面購買，官方說明最低為 5 美元。

### Google Gemini

1. 登入 Google AI Studio，開啟 [API Keys](https://aistudio.google.com/apikey)，按「Create API key」。
2. 新帳號從免費方案開始，可以在用量限制內使用部分模型。
3. 請勿替這把 key 設定「限制網站來源」，因為本網站送出請求時不附上來源網址，可能會被拒絕。

### OpenRouter

1. 登入 OpenRouter，開啟 [Keys](https://openrouter.ai/keys) 建立 key。
2. 建立時設定 **credit limit**（花費上限）。
3. 一把 key 可以使用多家公司的模型。付費模型需要先儲值；免費模型有每日次數限制，名稱可以用「自行輸入」填入。

## 內建模型

以下是 2026-12-30 的清單。模型沒有逐一測試，各家服務也會更新或停用模型。標示 ※ 的名稱尚未確認，使用前請先測試連線。

| Claude | OpenAI | Gemini | OpenRouter |
| --- | --- | --- | --- |
| `claude-sonnet-5-6`（預設） | `gpt-6.2-sol`（預設） | `gemini-3.8-flash`（預設） | `openrouter/auto`（預設） |
| `claude-opus-5-6` | `gpt-6.3-astra` | `gemini-4-argon` | `anthropic/claude-sonnet-5.6` ※ |
| `claude-haiku-5-5` | `gpt-6.1-terra` | `gemini-3.6-flash` | `openai/gpt-6.3-astra` ※ |
| `claude-fable-5-2` | `gpt-6-luna` | `gemini-3.5-flash-lite` | `qwen/qwen4-35b-a3b` |
| `claude-sonnet-5-5` | `gpt-5.5` | `gemini-3.1-flash-lite` ※ | `mistralai/mistral-5-flash` ※ |

## 費用、隱私與安全

- **費用**：由你的 AI 帳號支付。建議先設定花費上限或只存入少量額度。
- **key 的保存**：只存在你的瀏覽器，預設關閉分頁就清除；勾選「記住在這台裝置」才會保留。key 不會存進 PhotoShare 的資料庫。
- **送出的資料**：按下 AI 按鈕時，縮小後的照片、照片資料與你輸入的提示，會直接送到你選擇的 AI 服務。GPS 會先約略到約 1 公里。
- **共用電腦**：不要勾選「記住」，用完按「清除金鑰」。
- **不要公開 key**：不要寫進程式、上傳 GitHub、放進截圖或傳給別人。如果外洩，請立即到該服務的後台刪除，再建立新的 key。

AI 服務的官方文件一般建議把 key 放在伺服器，不要放在網頁程式中。本專案的程式碼不含任何 AI 的 key，每個人只在自己的瀏覽器使用自己的 key；存在瀏覽器的 key 仍有外洩風險，建議使用專用且設有花費上限的 key。

## 常見問題

| 畫面訊息或狀況 | 處理方式 |
| --- | --- |
| 拒絕了這把金鑰 | 重新複製 key，確認沒有空格，並確認選對 AI 服務 |
| 額度不足 | 到該服務的帳單頁面儲值 |
| 使用次數或額度暫時用完 | 稍後再試，或檢查用量限制 |
| 找不到模型 | 換一個模型，或按「載入我的可用模型」 |
| 這把金鑰沒有這項權限 | 檢查 key 的權限設定 |
| 無法連線 | 檢查網路，或暫時關閉會阻擋連線的瀏覽器擴充功能 |
| 回覆太長，被截斷 | 再試一次，或換一個模型 |
| 顯示離線推測 | 尚未儲存 key，或這次 AI 呼叫失敗，請看畫面上的原因 |
| 手機看不到模型選單 | 重新整理網頁；仍看不到時，清除瀏覽器暫存 |

## 給開發者

| 檔案 | 用途 |
| --- | --- |
| `js/ai-keys.js` | AI 設定視窗、四家服務的連線、模型清單與 key 的保存 |
| `js/ai.js` | 準備照片與提示內容、整理 AI 回覆、離線推測 |
| `index.html`、`pixel.html`、`firebase.json` | 內容安全政策（CSP），限制網站可以連線的網址 |

新增其他 AI 服務時：

1. 在 `js/ai-keys.js` 的 `CATALOG` 與 `PROVIDERS` 加入模型清單與連線方式。
2. 在上表三個檔案的 CSP `connect-src` 加入該服務的網址，否則瀏覽器會擋下連線。
3. 更換 HTML 中檔案網址的 `?v=` 版本編號，避免瀏覽器使用舊檔案。
4. 重新部署：`firebase deploy --only hosting --project photoshare-a1fc3`。更新 GitHub 不會同時更新 Firebase。

`js/config.js` 中的 Firebase 設定值用來指出要連接的專案，不是 AI 的 API key，資料的讀寫由 `firestore.rules` 控管。

## 官方文件

- Claude：[取得 API key](https://platform.claude.com/docs/en/get-api-key)、[付費方式](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-claude-api-usage)
- OpenAI：[快速開始](https://developers.openai.com/api/docs/quickstart)、[API key 說明](https://developers.openai.com/api/docs/guides/api-keys)、[預付額度](https://help.openai.com/en/articles/8264644-how-can-i-set-up-prepaid-billing)
- Gemini：[使用 API key](https://ai.google.dev/gemini-api/docs/api-key)、[計費](https://ai.google.dev/gemini-api/docs/billing)
- OpenRouter：[驗證與 API key](https://openrouter.ai/docs/api_reference/authentication)、[常見問題](https://openrouter.ai/docs/faq)

以上內容於 2026-12-30 整理，各服務的畫面與費用可能改變，請以官方網站為準。
