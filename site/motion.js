/* motion.js — scroll/pointer engine: boot, reveals, 3D tilt, parallax,
 * counters, pixel scramble, marquee, starfield. Decorative only: every
 * piece of content stays in the DOM and works without this file.
 */
(function () {
  'use strict';

  var doc = document;
  var mq = function (q) {
    return !!(window.matchMedia && window.matchMedia(q).matches);
  };
  var reduce = mq('(prefers-reduced-motion: reduce)');
  var fine = mq('(pointer: fine)');

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function $(sel, ctx) {
    return (ctx || doc).querySelector(sel);
  }
  function $$(sel, ctx) {
    return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel));
  }

  var booting = false;
  var pending = [];
  var afterBoot = [];

  function show(el) {
    if (el) el.classList.add('in');
  }

  /* ---------- boot (first visit of a session only) ---------- */

  var boot = doc.getElementById('boot');
  if (boot) {
    var seen = false;
    try {
      seen = window.sessionStorage.getItem('ctm-boot') === '1';
    } catch (err) {
      seen = false;
    }
    if (reduce || seen) {
      boot.remove();
    } else {
      booting = true;
      boot.classList.add('on');
      (function () {
        var fill = doc.getElementById('boot-fill');
        var label = doc.getElementById('boot-frame');
        var start = performance.now();
        var dur = 620;
        function step(now) {
          var k = clamp((now - start) / dur, 0, 1);
          var q = Math.round(k * 24) / 24;
          if (fill) fill.style.width = q * 100 + '%';
          if (label) label.textContent = 'FRAME ' + String(Math.round(q * 320)).padStart(4, '0');
          if (k < 1) {
            requestAnimationFrame(step);
            return;
          }
          boot.classList.add('off');
          window.setTimeout(function () {
            if (boot.parentNode) boot.parentNode.removeChild(boot);
          }, 520);
          try {
            window.sessionStorage.setItem('ctm-boot', '1');
          } catch (err2) {
            /* private mode: boot shows again next visit */
          }
          booting = false;
          pending.forEach(show);
          pending = [];
          afterBoot.forEach(function (fn) {
            fn();
          });
          afterBoot = [];
        }
        requestAnimationFrame(step);
      })();
    }
  }

  /* ---------- reveals ---------- */

  var reveals = $$('.reveal');
  reveals.forEach(function (el) {
    var sibs = el.parentNode ? $$('.reveal', el.parentNode) : [];
    var idx = Math.max(0, sibs.indexOf(el));
    el.style.setProperty('--d', idx * 70 + 'ms');
  });

  var device = $('.device-in');

  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          if (booting) pending.push(entry.target);
          else show(entry.target);
        });
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.06 }
    );
    reveals.forEach(function (el) {
      io.observe(el);
    });
    if (device) io.observe(device);
  } else {
    reveals.forEach(show);
    show(device);
  }

  /* ---------- pixel scramble ---------- */

  var POOL = '01#<>/\\[]{}:=+*;,.ABCDEFXYZ';

  function wrapChars(el) {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = doc.createDocumentFragment();
          n.nodeValue.split('').forEach(function (ch) {
            if (ch === ' ') {
              frag.appendChild(doc.createTextNode(' '));
              return;
            }
            var s = doc.createElement('span');
            s.className = 'ch';
            s.textContent = ch;
            s.setAttribute('data-f', ch);
            frag.appendChild(s);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    })(el);
  }

  function scramble(el) {
    var chars = $$('.ch', el);
    if (!chars.length) return;
    var t0 = performance.now();
    (function frame(now) {
      var done = true;
      for (var i = 0; i < chars.length; i++) {
        var c = chars[i];
        var local = now - t0 - i * 34;
        if (local < 0) {
          done = false;
        } else if (local < 360) {
          done = false;
          c.textContent = POOL.charAt(Math.floor(Math.random() * POOL.length));
        } else if (c.textContent !== c.getAttribute('data-f')) {
          c.textContent = c.getAttribute('data-f');
        }
      }
      if (!done) requestAnimationFrame(frame);
    })(t0);
  }

  var scramblers = $$('[data-scramble]');
  if (!reduce && scramblers.length) {
    scramblers.forEach(wrapChars);
    if ('IntersectionObserver' in window) {
      var sio = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            sio.unobserve(entry.target);
            if (booting) afterBoot.push(function () { scramble(entry.target); });
            else scramble(entry.target);
          });
        },
        { threshold: 0.2 }
      );
      scramblers.forEach(function (el) {
        sio.observe(el);
      });
    } else {
      afterBoot.push(function () {
        scramblers.forEach(scramble);
      });
    }
  }

  /* ---------- counters ---------- */

  function countUp(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    if (isNaN(target)) return;
    var pad = el.getAttribute('data-count').length;
    var fmt = function (v) {
      var s = String(v);
      while (s.length < pad) s = '0' + s;
      return s;
    };
    if (reduce) {
      el.textContent = fmt(target);
      return;
    }
    var t0 = performance.now();
    var dur = 900;
    (function step(now) {
      var k = clamp((now - t0) / dur, 0, 1);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    var cio = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          cio.unobserve(entry.target);
          countUp(entry.target);
        });
      },
      { threshold: 0.4 }
    );
    counters.forEach(function (el) {
      cio.observe(el);
    });
  }

  /* ---------- 3D tilt ---------- */

  function initTilt(el) {
    if (!fine || reduce || !el || el.getAttribute('data-tilt-ready')) return;
    el.setAttribute('data-tilt-ready', '');
    var max = parseFloat(el.getAttribute('data-tilt')) || 5;
    var glare = doc.createElement('span');
    glare.className = 'glare';
    glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare);
    var raf = 0;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width;
      var y = (e.clientY - r.top) / r.height;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        el.style.setProperty('--ry', ((x - 0.5) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - y) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        el.style.setProperty('--gl', '1');
      });
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--gl', '0');
    });
  }

  $$('[data-tilt]').forEach(initTilt);
  window.CTM = window.CTM || {};
  window.CTM.initTilt = initTilt;

  /* ---------- chalk dust (was a starfield on the night theme) ---------- */

  var sky = doc.getElementById('sky');
  var sctx = sky ? sky.getContext('2d') : null;
  var CELL = 3;
  var sw = 0;
  var sh = 0;
  var stars = [];
  var SKY = ['#ecd9b4', '#e3c996', '#d9b97e', '#f1dfb6', '#e6c68d'];

  function sizeSky() {
    if (!sky) return;
    sw = Math.ceil(window.innerWidth / CELL);
    sh = Math.ceil(window.innerHeight / CELL);
    sky.width = sw;
    sky.height = sh;
    var n = Math.round((sw * sh) / 1500);
    var seed = 20031214;
    var rnd = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    stars = [];
    for (var i = 0; i < n; i++) {
      stars.push({
        x: Math.floor(rnd() * sw),
        y: Math.floor(rnd() * sh),
        d: rnd() < 0.7 ? 0.12 : 0.34,
        c: SKY[Math.floor(Math.pow(rnd(), 1.5) * SKY.length)],
        ph: rnd() * 6.283,
        sp: 0.4 + rnd() * 1.2
      });
    }
  }

  var lastSky = -1;
  function drawSky(now, sy) {
    if (!sctx) return;
    var tick = Math.floor(now / 84);
    if (tick === lastSky) return;
    lastSky = tick;
    sctx.clearRect(0, 0, sw, sh);
    var t = now / 1000;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var y = (((s.y - (sy * s.d) / CELL) % sh) + sh) % sh;
      var x = (((s.x + Math.sin(t * 0.21 + s.ph) * 5) % sw) + sw) % sw;
      if (Math.sin(t * s.sp + s.ph) < -0.72) continue;
      sctx.fillStyle = s.c;
      sctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
  }

  sizeSky();
  if (reduce) drawSky(0, 0);

  /* ---------- layout cache ---------- */

  var track = $('.marquee-track');
  var navBar = $('.nav-progress');
  var navLinks = $$('.nav-links a');
  var pipe = $('.pipe');
  var pipeSteps = pipe ? $$('.pipe-step', pipe) : [];
  var cache = {};

  $$('.sec-head').forEach(function (head) {
    var idx = head.querySelector('.sec-index');
    var wrap = head.closest ? head.closest('.wrap') : null;
    if (!idx || !wrap) return;
    var g = doc.createElement('span');
    g.className = 'ghost';
    g.setAttribute('aria-hidden', 'true');
    g.textContent = idx.textContent.split('/')[0].trim();
    wrap.appendChild(g);
  });

  function measure() {
    var sy = window.scrollY;
    cache.vh = window.innerHeight;
    cache.vw = window.innerWidth;
    cache.max = Math.max(1, doc.documentElement.scrollHeight - cache.vh);
    cache.hero = $('.hero');
    cache.pipeTop = pipe ? pipe.getBoundingClientRect().top + sy : 0;
    cache.pipeH = pipe ? pipe.offsetHeight : 1;
    var foot = doc.getElementById('foot-word');
    cache.foot = foot;
    cache.footTop = foot ? foot.getBoundingClientRect().top + sy : 0;
    cache.footH = foot ? foot.offsetHeight : 1;
    cache.sections = $$('main section[id]').map(function (s) {
      return { id: s.id, top: s.getBoundingClientRect().top + sy };
    });
    cache.ghosts = $$('.ghost').map(function (g) {
      var w = g.parentNode;
      return { el: g, top: w.getBoundingClientRect().top + sy, h: w.offsetHeight };
    });
    cache.half = track ? track.scrollWidth / 2 : 0;
  }

  measure();
  window.addEventListener('resize', function () {
    sizeSky();
    measure();
  });
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
  window.addEventListener('load', measure);

  /* ---------- frame loop ---------- */

  var px = 0;
  var py = 0;
  var tx = 0;
  var ty = 0;
  var vel = 0;
  var lastSy = window.scrollY;
  var mx = 0;
  var lastActive = '';
  var lastBar = -1;
  var raf = 0;

  window.addEventListener(
    'pointermove',
    function (e) {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true }
  );

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var sy = window.scrollY;
    var vh = cache.vh;
    vel += (sy - lastSy - vel) * 0.18;
    lastSy = sy;

    if (!reduce) {
      px += (tx - px) * 0.07;
      py += (ty - py) * 0.07;
      if (cache.hero) {
        cache.hero.style.setProperty('--px', px.toFixed(3));
        cache.hero.style.setProperty('--py', py.toFixed(3));
        cache.hero.style.setProperty('--hero-p', clamp(sy / vh, 0, 1).toFixed(3));
      }

      if (track && cache.half) {
        mx -= 0.55 + Math.min(Math.abs(vel), 60) * 0.16;
        if (mx <= -cache.half) mx += cache.half;
        track.style.transform =
          'translate3d(' + mx.toFixed(1) + 'px,0,0) skewX(' + clamp(-vel * 0.14, -7, 7).toFixed(2) + 'deg)';
      }

      for (var i = 0; i < cache.ghosts.length; i++) {
        var g = cache.ghosts[i];
        var p = (sy + vh - g.top) / (vh + g.h);
        if (p < -0.2 || p > 1.2) continue;
        g.el.style.transform = 'translate3d(0,' + Math.round((0.5 - p) * 80) + 'px,0)';
      }

      if (cache.foot) {
        var fp = clamp((sy + vh - cache.footTop) / Math.max(1, cache.footH * 0.9), 0, 1);
        cache.foot.style.setProperty('--ex', (fp * 4).toFixed(2));
      }

      drawSky(now, sy);
    }

    if (navBar) {
      var w = Math.round(((sy / cache.max) * cache.vw) / 8) * 8;
      if (w !== lastBar) {
        navBar.style.width = w + 'px';
        lastBar = w;
      }
    }

    var act = '';
    for (var j = 0; j < cache.sections.length; j++) {
      if (cache.sections[j].top - vh * 0.38 <= sy) act = cache.sections[j].id;
    }
    if (act !== lastActive) {
      lastActive = act;
      navLinks.forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('href') === '#' + act);
      });
    }

    if (pipe) {
      var pp = clamp((sy + vh * 0.72 - cache.pipeTop) / cache.pipeH, 0, 1);
      pipe.style.setProperty('--pp', pp.toFixed(3));
      for (var k = 0; k < pipeSteps.length; k++) {
        pipeSteps[k].classList.toggle('lit', pp >= (k + 0.35) / pipeSteps.length);
      }
    }
  }

  if (reduce) {
    // still track nav progress and the active section, just without the loop
    var onScroll = function () {
      var sy = window.scrollY;
      if (navBar) navBar.style.width = Math.round(((sy / cache.max) * cache.vw) / 8) * 8 + 'px';
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  } else {
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(frame);
      }
    });
  }
})();
