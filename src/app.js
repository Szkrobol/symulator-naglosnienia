/* app.js — interfejs symulatora. Cała fizyka siedzi w src/physics.js. */
(function () {
  'use strict';

  var Phys = window.Phys;
  var Presets = window.Presets;
  if (!Phys || !Presets) { return; }

  var STORE_KEY = 'symulator-nagloszenia:v1';
  var MAX = Phys.MAX_SOURCES;

  var TYPE_COLORS = { point: '#4f8cff', line: '#7ee787', sub: '#f0b429', fill: '#b18cff' };

  /* Rozdzielczość siatki w kolumnach. Liczona od szerokości planu, bo heatmapa
   * i tak jest skalowana do pikseli — 33 kolumny na 600 px wyglądają jak mozaika. */
  var RES = { fast: 110, normal: 170, exact: 240 };
  var MAX_CELLS = 45000;

  var state = load();
  var grid = null;
  var analysis = null;
  var drag = null;
  var rafPending = false;

  var el = {};

  /* ---------- start ---------- */

  function init() {
    cacheDom();
    fillPresets();
    fillVenues();
    fillMusic();
    fillBands();
    fillLibrary();
    bind();
    syncInputs();
    renderSources();
    drawPlan();
    requestUpdate('full');
    window.addEventListener('resize', onResize);
  }

  function cacheDom() {
    ['preset', 'wFront', 'wBack', 'depth', 'stageDepth', 'earHeight',
      'venue', 'shape', 'roomH', 'rt60', 'music', 'target', 'venueNote',
      'band', 'mode', 'quality', 'gain', 'gainOut', 'libSel', 'addSrc', 'clearSrc',
      'srcCount', 'planCanvas', 'heatCanvas', 'legendBar', 'legMin', 'legMid', 'legMax',
      'timing', 'sourceList', 'summary', 'kpis', 'profileCanvas', 'histCanvas',
      'srcResults', 'saveJson', 'savePng', 'saveCsv', 'loadJson', 'resetBtn', 'status'
    ].forEach(function (id) { el[id] = document.getElementById(id); });
  }

  function fillPresets() {
    el.preset.innerHTML = '';
    Presets.list().forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name;
      el.preset.appendChild(o);
    });
    el.preset.value = presetIdFor(state) || Presets.list()[0].id;
  }

  function presetIdFor(st) {
    var found = null;
    Presets.list().forEach(function (p) {
      var t = Presets.get(p.id);
      if (t.sources.length === st.sources.length &&
          Math.abs(t.plan.depth - st.plan.depth) < 0.01 &&
          Math.abs(t.plan.widthFront - st.plan.widthFront) < 0.01) { found = p.id; }
    });
    return found;
  }

  function fillVenues() {
    el.venue.innerHTML = '';
    Object.keys(Phys.VENUES).forEach(function (key) {
      var o = document.createElement('option');
      o.value = key;
      o.textContent = Phys.VENUES[key].label;
      el.venue.appendChild(o);
    });
  }

  function fillMusic() {
    el.music.innerHTML = '';
    Object.keys(Phys.MUSIC).forEach(function (key) {
      var o = document.createElement('option');
      o.value = key;
      o.textContent = Phys.MUSIC[key].label + ' · ' + Phys.MUSIC[key].targetSpl + ' dB';
      el.music.appendChild(o);
    });
  }

  function fillBands() {
    el.band.innerHTML = '';
    Object.keys(Phys.BANDS).forEach(function (key) {
      var o = document.createElement('option');
      o.value = key;
      o.textContent = Phys.BANDS[key].label;
      el.band.appendChild(o);
    });
  }

  function fillLibrary() {
    el.libSel.innerHTML = '';
    Presets.library().forEach(function (item) {
      var o = document.createElement('option');
      o.value = item.key;
      o.textContent = item.name;
      el.libSel.appendChild(o);
    });
  }

  function bind() {
    el.preset.addEventListener('change', function () {
      state = Presets.get(el.preset.value);
      state.band = el.band.value;
      state.mode = el.mode.value;
      state.quality = el.quality.value;
      syncInputs();
      renderSources();
      update(false);
    });

    /* Nazwy pól w DOM nie są tym samym co nazwy w stanie — mapujemy jawnie,
     * bo wcześniej szerokości pisały do nieistniejących właściwości. */
    var PLAN_FIELDS = {
      wFront: { prop: 'widthFront', min: 2 },
      wBack: { prop: 'widthBack', min: 2 },
      depth: { prop: 'depth', min: 2 },
      stageDepth: { prop: 'stageDepth', min: 0 },
      earHeight: { prop: 'earHeight', min: 0.5 }
    };
    Object.keys(PLAN_FIELDS).forEach(function (key) {
      var def = PLAN_FIELDS[key];
      el[key].addEventListener('input', function () {
        var v = parseFloat(el[key].value);
        if (!isFinite(v)) { return; }
        state.plan[def.prop] = Math.max(def.min, v);
        update(false);
      });
      el[key].addEventListener('blur', function () { el[key].value = state.plan[def.prop]; });
    });

    el.venue.addEventListener('change', function () {
      var def = Phys.VENUES[el.venue.value];
      state.venue = {
        type: el.venue.value,
        indoor: def.indoor,
        height: def.height || 4,
        rt60: def.rt60
      };
      el.roomH.value = state.venue.height;
      el.rt60.value = state.venue.rt60;
      syncVenueEnabled();
      renderSources();
      update(false);
    });

    el.shape.addEventListener('change', function () {
      state.plan.shape = el.shape.value;
      syncShapeEnabled();
      update(false);
    });

    el.music.addEventListener('change', function () {
      state.music = el.music.value;
      state.targetSpl = Phys.MUSIC[state.music].targetSpl;
      el.target.value = state.targetSpl;
      update(false);
    });

    el.roomH.addEventListener('input', function () {
      var v = parseFloat(el.roomH.value);
      if (isFinite(v)) { state.venue.height = Phys.clamp(v, 2, 40); syncVenueEnabled(); update(false); }
    });
    el.roomH.addEventListener('blur', function () { el.roomH.value = state.venue.height; });

    el.rt60.addEventListener('input', function () {
      var v = parseFloat(el.rt60.value);
      if (isFinite(v)) { state.venue.rt60 = Phys.clamp(v, 0, 12); syncVenueEnabled(); update(false); }
    });
    el.rt60.addEventListener('blur', function () { el.rt60.value = state.venue.rt60; });

    el.target.addEventListener('input', function () {
      var v = parseFloat(el.target.value);
      if (isFinite(v)) { state.targetSpl = Phys.clamp(v, 60, 130); update(false); }
    });
    el.target.addEventListener('blur', function () { el.target.value = state.targetSpl; });

    el.band.addEventListener('change', function () { state.band = el.band.value; update(false); });
    el.mode.addEventListener('change', function () { state.mode = el.mode.value; update(false); });
    el.quality.addEventListener('change', function () { state.quality = el.quality.value; update(false); });
    el.gain.addEventListener('input', function () {
      state.gainDb = parseFloat(el.gain.value);
      el.gainOut.textContent = fmtSigned0(state.gainDb) + ' dB';
      update(true);
    });
    el.gain.addEventListener('change', function () { update(false); });

    el.addSrc.addEventListener('click', addSource);
    el.clearSrc.addEventListener('click', function () {
      if (!state.sources.length) { return; }
      state.sources = [];
      renderSources();
      update(false);
      say('Plan wyczyszczony. Dodaj źródła z biblioteki.');
    });

    el.saveJson.addEventListener('click', exportJson);
    el.savePng.addEventListener('click', exportPng);
    el.saveCsv.addEventListener('click', exportCsv);
    el.resetBtn.addEventListener('click', function () {
      state = Presets.get(el.preset.value || Presets.list()[0].id);
      syncInputs();
      renderSources();
      update(false);
      say('Przywrócono preset.');
    });
    el.loadJson.addEventListener('change', importJson);

    bindPlanDrag();
  }

  /* ---------- synchronizacja pól ---------- */

  function syncInputs() {
    el.wFront.value = state.plan.widthFront;
    el.wBack.value = state.plan.widthBack;
    el.depth.value = state.plan.depth;
    el.stageDepth.value = state.plan.stageDepth;
    el.earHeight.value = state.plan.earHeight;
    el.venue.value = state.venue.type;
    el.shape.value = state.plan.shape;
    el.roomH.value = state.venue.height;
    el.rt60.value = state.venue.rt60;
    el.music.value = state.music;
    el.target.value = state.targetSpl;
    syncVenueEnabled();
    el.band.value = state.band;
    el.mode.value = state.mode;
    el.quality.value = state.quality;
    el.gain.value = state.gainDb;
    el.gainOut.textContent = fmtSigned0(state.gainDb) + ' dB';
  }

  function syncVenueEnabled() {
    var indoor = !!state.venue.indoor;
    el.roomH.disabled = !indoor;
    el.rt60.disabled = !indoor;
    el.venueNote.textContent = indoor
      ? 'Pogłos ' + fmt(state.venue.rt60, 1) + ' s w pomieszczeniu o wysokości '
        + fmt(state.venue.height, 1) + ' m. Ustaw 0 s, żeby zobaczyć sam dźwięk bezpośredni.'
      : 'Plener: brak ścian, brak pola pogłosowego, liczy się tylko dźwięk bezpośredni i wiatr w uszach.';
    syncShapeEnabled();
  }

  function syncShapeEnabled() {
    var arc = state.plan.shape === 'arc';
    el.wFront.disabled = arc;
    el.wBack.disabled = false;
  }

  /* ---------- rysowanie: plan ---------- */

  function planBox() {
    var ext = Phys.planExtents(state.plan);
    var pw = ext.x1 - ext.x0;
    var ph = ext.y1 - ext.y0;
    var boxW = (el.planCanvas.parentElement.clientWidth || 320);
    var h = Math.round(boxW * ph / Math.max(pw, 1));
    return { h: Math.max(200, Math.min(h, 560)), ext: ext };
  }

  function transform(W, H, ext) {
    var pad = 16;
    var pw = ext.x1 - ext.x0;
    var ph = ext.y1 - ext.y0;
    var s = Math.min((W - 2 * pad) / pw, (H - 2 * pad) / ph);
    var ox = (W - pw * s) / 2;
    var oy = (H - ph * s) / 2;
    return {
      s: s, ox: ox, oy: oy,
      X: function (x) { return ox + (x - ext.x0) * s; },
      Y: function (y) { return oy + (y - ext.y0) * s; },
      ix: function (px) { return (px - ox) / s + ext.x0; },
      iy: function (py) { return (py - oy) / s + ext.y0; }
    };
  }

  function setupCanvas(cv, cssH) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(cv.parentElement.clientWidth || 320);
    var h = Math.round(cssH || cv.clientHeight || 200);
    cv.style.height = h + 'px';
    var W = Math.round(w * dpr);
    var H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, W: w, H: h };
  }

  function drawPlan() {
    var box = planBox();
    var c = setupCanvas(el.planCanvas, box.h);
    var ctx = c.ctx, W = c.W, H = c.H;
    var ext = box.ext;
    var T = transform(W, H, ext);
    var plan = state.plan;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#070a0e';
    ctx.fillRect(0, 0, W, H);

    drawGridLines(ctx, W, H, T, ext);
    drawStage(ctx, T, plan);
    drawAudience(ctx, T, plan);
    state.sources.forEach(function (s) { drawSource(ctx, T, s); });

    if (analysis && analysis.minAt) {
      var mx = T.X(analysis.minAt.x), my = T.Y(analysis.minAt.y);
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawGridLines(ctx, W, H, T, ext) {
    var plan = state.plan;
    var yMax = plan.stageDepth + plan.depth;
    ctx.lineWidth = 1;
    ctx.font = '10px system-ui, sans-serif';
    ctx.textBaseline = 'top';

    for (var x = Math.ceil(ext.x0); x <= Math.floor(ext.x1); x++) {
      var px = T.X(x);
      var major = x % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(148,163,184,.22)' : 'rgba(148,163,184,.08)';
      ctx.beginPath();
      ctx.moveTo(px, T.Y(0));
      ctx.lineTo(px, T.Y(yMax));
      ctx.stroke();
      if (major && x !== 0) {
        ctx.fillStyle = 'rgba(148,163,184,.65)';
        ctx.textAlign = 'center';
        ctx.fillText(String(x), px, T.Y(yMax) + 3);
      }
    }
    for (var y = 0; y <= yMax; y++) {
      var py = T.Y(y);
      var maj = y % 5 === 0;
      ctx.strokeStyle = maj ? 'rgba(148,163,184,.22)' : 'rgba(148,163,184,.08)';
      ctx.beginPath();
      ctx.moveTo(T.X(ext.x0), py);
      ctx.lineTo(T.X(ext.x1), py);
      ctx.stroke();
      if (maj) {
        ctx.fillStyle = 'rgba(148,163,184,.65)';
        ctx.textAlign = 'right';
        ctx.fillText(String(y), T.X(ext.x0) - 4, py - 5);
      }
    }
  }

  function drawStage(ctx, T, plan) {
    var w = plan.widthFront;
    var x0 = T.X(-w / 2), x1 = T.X(w / 2);
    var y0 = T.Y(0), y1 = T.Y(plan.stageDepth);
    ctx.fillStyle = 'rgba(79,140,255,.10)';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(79,140,255,.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    if (y1 - y0 > 14) {
      ctx.fillStyle = 'rgba(148,163,184,.8)';
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SCENA', (x0 + x1) / 2, (y0 + y1) / 2);
    }
  }

  function drawAudience(ctx, T, plan) {
    ctx.beginPath();
    if (plan.shape === 'arc') {
      var R = Phys.arcRadius(plan);
      var th = Phys.arcHalfAngle(plan);
      var cy = T.Y(plan.stageDepth - R);
      var cx = T.X(0);
      var a0 = Math.PI / 2 - th;
      var a1 = Math.PI / 2 + th;
      ctx.arc(cx, cy, (R + plan.depth) * T.s, a0, a1);
      ctx.arc(cx, cy, R * T.s, a1, a0, true);
      ctx.closePath();
    } else {
      var y0 = plan.stageDepth, y1 = plan.stageDepth + plan.depth;
      var wF = plan.widthFront / 2, wB = plan.widthBack / 2;
      ctx.moveTo(T.X(-wF), T.Y(y0));
      ctx.lineTo(T.X(wF), T.Y(y0));
      ctx.lineTo(T.X(wB), T.Y(y1));
      ctx.lineTo(T.X(-wB), T.Y(y1));
      ctx.closePath();
    }
    ctx.strokeStyle = 'rgba(230,237,243,.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawSource(ctx, T, s) {
    var px = T.X(s.x), py = T.Y(s.y);
    var color = TYPE_COLORS[s.type] || '#4f8cff';
    var aim = (s.aim || 0) * Math.PI / 180;
    var half = Math.min(Math.max((s.hCov || 90) / 2, 4), 90) * Math.PI / 180;
    var rad = Math.max(14, Math.min(46, T.s * 3));

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, rad, aim - half - Math.PI / 2, aim + half - Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = hexA(color, 0.12);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.sin(aim) * rad, py - Math.cos(aim) * rad);
    ctx.strokeStyle = hexA(color, 0.85);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#070a0e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = '#e6edf3';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    var label = s.name + (s.delayAuto ? ' ⏱' : '');
    ctx.fillText(label, px + 9, py - 5);
  }

  function hexA(hex, a) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* ---------- rysowanie: heatmapa ---------- */

  var STOPS = [
    [0.00, 10, 18, 32],
    [0.14, 18, 62, 110],
    [0.30, 24, 122, 168],
    [0.45, 40, 178, 156],
    [0.60, 140, 206, 74],
    [0.74, 244, 200, 54],
    [0.88, 238, 126, 44],
    [1.00, 226, 54, 54]
  ];

  function colorAt(t) {
    if (t <= 0) { return [STOPS[0][1], STOPS[0][2], STOPS[0][3]]; }
    if (t >= 1) { return [STOPS[STOPS.length - 1][1], STOPS[STOPS.length - 1][2], STOPS[STOPS.length - 1][3]]; }
    for (var i = 1; i < STOPS.length; i++) {
      if (t <= STOPS[i][0]) {
        var a = STOPS[i - 1], b = STOPS[i];
        var f = (t - a[0]) / (b[0] - a[0]);
        return [
          Math.round(a[1] + (b[1] - a[1]) * f),
          Math.round(a[2] + (b[2] - a[2]) * f),
          Math.round(a[3] + (b[3] - a[3]) * f)
        ];
      }
    }
    return [226, 54, 54];
  }

  function legendGradient() {
    return 'linear-gradient(90deg,' + STOPS.map(function (s) {
      return 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ') ' + Math.round(s[0] * 100) + '%';
    }).join(',') + ')';
  }

  function drawHeat() {
    var box = planBox();
    var c = setupCanvas(el.heatCanvas, box.h);
    var ctx = c.ctx, W = c.W, H = c.H;
    var ext = box.ext;
    var T = transform(W, H, ext);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#070a0e';
    ctx.fillRect(0, 0, W, H);

    if (grid) { paintGrid(ctx, T, W, H, grid); }

    drawAudience(ctx, T, state.plan);
    drawStageOutline(ctx, T, state.plan);
    state.sources.forEach(function (s) { drawSource(ctx, T, s); });

    if (analysis && analysis.minAt) {
      ctx.beginPath();
      ctx.arc(T.X(analysis.minAt.x), T.Y(analysis.minAt.y), 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    var lo = grid ? grid.audMin : 0;
    var hi = grid ? grid.audMax : 1;
    var rng = Math.max(hi - lo, 1);
    el.legMin.textContent = grid ? fmt(lo, 0) + ' dB' : '—';
    el.legMid.textContent = grid ? fmt(lo + rng / 2, 0) + ' dB' : '—';
    el.legMax.textContent = grid ? fmt(hi, 0) + ' dB' : '—';
    el.legendBar.style.background = legendGradient();
  }

  function drawStageOutline(ctx, T, plan) {
    var w = plan.widthFront;
    var x0 = T.X(-w / 2), x1 = T.X(w / 2);
    var y0 = T.Y(0), y1 = T.Y(plan.stageDepth);
    ctx.strokeStyle = 'rgba(230,237,243,.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
  }

  function paintGrid(ctx, T, W, H, g) {
    var off = document.createElement('canvas');
    off.width = g.cols;
    off.height = g.rows;
    var octx = off.getContext('2d');
    var img = octx.createImageData(g.cols, g.rows);
    var data = img.data;
    var lo = g.audMin;
    var rng = Math.max(g.audMax - g.audMin, 1);
    var ext = g.extents;
    var dx = (ext.x1 - ext.x0) / (g.cols - 1);
    var dy = (ext.y1 - ext.y0) / (g.rows - 1);
    var plan = state.plan;
    var k = 0, p = 0;

    for (var r = 0; r < g.rows; r++) {
      var y = ext.y0 + dy * r;
      for (var cc = 0; cc < g.cols; cc++) {
        var x = ext.x0 + dx * cc;
        var v = g.data[k++];
        var t = isFinite(v) ? (v - lo) / rng : 0;
        var col = colorAt(t);
        var inside = Phys.insideAudience(plan, x, y);
        data[p] = col[0];
        data[p + 1] = col[1];
        data[p + 2] = col[2];
        data[p + 3] = inside ? 235 : 90;
        p += 4;
      }
    }
    octx.putImageData(img, 0, 0);

    var x0 = T.X(ext.x0), y0 = T.Y(ext.y0);
    var w = T.X(ext.x1) - x0, h = T.Y(ext.y1) - y0;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, x0, y0, w, h);
  }

  /* ---------- wykresy ---------- */

  function drawProfile() {
    var c = setupCanvas(el.profileCanvas, 190);
    var ctx = c.ctx, W = c.W, H = c.H;
    var padL = 34, padR = 8, padT = 10, padB = 22;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#070a0e';
    ctx.fillRect(0, 0, W, H);

    if (!analysis || !analysis.profile.length) { return; }
    var prof = analysis.profile;
    var plan = state.plan;
    var lo = Infinity, hi = -Infinity;
    prof.forEach(function (p) { if (p.db < lo) { lo = p.db; } if (p.db > hi) { hi = p.db; } });
    lo = Math.floor((lo - 2) / 5) * 5;
    hi = Math.ceil((hi + 2) / 5) * 5;
    if (hi - lo < 10) { hi = lo + 10; }

    var x0 = padL, x1 = W - padR, y0 = padT, y1 = H - padB;
    function sx(d) { return x0 + (x1 - x0) * (d / Math.max(plan.depth, 0.001)); }
    function sy(db) { return y1 - (y1 - y0) * ((db - lo) / (hi - lo)); }

    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var db = lo; db <= hi; db += 5) {
      var yy = sy(db);
      ctx.strokeStyle = 'rgba(148,163,184,.12)';
      ctx.beginPath();
      ctx.moveTo(x0, yy);
      ctx.lineTo(x1, yy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148,163,184,.7)';
      ctx.fillText(String(db), x0 - 5, yy);
    }

    ctx.beginPath();
    prof.forEach(function (p, i) {
      var xx = sx(p.y - plan.stageDepth);
      var yy = sy(p.db);
      if (i === 0) { ctx.moveTo(xx, yy); } else { ctx.lineTo(xx, yy); }
    });
    ctx.strokeStyle = '#4f8cff';
    ctx.lineWidth = 2;
    ctx.stroke();

    var last = prof[prof.length - 1];
    ctx.beginPath();
    ctx.arc(sx(last.y - plan.stageDepth), sy(last.db), 3, 0, Math.PI * 2);
    ctx.fillStyle = '#4f8cff';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(148,163,184,.7)';
    ctx.fillText('0 m', x0, H - 8);
    ctx.textAlign = 'right';
    ctx.fillText(fmt(plan.depth, 0) + ' m od sceny', x1, H - 8);
  }

  function drawHist() {
    var c = setupCanvas(el.histCanvas, 190);
    var ctx = c.ctx, W = c.W, H = c.H;
    var padL = 8, padR = 8, padT = 10, padB = 24;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#070a0e';
    ctx.fillRect(0, 0, W, H);
    if (!analysis || !analysis.histogram.length) { return; }

    var bins = analysis.histogram;
    var maxPct = 0;
    bins.forEach(function (b) { if (b.pct > maxPct) { maxPct = b.pct; } });
    maxPct = Math.max(maxPct, 5);

    var x0 = padL, x1 = W - padR, y0 = padT, y1 = H - padB;
    var bw = (x1 - x0) / bins.length;
    var med = analysis.median;

    bins.forEach(function (b, i) {
      var h = (y1 - y0) * (b.pct / maxPct);
      var near = Math.abs(b.db + 0.5 - med) <= 3;
      ctx.fillStyle = near ? 'rgba(126,231,135,.85)' : 'rgba(79,140,255,.45)';
      ctx.fillRect(x0 + i * bw + 0.5, y1 - h, Math.max(bw - 1, 1), h);
    });

    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(148,163,184,.7)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var step = Math.max(1, Math.round(bins.length / 6));
    bins.forEach(function (b, i) {
      if (i % step === 0) { ctx.fillText(String(b.db), x0 + i * bw + bw / 2, y1 + 5); }
    });
  }

  /* ---------- wyniki ---------- */

  function renderResults() {
    if (!analysis) { return; }
    el.summary.textContent = Phys.summary(analysis);

    el.kpis.innerHTML = '';
    if (!analysis.ok) {
      el.kpis.appendChild(kpi('Brak źródeł', '—', 'dodaj co najmniej jedno', ''));
      el.srcResults.innerHTML = '';
      return;
    }

    var pct = analysis.coveragePct;
    var cls = pct >= 70 ? 'good' : (pct >= 50 ? 'warn' : 'bad');

    el.kpis.appendChild(kpi('SPL maks.', fmt(analysis.max, 0) + ' dB', 'szczyt w najgłośniejszym punkcie', ''));
    var covNote = '±6 dB: ' + fmt(analysis.coveragePct6, 0) + ' %';
    if (analysis.coverageDirectPct != null) {
      covNote = 'bez pogłosu: ' + fmt(analysis.coverageDirectPct, 0) + ' % · ' + covNote;
    } else {
      covNote = covNote + ' · ' + analysis.verdict;
    }
    el.kpis.appendChild(kpi('Pokrycie ±3 dB', fmt(pct, 0) + ' %', covNote, cls));
    el.kpis.appendChild(kpi('Różnica przód–tył', fmt(analysis.diffDb, 0) + ' dB',
      fmt(analysis.frontDb, 0) + ' → ' + fmt(analysis.backDb, 0) + ' dB',
      analysis.diffDb <= 6 ? 'good' : (analysis.diffDb <= 10 ? 'warn' : 'bad')));
    el.kpis.appendChild(kpi('Mediana', fmt(analysis.median, 0) + ' dB', 'połowa widowni powyżej', ''));
    if (analysis.minAt) {
      el.kpis.appendChild(kpi('Najcichszy punkt', fmt(analysis.min, 0) + ' dB', placeText(analysis.minAt), ''));
    }
    if (analysis.room && analysis.room.rt60 > 0 && analysis.room.revDb != null) {
      el.kpis.appendChild(kpi('Pole pogłosowe', fmt(analysis.room.revDb, 0) + ' dB',
        'RT60 ' + fmt(analysis.room.rt60, 1) + ' s · promień krytyczny '
        + fmt(analysis.room.rc, 1) + ' m', analysis.room.revDb > analysis.median ? 'warn' : ''));
    }

    el.srcResults.innerHTML = '';
    analysis.perSource.forEach(function (p) {
      var card = document.createElement('div');
      card.className = 'card-src';
      var h = document.createElement('h4');
      var dot = document.createElement('span');
      dot.className = 'dot ' + p.type;
      h.appendChild(dot);
      h.appendChild(document.createTextNode(p.name));
      var pill = document.createElement('span');
      pill.className = 'pill ' + (p.verdict === 'OK' ? 'ok' : (p.verdict === 'ciasno' ? 'warn' : 'bad'));
      pill.textContent = p.verdict;
      h.appendChild(pill);
      card.appendChild(h);

      var dl = document.createElement('dl');
      row(dl, 'Do końca widowni', fmt(p.distanceM, 1) + ' m');
      row(dl, 'Opóźnienie', fmt(p.delayMs, 1) + ' ms');
      row(dl, 'Wymagane @1 m', fmt(p.requiredSpl1m, 0) + ' dB');
      row(dl, 'Możliwe @1 m', fmt(p.maxSpl, 0) + ' dB');
      row(dl, 'Margines SPL', fmtSigned(p.splMargin) + ' dB');
      row(dl, 'Margines mocy', fmtSigned(p.ampMargin) + ' dB');
      row(dl, 'Sufit limittera', fmt(p.limiterCeiling, 0) + ' dB SPL');
      card.appendChild(dl);
      el.srcResults.appendChild(card);
    });
  }

  function kpi(label, value, note, cls) {
    var d = document.createElement('div');
    d.className = 'kpi ' + (cls || '');
    var a = document.createElement('div');
    a.className = 'k-label';
    a.textContent = label;
    var b = document.createElement('div');
    b.className = 'k-value';
    b.textContent = value;
    var c = document.createElement('div');
    c.className = 'k-note';
    c.textContent = note || '';
    d.appendChild(a); d.appendChild(b); d.appendChild(c);
    return d;
  }

  function row(dl, label, value) {
    var dt = document.createElement('dt');
    dt.textContent = label;
    var dd = document.createElement('dd');
    dd.textContent = value;
    dl.appendChild(dt); dl.appendChild(dd);
  }

  function placeText(pt) {
    var fromStage = pt.y - state.plan.stageDepth;
    var side = Math.abs(pt.x) < 0.6 ? 'na osi' : (fmt(Math.abs(pt.x), 0) + ' m ' + (pt.x < 0 ? 'w lewo' : 'w prawo'));
    return fmt(fromStage, 0) + ' m od sceny, ' + side;
  }

  /* ---------- źródła: lista ---------- */

  function renderSources() {
    el.sourceList.innerHTML = '';
    state.sources.forEach(function (s, index) {
      el.sourceList.appendChild(sourceCard(s, index));
    });
    el.srcCount.textContent = state.sources.length + ' z ' + MAX + ' źródeł na planie.';
    el.addSrc.disabled = state.sources.length >= MAX;
  }

  function sourceCard(s, index) {
    var det = document.createElement('details');
    det.className = 'src';
    det.dataset.idx = String(index);

    var sum = document.createElement('summary');
    var dot = document.createElement('span');
    dot.className = 'dot ' + s.type;
    var name = document.createElement('span');
    name.className = 'src-name';
    name.textContent = s.name;
    var meta = document.createElement('span');
    meta.className = 'src-meta';
    meta.textContent = metaText(s);
    sum.appendChild(dot); sum.appendChild(name); sum.appendChild(meta);
    det.appendChild(sum);

    var body = document.createElement('div');
    body.className = 'src-body';

    var grid = document.createElement('div');
    grid.className = 'fields';

    grid.appendChild(textField('Nazwa', s.name, function (v) {
      s.name = v || 'Źródło';
      name.textContent = s.name;
      update(false);
    }));

    grid.appendChild(selectField('Typ', Object.keys(Phys.TYPES).map(function (k) {
      return { value: k, label: Phys.TYPES[k].label };
    }), s.type, function (v) {
      s.type = v;
      var d = Phys.TYPES[v].defaults;
      s.hCov = d.hCov; s.vCov = d.vCov; s.maxSpl = d.maxSpl;
      s.powerRms = d.powerRms; s.ampPower = d.ampPower; s.z = d.z; s.tilt = d.tilt;
      dot.className = 'dot ' + s.type;
      renderSources();
      update(false);
    }));

    grid.appendChild(numField('x (m)', s.x, 0.25, function (v) { s.x = v; meta.textContent = metaText(s); update(false); }));
    grid.appendChild(numField('y (m)', s.y, 0.25, function (v) { s.y = v; meta.textContent = metaText(s); update(false); }));
    grid.appendChild(numField('Wysokość (m)', s.z, 0.1, function (v) { s.z = v; meta.textContent = metaText(s); update(false); }));
    grid.appendChild(numField('Kierunek (°)', s.aim, 5, function (v) { s.aim = v; update(false); }));
    grid.appendChild(numField('Tilt w dół (°)', s.tilt, 1, function (v) { s.tilt = v; update(false); }));
    grid.appendChild(numField('Pokrycie poziome (°)', s.hCov, 5, function (v) { s.hCov = Math.max(4, v); update(false); }));
    grid.appendChild(numField('Pokrycie pionowe (°)', s.vCov, 1, function (v) { s.vCov = Math.max(2, v); update(false); }));
    grid.appendChild(numField('SPL max @1 m (dB)', s.maxSpl, 1, function (v) { s.maxSpl = v; update(false); }));
    grid.appendChild(numField('Moc kolumny (W)', s.powerRms, 50, function (v) { s.powerRms = Math.max(1, v); update(false); }));
    grid.appendChild(numField('Moc wzmacniacza (W)', s.ampPower, 50, function (v) { s.ampPower = Math.max(1, v); update(false); }));

    body.appendChild(grid);

    var foot = document.createElement('div');
    foot.className = 'src-foot';

    var lab = document.createElement('label');
    lab.className = 'check';
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!s.delayAuto;
    cb.addEventListener('change', function () {
      s.delayAuto = cb.checked;
      delayInput.disabled = cb.checked;
      if (cb.checked) { s.delayMs = 0; }
      meta.textContent = metaText(s);
      update(false);
    });
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode('Opóźnienie auto (d/343)'));
    foot.appendChild(lab);

    var delayInput = numField('Ręcznie (ms)', s.delayMs, 0.5, function (v) { s.delayMs = v; update(false); }, true);
    delayInput.classList.add('inline-num');
    delayInput.querySelector('input').disabled = !!s.delayAuto;
    foot.appendChild(delayInput);

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small danger';
    del.textContent = 'Usuń';
    del.addEventListener('click', function () {
      state.sources.splice(index, 1);
      renderSources();
      update(false);
    });
    foot.appendChild(del);

    body.appendChild(foot);
    det.appendChild(body);
    return det;
  }

  function metaText(s) {
    return '· ' + fmt(s.x, 1) + ' / ' + fmt(s.y, 1) + ' m · ' + fmt(s.z, 1) + ' m · '
      + fmt(s.hCov, 0) + '° / ' + fmt(s.vCov, 0) + '°'
      + (s.delayAuto ? ' · delay auto' : '');
  }

  function textField(label, value, onChange) {
    var w = document.createElement('label');
    w.className = 'field';
    var sp = document.createElement('span');
    sp.textContent = label;
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.value = value;
    inp.addEventListener('input', function () { onChange(inp.value); });
    w.appendChild(sp); w.appendChild(inp);
    return w;
  }

  function numField(label, value, step, onChange, plain) {
    var w = document.createElement('label');
    w.className = 'field';
    var sp = document.createElement('span');
    sp.textContent = label;
    var inp = document.createElement('input');
    inp.type = 'number';
    inp.step = String(step);
    inp.value = value;
    inp.addEventListener('input', function () {
      if (inp.value === '') { return; }
      var v = parseFloat(inp.value);
      if (isFinite(v)) { onChange(v); }
    });
    inp.addEventListener('blur', function () { inp.value = value; });
    w.appendChild(sp); w.appendChild(inp);
    if (!plain) { w.dataset.kind = 'num'; }
    return w;
  }

  function selectField(label, options, value, onChange) {
    var w = document.createElement('label');
    w.className = 'field';
    var sp = document.createElement('span');
    sp.textContent = label;
    var sel = document.createElement('select');
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o.value;
      op.textContent = o.label;
      sel.appendChild(op);
    });
    sel.value = value;
    sel.addEventListener('change', function () { onChange(sel.value); });
    w.appendChild(sp); w.appendChild(sel);
    return w;
  }

  /* ---------- dodawanie źródeł ---------- */

  function addSource() {
    if (state.sources.length >= MAX) { return; }
    var item = Presets.libraryItem(el.libSel.value);
    var plan = state.plan;
    var y = plan.stageDepth + Math.min(1.5, plan.depth * 0.1);
    var s = Phys.normalizeSource({
      id: 's' + Date.now().toString(36),
      name: item.name,
      type: item.type,
      x: 0,
      y: Math.round(y * 2) / 2,
      z: item.z,
      aim: 0,
      tilt: item.tilt,
      hCov: item.hCov,
      vCov: item.vCov,
      maxSpl: item.maxSpl,
      powerRms: item.powerRms,
      ampPower: item.ampPower,
      delayAuto: item.key === 'delay'
    }, state.sources.length);
    state.sources.push(s);
    renderSources();
    update(false);
  }

  /* ---------- przeciąganie ---------- */

  function bindPlanDrag() {
    var cv = el.planCanvas;

    function pos(ev) {
      var r = cv.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }

    cv.addEventListener('pointerdown', function (ev) {
      var box = planBox();
      var T = transform(cv.clientWidth, cv.clientHeight, box.ext);
      var p = pos(ev);
      var best = -1, bestD = 22;
      state.sources.forEach(function (s, i) {
        var d = Math.hypot(T.X(s.x) - p.x, T.Y(s.y) - p.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best < 0) { return; }
      drag = { idx: best, T: T };
      cv.setPointerCapture(ev.pointerId);
      cv.classList.add('dragging');
      ev.preventDefault();
    });

    cv.addEventListener('pointermove', function (ev) {
      if (!drag) { return; }
      var p = pos(ev);
      var s = state.sources[drag.idx];
      var ext = drag.T;
      var nx = Math.round(ext.ix(p.x) * 4) / 4;
      var ny = Math.round(ext.iy(p.y) * 4) / 4;
      s.x = Phys.clamp(nx, -state.plan.widthFront, state.plan.widthFront);
      s.y = Phys.clamp(ny, 0, state.plan.stageDepth + state.plan.depth);
      schedulePlan();
      requestUpdate('drag');
    });

    function end(ev) {
      if (!drag) { return; }
      drag = null;
      cv.classList.remove('dragging');
      try { cv.releasePointerCapture(ev.pointerId); } catch (e) { /* ignorujemy */ }
      syncSourceInputs();
      update(false);
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  function syncSourceInputs() {
    var cards = el.sourceList.querySelectorAll('.src');
    state.sources.forEach(function (s, i) {
      var card = cards[i];
      if (!card) { return; }
      var meta = card.querySelector('.src-meta');
      if (meta) { meta.textContent = metaText(s); }
      var nums = card.querySelectorAll('.src-body > .fields > .field[data-kind="num"] input');
      if (nums[0]) { nums[0].value = s.x; }
      if (nums[1]) { nums[1].value = s.y; }
    });
  }

  /* ---------- główna pętla ---------- */

  var PRI = { drag: 1, fast: 2, full: 3 };
  var gridJob = null;
  var wantMode = null;
  var planPending = false;

  function requestUpdate(mode) {
    if (!wantMode || PRI[mode] > PRI[wantMode]) { wantMode = mode; }
    if (!gridJob) { kick(); }
  }

  function kick() {
    var mode = wantMode || 'full';
    wantMode = null;
    startJob(mode);
  }

  function startJob(mode) {
    var ext = Phys.planExtents(state.plan);
    var pw = Math.max(ext.x1 - ext.x0, 1);
    var ph = Math.max(ext.y1 - ext.y0, 1);
    var cols = Math.round(mode === 'full' ? (RES[state.quality] || RES.normal) : RES.fast);
    var rows = Math.round(cols * ph / pw);
    if (cols * rows > MAX_CELLS) {
      var k = Math.sqrt(MAX_CELLS / (cols * rows));
      cols = Math.round(cols * k);
      rows = Math.round(rows * k);
    }
    cols = Phys.clamp(cols, 24, 320);
    rows = Phys.clamp(rows, 24, 320);

    gridJob = {
      mode: mode,
      g: Phys.makeGrid(state, { cols: cols, rows: rows }),
      row: 0,
      t0: performance.now()
    };
    drawPlan();
    window.requestAnimationFrame(gridStep);
  }

  /* Siatka idzie porcjami po ~8 ms, więc przeglądarka nigdy nie staje na
   * dłużej niż jedną klatkę. W przeciwnym razie pierwsze wejście blokowało
   * wątek na kilkaset milisekund i psuło i płynność, i ocenę Lighthouse. */
  function gridStep() {
    var job = gridJob;
    if (!job) { return; }
    var g = job.g;
    var t0 = performance.now();
    var chunk = Math.max(1, Math.round(g.rows / 14));
    while (job.row < g.rows && performance.now() - t0 < 5) {
      var stop = Math.min(g.rows, job.row + chunk);
      Phys.gridRows(g, job.row, stop);
      job.row = stop;
    }
    if (job.row < g.rows) {
      window.requestAnimationFrame(gridStep);
      return;
    }
    finishJob(job);
  }

  function finishJob(job) {
    var g = Phys.finishGrid(job.g);
    grid = g;
    drawHeat();

    gridJob = null;
    if (wantMode) { kick(); }

    if (job.mode !== 'drag') {
      var t0 = performance.now();
      window.setTimeout(function () {
        analysis = Phys.analyze(state, { grid: g });
        renderResults();
        drawProfile();
        drawHist();
        el.timing.textContent = 'Siatka ' + g.cols + '×' + g.rows + ' w '
          + Math.round(performance.now() - t0) + ' ms.';
        save();
      }, 0);
    }
  }

  function schedulePlan() {
    if (planPending) { return; }
    planPending = true;
    window.requestAnimationFrame(function () {
      planPending = false;
      drawPlan();
    });
  }

  function update(mode) {
    requestUpdate(mode === true ? 'drag' : (mode === false ? 'full' : mode));
  }

  function onResize() {
    if (!analysis) { return; }
    drawPlan();
    drawHeat();
    drawProfile();
    drawHist();
  }

  /* ---------- eksport ---------- */

  function exportJson() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    download('symulator-' + slug(state.name) + '.json', blob);
    say('Zapisano JSON z konfiguracją.');
  }

  function importJson(ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        state = Phys.normalizeState(obj);
        syncInputs();
        renderSources();
        update(false);
        say('Wczytano konfigurację z pliku.');
      } catch (e) {
        say('Nie udało się wczytać pliku: to nie jest poprawny JSON.');
      }
      ev.target.value = '';
    };
    reader.readAsText(file);
  }

  function exportCsv() {
    if (!grid) { return; }
    var csv = Phys.gridToCsv(grid, state.plan);
    download('spl-' + slug(state.name) + '.csv', new Blob([csv], { type: 'text/csv' }));
    say('Zapisano CSV z siatką SPL.');
  }

  function exportPng() {
    if (!grid) { return; }
    var W = 1200, H = 900;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');

    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#e6edf3';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Symulator nagłośnienia', 40, 32);

    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(state.name + ' · ' + Phys.BANDS[state.band].label + ' · wzmocnienie '
      + fmtSigned0(state.gainDb) + ' dB', 40, 66);

    var area = { x: 40, y: 100, w: 760, h: 640 };
    var ext = grid.extents;
    var T = {
      X: function (x) { return area.x + (x - ext.x0) / (ext.x1 - ext.x0) * area.w; },
      Y: function (y) { return area.y + (y - ext.y0) / (ext.y1 - ext.y0) * area.h; },
      s: area.w / (ext.x1 - ext.x0)
    };

    ctx.fillStyle = '#070a0e';
    ctx.fillRect(area.x, area.y, area.w, area.h);
    paintGrid(ctx, T, area.w, area.h, grid);
    drawAudience(ctx, T, state.plan);
    drawStageOutline(ctx, T, state.plan);
    state.sources.forEach(function (s) { drawSource(ctx, T, s); });

    /* legenda */
    var lx = 830, ly = 110, lw = 26, lh = 300;
    var grad = ctx.createLinearGradient(0, ly + lh, 0, ly);
    STOPS.forEach(function (s) {
      grad.addColorStop(s[0], 'rgb(' + s[1] + ',' + s[2] + ',' + s[3] + ')');
    });
    ctx.fillStyle = grad;
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = 'rgba(230,237,243,.3)';
    ctx.strokeRect(lx + 0.5, ly + 0.5, lw, lh);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var rng = Math.max(grid.audMax - grid.audMin, 1);
    for (var i = 0; i <= 5; i++) {
      var v = grid.audMin + rng * (i / 5);
      var yy = ly + lh - lh * (i / 5);
      ctx.fillText(Math.round(v) + ' dB', lx + lw + 8, yy);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e6edf3';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Wynik', lx, 440);

    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    wrapText(ctx, Phys.summary(analysis), lx, 466, 320, 20);

    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#5b6b7c';
    ctx.fillText('szkrobol.github.io/symulator-naglosnienia · model w wolnej przestrzeni, bez odbić', 40, H - 34);

    cv.toBlob(function (blob) {
      download('spl-' + slug(state.name) + '.png', blob);
      say('Zapisano PNG z heatmapą i legendą.');
    }, 'image/png');
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    var words = String(text).split(' ');
    var line = '';
    var yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = words[i];
        yy += lineH;
      } else {
        line = test;
      }
    }
    if (line) { ctx.fillText(line, x, yy); }
  }

  function download(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  function slug(s) {
    return String(s || 'plan').toLowerCase()
      .replace(/[ąàáä]/g, 'a').replace(/[ćč]/g, 'c').replace(/[ęèéë]/g, 'e')
      .replace(/[ł]/g, 'l').replace(/[ńñ]/g, 'n').replace(/[óòö]/g, 'o')
      .replace(/[śš]/g, 's').replace(/[źżž]/g, 'z')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  }

  /* ---------- zapis lokalny ---------- */

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) { /* prywatny tryb przeglądarki — trudno, działamy dalej */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && obj.sources && obj.plan) { return Phys.normalizeState(obj); }
      }
    } catch (e) { /* ignorujemy */ }
    return Presets.get('klub');
  }

  /* ---------- drobiazgi ---------- */

  function fmt(v, d) {
    if (!isFinite(v)) { return '—'; }
    return v.toFixed(d).replace('.', ',');
  }

  function fmtSigned0(v) {
    if (!isFinite(v)) { return '—'; }
    var s = Math.round(v).toString().replace('.', ',');
    return (v > 0 ? '+' : '') + (v === 0 ? '0' : s.replace('-', '−'));
  }

  function fmtSigned(v) {
    if (!isFinite(v)) { return '—'; }
    var s = v.toFixed(1).replace('.', ',');
    return (v > 0 ? '+' : '') + s;
  }

  function say(msg) {
    el.status.textContent = msg;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
