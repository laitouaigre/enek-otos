/* Встраивание «Туши»: тема родителя и размер содержимого. */
(function () {
  'use strict';

  const root = document.documentElement;
  const embedded = window.parent !== window;
  if (embedded) root.setAttribute('data-embedded', '');
  const page = document.querySelector('.page');
  let scheduled = false;
  function scheduleHeight() {
    if (!embedded || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      // Высота документа ограничена снизу высотой iframe и не даёт его свернуть.
      const height = Math.ceil(page.getBoundingClientRect().height);
      try {
        const frame = window.frameElement;
        if (frame) {
          frame.style.setProperty('height', height + 'px', 'important');
          frame.setAttribute('height', height);
        }
      } catch (error) { /* Между доменами используется сообщение ниже. */ }
      parent.postMessage({ type: 'anketa-height', height, src: location.href }, '*');
    });
  }

  const system = matchMedia('(prefers-color-scheme: dark)');
  const preview = !embedded && new URLSearchParams(location.search).get('theme');
  let hostTheme;
  function validTheme(value) {
    return value === 'light' || value === 'dark';
  }
  function syncTheme() {
    const theme = hostTheme || (validTheme(preview) ? preview : system.matches ? 'dark' : 'light');
    if (theme !== root.dataset.theme) {
      root.dataset.theme = theme;
      scheduleHeight();
    }
  }
  system.addEventListener('change', syncTheme);
  if (embedded) {
    window.addEventListener('message', event => {
      if (event.source !== parent) return;
      const data = event.data;
      const value = typeof data === 'string' ? data :
        data && data.type === 'theme' && data.theme;
      if (typeof value !== 'string' || !/dark|light/i.test(value)) return;
      const theme = /dark/i.test(value) ? 'dark' : 'light';
      hostTheme = theme;
      syncTheme();
    });
    try {
      const doc = parent.document;
      function readTheme() {
        for (const el of [doc.documentElement, doc.body]) {
          if (!el) continue;
          const value = el.dataset.theme || el.dataset.colorMode || el.dataset.themeMode || el.dataset.bsTheme;
          if (validTheme(value)) return value;
          if (el.matches('.dark,.night,.theme-dark,.dark-mode,.color-dark,.dim,.тёмн')) return 'dark';
          if (el.matches('.light,.day,.theme-light,.light-mode,.color-light,.светл')) return 'light';
        }
      }
      function followParent() {
        hostTheme = readTheme();
        syncTheme();
      }
      const observer = new MutationObserver(followParent);
      for (const el of [doc.documentElement, doc.body]) {
        if (el) observer.observe(el, {
          attributeFilter: ['class', 'data-theme', 'data-color-mode', 'data-theme-mode', 'data-bs-theme']
        });
      }
      followParent();
    } catch (error) {
      // Для другого домена доступны только сообщения и prefers-color-scheme.
    }
  }
  syncTheme();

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


  // Постоянно раскрытые разделы: заголовки сохраняют семантику h2.
  document.querySelectorAll('.anketa__body > h2').forEach(heading => {
    const section = document.createElement('section');
    section.className = 'panel';
    const content = document.createElement('div');
    content.className = 'panel__body';
    while (heading.nextElementSibling && !heading.nextElementSibling.matches('h2, .rule')) {
      content.append(heading.nextElementSibling);
    }
    heading.before(section);
    section.append(heading, content);
    const label = document.createElement('span');
    label.className = 'panel__label';
    label.append(...heading.childNodes);
    heading.append(label);
  });

  const name = document.querySelector('.hero__name');
  if (name && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const full = name.textContent.trim();
    const typo = full.replace(/цеа$/, 'тсоцеа');
    name.setAttribute('aria-label', full);
    name.setAttribute('data-typing', '');
    name.textContent = '';
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function typeName() {
      for (const c of typo) {
        name.textContent += c;
        await pause(30 + Math.random() * 50);
      }
      if (typo !== full) {
        await pause(650);
        for (let i = 0; i < 'тсоцеа'.length; i++) {
          name.textContent = name.textContent.slice(0, -1);
          await pause(55);
        }
        await pause(350);
        for (const c of 'цеа') {
          name.textContent += c;
          await pause(55);
        }
      }
      name.removeAttribute('data-typing');
    }
    typeName();
  }

  if (embedded) {
    window.addEventListener('load', scheduleHeight);
    window.addEventListener('resize', scheduleHeight);
    if ('ResizeObserver' in window) new ResizeObserver(scheduleHeight).observe(page);
    document.addEventListener('load', scheduleHeight, true);
    scheduleHeight();
  }
})();
