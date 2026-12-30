/*
 * 時光迴廊 — 設定檔
 * 1. 到 Firebase Console 建立專案，開啟 Authentication（電子郵件/密碼）與 Cloud Firestore。
 * 2. 把「專案設定 → 你的應用程式 → SDK 設定」裡的內容貼到下面的 firebase 物件。
 * 3. 留空時網站會自動使用「本機示範模式」（資料存在瀏覽器，開兩個分頁就能看到即時同步）。
 */
window.TC = window.TC || {};

TC.config = {
  firebase: {
    apiKey: "AIzaSyAoepYfq9k7Kes6lLdkco-zndBGWj9zdxU",
    authDomain: "photoshare-a1fc3.firebaseapp.com",
    projectId: "photoshare-a1fc3",
    storageBucket: "photoshare-a1fc3.firebasestorage.app",
    messagingSenderId: "579967911074",
    appId: "1:579967911074:web:6ff3b1fd5e6037187983fb"
  },
  firebaseSdkVersion: "10.14.1",
  maxTextLength: 120,   // 留言字數上限
  wallSlots: 12,        // 走廊牆上的畫框數量
  vortexMax: 36         // 漩渦裡最多顯示幾張
};
