/**
 * 詩歌本的亮暗主題跟主站的選擇走，而且要在第一次繪製前定下來。
 *
 * 主站把選擇存在 localStorage 'bsg-theme'（modules/theme.js 的 STORAGE_KEY；鍵由
 * tests/unit/test_hymnal_page.py 核對）。hymnal.css 原本只看系統偏好：在主站選了亮色、
 * 系統是深色的人，從首頁點進來會變深色。這裡把存下來的選擇寫到 <html data-theme>——
 * hymnal.css 對 "dark" 與 "light" 都有規則；沒選過就不寫，交給 CSS 的 prefers-color-scheme。
 *
 * 不沿用主站的 js/theme-early.js：那支只寫 "dark"，「選亮色、系統深色」在這裡擋不住。
 *
 * 網址列顏色（theme-color）跟著封面色走：這支排在 hymnal.css 之後載入，樣式表已經套用，
 * 直接讀算出來的 --cover，顏色只在 CSS 裡定義一次。
 * CSP 是 script-src 'self'，所以是檔案不是 inline script；一般 script 不是 module，
 * 才會在解析到這裡時立刻執行。
 */
(function () {
    'use strict';
    var root = document.documentElement;
    var saved = null;
    try { saved = localStorage.getItem('bsg-theme'); } catch (_e) { /* 私密模式等：跟系統 */ }
    if (saved === 'dark' || saved === 'light') {
        root.setAttribute('data-theme', saved);
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    var cover = getComputedStyle(root).getPropertyValue('--cover').trim();
    if (meta && cover) {
        meta.setAttribute('content', cover);
    }
})();
