/* embed.js — мост с родительской страницей + переключатели темы и стиля.
 *
 * Исходящие (фрейм → родитель):
 *   { source:'anketa', type:'ready' }
 *   { source:'anketa', type:'resize', height:<px> }
 *
 * Входящие (родитель → фрейм):
 *   { source:'host', type:'theme', value:'dark'|'light' }
 *   { source:'host', type:'style', value:'scroll'|'ink'|'sea' }
 *   { source:'host', type:'init', theme:'dark'|'light', style:'scroll'|'ink'|'sea' }
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var STYLE_KEY = 'anketa-style';
  var THEME_KEY = 'anketa-theme';
  var STYLES = ['scroll', 'ink', 'sea', 'abstract', 'zamorie'];

  /* --- высота ------------------------------------------------------------- */
  function sendHeight() {
    var doc = document.documentElement, body = document.body;
    var h = Math.max(doc.scrollHeight, doc.offsetHeight,
      body ? body.scrollHeight : 0, body ? body.offsetHeight : 0);
    try { parent.postMessage({ source: 'anketa', type: 'resize', height: Math.ceil(h) }, '*'); } catch (e) {}
  }
  var scheduled = false;
  function scheduleHeight() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () { scheduled = false; sendHeight(); });
  }

  /* --- состояние ---------------------------------------------------------- */
  function syncHud() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-style-btn]'), function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-style-btn') === root.getAttribute('data-style'));
    });
  }

  function setTheme(t, persist) {
    if (t !== 'dark' && t !== 'light') return;
    root.setAttribute('data-theme', t);
    if (persist !== false) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }
    syncHud();
    scheduleHeight();
  }

  function setStyle(s) {
    if (STYLES.indexOf(s) < 0) return;
    root.setAttribute('data-style', s);
    try { localStorage.setItem(STYLE_KEY, s); } catch (e) {}
    syncHud();
    scheduleHeight();
  }

  /* начальная тема: сохранённая, иначе системная */
  var savedTheme = null, savedStyle = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); savedStyle = localStorage.getItem(STYLE_KEY); } catch (e) {}
  if (savedTheme) {
    setTheme(savedTheme, false);
  } else {
    var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    setTheme(mq && mq.matches ? 'dark' : 'light', false);
  }
  if (savedStyle) setStyle(savedStyle);
  syncHud();

  /* --- HUD ---------------------------------------------------------------- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-style-btn]'), function (b) {
    b.addEventListener('click', function () { setStyle(b.getAttribute('data-style-btn')); });
  });
  var themeBtn = document.querySelector('[data-theme-toggle]');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* --- сообщения от родителя ---------------------------------------------- */
  window.addEventListener('message', function (event) {
    var d = event.data;
    if (!d || d.source !== 'host') return;
    if (d.type === 'theme') setTheme(d.value, false);
    if (d.type === 'style') setStyle(d.value);
    if (d.type === 'init') { setTheme(d.theme, false); if (d.style) setStyle(d.style); }
  });

  try { parent.postMessage({ source: 'anketa', type: 'ready' }, '*'); } catch (e) {}

  window.addEventListener('load', scheduleHeight);
  window.addEventListener('resize', scheduleHeight);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleHeight).catch(function () {});
  }
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(scheduleHeight);
    if (document.body) ro.observe(document.body);
  }
  Array.prototype.forEach.call(document.images || [], function (img) {
    if (img.complete) return;
    img.addEventListener('load', scheduleHeight);
    img.addEventListener('error', scheduleHeight);
  });

  /* буквица: первый абзац после заголовка раздела */
  function markLeads() {
    var body = document.querySelector('.anketa__body');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('h2'), function (h) {
      var el = h.nextElementSibling;
      while (el) {
        if (el.tagName === 'P') { el.classList.add('is-lead'); break; }
        if (el.classList && el.classList.contains('split')) {
          var p = el.querySelector('.split__text p');
          if (p) p.classList.add('is-lead');
          break;
        }
        if (el.tagName === 'H2') break;
        el = el.nextElementSibling;
      }
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', markLeads);
  } else {
    markLeads();
  }

  /* Эффект разворачивающегося свитка: отклик нижнего валика на прокрутку */
  var rollTicking = false;
  function onRoll() {
    if (rollTicking) return;
    rollTicking = true;
    requestAnimationFrame(function () {
      rollTicking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      root.style.setProperty('--roll', Math.min(1, y / 600).toFixed(3));
    });
  }
  window.addEventListener('scroll', onRoll, { passive: true });
  onRoll();

  scheduleHeight();
})();
