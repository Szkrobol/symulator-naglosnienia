#!/usr/bin/env node
/* tests/run.js — runner bez zależności. Uruchomienie: node tests/run.js */
'use strict';

var Phys = require('../src/physics.js');
var presets = require('../src/presets.js');

var passed = 0;
var failed = 0;
var failures = [];
var group = '';

function describe(name) {
  group = name;
  console.log('\n' + name);
}

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  \u2713 ' + name);
  } catch (err) {
    failed++;
    failures.push({ group: group, name: name, error: err });
    console.log('  \u2717 ' + name + '\n      ' + err.message);
  }
}

function assert(cond, msg) {
  if (!cond) { throw new Error(msg || 'asercja nie przeszła'); }
}

function close(actual, expected, tol, msg) {
  var t = tol == null ? 0.01 : tol;
  if (!isFinite(actual) || Math.abs(actual - expected) > t) {
    throw new Error((msg || 'wartość') + ': oczekiwano ' + expected + ' ±' + t + ', jest ' + actual);
  }
}

/* Stan testowy: jedno źródło dokładnie na osi, żeby wyizolować spadek i tłumienie. */
function single(overrides) {
  var s = Phys.normalizeSource(Object.assign({
    id: 't1', name: 'Test', type: 'point',
    x: 0, y: 0, z: 1.6, aim: 0, tilt: 0,
    hCov: 360, vCov: 180, maxSpl: 120, powerRms: 100, ampPower: 200
  }, overrides || {}), 0);
  return Phys.normalizeState({
    plan: { widthFront: 40, widthBack: 40, depth: 40, stageDepth: 0, earHeight: 1.6 },
    sources: [s]
  });
}

/* ---------- fizyka: spadek, sumowanie, opóźnienie ---------- */

describe('Fizyka podstawowa');

test('podwojenie odległości daje −6,02 dB', function () {
  var st = single();
  var a = Phys.splAt(st, 0, 10, '63', 'incoherent');
  var b = Phys.splAt(st, 0, 20, '63', 'incoherent');
  close(a - b, 6.0206, 0.02, 'różnica 10 m → 20 m');
});

test('ćwiartka odległości daje +12,04 dB', function () {
  var st = single();
  var a = Phys.splAt(st, 0, 40, '63', 'incoherent');
  var b = Phys.splAt(st, 0, 10, '63', 'incoherent');
  close(b - a, 12.0412, 0.03, 'różnica 40 m → 10 m');
});

test('dwa źródła koherentne sumują się +6 dB', function () {
  var s = { id: 'a', name: 'A', type: 'point', x: 0, y: 0, z: 1.6, aim: 0, tilt: 0,
    hCov: 360, vCov: 180, maxSpl: 120, powerRms: 100, ampPower: 200 };
  var one = Phys.normalizeState({
    plan: { widthFront: 40, widthBack: 40, depth: 40, stageDepth: 0, earHeight: 1.6 },
    sources: [s]
  });
  var two = Phys.normalizeState({
    plan: one.plan,
    sources: [s, Object.assign({}, s, { id: 'b', name: 'B' })]
  });
  var l1 = Phys.splAt(one, 0, 12, '1k', 'coherent');
  var l2 = Phys.splAt(two, 0, 12, '1k', 'coherent');
  close(l2 - l1, 6.0206, 0.05, 'suma koherentna');
});

test('dwa źródła niekoherentne sumują się +3 dB', function () {
  var s = { id: 'a', name: 'A', type: 'point', x: 0, y: 0, z: 1.6, aim: 0, tilt: 0,
    hCov: 360, vCov: 180, maxSpl: 120, powerRms: 100, ampPower: 200 };
  var one = Phys.normalizeState({
    plan: { widthFront: 40, widthBack: 40, depth: 40, stageDepth: 0, earHeight: 1.6 },
    sources: [s]
  });
  var two = Phys.normalizeState({
    plan: one.plan,
    sources: [s, Object.assign({}, s, { id: 'b', name: 'B' })]
  });
  var l1 = Phys.splAt(one, 0, 12, '1k', 'incoherent');
  var l2 = Phys.splAt(two, 0, 12, '1k', 'incoherent');
  close(l2 - l1, 3.0103, 0.05, 'suma niekoherentna');
});

test('10 m odległości to 29,2 ms opóźnienia', function () {
  close(Phys.delayForDistance(10), 29.15, 0.05, 'delay 10 m');
});

test('34,3 m to 100 ms opóźnienia', function () {
  close(Phys.delayForDistance(34.3), 100, 0.1, 'delay 34,3 m');
});

test('tłumienie powietrza rośnie z odległością i częstotliwością', function () {
  var a63 = Phys.airAbsorptionDb('63', 50);
  var a8k = Phys.airAbsorptionDb('8k', 50);
  assert(a8k > a63, '8 kHz powinno tłumić mocniej niż 63 Hz');
  assert(Phys.airAbsorptionDb('1k', 100) > Phys.airAbsorptionDb('1k', 50), 'dłuższy dystans = większe tłumienie');
});

test('8 kHz traci ok. 3,8 dB na 50 m', function () {
  close(Phys.airAbsorptionDb('8k', 50), 76.6 * 0.05, 0.05, 'tłumienie 8 kHz / 50 m');
});

/* ---------- kierunkowość ---------- */

describe('Kierunkowość');

test('na osi brak tłumienia', function () {
  close(Phys.offAxis(0, 90), 0, 0.001, 'oś');
});

test('krawędź wiązki to −6 dB', function () {
  close(Phys.offAxis(45, 90), 6, 0.001, 'krawędź ±45° przy pokryciu 90°');
});

test('poza wiązką tłumienie rośnie kwadratowo i jest ograniczone', function () {
  close(Phys.offAxis(90, 90), 24, 0.001, 'dwa razy poza krawędzią');
  close(Phys.offAxis(180, 90), 40, 0.001, 'limit 40 dB');
});

test('pokrycie 360° nie tłumi w poziomie', function () {
  assert(Phys.offAxis(90, 360) < 2, 'omni nie powinno tłumić mocno na boki');
});

/* ---------- widmo i normalizacja ---------- */

describe('Widmo źródeł');

test('suma mocy pasm = 0 dB względem SPL szerokopasmowego', function () {
  ['point', 'line', 'sub', 'fill'].forEach(function (type) {
    var spec = Phys.spectrumOf({ type: type });
    var sum = 0;
    Phys.ALL_BANDS.forEach(function (id) { sum += Math.pow(10, spec[id] / 10); });
    close(10 * Math.log10(sum), 0, 0.001, 'normalizacja ' + type);
  });
});

test('subbas ma energie w pasmach niskich, nie w wysokich', function () {
  var spec = Phys.spectrumOf({ type: 'sub' });
  assert(spec['63'] > spec['2k'] + 40, 'sub powinien być skupiony na dole');
});

test('kolumna punktowa ma sensowny balans góra/dół', function () {
  var spec = Phys.spectrumOf({ type: 'point' });
  assert(spec['1k'] > spec['8k'], 'skraje pasma są cichsze niż środek');
});

/* ---------- geometria planu ---------- */

describe('Geometria');

test('szerokość widowni interpoluje się przy trapezie', function () {
  var plan = Phys.normalizePlan({ widthFront: 10, widthBack: 20, depth: 10, stageDepth: 5 });
  close(Phys.audienceWidthAt(plan, 5), 10, 0.001, 'przód');
  close(Phys.audienceWidthAt(plan, 10), 15, 0.001, 'środek');
  close(Phys.audienceWidthAt(plan, 15), 20, 0.001, 'tył');
});

test('punkt poza widownią jest odrzucany', function () {
  var plan = Phys.normalizePlan({ widthFront: 10, widthBack: 10, depth: 10, stageDepth: 5 });
  assert(Phys.insideAudience(plan, 0, 10), 'środek widowni');
  assert(!Phys.insideAudience(plan, 6, 10), 'za szeroko');
  assert(!Phys.insideAudience(plan, 0, 4), 'na scenie');
  assert(!Phys.insideAudience(plan, 0, 16), 'za widownią');
});

test('kąt poziomy jest liczony od kierunku źródła', function () {
  var src = { x: 0, y: 0, z: 2, aim: 0, tilt: 0 };
  close(Phys.geometry(src, 0, 10, 2).angH, 0, 0.001, 'prosto');
  close(Phys.geometry(src, 10, 0, 2).angH, 90, 0.001, 'w bok');
  close(Phys.geometry(src, -10, 0, 2).angH, -90, 0.001, 'w drugi bok');
});

test('tilt w dół obniża oś źródła', function () {
  var src = { x: 0, y: 0, z: 10, aim: 0, tilt: 10 };
  var g = Phys.geometry(src, 0, 10, 10);
  close(g.angV, 10 + 0, 0.001, 'punkt na wysokości źródła przy tilcie 10°');
});

test('normAngle zawija kąty do −180..180', function () {
  close(Phys.normAngle(190), -170, 0.001, '190');
  close(Phys.normAngle(-190), 170, 0.001, '-190');
  close(Phys.normAngle(360), 0, 0.001, '360');
});

/* ---------- opóźnienia ---------- */

describe('Opóźnienia');

test('auto delay liczy się z odległości do źródła głównego', function () {
  var st = Phys.normalizeState({
    plan: { widthFront: 20, widthBack: 20, depth: 30, stageDepth: 5, earHeight: 1.6 },
    sources: [
      { id: 'main', name: 'Main', type: 'point', x: 0, y: 5, z: 4, delayAuto: false },
      { id: 'del', name: 'Delay', type: 'point', x: 0, y: 25, z: 4, delayAuto: true }
    ]
  });
  var d = Phys.effectiveDelays(st);
  close(d[0], 0, 0.001, 'główne bez opóźnienia');
  close(d[1], 20 / 343 * 1000, 0.01, 'wieża 20 m od głównego');
});

test('ręczna korekta dodaje się do auto', function () {
  var st = Phys.normalizeState({
    plan: { widthFront: 20, widthBack: 20, depth: 30, stageDepth: 5, earHeight: 1.6 },
    sources: [
      { id: 'main', name: 'Main', type: 'point', x: 0, y: 5, z: 4 },
      { id: 'del', name: 'Delay', type: 'point', x: 0, y: 25, z: 4, delayAuto: true, delayOffsetMs: 2 }
    ]
  });
  close(Phys.effectiveDelays(st)[1], 20 / 343 * 1000 + 2, 0.01, 'auto + korekta');
});

/* ---------- siatka i analiza ---------- */

describe('Heatmapa i analiza');

test('siatka ma właściwe wymiary i skończone wartości', function () {
  var st = presets.get('klub');
  var g = Phys.computeGrid(st, { cols: 40, rows: 30 });
  assert(g.data.length === 40 * 30, 'liczba komórek');
  var bad = 0;
  for (var i = 0; i < g.data.length; i++) { if (!isFinite(g.data[i])) { bad++; } }
  assert(bad === 0, 'komórki bez wartości: ' + bad);
  assert(g.max > g.min, 'zakres powinien być niezerowy');
});

test('siatka 200×200 liczy się poniżej 100 ms', function () {
  var st = presets.get('plener');
  Phys.computeGrid(st, { cols: 20, rows: 20 }); // rozgrzewka JIT
  var t0 = Date.now();
  Phys.computeGrid(st, { cols: 200, rows: 200 });
  var dt = Date.now() - t0;
  console.log('      zmierzono: ' + dt + ' ms (limit 100 ms)');
  assert(dt < 100, 'siatka 200×200 zajęła ' + dt + ' ms, limit to 100 ms');
});

test('analiza zwraca spójne statystyki', function () {
  var st = presets.get('klub');
  var a = Phys.analyze(st);
  assert(a.ok, 'analiza powinna się udać');
  assert(a.count > 100, 'liczba punktów widowni');
  assert(a.max >= a.median && a.median >= a.min, 'max ≥ mediana ≥ min');
  assert(a.coveragePct >= 0 && a.coveragePct <= 100, 'procent pokrycia w zakresie');
  assert(a.frontDb > a.backDb, 'przód powinien być głośniejszy niż tył');
});

test('pusta konfiguracja nie wywraca analizy', function () {
  var st = Phys.normalizeState({ plan: { widthFront: 10, widthBack: 10, depth: 10, stageDepth: 3 }, sources: [] });
  var a = Phys.analyze(st);
  assert(!a.ok, 'brak źródeł = brak wyniku');
  assert(typeof Phys.summary(a) === 'string', 'podsumowanie działa też bez źródeł');
});

test('więcej źródeł = głośniej w tym samym punkcie', function () {
  var one = presets.get('klub');
  one.sources = [one.sources[0]];
  var many = presets.get('klub');
  var l1 = Phys.splAt(one, 0, 8, 'full', 'incoherent');
  var l2 = Phys.splAt(many, 0, 8, 'full', 'incoherent');
  assert(l2 > l1 + 1, 'dodanie źródeł powinno podnieść SPL');
});

test('podsumowanie słowne zawiera rzędy i różnicę', function () {
  var st = presets.get('plener');
  var txt = Phys.summary(Phys.analyze(st));
  assert(/W pierwszym rzędzie/.test(txt), 'brak pierwszego rzędu');
  assert(/różnica/.test(txt), 'brak różnicy');
  assert(/dB/.test(txt), 'brak jednostki');
});

test('zalecenie delay pojawia się dla głębokiej widowni', function () {
  var st = Phys.normalizeState({
    plan: { widthFront: 10, widthBack: 10, depth: 40, stageDepth: 5, earHeight: 1.6 },
    sources: [{
      id: 'a', name: 'Top', type: 'point', x: 0, y: 3, z: 3, aim: 0, tilt: 0,
      hCov: 360, vCov: 180, maxSpl: 130, powerRms: 400, ampPower: 800
    }]
  });
  var a = Phys.analyze(st);
  assert(a.recommendation.needed, 'przy 40 m i jednym źródle delay jest potrzebny');
  assert(a.recommendation.delayMs > 0, 'opóźnienie dodatnie');
  assert(a.recommendation.distanceM > 0 && a.recommendation.distanceM < 40, 'odległość w widowni');
});

test('headroom liczy margines SPL i mocy', function () {
  var st = presets.get('klub');
  var a = Phys.analyze(st);
  assert(a.perSource.length === st.sources.length, 'po jednym wpisie na źródło');
  a.perSource.forEach(function (p) {
    assert(isFinite(p.splMargin), 'margines SPL jest liczbą');
    assert(isFinite(p.ampMargin), 'margines mocy jest liczbą');
    assert(typeof p.verdict === 'string', 'werdykt jest tekstem');
  });
});

test('za mały wzmacniacz daje werdykt ostrzegawczy', function () {
  var st = Phys.normalizeState({
    plan: { widthFront: 10, widthBack: 10, depth: 10, stageDepth: 3, earHeight: 1.6 },
    sources: [{
      id: 'a', name: 'Slaby', type: 'point', x: 0, y: 3, z: 2, aim: 0, tilt: 0,
      hCov: 120, vCov: 90, maxSpl: 130, powerRms: 1000, ampPower: 300
    }]
  });
  var p = Phys.analyze(st).perSource[0];
  assert(p.ampMargin < 0, 'margines mocy ujemny');
  assert(p.verdict !== 'OK', 'werdykt nie może być OK');
});

/* ---------- presety ---------- */

describe('Presety');

test('każdy preset przechodzi normalizację i daje wynik', function () {
  presets.list().forEach(function (p) {
    var st = presets.get(p.id);
    assert(st.sources.length > 0, p.id + ': brak źródeł');
    assert(st.sources.length <= Phys.MAX_SOURCES, p.id + ': za dużo źródeł');
    var a = Phys.analyze(st);
    assert(a.ok, p.id + ': analiza nie przeszła');
    assert(a.frontDb > 60 && a.frontDb < 160, p.id + ': SPL poza sensownym zakresem');
  });
});

test('presety pokrywają klub, plener i salę z balkonem', function () {
  var ids = presets.list().map(function (p) { return p.id; });
  ['klub', 'plener', 'sala'].forEach(function (id) {
    assert(ids.indexOf(id) !== -1, 'brak presetu ' + id);
  });
});

test('preset plenerowy ma wieżę delay', function () {
  var st = presets.get('plener');
  var hasDelay = st.sources.some(function (s) { return s.delayAuto; });
  assert(hasDelay, 'plener powinien mieć źródło z automatycznym opóźnieniem');
});

test('preset klubu mieści się w 12 m szerokości', function () {
  var st = presets.get('klub');
  close(st.plan.widthFront, 12, 0.001, 'szerokość klubu');
});

/* ---------- eksport ---------- */

describe('Eksport i serializacja');

test('CSV ma nagłówek i tyle wierszy, ile komórek', function () {
  var st = presets.get('klub');
  var g = Phys.computeGrid(st, { cols: 10, rows: 8 });
  var csv = Phys.gridToCsv(g, st.plan);
  var lines = csv.split('\n');
  assert(lines[0] === 'x_m;y_m;spl_db', 'nagłówek CSV');
  assert(lines.length === 1 + 10 * 8, 'liczba wierszy');
  assert(/^-?[\d.]+;-?[\d.]+;-?[\d.]+$/.test(lines[1]), 'format wiersza');
});

test('JSON przechodzi round-trip bez utraty danych', function () {
  var st = presets.get('sala');
  var copy = Phys.normalizeState(JSON.parse(JSON.stringify(st)));
  assert(JSON.stringify(copy) === JSON.stringify(st), 'stan po round-tripie jest identyczny');
});

test('normalizacja odrzuca śmieci i uzupełnia braki', function () {
  var st = Phys.normalizeState({
    plan: { widthFront: 'abc' },
    band: 'nieistnieje',
    mode: 'bzdura',
    sources: [{ type: 'kosmita', x: 'x' }]
  });
  close(st.plan.widthFront, 12, 0.001, 'domyślna szerokość');
  assert(st.band === 'full', 'nieznane pasmo → full');
  assert(st.mode === 'auto', 'nieznany tryb → auto');
  assert(st.sources[0].type === 'point', 'nieznany typ → point');
});

test('limit 8 źródeł jest egzekwowany', function () {
  var many = [];
  for (var i = 0; i < 15; i++) { many.push({ id: 's' + i, name: 'S' + i, type: 'point', x: i }); }
  var st = Phys.normalizeState({ sources: many });
  assert(st.sources.length === Phys.MAX_SOURCES, 'przycięte do 8');
});

/* ---------- obiekt, pogłos, gatunek, kształt ---------- */

test('plener nie ma pola pogłosowego', function () {
  var st = presets.get('plener');
  assert(st.venue.indoor === false, 'plener jest otwarty');
  assert(Phys.roomConstant(st.plan, st.venue) === 0, 'stała pomieszczenia = 0');
  assert(Phys.criticalDistance(0) === Infinity, 'promień krytyczny = nieskończoność');
});

test('stała pomieszczenia rośnie z czasem pogłosu', function () {
  var st = presets.get('klub');
  var a = Phys.roomConstant(st.plan, { indoor: true, height: 5, rt60: 0.6 });
  var b = Phys.roomConstant(st.plan, { indoor: true, height: 5, rt60: 1.2 });
  assert(a > 0 && b > 0, 'oba dodatnie');
  assert(a > b, 'krótszy pogłos = więcej pochłaniania = większa stała pomieszczenia');
  close(Phys.criticalDistance(200), 0.141 * Math.sqrt(200), 1e-9, 'promień krytyczny = 0,141·√R');
});

test('RT60 = 0 wyłącza pogłos nawet w sali', function () {
  var st = presets.get('klub');
  st.venue = { indoor: true, height: 5, rt60: 0 };
  var a = Phys.analyze(st);
  assert(a.room.revDb === null, 'brak pola pogłosowego');
});

test('sala wyrównuje poziom w głąb widowni', function () {
  var open = presets.get('klub');
  open.venue = { indoor: false, height: 0, rt60: 0 };
  var room = presets.get('klub');
  room.venue = { indoor: true, height: 5, rt60: 0.9 };

  var aOpen = Phys.analyze(open);
  var aRoom = Phys.analyze(room);
  assert(aRoom.backDb > aOpen.backDb, 'tył w sali jest głośniejszy niż w plenerze');
  assert(aRoom.diffDb < aOpen.diffDb, 'różnica przód–tył w sali jest mniejsza');
  assert(aRoom.coveragePct >= aOpen.coveragePct, 'pokrycie w sali nie gorsze niż w plenerze');
});

test('pokrycie bez pogłosu jest liczone osobno', function () {
  var st = presets.get('klub');
  st.venue = { indoor: true, height: 5, rt60: 0.9 };
  var a = Phys.analyze(st);
  assert(typeof a.coverageDirectPct === 'number', 'jest liczba dla dźwięku bezpośredniego');
  assert(a.coverageDirectPct <= a.coveragePct + 1e-9, 'bez pogłosu pokrycie nie może być lepsze');
});

test('gatunek przechyla widmo', function () {
  var st = presets.get('plener');
  st.music = 'elektronika';
  var el = Phys.splAt(st, 0, 12, 'low', 'auto') - Phys.splAt(st, 0, 12, 'high', 'auto');
  st.music = 'klasyczna';
  var kl = Phys.splAt(st, 0, 12, 'low', 'auto') - Phys.splAt(st, 0, 12, 'high', 'auto');
  assert(el > kl + 6, 'elektronika ma wyraźnie więcej dołu niż muzyka klasyczna');
});

test('suma mocy pasm równa się poziomowi pełnopasmowemu', function () {
  var st = presets.get('plener');
  ['rock', 'elektronika', 'mowa'].forEach(function (m) {
    st.music = m;
    var sum = 0;
    Phys.OCTAVES.forEach(function (o) {
      sum += Math.pow(10, Phys.splAt(st, 0, 15, o.id, 'auto') / 10);
    });
    var full = Phys.splAt(st, 0, 15, 'full', 'auto');
    close(10 * Math.log10(sum), full, 0.05, 'suma oktaw = pełne pasmo (' + m + ')');
  });
});

test('kształt łuku: wnętrze i zewnętrze widowni', function () {
  var plan = Phys.normalizePlan({ widthFront: 16, widthBack: 30, depth: 26, stageDepth: 5, shape: 'arc' });
  var R = Phys.arcRadius(plan);
  assert(Phys.insideAudience(plan, 0, 5 + 2), 'punkt na osi 2 m za sceną jest na widowni');
  assert(!Phys.insideAudience(plan, 0, 5 - 2), 'punkt przed sceną nie jest na widowni');
  assert(!Phys.insideAudience(plan, 0, 5 + 26 + 3), 'punkt za ostatnim rzędem nie jest na widowni');
  var th = Phys.arcHalfAngle(plan);
  var cy = plan.stageDepth - R;
  var rMid = R + plan.depth / 2;
  var inX = rMid * Math.sin(th * 0.9);
  var inY = cy + rMid * Math.cos(th * 0.9);
  assert(Phys.insideAudience(plan, inX, inY), 'skraj łuku poza osią też jest na widowni');
  var outX = rMid * Math.sin(Math.min(th * 1.3, 1.4));
  var outY = cy + rMid * Math.cos(Math.min(th * 1.3, 1.4));
  assert(!Phys.insideAudience(plan, outX, outY), 'poza kątem rozwarcia już nie');
});

test('prostokąt i trapez działają jak wcześniej', function () {
  var plan = Phys.normalizePlan({ widthFront: 10, widthBack: 20, depth: 10, stageDepth: 2 });
  assert(Phys.insideAudience(plan, 0, 7), 'środek widowni');
  assert(Phys.insideAudience(plan, 9, 11.5), 'szeroki tył');
  assert(!Phys.insideAudience(plan, 9, 3), 'wąski przód');
});

test('preset amfiteatru ma łuk i przechodzi analizę', function () {
  var st = presets.get('amfiteatr');
  assert(st.plan.shape === 'arc', 'kształt łuku');
  assert(st.venue.indoor === true, 'obiekt półotwarty z pogłosem');
  var a = Phys.analyze(st);
  assert(a.ok && a.count > 100, 'analiza zwraca punkty');
  assert(isFinite(a.max) && isFinite(a.min), 'poziomy są liczbami');
});

test('normalizacja uzupełnia obiekt i gatunek', function () {
  var st = Phys.normalizeState({ sources: [] });
  assert(st.venue.type === 'plener' && st.venue.indoor === false, 'domyślnie plener');
  assert(st.music === 'rock', 'domyślnie rock');
  assert(st.plan.shape === 'trap', 'domyślnie trapez');
  var v = Phys.normalizeVenue({ type: 'hala', rt60: 99, height: -5 });
  assert(v.rt60 <= 12, 'pogłos przycięty do zakresu');
  assert(v.height >= 2, 'wysokość przycięta do zakresu');
});

/* ---------- podsumowanie ---------- */

console.log('\n' + (failed ? '\u2717' : '\u2713') + ' ' + passed + ' przeszło, ' + failed + ' nie przeszło');
if (failed) {
  failures.forEach(function (f) {
    console.log('\n[' + f.group + '] ' + f.name + '\n' + (f.error.stack || f.error.message));
  });
  process.exit(1);
}
