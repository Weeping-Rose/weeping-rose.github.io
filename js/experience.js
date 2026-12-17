(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia && window.matchMedia("(hover: hover)").matches;

  var hero = document.getElementById("hero");
  if (hero) {
    var target = { x: 0.68, y: 0.42 }, pos = { x: 0.68, y: 0.42 }, radius = 260, lit = false, t0 = performance.now();
    function setVars() {
      hero.style.setProperty("--lx", (pos.x * 100).toFixed(2) + "%");
      hero.style.setProperty("--ly", (pos.y * 100).toFixed(2) + "%");
      hero.style.setProperty("--lr", radius.toFixed(0) + "px");
    }
    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      target.x = (e.clientX - r.left) / r.width; target.y = (e.clientY - r.top) / r.height;
      if (!lit) { lit = true; hero.classList.add("is-lit"); }
    });
    hero.addEventListener("pointerleave", function () { lit = false; });
    hero.addEventListener("pointerdown", function () { hero.dataset.boost = "1"; });
    window.addEventListener("pointerup", function () { delete hero.dataset.boost; });

    var cv = hero.querySelector(".hero__dust"), ctx = cv && cv.getContext("2d"), motes = [], W = 0, H = 0, dpr = 1;
    function resize() {
      if (!cv) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = hero.clientWidth; H = hero.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(140, W * H / 9000));
      motes = [];
      for (var i = 0; i < n; i++) motes.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + 0.3, vx: (Math.random() - 0.5) * 0.12, vy: -Math.random() * 0.18 - 0.02, p: Math.random() * 6.28 });
    }
    var visible = true;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(hero);

    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible) return;
      var k = reduce ? 1 : 0.12;
      if (!lit && canHover) {
        var t = (now - t0) / 1000;
        target.x = 0.62 + Math.sin(t * 0.35) * 0.16; target.y = 0.42 + Math.sin(t * 0.53) * 0.12;
        k = 0.03;
      } else if (!canHover) {
        var t2 = (now - t0) / 1000;
        target.x = 0.55 + Math.sin(t2 * 0.3) * 0.22; target.y = 0.38 + Math.sin(t2 * 0.47) * 0.14;
        k = 0.03;
      }
      pos.x += (target.x - pos.x) * k; pos.y += (target.y - pos.y) * k;
      var want = hero.dataset.boost ? 420 : (canHover ? 260 : 300);
      var flicker = reduce ? 0 : (Math.random() < 0.02 ? -40 : 0);
      radius += (want + flicker - radius) * 0.15;
      setVars();
      if (!ctx || reduce) return;
      ctx.clearRect(0, 0, W, H);
      var lx = pos.x * W, ly = pos.y * H;
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        m.p += 0.01; m.x += m.vx + Math.sin(m.p) * 0.05; m.y += m.vy;
        if (m.y < -4) { m.y = H + 4; m.x = Math.random() * W; }
        if (m.x < -4) m.x = W + 4; if (m.x > W + 4) m.x = -4;
        var d = Math.hypot(m.x - lx, m.y - ly), a = Math.max(0, 1 - d / (radius * 1.1));
        if (a <= 0.02) continue;
        ctx.fillStyle = "rgba(255,226,190," + (a * 0.75).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill();
      }
    }
    resize(); window.addEventListener("resize", resize);
    setVars(); requestAnimationFrame(frame);
  }

  var items = document.querySelectorAll(".reveal, .thorn__chapter");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el) { io.observe(el); });
  } else items.forEach(function (el) { el.classList.add("is-in"); });

  var rules = document.getElementById("rules"), peek = document.getElementById("peek");
  if (rules && peek && canHover && window.innerWidth > 860) {
    var pv = peek.querySelector("video");
    var px = 0, py = 0, tx = 0, ty = 0, vx = 0, peekOn = false, raf = 0;
    function peekFrame() {
      var nx = px + (tx - px) * 0.14, ny = py + (ty - py) * 0.14;
      vx = vx * 0.8 + (nx - px) * 0.2; px = nx; py = ny;
      var rot = Math.max(-12, Math.min(12, vx * 0.9));
      peek.style.transform = "translate3d(" + (px - 10).toFixed(1) + "px," + (py - 150).toFixed(1) + "px,0) rotate(" + rot.toFixed(2) + "deg)";
      raf = peekOn || Math.abs(tx - px) > 0.5 ? requestAnimationFrame(peekFrame) : 0;
    }
    rules.querySelectorAll(".rule").forEach(function (rule) {
      rule.addEventListener("pointerenter", function (e) {
        if (!peekOn) { px = tx = e.clientX + 40; py = ty = e.clientY; }
        peekOn = true; peek.classList.add("is-on");
        var src = rule.getAttribute("data-video");
        if (pv.getAttribute("src") !== src) { pv.setAttribute("src", src); }
        if (!reduce) { var pr = pv.play(); if (pr && pr.catch) pr.catch(function () {}); }
        if (!raf) raf = requestAnimationFrame(peekFrame);
      });
      rule.addEventListener("pointermove", function (e) { tx = e.clientX + 40; ty = e.clientY; });
    });
    rules.addEventListener("pointerleave", function () { peekOn = false; peek.classList.remove("is-on"); pv.pause(); });
  } else if (rules && "IntersectionObserver" in window) {
    rules.querySelectorAll(".rule__inline").forEach(function (v) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting && !reduce) { v.preload = "auto"; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else v.pause();
        });
      }, { threshold: 0.6 }).observe(v);
    });
  }

  var thorn = document.querySelector(".thorn"), vine = thorn && thorn.querySelector(".vine");
  if (thorn && vine) {
    var NS = "http://www.w3.org/2000/svg", stem = null, stemLen = 0, leaves = [];
    function mk(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
    function build() {
      var w = vine.parentNode.clientWidth, h = thorn.clientHeight, cx = w * 0.45;
      vine.textContent = ""; leaves = [];
      vine.setAttribute("viewBox", "0 0 " + w + " " + h);
      var defs = mk("defs", {});
      function lin(id, stops, x2, y2) {
        var g = mk("linearGradient", { id: id, x1: "0", y1: "0", x2: x2 || "0", y2: y2 || "1" });
        stops.forEach(function (st) { g.appendChild(mk("stop", { offset: st[0], "stop-color": st[1] })); });
        defs.appendChild(g);
      }
      lin("thornR", [["0", "#2a050b"], ["0.55", "#7d1a29"], ["1", "#e6b3b0"]], "1", "0");
      lin("thornL", [["0", "#e6b3b0"], ["0.45", "#7d1a29"], ["1", "#2a050b"]], "1", "0");
      lin("leafGrad", [["0", "#4f7a3c"], ["0.5", "#2c4a22"], ["1", "#142410"]], "1", "1");
      vine.appendChild(defs);
      var d = "M" + cx + " 0", step = 80, amp = Math.min(8, w * 0.12), pts = [];
      for (var y = 0, i = 0; y < h; y += step, i++) {
        var x2 = cx + (i % 2 ? -amp : amp), y2 = Math.min(h, y + step);
        d += " Q" + x2 + " " + (y + step / 2) + " " + cx + " " + y2;
        pts.push({ x: x2, y: y + step / 2, side: i % 2 ? -1 : 1 });
      }
      var layers = [["vine__stem vine__stem--base", 0], ["vine__stem vine__stem--body", 0], ["vine__stem vine__stem--shine", -1.2]];
      var stems = layers.map(function (l) { var e = mk("path", { d: d, "class": l[0], transform: "translate(" + l[1] + ",0)" }); vine.appendChild(e); return e; });
      stem = stems[0];
      stemLen = stem.getTotalLength();
      stems.forEach(function (e) { e.style.strokeDasharray = stemLen; e.style.strokeDashoffset = stemLen; });
      stem.others = stems;
      for (var ty = 22, n = 0; ty < h - 10; ty += 30, n++) {
        var pt = stem.getPointAtLength(Math.min(stemLen, ty * stemLen / h)), side = n % 2 ? -1 : 1, len = 13 + (n * 5) % 8;
        var tx = pt.x + side * 2.2, curl = (n % 3) - 1;
        var th = mk("path", { "class": "vine__thorn grow", fill: side > 0 ? "url(#thornR)" : "url(#thornL)",
          d: "M" + tx + "," + (pt.y - 4) + " Q" + (tx + side * len * 0.55) + "," + (pt.y - 4.5 + curl) + " " + (tx + side * len) + "," + (pt.y - len * 0.7 + curl * 2) + " Q" + (tx + side * len * 0.5) + "," + (pt.y + 0.8) + " " + tx + "," + (pt.y + 4) + " Z" });
        th.dataset.y = pt.y; vine.appendChild(th); leaves.push(th);
        if (n % 2 === 0) {
          var pt2 = stem.getPointAtLength(Math.min(stemLen, (ty + 15) * stemLen / h)), s2 = -side;
          var t2 = mk("path", { "class": "vine__thorn grow", fill: s2 > 0 ? "url(#thornR)" : "url(#thornL)", d: "M" + (pt2.x + s2 * 2) + "," + (pt2.y - 2) + " L" + (pt2.x + s2 * 7) + "," + (pt2.y - 6) + " L" + (pt2.x + s2 * 2) + "," + (pt2.y + 2) + " Z" });
          t2.dataset.y = pt2.y; vine.appendChild(t2); leaves.push(t2);
        }
      }
      pts.forEach(function (p, k) {
        if (k % 2) return;
        var side = -p.side, bx = cx - p.side * 2, by = p.y + 22, L = 32, Wd = 10, ang = side > 0 ? -30 : -150;
        var outline = [];
        for (var j = 0; j <= 16; j++) { var t = j / 16; outline.push([t * L, -Math.sin(Math.PI * Math.pow(t, 0.8)) * Wd * (j % 2 ? 0.8 : 1)]); }
        for (var j2 = 16; j2 >= 0; j2--) { var t2b = j2 / 16; outline.push([t2b * L, Math.sin(Math.PI * Math.pow(t2b, 0.8)) * Wd * (j2 % 2 ? 0.8 : 1)]); }
        var g2 = mk("g", { transform: "translate(" + bx + "," + by + ") rotate(" + ang + ")" });
        var stalk = mk("path", { "class": "vine__vein grow", d: "M-6,0 L2,0", stroke: "#4a0d18" });
        var leaf = mk("path", { "class": "vine__leaf grow", d: "M" + outline.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" L") + " Z", fill: "url(#leafGrad)" });
        var veins = "M1,0 L" + (L - 3) + ",0";
        for (var v = 1; v <= 4; v++) { var vx = v * L / 5.5; veins += " M" + vx + ",0 L" + (vx + 5) + "," + (-Wd * 0.6) + " M" + vx + ",0 L" + (vx + 5) + "," + (Wd * 0.6); }
        var vein = mk("path", { "class": "vine__vein grow", d: veins });
        [stalk, leaf, vein].forEach(function (e) { e.dataset.y = by; g2.appendChild(e); leaves.push(e); });
        vine.appendChild(g2);
      });
      update();
    }
    var chapters = thorn.querySelectorAll(".thorn__chapter");
    chapters.forEach(function (c) {
      var body = c.querySelector(".romance");
      if (!body) return;
      body.classList.add("scrub");
      body.querySelectorAll(":scope > span[lang]").forEach(function (part) {
        var lines = part.querySelectorAll(".v");
        part.style.setProperty("--n", lines.length);
        lines.forEach(function (v, i) { v.style.setProperty("--i", i); });
      });
    });
    var ticking = false;
    function update() {
      ticking = false;
      if (!stem) return;
      var r = thorn.getBoundingClientRect(), vh = window.innerHeight;
      var g = reduce ? 1 : Math.max(0, Math.min(1, (vh * 0.72 - r.top) / r.height));
      (stem.others || [stem]).forEach(function (e) { e.style.strokeDashoffset = (stemLen * (1 - g)).toFixed(1); });
      var reach = g * r.height;
      leaves.forEach(function (l) { l.classList.toggle("is-on", Number(l.dataset.y) < reach); });
      chapters.forEach(function (c) {
        var cr = c.getBoundingClientRect();
        var q = reduce ? 1 : Math.max(0, Math.min(1, (vh * 0.9 - cr.top) / (vh * 0.55)));
        c.style.setProperty("--q", q.toFixed(3));
      });
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(build, 150); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(build); else build();
    build();

    if ("IntersectionObserver" in window && !reduce) {
      var po = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          po.unobserve(e.target);
          var box = e.target.querySelector(".thorn__petals");
          if (!box) return;
          for (var i = 0; i < 7; i++) {
            var pt = document.createElement("span");
            pt.className = "petal";
            pt.style.left = (10 + Math.random() * 80) + "%";
            pt.style.setProperty("--dx", (Math.random() * 80 - 40).toFixed(0) + "px");
            pt.style.setProperty("--rot", (Math.random() * 500 - 250).toFixed(0) + "deg");
            pt.style.animationDelay = (0.6 + Math.random() * 1.4).toFixed(2) + "s";
            box.appendChild(pt);
          }
          setTimeout(function () { box.textContent = ""; }, 6000);
        });
      }, { threshold: 0.35 });
      thorn.querySelectorAll(".thorn__chapter").forEach(function (c) { po.observe(c); });
    }
  }

  var hs = document.getElementById("hscroll"), track = document.getElementById("track");
  var wide = window.matchMedia("(hover: hover) and (min-width: 861px)");
  if (hs && track) {
    var shots = track.querySelectorAll(".shot"), dist = 0, hsTick = false;
    function hsSize() {
      if (!wide.matches || reduce) { hs.style.height = ""; track.style.transform = ""; return; }
      dist = Math.max(0, track.scrollWidth - window.innerWidth);
      hs.style.height = (window.innerHeight + dist) + "px";
      hsUpdate();
    }
    function hsUpdate() {
      hsTick = false;
      if (!wide.matches || reduce) return;
      var r = hs.getBoundingClientRect(), p = Math.max(0, Math.min(1, -r.top / Math.max(1, dist)));
      track.style.transform = "translate3d(" + (-p * dist).toFixed(1) + "px,0,0)";
      var vw = window.innerWidth;
      shots.forEach(function (sh) {
        var b = sh.getBoundingClientRect(), c = (b.left + b.width / 2 - vw / 2) / vw;
        sh.style.setProperty("--par", (c * -40).toFixed(1) + "px");
        sh.style.setProperty("--ry", (c * -10).toFixed(2) + "deg");
      });
    }
    window.addEventListener("scroll", function () { if (!hsTick) { hsTick = true; requestAnimationFrame(hsUpdate); } }, { passive: true });
    window.addEventListener("resize", hsSize);
    window.addEventListener("load", hsSize);
    hsSize();
    shots.forEach(function (sh) {
      sh.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse" || !wide.matches) return;
        var b = sh.getBoundingClientRect();
        sh.style.setProperty("--sx", (e.clientX - b.left) + "px");
        sh.style.setProperty("--sy", (e.clientY - b.top) + "px");
        sh.style.setProperty("--sr", (Math.random() < 0.04 ? 185 : 215) + "px");
      });
      sh.addEventListener("pointerleave", function (e) { if (e.pointerType !== "mouse" || !wide.matches) return; sh.style.removeProperty("--sx"); sh.style.removeProperty("--sy"); });
    });

    // Mobile / touch: one big shot, dots underneath, flashlight driven by page scroll.
    var dots = document.getElementById("dots"), cur = 0, mTick = false;
    if (dots) {
      shots.forEach(function (sh, i) {
        var d = document.createElement("button");
        d.type = "button"; d.className = "dots__dot";
        d.setAttribute("aria-label", (i + 1) + " / " + shots.length);
        d.addEventListener("click", function () { show(i); });
        dots.appendChild(d);
      });
    }
    // Drag a finger over the photo to aim the flashlight (the photo itself does not scroll the page).
    var shotDrag = null, manual = false;
    function aim(sh, e) {
      var b = sh.getBoundingClientRect();
      sh.style.setProperty("--sx", Math.max(0, Math.min(b.width, e.clientX - b.left)).toFixed(0) + "px");
      sh.style.setProperty("--sy", Math.max(0, Math.min(b.height, e.clientY - b.top)).toFixed(0) + "px");
    }
    shots.forEach(function (sh) {
      sh.addEventListener("pointerdown", function (e) {
        if (wide.matches || e.pointerType === "mouse") return;
        shotDrag = { x: e.clientX, y: e.clientY, moved: false }; manual = true;
        try { sh.setPointerCapture(e.pointerId); } catch (_) {}
        aim(sh, e);
      });
      sh.addEventListener("pointermove", function (e) {
        if (!shotDrag || wide.matches) return;
        if (Math.abs(e.clientX - shotDrag.x) + Math.abs(e.clientY - shotDrag.y) > 8) shotDrag.moved = true;
        aim(sh, e);
      });
      function end() { if (shotDrag) setTimeout(function () { shotDrag = null; }, 0); }
      sh.addEventListener("pointerup", end);
      sh.addEventListener("pointercancel", end);
    });
    // A shotDrag should only move the light, not open the full-size photo.
    track.addEventListener("click", function (e) { if (shotDrag && shotDrag.moved) { e.stopPropagation(); e.preventDefault(); } }, true);

    function show(i) {
      cur = i; manual = false;
      shots.forEach(function (sh, k) { sh.classList.toggle("is-active", k === i); });
      if (dots) dots.querySelectorAll(".dots__dot").forEach(function (d, k) {
        d.classList.toggle("is-active", k === i);
        d.setAttribute("aria-current", k === i ? "true" : "false");
      });
      mLight();
    }
    function mLight() {
      mTick = false;
      if (wide.matches || manual) return;
      var sh = shots[cur]; if (!sh) return;
      var b = sh.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.max(0, Math.min(1, (vh - b.top) / (vh + b.height)));
      var x = 50 + 36 * Math.sin(p * Math.PI * 3), y = 12 + 76 * p;
      sh.style.setProperty("--sx", x.toFixed(1) + "%");
      sh.style.setProperty("--sy", y.toFixed(1) + "%");
    }
    function mReset() {
      hsSize();
      if (wide.matches) shots.forEach(function (sh) { sh.style.removeProperty("--sx"); sh.style.removeProperty("--sy"); });
      else mLight();
    }
    window.addEventListener("scroll", function () { if (!mTick && !wide.matches) { mTick = true; requestAnimationFrame(mLight); } }, { passive: true });
    if (wide.addEventListener) wide.addEventListener("change", mReset);
    show(0);
  }

  var heads = document.querySelectorAll(".section h2");
  if (!reduce && "IntersectionObserver" in window) {
    var hio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); hio.unobserve(e.target); } });
    }, { threshold: 0.4 });
    heads.forEach(function (h) {
      var parts = h.querySelectorAll("span[lang]");
      (parts.length ? parts : [h]).forEach(function (part) {
        var words = part.textContent.trim().split(/\s+/);
        part.textContent = "";
        words.forEach(function (w, i) {
          var o = document.createElement("span"); o.className = "w";
          var inner = document.createElement("i"); inner.textContent = w; inner.style.setProperty("--i", i);
          o.appendChild(inner); part.appendChild(o);
          if (i < words.length - 1) part.appendChild(document.createTextNode(" "));
        });
      });
      h.classList.add("split");
      hio.observe(h);
    });
  }

  if (canHover && !reduce) {
    document.querySelectorAll(".btn").forEach(function (b) {
      b.classList.add("is-mag");
      b.addEventListener("pointermove", function (e) {
        var r = b.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        b.style.transform = "translate(" + (dx * 0.22).toFixed(1) + "px," + (dy * 0.3).toFixed(1) + "px)";
      });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
  }

  var html = document.documentElement, doors = document.getElementById("doors");
  function bleed() {
    if (reduce) { html.classList.add("bled"); return; }
    html.classList.add("bleeding");
    setTimeout(function () { html.classList.add("bled"); html.classList.remove("bleeding"); }, 4600);
  }
  function hintWatch() {
    function chk() { if (window.scrollY > 40) { html.classList.add("hint-done"); window.removeEventListener("scroll", chk); } }
    window.addEventListener("scroll", chk, { passive: true });
  }
  window.scrollTo(0, 0);
  if (doors && !reduce) {
    var opening = false;
    function stopEv(e) { if (!opening || e.type !== "click") e.preventDefault(); }
    doors.addEventListener("wheel", stopEv, { passive: false });
    doors.addEventListener("touchmove", stopEv, { passive: false });
    function keyBlock(e) { if (html.classList.contains("gate-closed") && ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].indexOf(e.key) > -1) e.preventDefault(); }
    window.addEventListener("keydown", keyBlock);
    doors.addEventListener("pointermove", function (e) {
      doors.style.setProperty("--tx", (e.clientX / window.innerWidth - 0.5).toFixed(3));
      doors.style.setProperty("--ty", (e.clientY / window.innerHeight - 0.5).toFixed(3));
    });
    doors.addEventListener("click", function () {
      if (opening) return;
      opening = true; doors.classList.add("is-opening");
      var dur = 3400, t0 = performance.now(), bled = false;
      function e2(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
      function step(now) {
        var t = Math.min(1, (now - t0) / dur);
        var open = e2(Math.min(1, t / 0.6)), zoom = Math.max(0, Math.min(1, (t - 0.42) / 0.58));
        zoom = zoom * zoom * (3 - 2 * zoom);
        doors.style.setProperty("--o", open.toFixed(4));
        doors.style.setProperty("--z", zoom.toFixed(4));
        if (!bled && t > 0.72) { bled = true; bleed(); }
        if (t < 1) { requestAnimationFrame(step); return; }
        doors.classList.add("is-gone");
        html.classList.remove("gate-closed");
        window.removeEventListener("keydown", keyBlock);
        var h = location.hash && document.querySelector(location.hash);
        if (h && location.hash !== "#top" && location.hash !== "#hero") h.scrollIntoView();
        hintWatch();
      }
      requestAnimationFrame(step);
    });
  } else {
    html.classList.remove("gate-closed");
    if (doors) doors.classList.add("is-gone");
    bleed(); hintWatch();
  }
  var book = document.getElementById("notebook"), lb = document.querySelector(".lightbox");
  if (book) {
    var z = 10;
    function openPhoto(pol) {
      if (!lb || typeof lb.showModal !== "function") { window.open(pol.getAttribute("data-full"), "_blank"); return; }
      var img = lb.querySelector("img");
      img.src = pol.getAttribute("data-full"); img.alt = pol.querySelector("img").alt;
      lb.showModal();
    }
    book.querySelectorAll(".polaroid").forEach(function (pol) {
      var dx = 0, dy = 0, sx = 0, sy = 0, moved = false, down = false;
      pol.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPhoto(pol); } });
      pol.addEventListener("pointerdown", function (e) {
        if (e.button) return;
        down = true; moved = false; sx = e.clientX - dx; sy = e.clientY - dy;
        pol.setPointerCapture(e.pointerId); pol.style.zIndex = ++z;
      });
      pol.addEventListener("pointermove", function (e) {
        if (!down) return;
        var nx = e.clientX - sx, ny = e.clientY - sy;
        if (!moved && Math.hypot(nx - dx, ny - dy) < 4) return;
        moved = true; pol.classList.add("is-drag");
        dx = nx; dy = ny;
        pol.style.setProperty("--dx", dx + "px"); pol.style.setProperty("--dy", dy + "px");
      });
      pol.addEventListener("pointerup", function () { if (!down) return; down = false; pol.classList.remove("is-drag"); if (!moved) openPhoto(pol); });
      pol.addEventListener("pointercancel", function () { down = false; pol.classList.remove("is-drag"); });
    });
  }
  var deck = document.getElementById("deck");
  if (deck) {
    var cards = deck.querySelectorAll(".card");
    function stack() {
      var d = deck.getBoundingClientRect(), cx = d.left + d.width / 2, cy = d.top + d.height / 2;
      cards.forEach(function (c, i) {
        var r = c.getBoundingClientRect();
        c.style.setProperty("--fx", (cx - (r.left + r.width / 2)).toFixed(0) + "px");
        c.style.setProperty("--fy", (cy - (r.top + r.height / 2) + 60).toFixed(0) + "px");
        c.style.setProperty("--fr", ((i % 2 ? 1 : -1) * (6 + i * 3)) + "deg");
        c.style.setProperty("--n", i);
      });
    }
    if (reduce || !("IntersectionObserver" in window)) deck.classList.add("is-dealt");
    else {
      stack();
      new IntersectionObserver(function (es, ob) {
        if (es[0].isIntersecting) { deck.classList.add("is-dealt"); ob.disconnect(); }
      }, { threshold: 0.25 }).observe(deck);
    }
    cards.forEach(function (c) {
      var btn = c.querySelector(".card__inner");
      btn.addEventListener("click", function (e) {
        var isLink = btn.tagName === "A";
        if (isLink && canHover) return;
        if (isLink && c.classList.contains("is-flipped")) return;
        if (isLink) e.preventDefault();
        var on = c.classList.toggle("is-flipped");
        if (!isLink) btn.setAttribute("aria-pressed", String(on));
      });
      if (!canHover || reduce) return;
      c.addEventListener("pointermove", function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.classList.add("is-tilting");
        c.style.setProperty("--ry", ((x - 0.5) * 16).toFixed(2) + "deg");
        c.style.setProperty("--rx", ((0.5 - y) * 12).toFixed(2) + "deg");
        c.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
        c.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
      });
      c.addEventListener("pointerleave", function () {
        c.classList.remove("is-tilting");
        c.style.setProperty("--ry", "0deg"); c.style.setProperty("--rx", "0deg");
      });
    });
  }
  var tk = document.querySelector(".ticker"), tkTrack = tk && tk.querySelector(".ticker__track");
  if (tk && tkTrack) {
    var tkGroup = tkTrack.querySelector(".ticker__group"), gw = 0, tx = 0, hover = false, drag = null, holdUntil = 0, tkVis = true, last = 0, selfSet = false;
    function tkSize() {
      var groups = tkTrack.querySelectorAll(".ticker__group");
      gw = groups[1] ? groups[1].offsetLeft - groups[0].offsetLeft : tkGroup.offsetWidth;
      var need = Math.ceil(2 + tk.clientWidth / Math.max(1, gw)) + 1;
      for (var i = groups.length; i < need; i++) { var c = tkGroup.cloneNode(true); c.setAttribute("aria-hidden", "true"); tkTrack.appendChild(c); }
      if (tx < gw) { tx = gw; setX(); }
    }
    function setX() { selfSet = true; tk.scrollLeft = tx; }
    function wrap() {
      if (!gw) return 0;
      var d = 0;
      if (tx < gw * 0.5) d = gw; else if (tx >= gw * 1.5) d = -gw;
      if (d) { tx += d; setX(); }
      return d;
    }
    tk.addEventListener("scroll", function () {
      if (selfSet) { selfSet = false; return; }
      tx = tk.scrollLeft; holdUntil = performance.now() + 1500;
      if (!drag) wrap();
    }, { passive: true });
    tk.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover = true; });
    tk.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hover = false; });
    tk.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button) return;
      drag = { x: e.clientX, s: tx, moved: false };
    });
    window.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 4) return;
      if (!drag.moved) { drag.moved = true; tk.classList.add("is-drag"); }
      tx = drag.s - dx; setX();
      var d = wrap(); drag.s += d;
    });
    window.addEventListener("pointerup", function () { if (!drag) return; drag = null; tk.classList.remove("is-drag"); holdUntil = performance.now() + 1200; });
    tk.addEventListener("touchstart", function () { holdUntil = performance.now() + 4000; }, { passive: true });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { tkVis = es[0].isIntersecting; }).observe(tk);
    function tkFrame(now) {
      requestAnimationFrame(tkFrame);
      var dt = last ? Math.min(64, now - last) : 16; last = now;
      if (reduce || !tkVis || hover || drag || now < holdUntil || !gw) return;
      tx += dt * 0.045; setX(); wrap();
    }
    tkSize(); window.addEventListener("resize", tkSize); window.addEventListener("load", tkSize);
    requestAnimationFrame(tkFrame);
  }
  var cta = document.getElementById("cta"), candles = document.querySelectorAll(".candle");
  if (cta && candles.length) {
    function count() {
      var lit = cta.querySelectorAll(".candle.is-lit").length;
      cta.style.setProperty("--lit", (lit / candles.length).toFixed(3));
      cta.classList.toggle("is-all", lit === candles.length);
    }
    function toggle(c) {
      var now = Date.now();
      if (c._t && now - c._t < 600) return;
      c._t = now;
      var on = !c.classList.contains("is-lit");
      c.classList.toggle("is-lit", on);
      c.classList.remove("is-out");
      if (!on) { void c.offsetWidth; c.classList.add("is-out"); }
      count();
    }
    candles.forEach(function (c) {
      c.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") toggle(c); });
      c.addEventListener("click", function () { toggle(c); });
    });
    candles.forEach(function (c) { if (Math.random() < 0.35) c.classList.add("is-lit"); });
    count();
    if (!reduce) setInterval(function () {
      var c = candles[Math.floor(Math.random() * candles.length)];
      if (document.hidden) return;
      toggle(c);
    }, 2600);
  }
})();
