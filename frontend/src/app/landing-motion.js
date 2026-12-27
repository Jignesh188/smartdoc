export function mountLanding(root) {
  const controller = new AbortController();
  const observers = [];
  const frames = new Set();
  const timers = new Set();
  const listen = (element, event, handler, options) =>
    element.addEventListener(event, handler, { ...options, signal: controller.signal });
  function observe(handler, options) {
    const observer = new IntersectionObserver(handler, options);
    observers.push(observer);
    return observer;
  }
  function frame(handler) {
    const id = requestAnimationFrame(time => {
      frames.delete(id);
      handler(time);
    });
    frames.add(id);
  }
  function later(handler, delay) {
    const id = setTimeout(() => {
      timers.delete(id);
      handler();
    }, delay);
    timers.add(id);
    return id;
  }
  root.classList.add('js');
  var doc = document;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var hasIO = 'IntersectionObserver' in window;

  function $(sel, ctx) { return (ctx || root).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || root).querySelectorAll(sel)); }
  function safe(name, fn) {
    try { fn(); } catch (err) { console.error('[smartdoc] ' + name, err); }
  }
  function scrollToEl(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
  }


  /* ---------------- Header: condensed state ---------------- */
  safe('header', function () {
    var head = $('#siteHead');
    var update = function () { head.classList.toggle('is-stuck', window.scrollY > 8); };
    listen(window, 'scroll', update, { passive: true });
    update();
  });

  /* ---------------- Reveal on scroll ---------------- */
  var revealArmed = false;
  safe('reveal', function () {
    var items = $$('.reveal');
    if (!hasIO || reduceMotion.matches) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = observe(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    items.forEach(function (el) { io.observe(el); });
    revealArmed = true;
  });

  /* ---------------- Statement: pinned word rotator + chip parallax ---------------- */
  safe('statement', function () {
    var track = $('#statementTrack');
    var rotor = $('#rotor');
    if (!track || !rotor) return;
    var words = $$('.rot-w', rotor);
    var chips = $$('.statement-sticky .chip');
    var wide = window.matchMedia('(min-width: 761px)');
    var stops = [0, 1, 2, 3, 0];
    var ticking = false;

    function setWord(index) {
      words.forEach(function (w, i) { w.classList.toggle('is-on', i === index); });
    }

    function update() {
      ticking = false;
      if (!wide.matches || reduceMotion.matches) {
        setWord(0);
        chips.forEach(function (c) { c.style.setProperty('--p', '0'); });
        return;
      }
      var rect = track.getBoundingClientRect();
      var total = track.offsetHeight - window.innerHeight;
      var p = total > 0 ? -rect.top / total : 0;
      p = Math.min(1, Math.max(0, p));
      var seg = Math.min(stops.length - 1, Math.floor(p * stops.length));
      setWord(stops[seg]);
      var drift = ((p - 0.5) * 2).toFixed(3);
      chips.forEach(function (c) { c.style.setProperty('--p', drift); });
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      frame(update);
    }

    listen(window, 'scroll', onScroll, { passive: true });
    listen(window, 'resize', onScroll);
    if (wide.addEventListener) listen(wide, 'change', onScroll);
    if (reduceMotion.addEventListener) listen(reduceMotion, 'change', onScroll);
    update();
  });

  /* ---------------- System bento: scrollspy + row reveal + bar growth ---------------- */
  safe('system', function () {
    var tabs = $$('.sys-tab');
    var rows = $$('.sys-row');
    if (!tabs.length || !rows.length) return;

    function setActive(id) {
      tabs.forEach(function (t) {
        var on = t.dataset.sys === id;
        t.classList.toggle('is-active', on);
        if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
      });
    }

    tabs.forEach(function (tab) {
      listen(tab, 'click', function () {
        var row = doc.getElementById('sys-' + tab.dataset.sys);
        if (!row) return;
        setActive(tab.dataset.sys);
        scrollToEl(row);
      });
    });

    if (!hasIO) {
      rows.forEach(function (r) { r.classList.add('in'); });
      return;
    }

    var spy = observe(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting) setActive(entry.target.dataset.sysPanel); });
    }, { rootMargin: '-40% 0px -52% 0px', threshold: 0 });

    var grow = observe(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in'); grow.unobserve(entry.target); }
      });
    }, { threshold: 0.25 });

    rows.forEach(function (row) { spy.observe(row); grow.observe(row); });
  });

  /* ---------------- Verify visual: citation ↔ evidence highlight ---------------- */
  safe('citations', function () {
    var cites = $$('.cite');
    var evs = $$('.ev');
    if (!cites.length || !evs.length) return;
    var pinned = null;

    function paint() {
      evs.forEach(function (ev) { ev.classList.toggle('is-lit', pinned === ev.dataset.ev); });
      cites.forEach(function (c) { c.classList.toggle('is-lit', pinned === c.dataset.ev); });
    }

    cites.forEach(function (btn) {
      var id = btn.dataset.ev;
      var on = function () { evs.forEach(function (ev) { if (ev.dataset.ev === id) ev.classList.add('is-lit'); }); };
      var off = function () { if (pinned !== id) evs.forEach(function (ev) { if (ev.dataset.ev === id) ev.classList.remove('is-lit'); }); };
      listen(btn, 'mouseenter', on);
      listen(btn, 'mouseleave', off);
      listen(btn, 'focus', on);
      listen(btn, 'blur', off);
      listen(btn, 'click', function () { pinned = pinned === id ? null : id; paint(); });
    });
  });

  /* ---------------- Counters ---------------- */
  safe('counters', function () {
    var nums = $$('[data-count]');
    if (!nums.length || !hasIO) return;

    function fmt(value, decimals) {
      return Number(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }

    function run(el) {
      var target = parseFloat(el.dataset.count);
      var decimals = parseInt(el.dataset.decimals || '0', 10);
      if (isNaN(target)) return;
      if (reduceMotion.matches) { el.textContent = fmt(target, decimals); return; }
      var start = null;
      var duration = 1100;
      function step(now) {
        if (start === null) start = now;
        var p = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(target * eased, decimals);
        if (p < 1) frame(step); else el.textContent = fmt(target, decimals);
      }
      frame(step);
    }

    var io = observe(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { run(entry.target); io.unobserve(entry.target); }
      });
    }, { threshold: 0.6 });
    nums.forEach(function (el) { io.observe(el); });
  });

  /* ---------------- Pipeline stepper ---------------- */
  safe('pipeline', function () {
    var tabs = $$('.pipe-node');
    var panels = $$('.pipe-panel');
    var swap;
    if (!tabs.length || !panels.length) return;

    function activate(id, focusTab) {
      var tab = tabs.filter(function (t) { return t.dataset.pipe === id; })[0];
      var next = panels.filter(function (p) { return p.dataset.pipePanel === id; })[0];
      if (!tab || !next) return;
      if (focusTab) tab.focus();
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      if (tab.parentElement.scrollWidth > tab.parentElement.clientWidth) {
        tab.parentElement.scrollLeft = tab.offsetLeft - 18;
      }
      clearTimeout(swap);
      panels.forEach(p => p.classList.remove('is-swapping'));
      if (!next.hidden) return;
      var current = panels.filter(function (p) { return !p.hidden; })[0];
      var show = function () {
        panels.forEach(function (p) { p.hidden = p !== next; });
        if (!reduceMotion.matches) {
          next.classList.add('is-swapping');
          void next.offsetWidth;
          next.classList.remove('is-swapping');
        }
      };
      if (current && current !== next && !reduceMotion.matches) {
        current.classList.add('is-swapping');
        swap = later(show, 130);
      } else {
        show();
      }
    }

    tabs.forEach(function (tab) {
      listen(tab, 'click', function () { activate(tab.dataset.pipe); });
      listen(tab, 'keydown', function (e) {
        var keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
        if (keys.indexOf(e.key) === -1) return;
        e.preventDefault();
        var i = tabs.indexOf(tab);
        if (e.key === 'ArrowRight') i = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') i = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') i = 0;
        if (e.key === 'End') i = tabs.length - 1;
        activate(tabs[i].dataset.pipe, true);
      });
    });

    $$('[data-open-pipe]').forEach(function (btn) {
      listen(btn, 'click', function (e) {
        e.preventDefault();
        activate(btn.dataset.openPipe);
        scrollToEl($('#pipeline'));
      });
    });
  });

  /* ---------------- Use-case tabs ---------------- */
  safe('usecases', function () {
    var tabs = $$('.uc-tab');
    var panels = $$('.uc-panel');
    if (!tabs.length || !panels.length) return;

    function activate(id, focusTab) {
      var tab = tabs.filter(function (t) { return t.dataset.uc === id; })[0];
      var next = panels.filter(function (p) { return p.dataset.ucPanel === id; })[0];
      if (!tab || !next) return;
      if (focusTab) tab.focus();
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      if (tab.parentElement.scrollWidth > tab.parentElement.clientWidth) {
        tab.parentElement.scrollLeft = tab.offsetLeft - 18;
      }
      panels.forEach(function (p) { if (p !== next) p.hidden = true; });
      if (next.hidden) {
        next.hidden = false;
        if (!reduceMotion.matches) {
          next.classList.add('is-entering');
          void next.offsetWidth;
          next.classList.remove('is-entering');
        }
      }
    }

    tabs.forEach(function (tab) {
      listen(tab, 'click', function () { activate(tab.dataset.uc); });
      listen(tab, 'keydown', function (e) {
        var keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
        if (keys.indexOf(e.key) === -1) return;
        e.preventDefault();
        var i = tabs.indexOf(tab);
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') i = (i + 1) % tabs.length;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') i = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') i = 0;
        if (e.key === 'End') i = tabs.length - 1;
        activate(tabs[i].dataset.uc, true);
      });
    });

  });

  /* ---------------- FAQ accordion (single-open) ---------------- */
  safe('faq', function () {
    var items = $$('.faq-item');
    if (!items.length) return;

    function setOpen(item, open) {
      var btn = $('.faq-q', item);
      var panel = $('.faq-a', item);
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (open) panel.removeAttribute('inert'); else panel.setAttribute('inert', '');
    }

    items.forEach(function (item) {
      var btn = $('.faq-q', item);
      if (!btn) return;
      listen(btn, 'click', function () {
        var willOpen = !item.classList.contains('is-open');
        items.forEach(function (other) { setOpen(other, other === item && willOpen); });
      });
    });
  });


  if (!revealArmed) root.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
  return () => {
    controller.abort();
    observers.forEach(observer => observer.disconnect());
    frames.forEach(id => cancelAnimationFrame(id));
    timers.forEach(id => clearTimeout(id));
    root.classList.remove('js');
  };
}
