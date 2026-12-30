# 時光迴廊 Time Corridor

期末網站企劃 Demo（像素 × 賽博龐克風）。一條霓虹 3D 走廊，牆上掛著大家投稿的圖片與留言；往下滑，盡頭的門會越來越大，穿過去就是「用戶投稿」頁，所有投稿在星空中組成漩渦；再往下是「留言板」，所有投稿以卡片平放，方便完整瀏覽。

## 檔案結構

```
time-corridor/
├─ index.html            頁面結構
├─ css/
│  ├─ base.css           色票、字體、頂部列、按鈕、彈窗、抽屜、提示、響應式
│  ├─ corridor.css       第一頁：3D 走廊、畫框、門、標題
│  ├─ vortex.css         第二頁：投稿表單、漩渦卡片
│  └─ board.css          第三頁：留言板卡片牆
├─ js/
│  ├─ config.js          Firebase 設定（留空 = 本機示範模式）
│  ├─ seed-data.js       示範內容
│  ├─ image-utils.js     上傳前縮圖、壓縮、像素濾鏡
│  ├─ data-service.js    資料層（Firebase / 本機兩種實作，同一套 API）
│  ├─ corridor.js        3D 走廊 + GSAP ScrollTrigger 滑動動畫
│  ├─ vortex.js          漩渦排列與滑動旋轉
│  ├─ board.js           留言板：篩選、搜尋、排序、分頁、卡片進場
│  ├─ ui.js              登入、投稿、編輯、刪除、我的紀錄、提示、星空、櫻花
│  └─ main.js            進入點：把即時資料接到各區塊
├─ assets/seed/          原創像素插圖（示範用）
└─ firestore.rules       Firestore 安全規則
```

## 直接打開就能看（本機示範模式）

用瀏覽器開 `index.html` 即可（建議用 VS Code 的 Live Server）。
`config.js` 的 Firebase 設定留空時，資料會存在瀏覽器裡：

- 開兩個分頁，各自註冊 / 登入不同帳號 → 一邊投稿，另一邊立刻出現（BroadcastChannel 即時同步）
- 頁尾的「模擬其他用戶即時投稿」按鈕可以在上課 Demo 時一鍵展示即時更新

## 接上 Firebase（正式版）

1. 到 https://console.firebase.google.com 建立專案，新增「網頁應用程式」。
2. Authentication → 登入方式 → 啟用「電子郵件/密碼」。
3. Firestore Database → 建立資料庫 → 「規則」貼上 `firestore.rules` 的內容並發布。
4. 把 SDK 設定貼進 `js/config.js` 的 `firebase` 物件。
5. 第一次載入時，若瀏覽器 Console 出現建立索引的連結，點下去建立即可。

圖片在瀏覽器端壓縮成 JPEG（約 700KB 以內）直接存進 Firestore 文件，不需要開通 Cloud Storage。

## 部署

整個資料夾推到 GitHub，開啟 GitHub Pages 即可（純靜態網站）。記得到 Firebase Authentication → 設定 → 授權網域，加入 `你的帳號.github.io`。

## 使用的技術

- HTML / CSS / JavaScript（分檔，無打包工具）
- CSS 3D Transform（perspective、preserve-3d）
- GSAP 3.13 + ScrollTrigger（scrub 滑動驅動動畫）
- Firebase Authentication、Cloud Firestore（onSnapshot 即時監聽）
- 響應式：桌機 / 平板 / 手機（直式時門變寬、卡片變小、表單滿版）
