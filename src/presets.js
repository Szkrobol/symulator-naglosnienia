/* presets.js — biblioteka źródeł i gotowe konfiguracje.
 * Ten sam plik działa w przeglądarce (window.Presets) i w Node (require).
 * Wszystkie liczby są orientacyjne dla typowych zestawów — można je nadpisać w UI.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root && root.Phys ? root.Phys : (typeof require === 'function' ? require('./physics.js') : null));
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.Presets = api; }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Phys) {

  /* Pozycje są w metrach: x = 0 to oś sceny, y rośnie w głąb widowni. */

  var PRESETS = [
    {
      id: 'klub',
      name: 'Mały klub 12 × 10 m',
      note: 'Dwie kolumny na statywach, dwa subbasy pod sceną. Klasyka klubu na 200 osób.',
      plan: { widthFront: 12, widthBack: 12, depth: 10, stageDepth: 4, earHeight: 1.6, shape: 'trap' },
      venue: { type: 'klub', height: 5, rt60: 0.9 },
      music: 'rock',
      targetSpl: 100,
      gainDb: -12,
      sources: [
        { id: 'top-l', name: 'Top L', type: 'point', x: -4, y: 3.2, z: 2.4, aim: 0, tilt: 5,
          hCov: 90, vCov: 60, maxSpl: 128, powerRms: 400, ampPower: 600 },
        { id: 'top-r', name: 'Top R', type: 'point', x: 4, y: 3.2, z: 2.4, aim: 0, tilt: 5,
          hCov: 90, vCov: 60, maxSpl: 128, powerRms: 400, ampPower: 600 },
        { id: 'sub-l', name: 'Sub L', type: 'sub', x: -2.5, y: 3.2, z: 0.4, aim: 0, tilt: 0,
          hCov: 360, vCov: 180, maxSpl: 132, powerRms: 800, ampPower: 1200 },
        { id: 'sub-r', name: 'Sub R', type: 'sub', x: 2.5, y: 3.2, z: 0.4, aim: 0, tilt: 0,
          hCov: 360, vCov: 180, maxSpl: 132, powerRms: 800, ampPower: 1200 }
      ]
    },
    {
      id: 'plener',
      name: 'Scena plenerowa 24 × 30 m',
      note: 'Dwie wieże line array po 7 m, osiem subbasów i wieża delay w połowie widowni.',
      plan: { widthFront: 24, widthBack: 30, depth: 30, stageDepth: 6, earHeight: 1.6, shape: 'trap' },
      venue: { type: 'plener', height: 0, rt60: 0 },
      music: 'rock',
      targetSpl: 102,
      gainDb: -12,
      sources: [
        { id: 'line-l', name: 'Line L', type: 'line', x: -7, y: 5.5, z: 7, aim: 0, tilt: 8,
          hCov: 110, vCov: 12, maxSpl: 140, powerRms: 2400, ampPower: 3200 },
        { id: 'line-r', name: 'Line R', type: 'line', x: 7, y: 5.5, z: 7, aim: 0, tilt: 8,
          hCov: 110, vCov: 12, maxSpl: 140, powerRms: 2400, ampPower: 3200 },
        { id: 'sub-l', name: 'Sub L', type: 'sub', x: -7, y: 5.5, z: 0.5, aim: 0, tilt: 0,
          hCov: 360, vCov: 180, maxSpl: 138, powerRms: 3200, ampPower: 4000 },
        { id: 'sub-r', name: 'Sub R', type: 'sub', x: 7, y: 5.5, z: 0.5, aim: 0, tilt: 0,
          hCov: 360, vCov: 180, maxSpl: 138, powerRms: 3200, ampPower: 4000 },
        { id: 'fill', name: 'Front fill', type: 'fill', x: 0, y: 5.7, z: 1.2, aim: 0, tilt: 0,
          hCov: 130, vCov: 45, maxSpl: 120, powerRms: 200, ampPower: 300 },
        { id: 'delay', name: 'Wieża delay', type: 'point', x: 0, y: 24, z: 4, aim: 0, tilt: 4,
          hCov: 120, vCov: 60, maxSpl: 130, powerRms: 400, ampPower: 700,
          delayAuto: true, delayMs: 0 }
      ]
    },
    {
      id: 'sala',
      name: 'Sala z balkonem 18 × 16 m',
      note: 'Sale z balkonem: główne kolumny, front fill i pierścień delay pod balkonem. Bez modelowania odbić.',
      plan: { widthFront: 14, widthBack: 18, depth: 16, stageDepth: 5, earHeight: 1.6, shape: 'trap' },
      venue: { type: 'sala', height: 9, rt60: 1.4 },
      music: 'klasyczna',
      targetSpl: 98,
      gainDb: -12,
      sources: [
        { id: 'top-l', name: 'Top L', type: 'point', x: -5, y: 4.4, z: 3.5, aim: 0, tilt: 6,
          hCov: 100, vCov: 55, maxSpl: 130, powerRms: 500, ampPower: 800 },
        { id: 'top-r', name: 'Top R', type: 'point', x: 5, y: 4.4, z: 3.5, aim: 0, tilt: 6,
          hCov: 100, vCov: 55, maxSpl: 130, powerRms: 500, ampPower: 800 },
        { id: 'sub', name: 'Sub', type: 'sub', x: 0, y: 4.4, z: 0.4, aim: 0, tilt: 0,
          hCov: 360, vCov: 180, maxSpl: 133, powerRms: 1000, ampPower: 1500 },
        { id: 'fill', name: 'Front fill', type: 'fill', x: 0, y: 4.7, z: 1.2, aim: 0, tilt: 0,
          hCov: 120, vCov: 50, maxSpl: 118, powerRms: 200, ampPower: 300 },
        { id: 'ring-l', name: 'Delay balkon L', type: 'point', x: -4, y: 14, z: 3.2, aim: 0, tilt: 8,
          hCov: 100, vCov: 45, maxSpl: 124, powerRms: 300, ampPower: 500,
          delayAuto: true, delayMs: 0 },
        { id: 'ring-r', name: 'Delay balkon P', type: 'point', x: 4, y: 14, z: 3.2, aim: 0, tilt: 8,
          hCov: 100, vCov: 45, maxSpl: 124, powerRms: 300, ampPower: 500,
          delayAuto: true, delayMs: 0 }
      ]
    },
  /* Amfiteatr: rzędy w łuku, nagłośnienie półotwarte. Preset pokazuje
   * kształt 'arc' i to, jak pogłos i wachlarz rzędów zmieniają pokrycie. */
  {
    id: 'amfiteatr',
    name: 'Amfiteatr 26 m',
    plan: { widthFront: 16, widthBack: 30, depth: 26, stageDepth: 5, earHeight: 1.6, shape: 'arc' },
    venue: { type: 'amfiteatr', height: 10, rt60: 1.1 },
    music: 'folk',
    targetSpl: 96,
    gainDb: -12,
    sources: [
      { id: 'line-l', name: 'Line L', type: 'line', x: -6, y: 4.5, z: 6.5, aim: 0, tilt: 7,
        hCov: 90, vCov: 12, maxSpl: 141, powerRms: 2000, ampPower: 3000 },
      { id: 'line-r', name: 'Line R', type: 'line', x: 6, y: 4.5, z: 6.5, aim: 0, tilt: 7,
        hCov: 90, vCov: 12, maxSpl: 141, powerRms: 2000, ampPower: 3000 },
      { id: 'sub', name: 'Sub', type: 'sub', x: 0, y: 4.5, z: 0.5, aim: 0, tilt: 0,
        hCov: 360, vCov: 180, maxSpl: 132, powerRms: 800, ampPower: 1200 },
      { id: 'fill', name: 'Front fill', type: 'fill', x: 0, y: 4.6, z: 1.2, aim: 0, tilt: 0,
        hCov: 140, vCov: 40, maxSpl: 118, powerRms: 200, ampPower: 300 }
    ]
  }
  ];

  /* Biblioteka pojedynczych źródeł do dodawania na plan. */
  var LIBRARY = [
    { key: 'top12', name: 'Kolumna 12"', type: 'point', hCov: 90, vCov: 60, maxSpl: 128, powerRms: 400, ampPower: 600, z: 2.4, tilt: 5 },
    { key: 'top15', name: 'Kolumna 15"', type: 'point', hCov: 90, vCov: 50, maxSpl: 131, powerRms: 600, ampPower: 900, z: 2.6, tilt: 5 },
    { key: 'line', name: 'Line array 8 × 6,5"', type: 'line', hCov: 110, vCov: 12, maxSpl: 140, powerRms: 2400, ampPower: 3200, z: 7, tilt: 8 },
    { key: 'sub18', name: 'Subbas 18"', type: 'sub', hCov: 360, vCov: 180, maxSpl: 132, powerRms: 800, ampPower: 1200, z: 0.4, tilt: 0 },
    { key: 'sub21', name: 'Subbas 21"', type: 'sub', hCov: 360, vCov: 180, maxSpl: 136, powerRms: 1200, ampPower: 1800, z: 0.5, tilt: 0 },
    { key: 'fill', name: 'Front fill 8"', type: 'fill', hCov: 120, vCov: 50, maxSpl: 118, powerRms: 200, ampPower: 300, z: 1.2, tilt: 0 },
    { key: 'delay', name: 'Wieża delay', type: 'point', hCov: 120, vCov: 60, maxSpl: 130, powerRms: 400, ampPower: 700, z: 4, tilt: 4 }
  ];

  function list() {
    return PRESETS.map(function (p) { return { id: p.id, name: p.name, note: p.note }; });
  }

  function raw(id) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) { return PRESETS[i]; }
    }
    return PRESETS[0];
  }

  /* Zwraca znormalizowany, niezależny stan (deep copy). */
  function get(id) {
    var p = raw(id);
    var copy = JSON.parse(JSON.stringify(p));
    return Phys.normalizeState({
      name: copy.name,
      plan: copy.plan,
      venue: copy.venue,
      music: copy.music,
      targetSpl: copy.targetSpl,
      gainDb: copy.gainDb,
      band: 'full',
      mode: 'auto',
      quality: 'normal',
      sources: copy.sources
    });
  }

  function library() { return LIBRARY.slice(); }

  function libraryItem(key) {
    for (var i = 0; i < LIBRARY.length; i++) {
      if (LIBRARY[i].key === key) { return LIBRARY[i]; }
    }
    return LIBRARY[0];
  }

  return { list: list, get: get, library: library, libraryItem: libraryItem };
}));
