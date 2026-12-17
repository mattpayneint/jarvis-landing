/* Hero 3D depth pass (2026-12-16)
   1) WebGL depth-parallax on the skyline layer: a depth map drives a ray-marched parallax so buildings
      occlude each other and sweep past at different rates (real 3D, not a flat slide), with sun-side rim
      light, depth haze, drifting mist between buildings and glass glints.
   2) Foreground bokeh motes in a near plane (depth-of-field cue).
   Progressive enhancement: if WebGL fails or reduced motion is set, the existing flat layers stay as-is.
   Rollback: remove the <script src="assets/hero-3d.js"> tag. */
(function () {
  'use strict';
  var hero = document.getElementById('top');
  var img = document.getElementById('heroPhoto');
  if (!hero) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  var isPhone = window.matchMedia('(max-width: 860px)').matches;

  /* ---------- shared state ---------- */
  var mx = 0, my = 0, tx = 0, ty = 0, scrollP = 0, visible = true;
  window.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    if (r.bottom < 0) return;
    var nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
    if (nx < -0.15 || nx > 1.15 || ny < -0.15 || ny > 1.15) { tx = 0; ty = 0; }
    else { tx = (nx - 0.5) * 2; ty = (ny - 0.5) * 2; }
  }, { passive: true });
  document.addEventListener('pointerleave', function () { tx = 0; ty = 0; }, { passive: true });
  // phones: tilt the camera with the device if permitted without a prompt (Android); otherwise scroll drives it
  window.addEventListener('deviceorientation', function (e) {
    if (!isPhone || e.gamma == null) return;
    tx = Math.max(-1, Math.min(1, e.gamma / 28)); ty = Math.max(-1, Math.min(1, ((e.beta || 0) - 50) / 30));
  }, { passive: true });
  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    scrollP = Math.min(1.4, y / Math.max(1, hero.offsetHeight));
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }, { threshold: 0 }).observe(hero);
  }

  var tasks = [];
  var running = false;
  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }
  var t0 = performance.now();
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    mx += (tx - mx) * 0.07; my += (ty - my) * 0.07;
    var t = (now - t0) / 1000;
    for (var i = 0; i < tasks.length; i++) tasks[i](t);
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });

  /* ---------- 1. WebGL depth-parallax skyline ---------- */
  function initGL() {
    var plane = img.closest('.hero-plane');
    var cv = document.createElement('canvas');
    var W = isPhone ? 1280 : 1920, H = Math.round(W * 9 / 16);
    cv.width = W; cv.height = H;
    cv.className = 'hero-layer-img hero-gl';
    cv.setAttribute('aria-hidden', 'true');
    var gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;

    var vs = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0.,1.);}';
    var fs = [
      'precision highp float;varying vec2 uv;',
      'uniform sampler2D tC,tD;uniform vec2 off;uniform float time,scr,asp;',
      'float H(vec2 u){return texture2D(tD,u).r;}',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
      ' return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
      'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}',
      'void main(){',
      ' const int N=40;',
      ' vec2 duv=off/float(N);vec2 cuv=uv;float cd=0.;float ld=1./float(N);',
      ' float hv=1.-H(cuv);',
      ' for(int i=0;i<N;i++){if(cd>=hv)break;cuv-=duv;hv=1.-H(cuv);cd+=ld;}',
      ' vec4 c=texture2D(tC,cuv);',
      ' float h=H(cuv);',
      ' if(h<.02||cuv.x<0.||cuv.x>1.||cuv.y<0.||cuv.y>1.){gl_FragColor=vec4(0.);return;}',
      ' vec3 col=c.rgb/max(c.a,.001);',   // un-premultiply (texture uploaded premultiplied)
      ' float lum=dot(col,vec3(.299,.587,.114));',
      /* depth haze: far buildings sink into warm air */
      ' float far=1.-smoothstep(.15,.85,h);',
      ' vec3 haze=vec3(.86,.66,.46);',
      ' col=mix(col,haze*(.55+.5*lum),far*.20);',
      /* near buildings gain a touch of contrast */
      ' col=mix(col,col*col*1.55,smoothstep(.6,.95,h)*.18);',
      /* drifting mist banded between depth planes */
      ' float band=smoothstep(.0,.5,uv.y-.38)*(1.-smoothstep(.62,.8,uv.y));',
      ' float m=fbm(vec2(cuv.x*3.2*asp-time*.035,cuv.y*7.+h*3.))*fbm(vec2(cuv.x*5.5*asp+time*.02,cuv.y*3.));',
      ' col=mix(col,vec3(.95,.82,.64),clamp(m*1.5-.2,0.,1.)*band*(.18+.5*far));',
      /* sun-side rim light: right edges of buildings where the neighbour is farther */
      ' float e=2.2/float(1600);',
      ' float dR=h-H(cuv+vec2(e*2.,0.));float dL=h-H(cuv-vec2(e*2.,0.));float dU=h-H(cuv-vec2(0.,e*2.));',
      ' float rim=smoothstep(.03,.14,dR)*(1.-smoothstep(.03,.14,dL));',
      ' float topRim=smoothstep(.03,.14,dU);',
      ' col+=vec3(1.,.78,.45)*(rim*.55+topRim*.28)*(.4+.8*lum);',
      /* glass glints on bright facades */
      ' vec2 g=floor(cuv*vec2(420.*asp,420.));float gr=hash(g);',
      ' float tw=smoothstep(.96,1.,sin(time*(.6+gr*1.6)+gr*40.)*.5+.5)*step(.985,gr);',
      ' col+=vec3(1.,.9,.7)*tw*smoothstep(.45,.8,lum)*.9;',
      /* scroll: whole scene sinks into warm dusk as the hero leaves */
      ' col*=1.-scr*.28;',
      ' gl_FragColor=vec4(col*c.a,c.a);',
      '}'
    ].join('\n');

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('hero3d shader:', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return;
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ['tC', 'tD', 'off', 'time', 'scr', 'asp'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    gl.uniform1i(U.tC, 0); gl.uniform1i(U.tD, 1); gl.uniform1f(U.asp, 16 / 9);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);

    function tex(unit, image) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    var dep = new Image(); dep.decoding = 'async';
    dep.onload = function () {
      // the colour texture is the exact image already on screen (same file, cached), so the swap cannot show a seam
      var src = new Image(); src.decoding = 'async';
      src.onload = function () {
        try {
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tex(0, src);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex(1, dep);
        } catch (err) { return; }
        plane.insertBefore(cv, img.closest('picture') || img);
        // first frame drawn before we reveal, then retire the flat image
        draw(0);
        requestAnimationFrame(function () {
          cv.style.opacity = '1'; img.style.visibility = 'hidden';
          tasks.push(draw); kick();
        });
      };
      src.src = img.currentSrc || img.src;
    };
    dep.src = isPhone ? 'assets/hero-depth-m.webp' : 'assets/hero-depth.webp';

    // camera: pointer + slow always-on orbit so depth reads before anyone touches anything
    var K = isPhone ? 0.07 : 0.065;
    function draw(t) {
      var ox = (mx * 0.85 + Math.sin(t * 0.23) * 0.45) * K;
      var oy = (my * 0.35 + Math.cos(t * 0.17) * 0.22 - scrollP * 0.9) * K * 0.55;
      gl.uniform2f(U.off, ox, oy);
      gl.uniform1f(U.time, t);
      gl.uniform1f(U.scr, Math.min(1, scrollP));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    cv.style.opacity = '0';
    cv.style.transition = 'opacity .6s ease';
    // GL owns the motion now: switch off the flat CSS breathe on this layer
    cv.style.animation = 'none';
  }

  /* ---------- 2. Foreground bokeh motes (near plane, depth-of-field cue) ---------- */
  function initMotes() {
    var plane = document.createElement('div');
    plane.className = 'hero-plane hero-plane--motes';
    plane.setAttribute('aria-hidden', 'true');
    plane.style.cssText = 'position:absolute;inset:0;z-index:4;pointer-events:none;';
    var c = document.createElement('canvas');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    plane.appendChild(c);
    var scrim = hero.querySelector('.hero-scrim');
    hero.insertBefore(plane, scrim ? scrim.nextSibling : hero.firstChild);
    var ctx = c.getContext('2d');
    var w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    function size() { w = hero.clientWidth; h = hero.clientHeight; c.width = w * dpr; c.height = h * dpr; }
    size(); window.addEventListener('resize', size);
    var n = isPhone ? 14 : 26, ms = [];
    for (var i = 0; i < n; i++) {
      var z = Math.pow(Math.random(), 1.6);           // 0 far .. 1 near
      ms.push({ x: Math.random(), y: Math.random(), z: z,
        r: 5 + z * (isPhone ? 26 : 44), a: 0.05 + z * 0.16, sp: 0.004 + z * 0.014, ph: Math.random() * 6.28,
        tint: (window.HERO3D_TINT ? window.HERO3D_TINT[Math.floor(Math.random()*window.HERO3D_TINT.length)] : (Math.random() < 0.7 ? '224,190,128' : '255,236,205')) });
    }
    tasks.push(function (t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        var y = ((m.y - t * m.sp) % 1 + 1) % 1;       // drift upward, wrap
        var x = m.x + Math.sin(t * 0.2 + m.ph) * 0.012;
        var px = x * w - mx * (14 + m.z * 70) - 0, py = y * h + (my * 8 * m.z) + scrollP * m.z * 140;
        var tw = 0.65 + 0.35 * Math.sin(t * (0.5 + m.z) + m.ph);
        var g = ctx.createRadialGradient(px, py, 0, px, py, m.r);
        g.addColorStop(0, 'rgba(' + m.tint + ',' + (m.a * tw).toFixed(3) + ')');
        g.addColorStop(0.7, 'rgba(' + m.tint + ',' + (m.a * tw * 0.35).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + m.tint + ',0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, m.r, 0, 6.2832); ctx.fill();
      }
    });
  }

  if (img) initGL();
  initMotes();
  kick();
})();
