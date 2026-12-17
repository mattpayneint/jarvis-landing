/* Hero 3D stage (preview v8, 2026-12-16): real CSS-3D scene. Layers sit at different translateZ in one
   perspective space; pointer/idle sway rotates the stage a few degrees and scroll dollies the camera in.
   Headline lives between the towers. Respects reduced motion (static composition). */
(function () {
  var hero = document.getElementById('top'); var stage = document.getElementById('heroStage');
  if (!hero || !stage) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 860px)').matches;
  var P = 1400;
  var planes = Array.prototype.slice.call(stage.querySelectorAll('[data-z]')).map(function (el) {
    return { el: el, z: parseFloat(el.getAttribute('data-z'))*1.55, par: parseFloat(el.getAttribute('data-par') || 0)*1.25, s: (P - parseFloat(el.getAttribute('data-z'))*1.55) / P };
  });
  /* headline clone that sits between the towers */
  var real = document.getElementById('heroH1'), clone = document.getElementById('heroTitle3d');
  function place() {
    if (!real || !clone) return;
    var hr = hero.getBoundingClientRect(), r = real.getBoundingClientRect();
    var cs = getComputedStyle(real);
    clone.style.left = (r.left - hr.left) + 'px'; clone.style.top = (r.top - hr.top) + 'px'; clone.style.width = r.width + 'px';
    clone.style.fontFamily = cs.fontFamily; clone.style.fontWeight = cs.fontWeight; clone.style.letterSpacing = cs.letterSpacing; clone.style.fontSize = cs.fontSize; clone.style.lineHeight = cs.lineHeight; clone.style.maxWidth = cs.maxWidth;
  }
  if (real && clone) { clone.innerHTML = real.innerHTML; place(); window.addEventListener('resize', place); if (document.fonts && document.fonts.ready) document.fonts.ready.then(place); }
  if (reduce) { planes.forEach(function (p) { p.el.style.transform = 'translate3d(0,0,' + p.z + 'px) scale(' + p.s + ')'; }); return; }

  var tx = 0, ty = 0, mx = 0, my = 0, sp = 0, vis = true, run = false, t0 = performance.now();
  window.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect(); if (r.bottom < 0) return;
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2)); ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2)); kick();
  }, { passive: true });
  window.addEventListener('deviceorientation', function (e) { if (!phone || e.gamma == null) return; tx = Math.max(-1, Math.min(1, e.gamma / 25)); ty = Math.max(-1, Math.min(1, ((e.beta || 0) - 50) / 28)); }, { passive: true });
  window.addEventListener('scroll', function () { sp = Math.min(1.3, (window.pageYOffset || 0) / Math.max(1, hero.offsetHeight)); kick(); }, { passive: true });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { vis = es[0].isIntersecting; if (vis) kick(); }).observe(hero);
  function kick() { if (!run && vis) { run = true; requestAnimationFrame(frame); } }
  var PX = phone ? 40 : 86, PY = phone ? 22 : 52;
  function frame(now) {
    if (!vis || document.hidden) { run = false; return; }
    var t = (now - t0) / 1000;
    mx += (tx - mx) * .06; my += (ty - my) * .06;
    var sx = mx + Math.sin(t * .22) * .42, sy = my * .6 + Math.cos(t * .17) * .2;
    var intro = Math.min(1, t / 3.2), ie = 1 - Math.pow(1 - intro, 3);          // ease-out dolly-in on load
    var dolly = -300 * (1 - ie) + sp * 380;                                       // camera push: intro, then scroll
    stage.style.transform = 'translate3d(0,0,' + dolly.toFixed(1) + 'px) rotateY(' + (sx * 6.5).toFixed(3) + 'deg) rotateX(' + (-sy * 4.2).toFixed(3) + 'deg)';
    for (var i = 0; i < planes.length; i++) {
      var p = planes[i];
      var x = -sx * PX * p.par, y = -sy * PY * p.par + sp * 60 * (p.par - .3);
      p.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,' + p.z + 'px) scale(' + p.s.toFixed(4) + ')';
    }
    stage.style.opacity = Math.min(1, t / 0.5).toFixed(2);
    requestAnimationFrame(frame);
  }
  kick();
})();
