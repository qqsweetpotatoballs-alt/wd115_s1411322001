/*
 * 時光迴廊 — 設定檔
 * 1. 到 Firebase Console 建立專案，開啟 Authentication（電子郵件/密碼）與 Cloud Firestore。
 * 2. 把「專案設定 → 你的應用程式 → SDK 設定」裡的內容貼到下面的 firebase 物件。
 * 3. 留空時網站會自動使用「本機示範模式」（資料存在瀏覽器，開兩個分頁就能看到即時同步）。
 */
window.TC = window.TC || {};

TC.config = {
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },
  firebaseSdkVersion: "10.14.1",
  maxTextLength: 120,   // 留言字數上限
  wallSlots: 12,        // 走廊牆上的畫框數量
  vortexMax: 36         // 漩渦裡最多顯示幾張
};
