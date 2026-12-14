(function () {
  "use strict";
  var root = document.documentElement;

  /* ---------- Language (EN default, ES for Spanish browsers, remembered) ---------- */
  function getSaved() {
    try { return localStorage.getItem("wr-lang"); } catch (e) { return null; }
  }
  function save(lang) {
    try { localStorage.setItem("wr-lang", lang); } catch (e) { /* storage unavailable */ }
  }
  function setLang(lang) {
    root.setAttribute("data-lang", lang);
    root.setAttribute("lang", lang);
    document.title = lang === "es"
      ? "Weeping Rose — Terror psicológico en primera persona"
      : "Weeping Rose — First-person psychological horror";
  }
  var initial = getSaved() || ((navigator.language || "").toLowerCase().indexOf("es") === 0 ? "es" : "en");
  setLang(initial);

  var toggle = document.querySelector(".lang-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = root.getAttribute("data-lang") === "es" ? "en" : "es";
      setLang(next);
      save(next);
    });
  }

  /* ---------- Solid nav after scrolling ---------- */
  var nav = document.querySelector(".nav");
  function onScroll() { if (nav) nav.classList.toggle("is-solid", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Pause off-screen videos (saves battery and CPU) ---------- */
  var videos = document.querySelectorAll("video[autoplay]");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && !reduce) { var p = e.target.play(); if (p && p.catch) p.catch(function () {}); }
        else { e.target.pause(); }
      });
    }, { threshold: 0.15 });
    videos.forEach(function (v) { io.observe(v); });
  }
  if (reduce) videos.forEach(function (v) { v.removeAttribute("autoplay"); v.pause(); v.setAttribute("controls", ""); });

  /* ---------- Lightbox ---------- */
  var box = document.querySelector(".lightbox");
  if (box && typeof box.showModal === "function") {
    var img = box.querySelector("img");
    document.querySelectorAll(".shot").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var thumb = btn.querySelector("img");
        img.src = btn.getAttribute("data-full");
        img.alt = thumb ? thumb.alt : "";
        box.showModal();
      });
    });
    box.querySelector(".lightbox__close").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
  } else {
    document.querySelectorAll(".shot").forEach(function (btn) {
      btn.addEventListener("click", function () { window.open(btn.getAttribute("data-full"), "_blank"); });
    });
  }
})();
