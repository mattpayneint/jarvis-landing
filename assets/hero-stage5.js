/* Hero stage v5 (2026-12-17): flat 2D parallax on pre-graded depth layers. Nothing moves unless the pointer or
   scroll does, the loop stops when settled, and positions snap to device pixels, so detail never shimmers. */
(function () {
  var hero = document.getElementById('top'), stage = document.getElementById('heroStage');
  if (!hero || !stage) return;
  var planes = Array.prototype.slice.call(stage.querySelectorAll('[data-x]')).map(function (el) {
    return { el: el, x: +el.getAttribute('data-x'), y: +el.getAttribute('data-y') };
  });
  var real = document.getElementById('heroH1'), clone = document.getElementById('heroTitle3d');
  function place() {
    if (!real || !clone) return;
    var hr = hero.getBoundingClientRect(), r = real.getBoundingClientRect(), cs = getComputedStyle(real);
    clone.style.left = (r.left - hr.left) + 'px'; clone.style.top = (r.top - hr.top) + 'px'; clone.style.width = r.width + 'px';
    ['fontFamily', 'fontWeight', 'letterSpacing', 'fontSize', 'lineHeight', 'maxWidth'].forEach(function (k) { clone.style[k] = cs[k]; });
  }
  if (real && clone) {
    clone.innerHTML = real.innerHTML; place(); window.addEventListener('resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    setTimeout(place, 1600); setTimeout(place, 3200);
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 860px)').matches) return;
  var tx = 0, ty = 0, mx = 0, my = 0, sp = 0, run = false;
  function snap(v) { var d = window.devicePixelRatio || 1; return Math.round(v * d) / d; }
  function frame() {
    mx += (tx - mx) * .08; my += (ty - my) * .08;
    var done = Math.abs(tx - mx) < .004 && Math.abs(ty - my) < .004;
    if (done) { mx = tx; my = ty; }
    planes.forEach(function (p) {
      p.el.style.transform = 'translate(' + snap(-mx * p.x) + 'px,' + snap(-my * p.y + sp * p.x * 1.4) + 'px)';
    });
    if (done) { run = false; return; }
    requestAnimationFrame(frame);
  }
  function kick() { if (!run) { run = true; requestAnimationFrame(frame); } }
  window.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect(); if (r.bottom < 0) return;
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2));
    ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2)); kick();
  }, { passive: true });
  window.addEventListener('scroll', function () { var v = Math.min(1, (window.pageYOffset || 0) / Math.max(1, hero.offsetHeight)); if (v !== sp) { sp = v; kick(); } }, { passive: true });
})();
