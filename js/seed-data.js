/* 正式版：沒有示範圖片與示範內容，網站一開始是空的，等大家自己上傳。
 * （保留同樣的介面，讓本機模式與 Firebase 模式都能正常運作） */
window.TC = window.TC || {};

TC.seed = (function () {
  const visitorLines = ["剛剛路過，留下一點點痕跡。", "今天的晚霞好漂亮。", "希望大家期末都順利！"];
  function visitorPost() {
    return { uid: "visitor", author: "旅人", type: "text", image: "",
      text: visitorLines[Math.floor(Math.random() * visitorLines.length)] };
  }
  return {
    templates: [],
    makePosts: () => [],
    makeComments: () => [],
    visitorPost,
    demoUsers: () => [],
    welcomeMessage: () => null
  };
})();
