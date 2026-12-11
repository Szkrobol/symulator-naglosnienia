/* physics.js — czysty model fizyczny symulatora nagłośnienia.
 * Bez DOM, bez zależności, bez build-stepu. Ładuje się i w przeglądarce (window.Phys),
 * i w Node (require) — dzięki temu testy nie potrzebują przeglądarki.
 *
 * Model: wolna przestrzeń, bez odbić od ścian i podłoża. Patrz BRIEF.md.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.Phys = api; }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SPEED_OF_SOUND = 343;          // m/s, 20 °C
  var RAD2DEG = 180 / Math.PI;
  var MAX_SOURCES = 8;
  var LN10_20 = Math.LN10 / 20;      // 10^(x/20) = exp(x * LN10_20)
  var FLOOR_POWER = 1e-30;

  /* Tłumienie powietrza w dB/km, ISO 9613-1, 20 °C, 50 % wilgotności względnej. */
  var OCTAVES = [
    { id: '63', hz: 63, label: '63 Hz', alpha: 0.12 },
    { id: '125', hz: 125, label: '125 Hz', alpha: 0.41 },
    { id: '250', hz: 250, label: '250 Hz', alpha: 1.04 },
    { id: '500', hz: 500, label: '500 Hz', alpha: 1.93 },
    { id: '1k', hz: 1000, label: '1 kHz', alpha: 3.70 },
    { id: '2k', hz: 2000, label: '2 kHz', alpha: 9.08 },
    { id: '4k', hz: 4000, label: '4 kHz', alpha: 22.9 },
    { id: '8k', hz: 8000, label: '8 kHz', alpha: 76.6 }
  ];
  var OCT = {};
  OCTAVES.forEach(function (o) { OCT[o.id] = o; });
  var ALL_BANDS = OCTAVES.map(function (o) { return o.id; });

  var BANDS = {
    full: { label: 'Pełne pasmo', ids: ALL_BANDS },
    low: { label: 'Niskie 63–250 Hz', ids: ['63', '125', '250'] },
    mid: { label: 'Średnie 500 Hz–1 kHz', ids: ['500', '1k'] },
    high: { label: 'Wysokie 2–8 kHz', ids: ['2k', '4k', '8k'] }
  };
  OCTAVES.forEach(function (o) { BANDS[o.id] = { label: o.label, ids: [o.id] }; });

  /* Widmowe kształty typów źródeł: dB względem poziomu szerokopasmowego, na oktawę.
   * Wartości orientacyjne dla typowych skrzyń (nie dane producenta). Normalizowane
   * przy pierwszym użyciu tak, żeby suma mocy pasm = 0 dB, czyli żeby SPL max
   * podany przez użytkownika był poziomem szerokopasmowym. */
  var TYPES = {
    point: {
      label: 'Kolumna punktowa',
      shape: { '63': -16, '125': -10, '250': -7, '500': -5, '1k': -5, '2k': -6, '4k': -9, '8k': -14 },
      defaults: { hCov: 90, vCov: 60, maxSpl: 128, powerRms: 400, ampPower: 600, z: 2.4, tilt: 5 }
    },
    line: {
      label: 'Line array',
      shape: { '63': -14, '125': -10, '250': -8, '500': -6, '1k': -5, '2k': -5.5, '4k': -7, '8k': -10 },
      defaults: { hCov: 110, vCov: 12, maxSpl: 140, powerRms: 2400, ampPower: 3200, z: 7, tilt: 8 }
    },
    sub: {
      label: 'Subbas',
      shape: { '63': 0, '125': 0, '250': -14, '500': -30, '1k': -45, '2k': -60, '4k': -70, '8k': -80 },
      defaults: { hCov: 360, vCov: 180, maxSpl: 132, powerRms: 800, ampPower: 1200, z: 0.4, tilt: 0 }
    },
    fill: {
      label: 'Front fill',
      shape: { '63': -20, '125': -12, '250': -8, '500': -5, '1k': -5, '2k': -6, '4k': -9, '8k': -15 },
      defaults: { hCov: 120, vCov: 50, maxSpl: 120, powerRms: 200, ampPower: 300, z: 1.2, tilt: 0 }
    }
  };

  /* Typy obiektów. Pogłos to wartość orientacyjna dla pustego obiektu z
   * publicznością — użytkownik może ją nadpisać, bo to on stoi w sali. */
  var VENUES = {
    plener:    { label: 'Plener, bez ścian',    indoor: false, height: 0,  rt60: 0 },
    klub:      { label: 'Klub / pub',           indoor: true,  height: 5,  rt60: 0.8 },
    sala:      { label: 'Sala koncertowa',      indoor: true,  height: 9,  rt60: 1.3 },
    hala:      { label: 'Hala sportowa',        indoor: true,  height: 14, rt60: 2.8 },
    kosciol:   { label: 'Kościół',              indoor: true,  height: 12, rt60: 3.2 },
    amfiteatr: { label: 'Amfiteatr, półotwarty', indoor: true, height: 10, rt60: 0.5 },
    studio:    { label: 'Studio / reżyserka',   indoor: true,  height: 4,  rt60: 0.3 }
  };

  /* Gatunek ustawia docelowy SPL i przechył widma. Przechył to dB dodane do
   * każdej oktawy względem typowego widma źródła, potem normalizowane do sumy
   * mocy 1 — dzięki temu SPL max @1 m dalej oznacza poziom szerokopasmowy. */
  var MUSIC = {
    rock:       { label: 'Rock / pop',            targetSpl: 102, tilt: [0, 0, 0, 0, 0, 0, 0, 0] },
    metal:      { label: 'Metal / hardcore',      targetSpl: 105, tilt: [3, 2, 1, 0, 0, -1, -2, -3] },
    elektronika:{ label: 'Elektronika / klub',    targetSpl: 105, tilt: [6, 5, 3, 1, -1, -3, -5, -7] },
    hiphop:     { label: 'Hip-hop / rap',         targetSpl: 103, tilt: [5, 4, 2, 0, -1, -2, -3, -4] },
    jazz:       { label: 'Jazz / akustyczna',     targetSpl: 95,  tilt: [-4, -2, 0, 1, 1, 1, 0, -1] },
    klasyczna:  { label: 'Klasyczna / orkiestra', targetSpl: 88,  tilt: [-6, -3, -1, 1, 2, 2, 1, 0] },
    folk:       { label: 'Folk / biesiada',       targetSpl: 96,  tilt: [-2, -1, 0, 1, 1, 0, 0, -1] },
    mowa:       { label: 'Mowa / konferencja',    targetSpl: 78,  tilt: [-8, -5, -1, 2, 4, 3, 1, 0] }
  };

  var SPEC_CACHE = {};

  function spectrumOf(src) {
    if (src && src.spectrum) { return src.spectrum; }
    var type = (src && TYPES[src.type]) ? src.type : 'point';
    if (SPEC_CACHE[type]) { return SPEC_CACHE[type]; }
    var shape = TYPES[type].shape;
    var sum = 0;
    ALL_BANDS.forEach(function (id) { sum += Math.pow(10, shape[id] / 10); });
    var norm = 10 * Math.log10(sum);
    var out = {};
    ALL_BANDS.forEach(function (id) { out[id] = shape[id] - norm; });
    SPEC_CACHE[type] = out;
    return out;
  }

  /* ---------- pomocnicze ---------- */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function normAngle(deg) {
    var v = deg % 360;
    if (v > 180) { v -= 360; }
    if (v < -180) { v += 360; }
    return v;
  }

  /* Tłumienie poza osią wiązki. Kąt pokrycia definiujemy w punktach −6 dB,
   * czyli na krawędzi wiązki tłumienie wynosi 6 dB, dalej rośnie kwadratowo. */
  function offAxis(angleDeg, coverageDeg) {
    if (!coverageDeg || coverageDeg <= 0) { return 0; }
    var half = coverageDeg / 2;
    var t = Math.abs(angleDeg) / half;
    return Math.min(6 * t * t, 40);
  }

  function airAbsorptionDb(bandId, distanceM) {
    var o = OCT[bandId];
    if (!o) { return 0; }
    return o.alpha * distanceM / 1000;
  }

  /* Spadek 20·log10(r) — źródło punktowe w wolnej przestrzeni. */
  function spreadingDb(r) {
    return 20 * Math.log10(Math.max(r, 1));
  }

  function delayForDistance(meters) {
    return meters / SPEED_OF_SOUND * 1000;
  }

  /* Waga koherencji między źródłami. 1 = pełna koherencja (suma amplitud),
   * 0 = brak koherencji (suma mocy). W trybie 'auto' maleje z częstotliwością,
   * bo przy krótkich falach drobne różnice dróg uśredniają się w paśmie oktawowym. */
  function coherenceWeight(hz, mode) {
    if (mode === 'coherent') { return 1; }
    if (mode === 'incoherent') { return 0; }
    var f0 = 250;
    return 1 / (1 + (hz * hz) / (f0 * f0));
  }

  /* ---------- geometria planu ---------- */

  /* Amfiteatr: rzędy są łukami wokół punktu za sceną. Promień dobierany z
   * głębokości, żeby krzywizna była widoczna, ale rzędy nie uciekały w łuk
   * półkola. Najszerszy rząd wyznacza kąt rozwarcia. */
  function arcRadius(plan) {
    return Math.max(25, (plan.depth || 10) * 1.6);
  }

  function arcHalfAngle(plan) {
    var back = plan.widthBack == null ? plan.widthFront : plan.widthBack;
    var r = arcRadius(plan) + (plan.depth || 0);
    return Math.asin(clamp((back / 2) / r, 0.02, 0.9));
  }

  function planExtents(plan) {
    if (plan.shape === 'arc') {
      var rad = arcRadius(plan) + plan.depth;
      var hw = rad * Math.sin(arcHalfAngle(plan));
      return { x0: -hw, x1: hw, y0: 0, y1: plan.stageDepth + plan.depth };
    }
    var w = Math.max(plan.widthFront, plan.widthBack || plan.widthFront);
    return { x0: -w / 2, x1: w / 2, y0: 0, y1: plan.stageDepth + plan.depth };
  }

  function audienceWidthAt(plan, y) {
    var back = plan.widthBack == null ? plan.widthFront : plan.widthBack;
    var t = clamp((y - plan.stageDepth) / (plan.depth || 1), 0, 1);
    return plan.widthFront + (back - plan.widthFront) * t;
  }

  function insideAudience(plan, x, y) {
    if (plan.shape === 'arc') {
      var cy = plan.stageDepth - arcRadius(plan);
      var d = Math.sqrt(x * x + (y - cy) * (y - cy));
      if (d < arcRadius(plan) - 0.01 || d > arcRadius(plan) + plan.depth) { return false; }
      return Math.abs(Math.atan2(x, y - cy)) <= arcHalfAngle(plan);
    }
    if (y < plan.stageDepth || y > plan.stageDepth + plan.depth) { return false; }
    return Math.abs(x) <= audienceWidthAt(plan, y) / 2;
  }

  /* ---------- akustyka pomieszczenia ---------- */

  /* Stała pomieszczenia R z czasu pogłosu (Sabine). R = 0 oznacza brak pola
   * pogłosowego: plener albo użytkownik wpisał 0. */
  function roomConstant(plan, venue) {
    if (!venue || !venue.indoor || !(venue.rt60 > 0)) { return 0; }
    var w = Math.max(plan.widthFront, plan.widthBack || plan.widthFront);
    var d = (plan.depth || 0) + (plan.stageDepth || 0);
    var h = Math.max(venue.height || 4, 2);
    var V = w * d * h;
    var S = 2 * (w * d + w * h + d * h);
    var A = 0.161 * V / venue.rt60;
    if (A >= S * 0.999) { return 0; }
    return S * A / (S - A);
  }

  /* Promień krytyczny dla źródła dookólnego: bliżej dominuje dźwięk bezpośredni. */
  function criticalDistance(roomR) {
    if (!(roomR > 0)) { return Infinity; }
    return 0.141 * Math.sqrt(roomR);
  }

  /* Geometria źródło → punkt: odległość, kąt poziomy i pionowy od osi. */
  function geometry(src, px, py, pz) {
    var dx = px - src.x, dy = py - src.y, dz = pz - src.z;
    var horiz = Math.sqrt(dx * dx + dy * dy);
    var r = Math.sqrt(horiz * horiz + dz * dz);
    if (r < 1) { r = 1; }
    var az = Math.atan2(dx, dy) * RAD2DEG;
    var el = Math.atan2(dz, Math.max(horiz, 1e-6)) * RAD2DEG;
    return {
      r: r,
      horiz: horiz,
      angH: normAngle(az - (src.aim || 0)),
      angV: el + (src.tilt || 0)
    };
  }

  /* ---------- opóźnienia ---------- */

  /* Efektywne opóźnienie każdego źródła. Gdy delayAuto, liczymy je z odległości
   * od najbliższego źródła głównego (nie-delay): d/343. Do tego ręczna korekta. */
  function effectiveDelays(state) {
    var srcs = state.sources;
    var out = new Array(srcs.length);
    var mains = srcs.filter(function (s) { return !s.delayAuto; });
    for (var i = 0; i < srcs.length; i++) {
      var s = srcs[i];
      if (!s.delayAuto) { out[i] = s.delayMs || 0; continue; }
      var best = Infinity;
      for (var j = 0; j < mains.length; j++) {
        var m = mains[j];
        if (m === s) { continue; }
        var d = Math.hypot(s.x - m.x, s.y - m.y);
        if (d < best) { best = d; }
      }
      var base = isFinite(best) ? delayForDistance(best) : 0;
      out[i] = base + (s.delayOffsetMs || 0);
    }
    return out;
  }

  /* ---------- przygotowanie obliczeń ---------- */

  /* Tabela cosinusa z interpolacją liniową. W pętli heatmapy liczymy setki tysięcy
   * cosinusów różnic faz; Math.cos jest tu wąskim gardłem, a błąd 1e-6 jest
   * bez znaczenia przy wyniku w dB. */
  var COS_N = 2048;
  var COS_T = new Float64Array(COS_N + 1);
  for (var _q = 0; _q <= COS_N; _q++) { COS_T[_q] = Math.cos(2 * Math.PI * _q / COS_N); }
  var COS_SCALE = COS_N / (2 * Math.PI);
  var COS_MASK = COS_N - 1;

  function fastCos(x) {
    var t = x * COS_SCALE;
    var k = Math.floor(t);
    var f = t - k;
    k = k & COS_MASK;
    var a = COS_T[k];
    return a + (COS_T[k + 1] - a) * f;
  }

  var INV_C = 1 / SPEED_OF_SOUND;
  var TWO_PI = 2 * Math.PI;
  var PRUNE_DB = 40;   // źródła poniżej tylu dB od najgłośniejszego w danej komórce pomijamy

  function prepare(state, bandKey, mode) {
    var key = BANDS[bandKey] ? bandKey : 'full';
    var ids = BANDS[key].ids;
    var nb = ids.length;
    var hz = new Float64Array(nb);
    var alpha = new Float64Array(nb);
    var gamma = new Float64Array(nb);
    for (var b = 0; b < nb; b++) {
      var o = OCT[ids[b]];
      hz[b] = o.hz;
      alpha[b] = o.alpha;
      gamma[b] = coherenceWeight(o.hz, mode || 'auto');
    }

    /* Przechył widma od gatunku, znormalizowany tak, żeby suma mocy pasm
     * została 1 — inaczej zmiana gatunku zmieniałaby szerokopasmowy SPL. */
    var music = MUSIC[state.music] || MUSIC.rock;
    var tiltById = {};
    var tiltSum = 0;
    var q;
    for (q = 0; q < OCTAVES.length; q++) {
      var tv = music.tilt[q];
      tiltById[OCTAVES[q].id] = tv;
      tiltSum += Math.pow(10, tv / 10);
    }
    var tiltNorm = 10 * Math.log10(tiltSum);
    for (q = 0; q < OCTAVES.length; q++) {
      tiltById[OCTAVES[q].id] -= tiltNorm;
    }

    var ns = Math.min(state.sources.length, MAX_SOURCES);
    var specFlat = new Float64Array(nb * ns);
    var sx = new Float64Array(ns), sy = new Float64Array(ns), sz = new Float64Array(ns);
    var aim = new Float64Array(ns), tilt = new Float64Array(ns);
    var invH = new Float64Array(ns), invV = new Float64Array(ns);
    var spl = new Float64Array(ns), dly = new Float64Array(ns);
    var delays = effectiveDelays(state);
    var gain = state.gainDb == null ? 0 : state.gainDb;

    for (var i = 0; i < ns; i++) {
      var s = state.sources[i];
      var spec = spectrumOf(s);
      sx[i] = s.x; sy[i] = s.y; sz[i] = s.z;
      aim[i] = s.aim || 0; tilt[i] = s.tilt || 0;
      var hc = s.hCov == null ? 90 : s.hCov;
      var vc = s.vCov == null ? 60 : s.vCov;
      invH[i] = hc > 0 ? 2 / hc : 0;
      invV[i] = vc > 0 ? 2 / vc : 0;
      spl[i] = s.maxSpl + gain;
      dly[i] = (delays[i] || 0) / 1000;
      for (b = 0; b < nb; b++) { specFlat[b * ns + i] = spec[ids[b]] + tiltById[ids[b]]; }
    }

    /* Pole pogłosowe zależy tylko od zestawu i sali, nie od punktu — liczymy je
     * raz. Lw = SPL@1 m + 11 dla źródła dookólnego, L_rev = Lw + 10log10(4/R). */
    var roomR = roomConstant(state.plan, state.venue);
    var revP = 0;
    if (roomR > 0 && ns > 0) {
      var add = 11 + 10 * Math.log10(4 / roomR);
      for (i = 0; i < ns; i++) {
        for (b = 0; b < nb; b++) {
          revP += Math.pow(10, (spl[i] + specFlat[b * ns + i] + add) / 10);
        }
      }
    }

    return {
      key: key, ids: ids, hz: hz, alpha: alpha, gamma: gamma, specFlat: specFlat,
      ns: ns, nb: nb, sx: sx, sy: sy, sz: sz, aim: aim, tilt: tilt,
      invH: invH, invV: invV, spl: spl, dly: dly,
      revP: revP, roomR: roomR
    };
  }

  /* Bufory wielokrotnego użytku — zero alokacji w pętli heatmapy. */
  var _R = new Float64Array(MAX_SOURCES);
  var _BASE = new Float64Array(MAX_SOURCES);
  var _PH = new Float64Array(MAX_SOURCES);
  var _L = new Float64Array(MAX_SOURCES);
  var _A = new Float64Array(MAX_SOURCES);
  var _PHA = new Float64Array(MAX_SOURCES);
  var _ACT = new Int32Array(MAX_SOURCES);

  /* SPL w punkcie dla przygotowanego zestawu pasm. Pętla jest rozpisana ręcznie
   * i bez alokacji, bo wykonuje się setki tysięcy razy przy rysowaniu heatmapy. */
  function evalPoint(state, prep, px, py, pz) {
    var ns = prep.ns;
    if (ns === 0) { return -Infinity; }

    var sx = prep.sx, sy = prep.sy, sz = prep.sz, aim = prep.aim, tilt = prep.tilt;
    var invH = prep.invH, invV = prep.invV, spl = prep.spl, dly = prep.dly;
    var i, b;

    for (i = 0; i < ns; i++) {
      var dx = px - sx[i], dy = py - sy[i], dz = pz - sz[i];
      var h2 = dx * dx + dy * dy;
      var h = Math.sqrt(h2);
      var r = Math.sqrt(h2 + dz * dz);
      if (r < 1) { r = 1; }
      var ah = Math.atan2(dx, dy) * RAD2DEG - aim[i];
      if (ah > 180) { ah -= 360; } else if (ah < -180) { ah += 360; }
      var av = Math.atan2(dz, h > 1e-6 ? h : 1e-6) * RAD2DEG + tilt[i];
      var th = ah * invH[i]; var oh = 6 * th * th; if (oh > 40) { oh = 40; }
      var tv = av * invV[i]; var ov = 6 * tv * tv; if (ov > 40) { ov = 40; }
      _R[i] = r;
      _BASE[i] = spl[i] - 20 * Math.log10(r) - oh - ov;
      _PH[i] = r * INV_C + dly[i];
    }

    var nb = prep.nb;
    var specFlat = prep.specFlat;
    var totalP = 0;

    for (b = 0; b < nb; b++) {
      var al = prep.alpha[b];
      var gm = prep.gamma[b];
      var base = b * ns;
      var maxL = -Infinity;
      for (i = 0; i < ns; i++) {
        var L = _BASE[i] + specFlat[base + i] - al * _R[i] * 0.001;
        _L[i] = L;
        if (L > maxL) { maxL = L; }
      }
      var lim = maxL - PRUNE_DB;
      var sum = 0;
      var cnt = 0;
      for (i = 0; i < ns; i++) {
        if (_L[i] < lim) { continue; }
        var A = Math.exp(_L[i] * LN10_20);
        _A[i] = A;
        _ACT[cnt++] = i;
        sum += A * A;
      }
      if (gm > 0.02 && cnt > 1) {
        var w = TWO_PI * prep.hz[b];
        for (i = 0; i < ns; i++) { _PHA[i] = w * _PH[i]; }
        for (var a1 = 0; a1 < cnt; a1++) {
          var ia = _ACT[a1], Aa = _A[ia], pa = _PHA[ia];
          for (var a2 = a1 + 1; a2 < cnt; a2++) {
            var ib = _ACT[a2];
            sum += 2 * Aa * _A[ib] * gm * fastCos(pa - _PHA[ib]);
          }
        }
      }
      if (sum < FLOOR_POWER) { sum = FLOOR_POWER; }
      totalP += sum;
    }
    if (prep.revP > 0) { totalP += prep.revP; }
    if (totalP < FLOOR_POWER) { totalP = FLOOR_POWER; }
    return 10 * Math.log10(totalP);
  }

  /* Wygodny skrót: SPL w punkcie bez ręcznego prepare(). */
  function splAt(state, x, y, bandKey, mode, z) {
    var prep = prepare(state, bandKey || state.band, mode || state.mode);
    var zz = z == null ? state.plan.earHeight : z;
    return evalPoint(state, prep, x, y, zz);
  }

  /* ---------- siatka heatmapy ---------- */

  /* Siatka liczy się w kawałkach, żeby nie blokować przeglądarki na kilkaset
   * milisekund. makeGrid() przygotowuje kontekst, gridRows() dolicza wiersze. */
  function makeGrid(state, opts) {
    opts = opts || {};
    var plan = state.plan;
    var ext = planExtents(plan);
    var cols = Math.max(2, Math.round(opts.cols || 160));
    var rows = Math.max(2, Math.round(opts.rows || 100));
    return {
      state: state,
      prep: prepare(state, opts.band || state.band, opts.mode || state.mode),
      cols: cols,
      rows: rows,
      extents: ext,
      z: plan.earHeight,
      plan: plan,
      data: new Float32Array(cols * rows),
      min: Infinity,
      max: -Infinity,
      audMin: Infinity,
      audMax: -Infinity,
      filled: 0
    };
  }

  function gridRows(g, r0, r1) {
    var ext = g.extents;
    var dx = (ext.x1 - ext.x0) / (g.cols - 1);
    var dy = (ext.y1 - ext.y0) / (g.rows - 1);
    var data = g.data;
    var min = g.min, max = g.max, aMin = g.audMin, aMax = g.audMax;
    var k = r0 * g.cols;
    for (var r = r0; r < r1; r++) {
      var py = ext.y0 + dy * r;
      for (var c = 0; c < g.cols; c++) {
        var px = ext.x0 + dx * c;
        var v = evalPoint(g.state, g.prep, px, py, g.z);
        data[k++] = v;
        if (v < min) { min = v; }
        if (v > max) { max = v; }
        if (insideAudience(g.plan, px, py)) {
          if (v < aMin) { aMin = v; }
          if (v > aMax) { aMax = v; }
        }
      }
    }
    g.min = min; g.max = max; g.audMin = aMin; g.audMax = aMax;
    if (r1 > g.filled) { g.filled = r1; }
    return g;
  }

  function finishGrid(g) {
    if (!isFinite(g.min)) { g.min = 0; g.max = 1; }
    if (!isFinite(g.audMin)) { g.audMin = g.min; g.audMax = g.max; }
    if (g.audMax - g.audMin < 1) { g.audMax = g.audMin + 1; }
    return g;
  }

  /* Cała siatka naraz — dla testów i eksportu. */
  function computeGrid(state, opts) {
    var g = makeGrid(state, opts);
    gridRows(g, 0, g.rows);
    return finishGrid(g);
  }

  /* ---------- analiza widowni ---------- */

  function median(sorted) {
    var n = sorted.length;
    if (!n) { return NaN; }
    return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  }

  /* Statystyki widowni. Domyślnie liczy własną siatkę, ale można podać gotową —
   * aplikacja przekazuje tę samą, którą właśnie narysowała, żeby nie liczyć
   * tych samych punktów dwa razy. */
  function analyze(state, opts) {
    opts = opts || {};
    var g = opts.grid || computeGrid(state, { cols: opts.cols || 48, rows: opts.rows || 36 });
    var plan = state.plan;
    var z = plan.earHeight;
    var ext = g.extents;
    var dx = (ext.x1 - ext.x0) / (g.cols - 1);
    var dy = (ext.y1 - ext.y0) / (g.rows - 1);

    var vals = [];
    var direct = [];
    var revP = g.prep.revP || 0;
    var front = [];
    var back = [];
    var minV = Infinity, maxV = -Infinity;
    var minAt = null, maxAt = null;
    var r, c, i, v, px, py;
    /* Przy gęstej siatce statystyki liczymy co drugą linię — na pokrycie
     * i medianę to nie wpływa, a sortowanie maleje czterokrotnie. */
    var step = (g.cols > 90 || g.rows > 90) ? 2 : 1;

    for (r = 0; r < g.rows; r += step) {
      py = ext.y0 + dy * r;
      var rowVals = [];
      for (c = 0; c < g.cols; c += step) {
        px = ext.x0 + dx * c;
        if (!insideAudience(plan, px, py)) { continue; }
        v = g.data[r * g.cols + c];
        if (!isFinite(v)) { continue; }
        rowVals.push(v);
        if (revP > 0) {
          var pd = Math.pow(10, v / 10) - revP;
          if (pd > 0) { direct.push(10 * Math.log10(pd)); }
        }
        if (v < minV) { minV = v; minAt = { x: px, y: py }; }
        if (v > maxV) { maxV = v; maxAt = { x: px, y: py }; }
      }
      if (rowVals.length) {
        if (!front.length) { front = rowVals.slice(); }
        back = rowVals.slice();
        for (i = 0; i < rowVals.length; i++) { vals.push(rowVals[i]); }
      }
    }

    var empty = {
      count: 0, min: NaN, max: NaN, median: NaN, mean: NaN,
      coveragePct: 0, coveragePct6: 0, coverageDirectPct: null, minAt: null, maxAt: null,
      frontDb: NaN, backDb: NaN, diffDb: NaN, verdict: 'brak danych',
      profile: [], histogram: [], perSource: [], recommendation: { needed: false },
      uniformity: NaN, ok: false
    };
    if (!vals.length) { return empty; }

    var sorted = vals.slice().sort(function (a, b) { return a - b; });
    var med = median(sorted);
    var sum = 0;
    var within = 0;
    var within6 = 0;
    for (i = 0; i < vals.length; i++) {
      sum += vals[i];
      if (Math.abs(vals[i] - med) <= 3) { within++; }
      if (Math.abs(vals[i] - med) <= 6) { within6++; }
    }
    var mean = sum / vals.length;

    /* Mediana rzędu, nie średnia: skraje widowni bywają poza wiązką i średnia
     * zaniżałaby cały rząd przez samą geometrię, a nie przez poziom. */
    var frontDb = median(front.slice().sort(function (a, b) { return a - b; }));
    var backDb = median(back.slice().sort(function (a, b) { return a - b; }));
    var diff = Math.abs(frontDb - backDb);
    var pct = within / vals.length * 100;
    var pct6 = within6 / vals.length * 100;
    var verdict = pct >= 70 ? 'równomierne' : (pct >= 50 ? 'do poprawy' : 'nierówne');

    /* Pokrycie samego dźwięku bezpośredniego — to ono zależy od ustawienia
     * kolumn. W sali pole pogłosowe wyrównuje całość, więc bez tego liczby
     * „100 %" nie mówią nic o tym, czy zestaw jest dobrze wycelowany. */
    var pctDirect = null;
    if (direct.length) {
      var ds = direct.slice().sort(function (a, b) { return a - b; });
      var dm = median(ds);
      var dw = 0;
      for (i = 0; i < ds.length; i++) { if (Math.abs(ds[i] - dm) <= 3) { dw++; } }
      pctDirect = dw / ds.length * 100;
    }

    var ya = plan.stageDepth;
    var yb = plan.stageDepth + plan.depth;

    /* Profil wzdłuż osi widowni, od pierwszego do ostatniego rzędu. */
    var profile = [];
    var steps = 64;
    for (i = 0; i <= steps; i++) {
      var pyy = ya + (yb - ya) * (i / steps);
      profile.push({ y: pyy, x: 0, db: evalPoint(state, g.prep, 0, pyy, z) });
    }

    /* Histogram rozkładu SPL na widowni, kosze 1 dB. */
    var lo = Math.floor(sorted[0]);
    var hi = Math.ceil(sorted[sorted.length - 1]);
    if (hi - lo < 4) { hi = lo + 4; }
    if (hi - lo > 40) { hi = lo + 40; }
    var bins = [];
    for (var bdb = lo; bdb < hi; bdb++) { bins.push({ db: bdb, count: 0, pct: 0 }); }
    for (i = 0; i < vals.length; i++) {
      var bi = Math.floor(vals[i]) - lo;
      if (bi < 0) { bi = 0; }
      if (bi >= bins.length) { bi = bins.length - 1; }
      bins[bi].count++;
    }
    bins.forEach(function (b) { b.pct = b.count / vals.length * 100; });

    /* Zalecenie delay: tylko dla głębokiej widowni, w której tył jest wyraźnie
     * cichszy. Punkt odniesienia to miejsce, gdzie główne źródła zaczynają
     * pokrywać widownię (na osi, w granicach 6 dB od maksimum). */
    var peak = -Infinity;
    for (i = 0; i < profile.length; i++) { if (profile[i].db > peak) { peak = profile[i].db; } }
    var startIdx = 0;
    for (i = 0; i < profile.length; i++) {
      if (profile[i].db >= peak - 6) { startIdx = i; break; }
    }
    var startDb = profile[startIdx].db;
    var endDb = profile[profile.length - 1].db;
    var drop = startDb - endDb;

    var recommendation = {
      needed: false, distanceM: 0, delayMs: 0, dropDb: drop,
      fromM: profile[startIdx].y - ya
    };
    if (diff > 6 && plan.depth >= 20) {
      var target = frontDb - 6;
      var hit = null;
      for (i = 0; i < profile.length; i++) {
        if (profile[i].db <= target) { hit = profile[i]; break; }
      }
      var dist = hit ? (hit.y - ya) : plan.depth * 0.65;
      dist = clamp(dist, plan.depth * 0.3, plan.depth - 2);
      recommendation = {
        needed: true,
        distanceM: dist,
        delayMs: delayForDistance(dist),
        dropDb: drop,
        fromM: profile[startIdx].y - ya
      };
    }

    var roomR = g.prep.roomR || 0;
    var room = {
      R: roomR,
      rc: criticalDistance(roomR),
      rt60: (state.venue && state.venue.indoor) ? state.venue.rt60 : 0,
      revDb: g.prep.revP > 0 ? 10 * Math.log10(g.prep.revP) : null
    };

    return {
      count: vals.length,
      room: room,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      median: med,
      mean: mean,
      uniformity: sorted[sorted.length - 1] - sorted[0],
      coveragePct: pct,
      coveragePct6: pct6,
      coverageDirectPct: pctDirect,
      minAt: minAt,
      maxAt: maxAt,
      frontDb: frontDb,
      backDb: backDb,
      diffDb: diff,
      verdict: verdict,
      profile: profile,
      histogram: bins,
      perSource: headroom(state, g.prep, backDb),
      recommendation: recommendation,
      ok: true
    };
  }

  function meanOf(arr) {
    if (!arr.length) { return NaN; }
    var s = 0;
    for (var i = 0; i < arr.length; i++) { s += arr[i]; }
    return s / arr.length;
  }

  /* Headroom per źródło: ile musi wyprodukować na 1 m, żeby trafić w SPL docelowy
   * w ostatnim rzędzie, ile może, i ile zostaje z mocy wzmacniacza. */
  function headroom(state, prep, backDb) {
    var plan = state.plan;
    var z = plan.earHeight;
    var targetY = plan.stageDepth + plan.depth - 1;
    var target = isFinite(backDb) ? backDb : (state.targetSpl || 100);
    var out = [];

    for (var i = 0; i < state.sources.length; i++) {
      var s = state.sources[i];
      var g = geometry(s, 0, targetY, z);
      var loss = spreadingDb(g.r)
        + offAxis(g.angH, s.hCov == null ? 90 : s.hCov)
        + offAxis(g.angV, s.vCov == null ? 60 : s.vCov)
        + airAbsorptionDb('1k', g.r);
      var required1m = target + loss;
      var splMargin = s.maxSpl - required1m;

      var pRms = s.powerRms || 0;
      var pAmp = s.ampPower || 0;
      var ampMargin = (pRms > 0 && pAmp > 0) ? 10 * Math.log10(pAmp / pRms) : 0;

      var verdict;
      if (splMargin < 0) { verdict = 'za mało SPL'; }
      else if (splMargin < 3) { verdict = 'ciasno'; }
      else if (ampMargin < 0) { verdict = 'za mało mocy'; }
      else if (ampMargin < 3) { verdict = 'ciasno'; }
      else { verdict = 'OK'; }

      out.push({
        id: s.id,
        name: s.name,
        type: s.type,
        distanceM: g.r,
        delayMs: (prep.dly[i] || 0) * 1000,
        requiredSpl1m: required1m,
        maxSpl: s.maxSpl,
        splMargin: splMargin,
        ampMargin: ampMargin,
        limiterCeiling: s.maxSpl - 3,
        verdict: verdict
      });
    }
    return out;
  }

  /* ---------- podsumowanie słowne ---------- */

  function summary(a) {
    if (!a || !a.ok) { return 'Brak źródeł. Dodaj co najmniej jedno źródło, żeby zobaczyć wynik.'; }
    var parts = [];
    parts.push('W pierwszym rzędzie ' + a.frontDb.toFixed(0) + ' dB, w ostatnim '
      + a.backDb.toFixed(0) + ' dB, różnica ' + a.diffDb.toFixed(0) + ' dB.');
    if (a.room && a.room.rt60 > 0 && a.room.revDb != null) {
      parts.push('Pomieszczenie o pogłosie ' + a.room.rt60.toFixed(1).replace('.', ',')
        + ' s daje pole pogłosowe ' + a.room.revDb.toFixed(0)
        + ' dB, a promień krytyczny wypada na ' + a.room.rc.toFixed(1).replace('.', ',')
        + ' m — dalej poziom się wyrównuje, ale zrozumiałość spada.');
    }
    if (a.recommendation.needed) {
      parts.push('Zalecany delay na ' + a.recommendation.distanceM.toFixed(0)
        + ' m od sceny, opóźnienie ' + a.recommendation.delayMs.toFixed(1)
        + ' ms — tył jest o ' + a.diffDb.toFixed(0) + ' dB cichszy od przodu.');
    } else {
      parts.push('Delay nie jest potrzebny przy tej głębokości widowni.');
    }
    if (a.coverageDirectPct != null && a.coveragePct - a.coverageDirectPct > 10) {
      parts.push('Całość mieści się w ±3 dB na ' + a.coveragePct.toFixed(0)
        + ' % widowni, ale sam dźwięk bezpośredni tylko na ' + a.coverageDirectPct.toFixed(0)
        + ' % — resztę wyrównuje pogłos, nie ustawienie kolumn.');
    } else {
      parts.push('W przedziale ±3 dB od mediany mieści się ' + a.coveragePct.toFixed(0)
        + ' % widowni (' + a.verdict + ').');
    }
    return parts.join(' ');
  }

  /* ---------- eksport ---------- */

  function gridToCsv(grid, plan) {
    var lines = ['x_m;y_m;spl_db'];
    var ext = grid.extents;
    var dx = (ext.x1 - ext.x0) / (grid.cols - 1);
    var dy = (ext.y1 - ext.y0) / (grid.rows - 1);
    for (var r = 0; r < grid.rows; r++) {
      var y = ext.y0 + dy * r;
      for (var c = 0; c < grid.cols; c++) {
        var x = ext.x0 + dx * c;
        var v = grid.data[r * grid.cols + c];
        lines.push(x.toFixed(2) + ';' + y.toFixed(2) + ';' + (isFinite(v) ? v.toFixed(1) : ''));
      }
    }
    return lines.join('\n');
  }

  /* ---------- stan domyślny ---------- */

  function normalizePlan(plan) {
    plan = plan || {};
    return {
      widthFront: num(plan.widthFront, 12),
      widthBack: num(plan.widthBack, num(plan.widthFront, 12)),
      depth: num(plan.depth, 10),
      stageDepth: num(plan.stageDepth, 4),
      earHeight: num(plan.earHeight, 1.6),
      shape: plan.shape === 'arc' ? 'arc' : 'trap'
    };
  }

  function num(v, d) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : d;
  }

  function normalizeSource(s, index) {
    var type = TYPES[s.type] ? s.type : 'point';
    var def = TYPES[type].defaults;
    return {
      id: s.id || ('s' + (index + 1)),
      name: s.name || (TYPES[type].label + ' ' + (index + 1)),
      type: type,
      x: num(s.x, 0),
      y: num(s.y, 2),
      z: num(s.z, def.z),
      aim: num(s.aim, 0),
      tilt: num(s.tilt, def.tilt),
      hCov: num(s.hCov, def.hCov),
      vCov: num(s.vCov, def.vCov),
      maxSpl: num(s.maxSpl, def.maxSpl),
      powerRms: num(s.powerRms, def.powerRms),
      ampPower: num(s.ampPower, def.ampPower),
      delayMs: num(s.delayMs, 0),
      delayAuto: !!s.delayAuto,
      delayOffsetMs: num(s.delayOffsetMs, 0)
    };
  }

  function normalizeVenue(v) {
    v = v || {};
    var type = VENUES[v.type] ? v.type : 'plener';
    var def = VENUES[type];
    return {
      type: type,
      indoor: def.indoor,
      height: clamp(num(v.height, def.height), 2, 40),
      rt60: clamp(num(v.rt60, def.rt60), 0, 12)
    };
  }

  function normalizeState(state) {
    state = state || {};
    var sources = (state.sources || []).slice(0, MAX_SOURCES).map(normalizeSource);
    var music = MUSIC[state.music] ? state.music : 'rock';
    var venue = normalizeVenue(state.venue);
    return {
      name: state.name || 'Konfiguracja',
      plan: normalizePlan(state.plan),
      venue: venue,
      music: music,
      targetSpl: num(state.targetSpl, MUSIC[music].targetSpl),
      gainDb: clamp(num(state.gainDb, -12), -60, 0),
      band: BANDS[state.band] ? state.band : 'full',
      mode: (state.mode === 'coherent' || state.mode === 'incoherent') ? state.mode : 'auto',
      quality: (state.quality === 'fast' || state.quality === 'exact') ? state.quality : 'normal',
      sources: sources
    };
  }

  return {
    SPEED_OF_SOUND: SPEED_OF_SOUND,
    MAX_SOURCES: MAX_SOURCES,
    OCTAVES: OCTAVES,
    ALL_BANDS: ALL_BANDS,
    BANDS: BANDS,
    TYPES: TYPES,
    VENUES: VENUES,
    MUSIC: MUSIC,
    roomConstant: roomConstant,
    normalizeVenue: normalizeVenue,
    criticalDistance: criticalDistance,
    arcRadius: arcRadius,
    arcHalfAngle: arcHalfAngle,
    insideAudience: insideAudience,
    planExtents: planExtents,
    spectrumOf: spectrumOf,
    clamp: clamp,
    normAngle: normAngle,
    offAxis: offAxis,
    airAbsorptionDb: airAbsorptionDb,
    spreadingDb: spreadingDb,
    delayForDistance: delayForDistance,
    coherenceWeight: coherenceWeight,
    planExtents: planExtents,
    audienceWidthAt: audienceWidthAt,
    insideAudience: insideAudience,
    geometry: geometry,
    effectiveDelays: effectiveDelays,
    prepare: prepare,
    evalPoint: evalPoint,
    splAt: splAt,
    computeGrid: computeGrid,
    makeGrid: makeGrid,
    gridRows: gridRows,
    finishGrid: finishGrid,
    analyze: analyze,
    summary: summary,
    headroom: headroom,
    gridToCsv: gridToCsv,
    normalizePlan: normalizePlan,
    normalizeSource: normalizeSource,
    normalizeState: normalizeState
  };
}));
