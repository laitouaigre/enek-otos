/* embed.js — мост с родительской страницей + переключатели темы и стиля.
 *
 * Исходящие (фрейм → родитель):
 *   { source:'anketa', type:'ready' }
 *   { source:'anketa', type:'resize', height:<px> }
 *
 * Входящие (родитель → фрейм):
 *   { source:'host', type:'theme', value:'dark'|'light' }
 *   { source:'host', type:'style', value:'scroll'|'ink'|'sea'|'abstract'|'zamorie'|'astro'|'fire'|'code' }
 *   { source:'host', type:'init', theme:'dark'|'light', style:'scroll'|'ink'|'sea'|'abstract'|'zamorie'|'astro'|'fire'|'code' }
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var STYLE_KEY = 'anketa-style';
  var THEME_KEY = 'anketa-theme';
  var STYLES = ['scroll', 'ink', 'sea', 'abstract', 'zamorie', 'astro', 'fire', 'code'];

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

  /* --- шрифты: держим контент скрытым, пока не загрузятся (таймаут 3 с) --- */
  (function fontGate() {
    var TIMEOUT = 3000;
    var revealed = false;
    function reveal(disableWebfonts) {
      if (revealed) return;
      revealed = true;
      if (disableWebfonts) {
        var gf = document.getElementById('gf');
        if (gf) gf.disabled = true;   // убрать webfonts, чтобы позже не подменялись
      }
      root.classList.remove('fonts-loading');
      scheduleHeight();
    }
    if (!(document.fonts && document.fonts.ready)) { reveal(false); return; }
    var timer = setTimeout(function () { reveal(true); }, TIMEOUT);
    document.fonts.ready.then(function () { clearTimeout(timer); reveal(false); },
      function () { clearTimeout(timer); reveal(true); });
  })();

  /* --- Абстракт: сеть плавающих точек ------------------------------------- */
  function setupNetwork(canvas, minCount) {
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return { start: function () {}, stop: function () {} };
    var dots = [], raf = 0, running = false;
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.clientWidth || canvas.offsetWidth;
      var h = canvas.clientHeight || canvas.offsetHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.max(minCount || 12, Math.min(52, Math.round(w * h / 13000)));
      dots = [];
      for (var i = 0; i < count; i++) {
        dots.push({
          x: Math.random() * w, y: Math.random() * h,
          vx: (Math.random() - .5) * .16, vy: (Math.random() - .5) * .16,
          r: 1.2 + Math.random() * 2.2
        });
      }
    }
    function frame() {
      if (!running) return;
      var w = canvas.clientWidth, h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      var c = getComputedStyle(root).getPropertyValue('--accent').trim() || '#0e9b84';
      for (var i = 0; i < dots.length; i++) {
        var a = dots[i];
        for (var j = i + 1; j < dots.length; j++) {
          var b = dots[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < 130) {
            ctx.globalAlpha = (1 - d / 130) * .3;
            ctx.strokeStyle = c; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = .6; ctx.fillStyle = c;
      for (var k = 0; k < dots.length; k++) {
        var p = dots[k];
        p.x += p.vx; p.y += p.vy;
        if (p.x < p.r || p.x > w - p.r) { p.vx *= -1; p.x = Math.max(p.r, Math.min(w - p.r, p.x)); }
        if (p.y < p.r || p.y > h - p.r) { p.vy *= -1; p.y = Math.max(p.r, Math.min(h - p.r, p.y)); }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    return {
      start: function () { if (running) return; running = true; resize(); frame(); },
      stop: function () { running = false; cancelAnimationFrame(raf); }
    };
  }
  var networks = [];
  function addNetCanvas(parent, minCount) {
    if (!parent) return;
    var cv = document.createElement('canvas');
    cv.className = 'geo-canvas';
    cv.setAttribute('aria-hidden', 'true');
    parent.appendChild(cv);
    networks.push(setupNetwork(cv, minCount));
  }
  /* сети точек: шапка и каждый заголовок */
  addNetCanvas(document.querySelector('.hero'));
  Array.prototype.forEach.call(document.querySelectorAll('.anketa__body h2'), function (h) {
    var span = document.createElement('span');
    span.className = 'h2-text';
    while (h.firstChild) span.appendChild(h.firstChild);
    h.appendChild(span);
    addNetCanvas(h, 5);
  });
  function syncNetworks() {
    var on = root.getAttribute('data-style') === 'abstract';
    networks.forEach(function (n) { on ? n.start() : n.stop(); });
  }
  window.addEventListener('resize', function () {
    if (root.getAttribute('data-style') === 'abstract') networks.forEach(function (n) { n.stop(); n.start(); });
  });

  /* --- Секции: оборачиваем h2 + содержимое в .panel ----------------------- */
  function wrapSections() {
    var body = document.querySelector('.anketa__body');
    if (!body) return;
    var nodes = Array.prototype.slice.call(body.children);
    var i = 0;
    while (i < nodes.length) {
      var el = nodes[i];
      if (el.tagName === 'H2') {
        var group = [el];
        var j = i + 1;
        while (j < nodes.length && nodes[j].tagName !== 'H2' && !nodes[j].classList.contains('rule')) {
          group.push(nodes[j]); j++;
        }
        var sec = document.createElement('section');
        sec.className = 'panel';
        body.insertBefore(sec, el);
        group.forEach(function (n) { sec.appendChild(n); });
        i = j;
      } else {
        i++;
      }
    }
  }
  wrapSections();

  /* --- Море: пузырьки воздуха --------------------------------------------- */
  function makeBubbles(box, count, minDur, maxDur, minSize, maxSize) {
    if (!box) return;
    for (var i = 0; i < count; i++) {
      var b = document.createElement('span');
      var size = minSize + Math.random() * (maxSize - minSize);
      b.style.left = (Math.random() * 100) + '%';
      b.style.width = size.toFixed(1) + 'px';
      b.style.height = size.toFixed(1) + 'px';
      var dur = minDur + Math.random() * (maxDur - minDur);
      b.style.animationDuration = dur.toFixed(1) + 's';
      b.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
      box.appendChild(b);
    }
  }
  function bubbleLayer(parent, count, minDur, maxDur, minSize, maxSize) {
    if (!parent) return;
    var box = document.createElement('div');
    box.className = 'bubbles';
    box.setAttribute('aria-hidden', 'true');
    parent.appendChild(box);
    makeBubbles(box, count, minDur, maxDur, minSize, maxSize);
  }
  bubbleLayer(document.querySelector('.hero'), 52, 30, 55, 5, 18);
  Array.prototype.forEach.call(document.querySelectorAll('.anketa__body h2'), function (h) {
    bubbleLayer(h, 18, 4, 8, 4, 11);
  });

  /* --- Звездочёт: мерцающие звёзды ---------------------------------------- */
  function starLayer(parent, count) {
    if (!parent) return;
    var box = document.createElement('div');
    box.className = 'stars';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < count; i++) {
      var s = document.createElement('span');
      var size = 1 + Math.random() * 2.2;
      s.style.left = (Math.random() * 100) + '%';
      s.style.top = (Math.random() * 100) + '%';
      s.style.width = size.toFixed(1) + 'px';
      s.style.height = size.toFixed(1) + 'px';
      s.style.animationDuration = (2.4 + Math.random() * 3.6).toFixed(2) + 's';
      s.style.animationDelay = (-Math.random() * 6).toFixed(2) + 's';
      box.appendChild(s);
    }
    parent.appendChild(box);
  }
  starLayer(document.querySelector('.hero'), 46);
  Array.prototype.forEach.call(document.querySelectorAll('.anketa__body h2'), function (h) {
    starLayer(h, 14);
  });

  /* падающая звезда — редко, только в шапке */
  (function shootingStars() {
    var hero = document.querySelector('.hero');
    if (!hero) return;
    for (var i = 0; i < 2; i++) {
      var s = document.createElement('span');
      s.className = 'shooting-star';
      s.setAttribute('aria-hidden', 'true');
      s.style.top = (4 + Math.random() * 26).toFixed(1) + '%';
      s.style.left = (48 + Math.random() * 42).toFixed(1) + '%';
      s.style.animationDuration = (16 + Math.random() * 14).toFixed(1) + 's';
      s.style.animationDelay = (-Math.random() * 20).toFixed(1) + 's';
      hero.appendChild(s);
    }
  })();

  /* --- Огонь: искры/угли -------------------------------------------------- */
  function emberLayer(parent, count) {
    if (!parent) return;
    var box = document.createElement('div');
    box.className = 'embers';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < count; i++) {
      var s = document.createElement('span');
      var big = Math.random() < .18;
      var size = big ? (3 + Math.random() * 2) : (1.2 + Math.random() * 1.6);
      s.style.left = (Math.random() * 100) + '%';
      s.style.width = size.toFixed(1) + 'px';
      s.style.height = size.toFixed(1) + 'px';
      s.style.setProperty('--rise', (48 + Math.random() * 36).toFixed(0) + '%');
      s.style.setProperty('--drift', (Math.random() * 30 - 15).toFixed(0) + 'px');
      var dur = 4 + Math.random() * 5;
      s.style.animationDuration = dur.toFixed(1) + 's';
      s.style.animationDelay = (-Math.random() * dur * 2).toFixed(1) + 's';
      box.appendChild(s);
    }
    parent.appendChild(box);
  }
  emberLayer(document.querySelector('.hero'), 26);
  Array.prototype.forEach.call(document.querySelectorAll('.anketa__body h2'), function (h) {
    emberLayer(h, 8);
  });

  /* --- Заморье: корабли --------------------------------------------------- */
  (function makeHarbor() {
    function ship(c) {
      var s = document.createElement('div');
      s.className = 'harbor-ship harbor-ship--' + c.kind + ' harbor-ship--' + c.side;
      s.style.top = c.top;
      s.style.animationDuration = c.dur + 's';
      s.style.animationDelay = c.delay + 's';
      s.style.setProperty('--ship-scale', c.scale);
      var bob = document.createElement('div');
      bob.className = 'harbor-ship-bob';
      bob.style.animationDuration = c.bob + 's';
      bob.style.animationDelay = (-c.bob * c.scale) + 's';
      var f = document.createElement('i'); f.className = 'harbor-ship-fill'; bob.appendChild(f);
      if (c.kind === 'pearl') { var cl = document.createElement('i'); cl.className = 'harbor-ship-cloth'; bob.appendChild(cl); }
      var l = document.createElement('i'); l.className = 'harbor-ship-lines'; bob.appendChild(l);
      s.appendChild(bob);
      return s;
    }
    function layer(parent, config) {
      if (!parent) return;
      var box = document.createElement('div');
      box.className = 'harbor-ships';
      box.setAttribute('aria-hidden', 'true');
      config.forEach(function (c) { box.appendChild(ship(c)); });
      parent.appendChild(box);
    }
    layer(document.querySelector('.hero'), [
      { kind: 'galleon', side: 'left', top: '16%', dur: 150, delay: -30, scale: 1, bob: 5 },
      { kind: 'merry', side: 'right', top: '52%', dur: 120, delay: -60, scale: .85, bob: 4.6 },
      { kind: 'drakkar', side: 'right', top: '84%', dur: 105, delay: -40, scale: .8, bob: 4 }
    ]);
    var shipKinds = ['galleon', 'merry', 'drakkar', 'caravel', 'pearl', 'junk'];
    Array.prototype.forEach.call(document.querySelectorAll('.anketa__body h2'), function (h) {
      var kind = shipKinds[Math.floor(Math.random() * shipKinds.length)];
      var dur = 70 + Math.random() * 60;
      layer(h, [{
        kind: kind,
        side: Math.random() < .5 ? 'left' : 'right',
        top: '50%',
        dur: dur,
        delay: -Math.random() * dur,
        scale: .8 + Math.random() * .35,
        bob: 4 + Math.random() * 1.6
      }]);
    });
  })();

  /* --- Тушь: печать имени и заголовков ------------------------------------ */
  var typingTimers = [];
  function stopTyping() {
    typingTimers.forEach(function (t) { clearTimeout(t); });
    typingTimers = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-type-full]'), function (el) {
      el.textContent = el.getAttribute('data-type-full');
      el.removeAttribute('data-typing');
    });
  }
  function typewriter(el, steps, speed) {
    el.setAttribute('data-typing', '');
    var i = 0;
    (function step() {
      if (i >= steps.length) { el.removeAttribute('data-typing'); return; }
      var st = steps[i++];
      if (st.t === 'type') el.textContent += st.c;
      else if (st.t === 'del') el.textContent = el.textContent.slice(0, -1);
      else if (st.t === 'pause') { typingTimers.push(setTimeout(step, st.ms)); return; }
      typingTimers.push(setTimeout(step, speed * (0.55 + Math.random() * 0.9)));
    })();
  }
  function typingSteps(full, withTypo) {
    var steps = [], i;
    if (withTypo && full.length > 3) {
      // Печатаем имя с «осечкой» в концовке, стираем её и дописываем верную.
      // «Энек Оцеа»: печатается «Энек Отсоцеа» -> стирается «тсоцеа» -> дописывается «цеа».
      var rightTail = 'цеа';               // правильная концовка
      var wrongTail = 'тсоцеа';            // осечка, созвучная «Оцеа»
      var head = full.slice(0, full.length - rightTail.length);   // «Энек О»
      var typo = head + wrongTail;         // «Энек Отсоцеа»
      for (i = 0; i < typo.length; i++) steps.push({ t: 'type', c: typo[i] });
      steps.push({ t: 'pause', ms: 650 });
      for (i = 0; i < wrongTail.length; i++) steps.push({ t: 'del' });
      steps.push({ t: 'pause', ms: 350 });
      for (i = 0; i < rightTail.length; i++) steps.push({ t: 'type', c: rightTail[i] });
    } else {
      for (i = 0; i < full.length; i++) steps.push({ t: 'type', c: full[i] });
    }
    return steps;
  }
  function runInkTyping() {
    stopTyping();
    var name = document.querySelector('.hero__name');
    if (!name) return;
    if (!name.getAttribute('data-type-full')) name.setAttribute('data-type-full', name.textContent.trim());
    var full = name.getAttribute('data-type-full');
    name.textContent = '';
    typewriter(name, typingSteps(full, true), 55);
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
    syncNetworks();
    if (s === 'ink') runInkTyping(); else stopTyping();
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
  syncNetworks();
  if (root.getAttribute('data-style') === 'ink') runInkTyping();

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

  /* Плавный скролл по навигации (якоря) */
  Array.prototype.forEach.call(document.querySelectorAll('.toc a'), function (a) {
    a.addEventListener('click', function (e) {
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) !== '#') return;
      var target = document.getElementById(href.slice(1));
      if (!target) return;
      e.preventDefault();
      try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      catch (err) { target.scrollIntoView(); }
    });
  });

  scheduleHeight();
})();
