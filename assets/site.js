/* fotelier.app: The Developing Room. No libraries or storage.
   CSS does the scroll-driven motion; this file adds look jumps, keys, hold-to-compare, the loupe,
   and a small --p fallback for browsers without animation-timeline. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, W = window;
  var s3 = d.querySelector('.s3');
  if (!s3) return;
  root.classList.add('js');

  var SDA = !!(W.CSS && CSS.supports('animation-timeline: view()'));
  var mqPin = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 520px) and (min-width: 768px)');
  var mqMo = matchMedia('(prefers-reduced-motion: no-preference)');
  var mqPhone = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 520px) and (max-width: 767px)');
  var pinned = function () { return mqPin.matches || (SDA && mqPhone.matches); }; // phones pin the looks scene only with CSS timelines
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var raf = W.requestAnimationFrame.bind(W);
  var listen = function (mq, f) { mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f); };

  var s4 = d.querySelector('.s4');
  var strip = s3.querySelector('.strip'), lis = $$('li', strip);
  var trio = s3.querySelector('.trio');
  var status = d.getElementById('status');
  var LOOKS = ['00', 'a1', 'b3', 'c2', 'd4', 'e1'];
  var LOOK_AT = [0.15, 0.33, 0.51, 0.69, 0.87]; // mid-transition points of @keyframes looks
  var CROP_AT = [0.18, 0.38, 0.58, 0.78];       // mid-transition points of @keyframes easel
  var stepIdx = function (p, at) { var i = 0; while (i < at.length && p >= at[i]) i++; return i; };
  var setAttr = function (el, k, v) { if (el && el.getAttribute(k) !== String(v)) el.setAttribute(k, v); };
  // Scene progress over `contain 0%` to `contain 100%`, i.e. while the stage is pinned.
  // A scene no taller than its stage (the door) is not pinned: progress runs over `entry 0%` to `entry 100%`.
  var geo = function (el) {
    var r = el.getBoundingClientRect(), range = el.offsetHeight - el.firstElementChild.offsetHeight;
    return { top: r.top + W.pageYOffset, range: range,
      p: range > 0 ? clamp(-r.top / range, 0, 1) : el.offsetHeight ? clamp(1 - r.top / Math.min(el.offsetHeight, W.innerHeight), 0, 1) : 0 };
  };

  // The desktop collage strip and the page share one position while the stage is pinned.
  (function () {
    var section = d.getElementById('sheet');
    if (!section || !section.querySelector('.layout-picker')) return;
    var stage = section.querySelector('.sheet-stage');
    var rack = section.querySelector('.cols');
    var picker = section.querySelector('.layout-picker');
    var cards = $$('figure', rack), buttons = $$('button', picker);
    var stops = [], travel = 0, pinnedRack = false, frame = 0, current = -1, writtenLeft = 0;

    function mark(left) {
      var closest = 0;
      stops.forEach(function (stop, index) {
        if (Math.abs(stop - left) < Math.abs(stops[closest] - left)) closest = index;
      });
      if (current === closest) return;
      current = closest;
      buttons.forEach(function (button, index) {
        button.setAttribute('aria-pressed', String(index === closest));
        cards[index].classList.toggle('is-current', index === closest);
      });
    }
    function followPage() {
      frame = 0;
      if (!pinnedRack) return;
      var left = clamp(-section.getBoundingClientRect().top, 0, travel);
      if (Math.abs(rack.scrollLeft - left) > .5) rack.scrollLeft = left;
      writtenLeft = rack.scrollLeft;
      mark(writtenLeft);
    }
    function queuePage() {
      if (pinnedRack && !frame) frame = raf(followPage);
    }
    function measure() {
      travel = rack.scrollWidth - rack.clientWidth;
      stops = cards.map(function (card) {
        return clamp(card.offsetLeft + (card.offsetWidth - rack.clientWidth) / 2, 0, travel);
      });
      section.style.setProperty('--rack-travel', travel + 'px');
      pinnedRack = mqPin.matches && travel > 0 && stage.offsetHeight <= W.innerHeight + 1;
      section.classList.toggle('sheet-pinned', pinnedRack);
      if (pinnedRack) followPage(); else mark(rack.scrollLeft);
    }
    function jumpTo(left, behavior) {
      W.scrollTo({top:W.scrollY + section.getBoundingClientRect().top + left, behavior:behavior});
    }
    picker.addEventListener('click', function (event) {
      var index = buttons.indexOf(event.target);
      if (index < 0) return;
      var behavior = mqMo.matches ? 'smooth' : 'instant';
      if (pinnedRack) jumpTo(stops[index], behavior);
      else rack.scrollTo({left:stops[index], behavior:behavior});
    });
    rack.addEventListener('scroll', function () {
      var left = rack.scrollLeft;
      mark(left);
      // A horizontal gesture or an arrow key should continue from the same layout on the next page scroll.
      if (pinnedRack && Math.abs(left - writtenLeft) > 1) {
        writtenLeft = left;
        jumpTo(left, 'instant');
      }
    }, {passive:true});
    section.classList.add('sheet-ready');
    picker.hidden = false;
    measure();
    W.addEventListener('scroll', queuePage, {passive:true});
    W.addEventListener('resize', measure);
    listen(mqPin, measure);
    if (W.ResizeObserver) {
      var sizes = new ResizeObserver(measure);
      sizes.observe(stage);
      sizes.observe(rack);
    }
  })();

  /* ---------- Fallback: one rAF loop sets --p on live scenes (all reads, then all writes) ---------- */
  var scenes = $$('.scn'), live = [], loop = 0, lastY = -1, lastH = 0, io = null;
  function write(el, p) {
    el.style.setProperty('--p', p.toFixed(4));
    if (el === s3) setAttr(s3, 'data-look', LOOKS[stepIdx(p, LOOK_AT)]);
    else if (el === s4) setAttr(s4, 'data-crop', stepIdx(p, CROP_AT));
  }
  function tick() {
    loop = 0;
    if (!live.length) return;
    var y = W.pageYOffset, h = W.innerHeight;
    if (y !== lastY || h !== lastH) {
      lastY = y; lastH = h;
      var ps = live.map(function (el) { return geo(el).p; });
      live.forEach(function (el, i) { write(el, ps[i]); });
    }
    loop = raf(tick);
  }
  function startFb() {
    if (io) return;
    root.classList.add('fb');
    var ps = scenes.map(function (el) { return geo(el).p; });
    scenes.forEach(function (el, i) { write(el, ps[i]); });
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var i = live.indexOf(e.target);
        if (e.isIntersecting) { if (i < 0) live.push(e.target); }
        else {
          if (i > -1) live.splice(i, 1);
          write(e.target, e.boundingClientRect.top > 0 ? 0 : 1);
        }
      });
      lastY = -1; // a scene that just came into view needs its first write even if the page has not moved since
      if (live.length && !loop) loop = raf(tick);
    });
    scenes.forEach(function (el) { io.observe(el); });
  }
  function stopFb() {
    if (!io) return;
    io.disconnect(); io = null; live = [];
    if (loop) cancelAnimationFrame(loop);
    loop = 0;
    root.classList.remove('fb');
    scenes.forEach(function (el) { el.style.removeProperty('--p'); });
    if (s4) s4.removeAttribute('data-crop');
  }

  /* Entry fallback: .rv, .typed and .fl get .in once they come into view */
  var io2 = null;
  function entries(on) {
    root.classList.toggle('io', on);
    if (!on || io2) return;
    io2 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io2.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.rv,.typed,.fl,.rack .cv>span,.c16 .ph,.tray .print').forEach(function (el) { io2.observe(el); });
  }

  /* ---------- Looks row: all six on screen; scroll lights them in turn, click or tap jumps ---------- */
  var current = 'a1';
  // Radio semantics for assistive tech and keyboard: one tab stop, arrows move and select.
  function setChecked(code) {
    lis.forEach(function (li) {
      var on = li.getAttribute('data-look') === code;
      li.setAttribute('aria-checked', on ? 'true' : 'false');
      li.tabIndex = on ? 0 : -1;
    });
  }
  function selectLook(code) {
    current = code;
    setChecked(code);
    s3.setAttribute('data-look', code);
    lis.forEach(function (li) {
      if (li.getAttribute('data-look') === code) li.setAttribute('aria-current', 'true');
      else li.removeAttribute('aria-current');
    });
  }
  // Pinned: scroll the page to the middle of that look's hold, so prints, highlight and playhead agree.
  // Phones hold each look longer (@keyframes plooks) over entry 85% to exit 15% of their scene.
  function jumpTo(i) {
    var g = geo(s3), v = root.clientHeight;
    var top = mqPin.matches ? g.top + (0.0548 + 0.1814 * i) * g.range
      : g.top - 0.15 * v + (0.05835 + 0.17665 * i) * (s3.offsetHeight - 0.7 * v);
    W.scrollTo({ top: top, behavior: mqMo.matches ? 'smooth' : 'auto' });
  }

  function mode() {
    if (!SDA) { if (mqPin.matches) startFb(); else stopFb(); }
    setChecked(current);
    strip.setAttribute('data-cur', pinned() ? 'Jump' : 'Choose');
    if (pinned()) {
      lis.forEach(function (li) { li.removeAttribute('aria-current'); });
      if (SDA) s3.removeAttribute('data-look');
    } else selectLook(current);
    entries(!SDA && (mqPin.matches || mqPhone.matches));
  }

  strip.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('li');
    if (!li) return;
    did('look');
    if (pinned()) { current = li.getAttribute('data-look'); setChecked(current); jumpTo(LOOKS.indexOf(current)); }
    else selectLook(li.getAttribute('data-look'));
  });

  strip.addEventListener('keydown', function (e) {
    var k = e.key, i = LOOKS.indexOf(current), to;
    if (k === 'ArrowRight' || k === 'ArrowDown') to = i + 1;
    else if (k === 'ArrowLeft' || k === 'ArrowUp') to = i - 1;
    else if (k === 'Home') to = 0;
    else if (k === 'End') to = LOOKS.length - 1;
    else return;
    e.preventDefault();
    did('look');
    to = clamp(to, 0, LOOKS.length - 1);
    if (pinned()) { current = LOOKS[to]; setChecked(current); jumpTo(to); }
    else selectLook(LOOKS[to]);
    lis[to].focus({ preventScroll: true });
  });

  /* ---------- Hold to compare ---------- */
  trio.tabIndex = 0;
  trio.setAttribute('role', 'group');
  trio.setAttribute('aria-label', 'Prints');
  trio.setAttribute('aria-describedby', 's3d');
  trio.setAttribute('aria-keyshortcuts', 'Space');
  var holdT = 0, hx = 0, hy = 0, cmp = false, clearT = 0;
  function cmpOn() {
    holdT = 0;
    if (cmp) return;
    cmp = true;
    did('hold');
    s3.classList.add('cmp');
    clearTimeout(clearT);
    status.textContent = 'Showing originals'; // unchanged text is not re-announced
  }
  function cmpOff() {
    clearTimeout(holdT); holdT = 0;
    if (!cmp) return;
    cmp = false;
    s3.classList.add('ntr'); // back to the look without a crossfade
    s3.classList.remove('cmp');
    raf(function () { raf(function () { s3.classList.remove('ntr'); }); });
    clearTimeout(clearT);
    clearT = setTimeout(function () { status.textContent = ''; }, 1000);
  }
  trio.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    hx = e.clientX; hy = e.clientY;
    clearTimeout(holdT);
    holdT = setTimeout(cmpOn, 180);
  });
  trio.addEventListener('pointermove', function (e) {
    if (holdT && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) > 8) { clearTimeout(holdT); holdT = 0; }
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(function (t) { trio.addEventListener(t, cmpOff); });
  trio.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  trio.addEventListener('keydown', function (e) {
    if (e.key !== ' ' && e.code !== 'Space') return;
    e.preventDefault();
    if (!e.repeat) cmpOn();
  });
  trio.addEventListener('keyup', function (e) { if (e.key === ' ' || e.code === 'Space') cmpOff(); });
  W.addEventListener('blur', cmpOff);
  d.addEventListener('visibilitychange', function () { if (d.hidden) cmpOff(); });

  /* ---------- Loupe and eyedropper ---------- */
  var pick = d.querySelector('.pick');
  if (pick) (function () {
    var frame = pick.parentElement, loupe = frame.querySelector('.loupe');
    var Z = 2.5, C = 58; // 120px loupe minus a 2px border each side: centre at 58
    var g = null, lz = null, u = 0, v = 0, drawQ = 0, inspect = false, down = null;
    var cv = d.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    var keyFocus = function () { try { return pick.matches(':focus-visible'); } catch (err) { return true; } }; // Safari < 15.4
    pick.tabIndex = 0;
    pick.setAttribute('role', 'group');
    pick.setAttribute('aria-label', 'Eyedropper. Arrow keys move the loupe; Enter picks the mat colour.');

    function setup() { // one read per hover, tap or focus; nothing is read while the pointer moves
      var pr = pick.getBoundingClientRect(), fr = frame.getBoundingClientRect();
      g = { ox: pr.left - fr.left, oy: pr.top - fr.top, w: pr.width, h: pr.height,
            px: pr.left + W.pageXOffset, py: pr.top + W.pageYOffset, f: getComputedStyle(pick).filter };
      if (!lz) {
        lz = pick.cloneNode(true);
        lz.removeAttribute('tabindex'); lz.removeAttribute('role'); lz.removeAttribute('aria-label');
        lz.classList.remove('pick'); lz.classList.add('lz');
        loupe.appendChild(lz);
      }
      lz.style.width = g.w + 'px'; lz.style.height = g.h + 'px';
    }
    function draw() {
      drawQ = 0;
      loupe.style.transform = 'translate(' + (g.ox + u - 60) + 'px,' + (g.oy + v - 60) + 'px)';
      lz.style.transform = 'translate(' + (C - Z * u) + 'px,' + (C - Z * v) + 'px) scale(' + Z + ')';
    }
    function show(x, y) {
      u = clamp(x, 0, g.w); v = clamp(y, 0, g.h);
      loupe.classList.add('on');
      if (!drawQ) drawQ = raf(draw);
    }
    function at(e) { show(e.pageX - g.px, e.pageY - g.py); }
    function hide() { loupe.classList.remove('on'); }

    function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
    function mix(a, b, t) { return a.map(function (x, i) { return Math.round(x + (b[i] - x) * t); }); }
    // Placeholder prints: hit-test sun, land and sky from the data-* attributes.
    function drawn(x, y) {
      var sky = (pick.getAttribute('data-sky') || '#888888 #888888').split(' ');
      var sun = (pick.getAttribute('data-sun') || '').split(' ');
      var land = (pick.getAttribute('data-land') || '').split(' ');
      var ar = g.w / g.h;
      if (sun.length === 4) {
        var r = sun[2] / 200, sx = sun[0] / 100 + r, sy = sun[1] / 100 + r * ar;
        if (Math.sqrt((x - sx) * (x - sx) + ((y - sy) / ar) * ((y - sy) / ar)) <= r) return hex(sun[3]);
      }
      if (land.length === 3) {
        var lh = land[0] / 100;
        if (y >= 1 - lh) return mix(hex(land[1]), hex(land[2]), (y - 1 + lh) / lh);
      }
      return mix(hex(sky[0]), hex(sky[1]), y);
    }
    // Sample through a 1px canvas with the print's own filter, so the mat matches what you see.
    // Real photos: a same-origin <img> inside .pick is sampled the same way (object-fit: cover).
    function sample(x, y) {
      var img = pick.querySelector('img'), rgb = null;
      cv.width = cv.height = 1;
      if (g.f && g.f !== 'none') cx.filter = g.f;
      try {
        if (img && img.naturalWidth) {
          var s = Math.max(g.w / img.naturalWidth, g.h / img.naturalHeight);
          var sx = (x * g.w + (img.naturalWidth * s - g.w) / 2) / s, sy = (y * g.h + (img.naturalHeight * s - g.h) / 2) / s;
          cx.drawImage(img, Math.floor(sx), Math.floor(sy), 1, 1, 0, 0, 1, 1);
        } else {
          rgb = drawn(x, y);
          cx.fillStyle = 'rgb(' + rgb + ')';
          cx.fillRect(0, 0, 1, 1);
        }
        var p = cx.getImageData(0, 0, 1, 1).data;
        return 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')';
      } catch (err) { return rgb ? 'rgb(' + rgb + ')' : null; }
    }
    function apply() { var c = sample(u / g.w, v / g.h); if (c) { frame.style.backgroundColor = c; did('pick'); } }

    pick.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') { setup(); at(e); } });
    pick.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch' && !keyFocus()) hide(); });
    pick.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      if (e.pointerType === 'touch') {
        down = { x: e.clientX, y: e.clientY, m: false };
        if (inspect) { setup(); at(e); }
      }
    });
    pick.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'touch') { if (g) at(e); return; }
      if (inspect && down) {
        if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 8) down.m = true;
        at(e);
      }
    });
    pick.addEventListener('pointerup', function (e) {
      if (e.pointerType !== 'touch') { if (g) { at(e); apply(); } return; }
      if (!down) return;
      var moved = down.m || Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 8;
      down = null;
      if (!inspect) {
        if (moved) return;
        inspect = true; pick.classList.add('inspect'); // touch-action: none until tapped again
        setup(); at(e);
      } else if (moved) apply();
      else { inspect = false; pick.classList.remove('inspect'); hide(); }
    });
    pick.addEventListener('pointercancel', function () { down = null; });
    pick.addEventListener('focus', function () {
      if (!keyFocus()) return;
      setup(); show(g.w / 2, g.h / 2);
    });
    pick.addEventListener('blur', function () { hide(); });
    pick.addEventListener('keydown', function (e) {
      if (!g) setup();
      var k = e.key, s = e.shiftKey ? 0.1 : 0.03;
      var dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, dy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
      if (dx || dy) { e.preventDefault(); show(u + dx * s * g.w, v + dy * s * g.h); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); show(u, v); apply(); }
      else if (k === 'Escape') hide();
    });
  })();

  /* ---------- Where you are: header room, rail, hint ---------- */
  var room = d.querySelector('.room'), rail = d.querySelector('.rail'), hint = d.querySelector('.hint span');
  var rooms = $$('[data-room]'), railLinks = rail ? $$('a', rail) : [];
  var hintT = 0, lastHint = '';
  function showRoom(el) {
    var t = el.getAttribute('data-room');
    if (room && room.textContent !== t) room.textContent = t;
    var at = el.getAttribute('data-amb') || t.slice(0, 2); // data-amb: the room's own light where its number differs
    if (root.getAttribute('data-at') !== at) root.setAttribute('data-at', at);
    if (hint && lastHint !== (el.getAttribute('data-hint') || '')) {
      lastHint = el.getAttribute('data-hint') || '';
      hint.textContent = el.getAttribute('data-hint') || '';
      hint.parentNode.classList.add('show');
      clearTimeout(hintT); hintT = setTimeout(function () { hint.parentNode.classList.remove('show'); }, 5200);
    }
    railLinks.forEach(function (a) { a.classList.toggle('now', a.getAttribute('data-to') === t); });
  }
  if (W.IntersectionObserver) {
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) showRoom(e.target); });
    }, { rootMargin: '-50% 0px -50% 0px' });
    rooms.forEach(function (el) { rio.observe(el); });
  }
  // Several anchor jumps inside one frame can leave the observer on a room passed on the way.
  // Once the scroll settles (or the hash changes), read the room under the middle line once.
  function settleRoom() {
    var mid = W.innerHeight / 2;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i].getBoundingClientRect();
      if (r.height && r.top <= mid && r.bottom > mid) { showRoom(rooms[i]); return; }
    }
  }
  W.addEventListener('scrollend', settleRoom);
  W.addEventListener('hashchange', function () { raf(settleRoom); });
  // Rail nodes sit where each room starts in the page's scroll, so the playhead meets them on arrival.
  // Each node follows its own link target: rooms hidden at this width (Looks, Tray) have no node.
  var placeQ = 0;
  function placeRail() {
    placeQ = 0;
    var H = root.scrollHeight - W.innerHeight;
    var tops = railLinks.map(function (a) { var el = d.querySelector(a.getAttribute('href')); return el ? el.getBoundingClientRect().top + W.pageYOffset : 0; });
    railLinks.forEach(function (a, i) { a.style.top = (H > 0 ? clamp(tops[i] / H, 0, 1) * 100 : 0).toFixed(2) + '%'; });
    printEdge();
  }
  // Edge print down the rebate, like a film's: a frame number every 360px (wide screens only).
  var reb = d.querySelector('.reb'), mqWide = matchMedia('(min-width: 1280px)'), edgeN = 0;
  function printEdge() {
    if (!reb || !mqWide.matches) return;
    var n = Math.floor(reb.offsetHeight / 360);
    if (n === edgeN) return;
    edgeN = n;
    var h = '';
    for (var i = 0; i < n; i++) h += '<span style="top:' + (i * 360 + 40) + 'px">' + (i % 3 === 1 ? 'FOTELIER 400 ' : '') + '<b>\u25B8</b> ' + (i + 1) + (i % 2 ? 'A' : '') + '</span>';
    reb.innerHTML = h;
  }
  listen(mqWide, function () { edgeN = 0; printEdge(); });
  if (rail) {
    placeRail();
    if (W.ResizeObserver) new ResizeObserver(function () { if (!placeQ) placeQ = raf(placeRail); }).observe(d.body);
  }
  var did = function (k) { root.classList.add('did-' + k); };

  /* ---------- Hover: peek at a look, tilt a framed print ---------- */
  strip.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
    var li = e.target.closest && e.target.closest('li');
    if (li) setAttr(s3, 'data-peek', li.getAttribute('data-look'));
  });
  strip.addEventListener('pointerleave', function () { s3.removeAttribute('data-peek'); });
  strip.addEventListener('pointerdown', function () { s3.removeAttribute('data-peek'); });

  var mqHover = matchMedia('(hover: hover) and (pointer: fine)'); // reduced motion keeps the cursor, without lag
  $$('.mats .frame:not(.f-pick)').forEach(function (fr) {
    var r = null, tx = 0, ty = 0, q = 0;
    function paint() { q = 0; fr.style.transform = 'perspective(700px) rotateX(' + (-ty * 7).toFixed(2) + 'deg) rotateY(' + (tx * 7).toFixed(2) + 'deg)'; }
    fr.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch' && e.pointerType !== 'pen' && mqHover.matches && mqMo.matches) r = fr.getBoundingClientRect(); });
    fr.addEventListener('pointermove', function (e) {
      if (!r) return;
      tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
      if (!q) q = raf(paint);
    });
    fr.addEventListener('pointerleave', function () { r = null; fr.style.transform = ''; });
  });


  mode();
  listen(mqPin, mode);
  listen(mqMo, mode);
  listen(mqPhone, mode);
})();

/* Cursor for every page (fine pointers only). Reduced motion keeps it, without lag. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, W = window;
  if (!W.matchMedia) return;
  var raf = W.requestAnimationFrame.bind(W);
  var mqMo = matchMedia('(prefers-reduced-motion: no-preference)');
  var mqHover = matchMedia('(hover: hover) and (pointer: fine)');
  var listen = function (mq, f) { mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f); };
  /* ---------- Cursor: four viewfinder corners and a red dot. Over a link the corners lock onto it;
     over anything you can use they open up and name the action. The safelight follows behind. ---------- */
  var cur = null, cns = [], dot, lbl, glow, cx = -200, cy = -200, gx = -200, gy = -200, cq = 0;
  var P = [[-200, -200], [-200, -200], [-200, -200], [-200, -200]], L = [-200, -200];
  var word = '', want = '', shown = false, lockEl = null, wantLock = null, press = false;
  function curTick() {
    cq = 0;
    if (want !== word) { word = want; lbl.textContent = word; cur.classList.toggle('on', !!word); } // writes stay in the frame
    if (wantLock !== lockEl) { lockEl = wantLock; cur.classList.toggle('lock', !!lockEl); }
    var k = mqMo.matches ? 0.3 : 1, kg = mqMo.matches ? 0.09 : 1, T, lt, i, moving = false;
    if (lockEl) {
      var r = lockEl.getBoundingClientRect(), m = press ? 2 : 6;
      T = [[r.left - m, r.top - m], [r.right + m, r.top - m], [r.left - m, r.bottom + m], [r.right + m, r.bottom + m]];
      lt = [r.left - m, r.bottom + m + 8];
    } else {
      var sz = press ? 8 : word ? 22 : 14;
      T = [[cx - sz, cy - sz], [cx + sz, cy - sz], [cx - sz, cy + sz], [cx + sz, cy + sz]];
      lt = [cx + sz + 10, cy + sz + 4];
    }
    for (i = 0; i < 4; i++) {
      P[i][0] += (T[i][0] - P[i][0]) * k; P[i][1] += (T[i][1] - P[i][1]) * k;
      if (Math.abs(T[i][0] - P[i][0]) + Math.abs(T[i][1] - P[i][1]) > 0.3) moving = true;
      cns[i].style.transform = 'translate(' + P[i][0].toFixed(1) + 'px,' + P[i][1].toFixed(1) + 'px)';
    }
    L[0] += (lt[0] - L[0]) * k; L[1] += (lt[1] - L[1]) * k;
    lbl.style.transform = 'translate(' + L[0].toFixed(1) + 'px,' + L[1].toFixed(1) + 'px)';
    dot.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
    gx += (cx - gx) * kg; gy += (cy - gy) * kg;
    glow.style.transform = 'translate(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px)';
    if (moving || lockEl || Math.abs(cx - gx) + Math.abs(cy - gy) > 0.5 || want !== word) cq = raf(curTick);
  }
  function curMove(e) {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
    cx = e.clientX; cy = e.clientY;
    if (!shown) {
      shown = true; gx = cx; gy = cy; L = [cx, cy];
      P = [[cx, cy], [cx, cy], [cx, cy], [cx, cy]];
      raf(function () { cur.classList.add('vis'); glow.classList.add('vis'); });
    }
    if (!cq) cq = raf(curTick);
  }
  function curOver(e) {
    var t = e.target, el = t.closest && t.closest('[data-cur],a');
    want = !el ? '' : el.getAttribute('data-cur') || (/^mailto:/.test(el.getAttribute('href') || '') ? 'Write' : 'Open');
    wantLock = el && el.tagName === 'A' ? el : null;
    if (!cq) cq = raf(curTick);
  }
  function curHide(e) { if (!e.relatedTarget) { shown = false; wantLock = null; cur.classList.remove('vis'); glow.classList.remove('vis'); } }
  function curDown() { press = true; if (!cq) cq = raf(curTick); }
  function curUp() { press = false; if (!cq) cq = raf(curTick); }
  function cursor() {
    var on = mqHover.matches;
    if (on && !cur) {
      cur = d.createElement('div'); cur.className = 'cur'; cur.setAttribute('aria-hidden', 'true');
      for (var i = 1; i <= 4; i++) { var c = d.createElement('span'); c.className = 'cn c' + i; cns.push(c); cur.appendChild(c); }
      dot = d.createElement('span'); dot.className = 'dot';
      lbl = d.createElement('span'); lbl.className = 'lbl';
      cur.appendChild(dot); cur.appendChild(lbl);
      glow = d.createElement('div'); glow.className = 'glow'; glow.setAttribute('aria-hidden', 'true');
      d.body.appendChild(glow); d.body.appendChild(cur);
    }
    if (!cur) return;
    root.classList.toggle('cc', on);
    var f = on ? 'addEventListener' : 'removeEventListener';
    d[f]('pointermove', curMove, { passive: true });
    d[f]('pointerover', curOver);
    d[f]('pointerout', curHide);
    d[f]('pointerdown', curDown);
    d[f]('pointerup', curUp);
    if (!on) { shown = false; cur.classList.remove('vis'); glow.classList.remove('vis'); }
  }
  cursor();
  listen(mqHover, cursor);

})();

/* Waitlist configuration. After editing, run node scripts/configure-waitlist.mjs
   to synchronize the HTML action used when JavaScript is disabled. */
const BUTTONDOWN_USER = "fotelier";
(function () {
  'use strict';
  var form = document.querySelector('.waitlist');
  if (!form) return;
  var status = document.getElementById('waitlist-status');
  var button = form.querySelector('button');
  var email = form.querySelector('[name="email"]');
  var source = new URLSearchParams(window.location.search).get('src') || '';
  var tag = /^[a-z0-9-]{1,32}$/.test(source) && source === source.trim() ? source : 'direct';
  form.elements.tag.value = tag; // tags need a paid Buttondown plan; utm_source and referrer_url work on any plan
  form.elements.utm_source.value = tag;
  form.elements.referrer_url.value = window.location.href;
  form.action = 'https://buttondown.com/api/emails/embed-subscribe/' + encodeURIComponent(BUTTONDOWN_USER);
  if (!window.fetch || !window.AbortController) return;
  var pending = false;
  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    status.removeAttribute('data-error');
    if (BUTTONDOWN_USER === 'REPLACE_ME') {
      status.dataset.error = 'true';
      status.textContent = 'The waitlist is being set up. Please use the email link below for an invitation.';
      return;
    }
    pending = true;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Sending…';
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    try {
      var response = await fetch(form.action, {
        method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' },
        credentials: 'omit', signal: controller.signal
      });
      if (response.status === 400) {
        // Buttondown sometimes asks the visitor to pass a quick check; let its own page handle it.
        status.textContent = 'One more step: opening the confirmation page…';
        form.submit();
        return;
      }
      if (!response.ok) throw new Error('Request failed');
      status.textContent = 'Check your inbox to confirm.';
      email.value = '';
    } catch (error) {
      status.dataset.error = 'true';
      status.textContent = 'We could not confirm your signup. Please try again or use the email link below.';
    } finally {
      clearTimeout(timer);
      pending = false;
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
})();
