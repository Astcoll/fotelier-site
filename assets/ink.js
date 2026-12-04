/* Opening for the desktop and phone pages: the first screen starts under ink with only the wordmark's
   red square showing, then the ink pulls back from the square with a ragged, breaking edge while the
   first screen unfolds. Runs only when the head script set .intro (fresh visit, no #, motion allowed).
   Any key, tap, wheel or resize ends it at once. No libraries or storage. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, W = window;
  if (!root.classList.contains('intro')) return;
  var dot = d.querySelector('.s1 .wm .wd');
  var ends = ['keydown', 'pointerdown', 'wheel', 'touchstart', 'resize'];
  var cv = null, raf = 0, done = false, timer = 0;
  function end() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf); clearTimeout(timer);
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
    root.classList.remove('intro', 'go', 'unfold');
    ends.forEach(function (t) { W.removeEventListener(t, end, true); });
  }
  // Late script (slow network): the CSS fallback has already opened the screen, so don't cover it again.
  var cx = null;
  if (!dot || !W.requestAnimationFrame || (W.performance && performance.now() > 1400)) { end(); return; }
  cv = d.createElement('canvas');
  cx = cv.getContext && cv.getContext('2d');
  if (!cx) { end(); return; }
  ends.forEach(function (t) { W.addEventListener(t, end, { capture: true, passive: true }); });

  var vw = W.innerWidth, vh = W.innerHeight, k = Math.min(W.devicePixelRatio || 1, 2) * 0.5; // half resolution: a soft edge, cheaply
  cv.width = Math.ceil(vw * k); cv.height = Math.ceil(vh * k);
  cv.className = 'ink-in';
  cv.setAttribute('aria-hidden', 'true');
  d.body.appendChild(cv);

  var S;
  function measure() {
    var r = dot.getBoundingClientRect(), fs = parseFloat(getComputedStyle(dot).fontSize);
    S = { x: r.left + r.width / 2, y: r.top + 0.285 * fs, s: 0.14 * fs }; // the square: top .215em, .14em wide
    var far = Math.max(Math.hypot(S.x, S.y), Math.hypot(vw - S.x, S.y), Math.hypot(S.x, vh - S.y), Math.hypot(vw - S.x, vh - S.y));
    S.R = far * 1.45; // past the farthest corner, ragged edge included
  }

  // Ragged edge: a few whole-number sine waves around the circle, so the outline closes on itself.
  var waves = [3, 5, 8, 13, 21].map(function (f, i) { return { f: f, p: Math.random() * 6.283, a: 0.5 / (i + 1), s: (Math.random() - 0.5) * 3 }; });
  var sats = [];
  for (var i = 0; i < 6; i++) sats.push({ a: Math.random() * 6.283, d: 0.3 + Math.random() * 0.45, p: Math.random() * 6.283 });
  function blob(x, y, r, amp, ph, seed) {
    var n = 72, j, th, m;
    for (j = 0; j <= n; j++) {
      th = j / n * 6.283;
      m = 1;
      waves.forEach(function (w) { m += amp * w.a * Math.sin(w.f * th + w.p + seed + ph * w.s); });
      if (j) cx.lineTo(x + Math.cos(th) * r * m, y + Math.sin(th) * r * m);
      else cx.moveTo(x + Math.cos(th) * r * m, y + Math.sin(th) * r * m);
    }
    cx.closePath();
  }

  var HOLD = 220, DUR = 820, INK = '#060605', AC = '#F0503A', t0 = 0, unfolded = false;
  function ease(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function frame(now) {
    if (!t0) t0 = now;
    var t = now - t0;
    cx.setTransform(k, 0, 0, k, 0, 0);
    cx.globalCompositeOperation = 'source-over';
    cx.fillStyle = INK;
    cx.fillRect(0, 0, vw, vh);
    if (t < HOLD) { // the square alone, glowing in the dark
      cx.shadowColor = AC; cx.shadowBlur = 24;
      cx.fillStyle = AC;
      cx.fillRect(S.x - S.s / 2, S.y - S.s / 2, S.s, S.s);
      cx.shadowBlur = 0;
    } else {
      if (!unfolded) { unfolded = true; root.classList.add('unfold'); }
      var u = Math.min(1, (t - HOLD) / DUR), e = ease(u), R = S.s * 0.6 + e * S.R, ph = t / 1000, amp = 0.2 * (1 - 0.5 * e);
      cx.beginPath();
      blob(S.x, S.y, R, amp, ph, 0);
      sats.forEach(function (s, j) { // the ink breaks up ahead of the edge and leaves islands behind
        var at = s.d * S.R, r = (R - at * 0.55) * 0.75;
        if (r > 0) blob(S.x + Math.cos(s.a) * at, S.y + Math.sin(s.a) * at, r, amp * 1.4, ph, s.p + j);
      });
      cx.strokeStyle = AC; cx.globalAlpha = 0.7 * (1 - u); cx.lineWidth = 6;
      cx.stroke(); // a safelight rim; the cut below keeps only its ink side
      cx.globalAlpha = 1;
      cx.globalCompositeOperation = 'destination-out';
      cx.fill();
      if (u >= 1) { // ink gone: drop the canvas, let the unfold finish, then tidy up
        cv.parentNode.removeChild(cv);
        timer = setTimeout(end, 900);
        return;
      }
    }
    raf = W.requestAnimationFrame(frame);
  }
  // Ink down at once; start once the web font has placed the square (at most 300 ms), so it never jumps.
  cx.fillStyle = INK;
  cx.fillRect(0, 0, cv.width, cv.height);
  root.classList.add('go');
  var started = false;
  function start() { if (started || done) return; started = true; measure(); raf = W.requestAnimationFrame(frame); }
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(start);
  setTimeout(start, 300);
})();
