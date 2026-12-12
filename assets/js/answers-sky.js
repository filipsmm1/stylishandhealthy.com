/* Quick Answers: deep-space hero and answer reveal effects.
   - Canvas star field: twinkling stars in white, pale blue, lilac, pink and cyan,
     slow parallax drift, shooting stars, and faint constellation lines
     that join stars near the pointer.
   - When an answer appears: sparkle burst and a soft word-by-word reveal.
   Everything is skipped or frozen for people who prefer reduced motion,
   and the sky pauses when it is off screen or the tab is hidden. */
(function () {
  'use strict';
  var hero = document.querySelector('.answers-hero');
  if (!hero) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Star field ---------- */
  var canvas = document.createElement('canvas');
  canvas.className = 'sky-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  hero.insertBefore(canvas, hero.firstChild);
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, stars = [], shooters = [];
  var pointer = { x: -9999, y: -9999, tx: 0, ty: 0, px: 0, py: 0 };
  var COLORS = ['255,255,255', '255,255,255', '238,241,255', '205,220,255', '214,196,255', '255,186,226', '160,236,255'];
  var running = false, visible = true, last = 0, nextShoot = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    var r = hero.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var count = Math.round(Math.min(260, (W * H) / 5200));
    stars = [];
    for (var i = 0; i < count; i++) {
      var depth = Math.random();
      stars.push({
        x: Math.random() * W, y: Math.random() * H,
        r: depth < .85 ? rand(.35, 1.1) : rand(1.2, 2.1),
        d: .2 + depth * .8,
        c: COLORS[(Math.random() * COLORS.length) | 0],
        tw: rand(.6, 2.2), ph: Math.random() * Math.PI * 2,
        big: depth > .965
      });
    }
    if (!running) draw(performance.now(), true);
  }

  function spawnShooter() {
    var fromLeft = Math.random() < .5;
    shooters.push({
      x: fromLeft ? rand(-40, W * .4) : rand(W * .6, W + 40),
      y: rand(-20, H * .35),
      vx: (fromLeft ? 1 : -1) * rand(520, 760), vy: rand(220, 340),
      life: 0, max: rand(.7, 1.1)
    });
  }

  function drawStar(s, a, ox, oy) {
    var x = s.x + ox * s.d, y = s.y + oy * s.d;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgb(' + s.c + ')';
    ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.2832); ctx.fill();
    if (s.big) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 7);
      g.addColorStop(0, 'rgba(' + s.c + ',.35)'); g.addColorStop(1, 'rgba(' + s.c + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s.r * 7, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(' + s.c + ',' + (a * .55) + ')'; ctx.lineWidth = .7;
      ctx.beginPath(); ctx.moveTo(x - s.r * 5, y); ctx.lineTo(x + s.r * 5, y);
      ctx.moveTo(x, y - s.r * 5); ctx.lineTo(x, y + s.r * 5); ctx.stroke();
    }
    return [x, y];
  }

  function draw(now, still) {
    var t = now / 1000, dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    ctx.clearRect(0, 0, W, H);
    pointer.px += (pointer.tx - pointer.px) * .05; pointer.py += (pointer.ty - pointer.py) * .05;
    var ox = still ? 0 : pointer.px, oy = still ? 0 : pointer.py;
    var near = [];
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      if (!still) { s.y -= s.d * 3 * dt; if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; } }
      var a = still ? .75 : .45 + .55 * (.5 + .5 * Math.sin(t * s.tw + s.ph));
      var p = drawStar(s, a, ox, oy);
      if (!still && s.r > .7) {
        var dx = p[0] - pointer.x, dy = p[1] - pointer.y;
        if (dx * dx + dy * dy < 150 * 150) near.push(p);
      }
    }
    /* constellation lines near the pointer */
    if (near.length > 1) {
      ctx.lineWidth = .8;
      for (var m = 0; m < near.length; m++) {
        for (var n = m + 1; n < near.length; n++) {
          var ddx = near[m][0] - near[n][0], ddy = near[m][1] - near[n][1], dist = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dist < 95) {
            ctx.globalAlpha = (1 - dist / 95) * .5;
            ctx.strokeStyle = 'rgb(201,184,255)';
            ctx.beginPath(); ctx.moveTo(near[m][0], near[m][1]); ctx.lineTo(near[n][0], near[n][1]); ctx.stroke();
          }
        }
      }
    }
    /* shooting stars */
    if (!still) {
      if (t > nextShoot) { spawnShooter(); nextShoot = t + rand(3.5, 7.5); }
      for (var k = shooters.length - 1; k >= 0; k--) {
        var sh = shooters[k]; sh.life += dt;
        sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        var fade = Math.sin(Math.min(1, sh.life / sh.max) * Math.PI);
        var len = .09, tx = sh.x - sh.vx * len, ty = sh.y - sh.vy * len;
        var gr = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
        gr.addColorStop(0, 'rgba(255,255,255,' + fade + ')'); gr.addColorStop(.3, 'rgba(160,236,255,' + fade * .6 + ')'); gr.addColorStop(1, 'rgba(155,123,255,0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = gr; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(tx, ty); ctx.stroke();
        if (sh.life > sh.max) shooters.splice(k, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!running) return;
    draw(now, false);
    requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduce.matches || !visible || document.hidden) return;
    running = true; last = performance.now(); requestAnimationFrame(loop);
  }
  function stop() { running = false; }

  hero.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    pointer.tx = (pointer.x / W - .5) * -18; pointer.ty = (pointer.y / H - .5) * -12;
  }, { passive: true });
  hero.addEventListener('pointerleave', function () { pointer.x = pointer.y = -9999; pointer.tx = pointer.ty = 0; });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  reduce.addEventListener && reduce.addEventListener('change', function () { reduce.matches ? (stop(), draw(performance.now(), true)) : start(); });
  if ('ResizeObserver' in window) new ResizeObserver(function () { resize(); }).observe(hero);
  else window.addEventListener('resize', resize);
  resize(); start();

  /* ---------- Answer reveal ---------- */
  var result = document.getElementById('answerResult');
  if (!result) return;

  function burst(target) {
    if (reduce.matches) return;
    var box = target.getBoundingClientRect();
    var layer = document.createElement('div');
    layer.className = 'sparkle-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = (box.left + window.scrollX) + 'px';
    layer.style.top = (box.top + window.scrollY) + 'px';
    layer.style.width = box.width + 'px';
    document.body.appendChild(layer);
    var n = 18;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('span');
      sp.className = 'sparkle' + (i % 3 === 0 ? ' sparkle-g' : i % 3 === 1 ? ' sparkle-p' : '');
      var ang = (Math.PI * 2 * i) / n + rand(-.2, .2), dist = rand(60, 150);
      sp.style.left = rand(20, 80) + '%';
      sp.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      sp.style.setProperty('--dy', Math.sin(ang) * dist * .6 - 30 + 'px');
      sp.style.setProperty('--s', rand(.6, 1.3).toFixed(2));
      sp.style.animationDelay = rand(0, .12).toFixed(2) + 's';
      layer.appendChild(sp);
    }
    setTimeout(function () { layer.remove(); }, 1400);
  }

  function revealWords(p) {
    if (reduce.matches || p.dataset.revealed) return;
    p.dataset.revealed = '1';
    var words = p.textContent.split(/(\s+)/), frag = document.createDocumentFragment(), w = 0;
    words.forEach(function (word) {
      if (/^\s+$/.test(word) || !word) { frag.appendChild(document.createTextNode(word)); return; }
      var s = document.createElement('span');
      s.className = 'rw'; s.textContent = word;
      s.style.animationDelay = Math.min(1.4, w * .018).toFixed(3) + 's';
      frag.appendChild(s); w++;
    });
    p.textContent = ''; p.appendChild(frag);
  }

  new MutationObserver(function () {
    var primary = result.querySelector('.answer-card:not(.answer-result-card)');
    if (primary && !primary.dataset.fx) {
      primary.dataset.fx = '1';
      var copy = primary.querySelector('.answer-copy');
      if (copy) revealWords(copy);
      requestAnimationFrame(function () { burst(primary); });
    }
    var cards = result.querySelectorAll('.answer-result-card:not([data-fx]), .popular-question:not([data-fx])');
    Array.prototype.forEach.call(cards, function (c, i) {
      c.dataset.fx = '1';
      c.style.animationDelay = Math.min(.6, i * .05).toFixed(2) + 's';
    });
  }).observe(result, { childList: true, subtree: true });
})();
