/*
  大喇叭：老师发一句话，大屏收到后整屏盖住其他内容、居中显示 30 秒。
  只负责画——"发"在老师端，数据由宿主通过 BOARD_APPLY 带进来（state.flash）。

  计时从收到那一刻算（flash.displayMs），不拿服务端过期时刻减本机时钟：
  推送延迟和教室电脑时钟偏差都不该吃掉显示时长。同一条（flash.id 相同）
  重复拉到不重播、不重置计时；显示期间拉到不带 flash 的新版面也不提前关。
*/
(function () {
  "use strict";

  var host = null;
  var textNode = null;
  var hideTimer = null;
  var showing = false;
  var lastId = null;

  function ensure() {
    if (host) return host;
    host = document.createElement("div");
    host.className = "megaphone";
    host.id = "megaphone";
    host.hidden = true;
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "assertive");
    textNode = document.createElement("p");
    textNode.className = "megaphone-text";
    host.appendChild(textNode);
    document.body.appendChild(host);
    return host;
  }

  function hide() {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    showing = false;
    if (!host) return;
    host.classList.remove("is-on");
    host.hidden = true;
    textNode.textContent = "";
  }

  function show(text, displayMs) {
    ensure();
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    textNode.textContent = text;
    host.hidden = false;
    /* 先 hidden=false 再加类：不然 display:none 下拿不到过渡 */
    requestAnimationFrame(function () { host.classList.add("is-on"); });
    showing = true;
    hideTimer = setTimeout(hide, displayMs);
  }

  /* 宿主每次 BOARD_APPLY 都会调它。没带 flash 不等于要关——老师在显示
     期间发布新版面也会触发一次不带 flash 的热替换，喇叭照常显示满时长。 */
  window.BOARD_FLASH = function (flash) {
    if (!flash || !flash.text) return showing;
    var id = flash.id ? String(flash.id) : null;
    if (id && id === lastId) return showing; // 同一条重复拉到：不重播
    var displayMs = Number(flash.displayMs);
    if (!isFinite(displayMs) || displayMs <= 0) {
      /* 旧服务端没带 displayMs：退回按过期时刻算剩余 */
      var until = flash.until ? new Date(flash.until).getTime() : 0;
      displayMs = until ? until - Date.now() : 0;
    }
    if (!isFinite(displayMs) || displayMs <= 0) return showing;
    if (displayMs > 120000) displayMs = 120000;
    lastId = id;
    show(flash.text, displayMs);
    return true;
  };

  window.addEventListener("beforeunload", function () {
    if (hideTimer) clearTimeout(hideTimer);
  });
})();
