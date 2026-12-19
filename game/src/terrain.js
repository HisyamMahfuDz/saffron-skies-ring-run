// Saffron Skies — the island of Port Lumen: analytic terrain height, surface
// colours and the seeded placement of every building, tree, balloon and boat.
// World axes: x = east, z = north, y = altitude (metres-ish). The runway runs
// north-south at x=0, z in [-950,-250]; the harbour town sits east of it.
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};

  // Small deterministic PRNG so the island is identical on every load.
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  SS.mulberry = mulberry;

  function gauss(x, z, cx, cz, r) {
    var dx = x - cx, dz = z - cz;
    return Math.exp(-(dx * dx + dz * dz) / (r * r));
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  SS.clamp = clamp;

  // The river snakes down the west side of the island.
  function riverX(z) { return -620 + 300 * Math.sin(z / 520) + 90 * Math.sin(z / 173); }
  SS.riverX = riverX;

  var RUNWAY = { x: 0, z0: -950, z1: -250, halfW: 34 };
  SS.RUNWAY = RUNWAY;

  function rawHeight(x, z) {
    // Island dome: an ellipse falling into the sea on every side.
    var ex = x / 2100, ez = (z - 60) / 1850;
    var d = Math.sqrt(ex * ex + ez * ez);
    var dome = 150 * Math.max(0, 1 - d * d);
    var hills = 46 * Math.sin(x / 430 + 1.7) * Math.cos(z / 380 - 0.6)
      + 26 * Math.sin(x / 190 - z / 260)
      + 13 * Math.sin(x / 83 + z / 97);
    var peak = 430 * gauss(x, z, 760, 1150, 560)      // Mount Cinder, north-east
      + 250 * gauss(x, z, -1080, 760, 470)            // west ridge
      + 150 * gauss(x, z, 1250, -350, 420);           // east headland
    var h = -26 + dome + hills * clamp(dome / 90, 0, 1) + peak;
    // Carve the river valley.
    var rd = Math.abs(x - riverX(z));
    if (rd < 150 && z > -1500 && z < 1500) h -= (1 - rd / 150) * 34;
    return h;
  }

  function heightAt(x, z) {
    var h = rawHeight(x, z);
    // Flatten the airfield apron and the town plateau so buildings sit level.
    var air = smooth(430, 190, Math.max(Math.abs(x), Math.abs(z + 600) - 330));
    h = h * (1 - air) + 7 * air;
    var town = smooth(560, 300, Math.max(Math.abs(x - 640) - 210, Math.abs(z + 520) - 300));
    h = h * (1 - town) + 11 * town;
    return h;
  }
  SS.heightAt = heightAt;

  // Surface colour for a terrain quad, by height, zone and a field checker.
  function surfaceColor(x, z, h) {
    if (h < 1.5) return '#e8cf9a';                       // wet sand
    if (h < 6) return '#dfc184';                         // dry beach
    var rd = Math.abs(x - riverX(z));
    if (rd < 30 && z > -1450 && z < 1450 && h < 60) return '#3d8fa8'; // river water
    if (h > 330) return '#f4ede2';                       // snow cap
    if (h > 235) return '#8d7d74';                       // bare rock
    if (h > 150) return '#7d8a5c';                       // high pasture
    // Patchwork fields on the gentle lowland, meadow elsewhere.
    var inFields = x > -1500 && x < 1500 && z > -1250 && z < 700 && h < 95;
    if (inFields) {
      var cell = Math.floor((x + 4000) / 210) + Math.floor((z + 4000) / 210) * 7;
      var palette = ['#93ad5c', '#b3ac5e', '#7fa653', '#c2b26a', '#6f9a52', '#a9a558'];
      return palette[Math.abs(cell * 2654435761 >> 8) % palette.length];
    }
    return '#6f9a52';
  }
  SS.surfaceColor = surfaceColor;

  // ---- seeded scenery -------------------------------------------------------
  var rng = mulberry(20261219);
  var buildings = [], trees = [], clouds = [], boats = [], lamps = [];

  // Harbour town: warm plaster blocks with terracotta roofs, lit windows.
  var wallTones = ['#f2dfc0', '#eecfa8', '#f6e8ce', '#e8b98d', '#f0d3b8', '#e5c39a'];
  var roofTones = ['#b4552d', '#a34a2e', '#c26136', '#96502f'];
  for (var i = 0; i < 130; i++) {
    var bx = 330 + rng() * 640, bz = -980 + rng() * 880;
    if (Math.abs(bx - 640) < 46) continue;               // keep the main street clear
    var bw = 34 + rng() * 44, bd = 34 + rng() * 44;
    var bh = 26 + rng() * rng() * 120;
    buildings.push({
      x: bx, z: bz, w: bw, d: bd, h: bh, y: heightAt(bx, bz),
      wall: wallTones[(rng() * wallTones.length) | 0],
      roof: roofTones[(rng() * roofTones.length) | 0],
      lit: 0.35 + rng() * 0.6, seed: rng() * 1000
    });
  }
  // A church spire and the harbour lighthouse as landmarks.
  buildings.push({ x: 640, z: -420, w: 46, d: 70, h: 150, y: heightAt(640, -420), wall: '#f6ecd8', roof: '#7a4a63', lit: 0.9, seed: 7, spire: true });
  var TOWER = { x: 210, z: -1080, h: 175 };
  TOWER.y = heightAt(TOWER.x, TOWER.z);
  SS.TOWER = TOWER;

  // Pine trees scattered on grass, never on the runway, town or river.
  for (var t = 0; t < 420; t++) {
    var tx = -1900 + rng() * 3800, tz = -1600 + rng() * 3300;
    var th = heightAt(tx, tz);
    if (th < 8 || th > 240) continue;
    if (Math.abs(tx) < 150 && tz > -1150 && tz < -60) continue;
    if (tx > 260 && tx < 1080 && tz > -1100 && tz < 60) continue;
    if (Math.abs(tx - riverX(tz)) < 70) continue;
    trees.push({ x: tx, z: tz, y: th, s: 13 + rng() * 17, tone: rng() });
  }

  // Sunset clouds: flat-bottomed billboards drifting slowly east.
  for (var c = 0; c < 46; c++) {
    clouds.push({
      x: -2600 + rng() * 5200, z: -2400 + rng() * 4800,
      y: 520 + rng() * 330, s: 190 + rng() * 330, seed: rng() * 10
    });
  }

  // Fishing boats with sails on the south and west water.
  for (var b = 0; b < 9; b++) {
    boats.push({
      x: -1700 + rng() * 3400, z: -2050 + rng() * 620,
      heading: rng() * Math.PI * 2, seed: rng() * 10
    });
  }
  boats.push({ x: -2050, z: -300, heading: 0.7, seed: 3 });
  boats.push({ x: 1980, z: -700, heading: 2.4, seed: 5 });

  // Runway edge lamps, both sides, plus a green threshold row.
  for (var lz = RUNWAY.z0; lz <= RUNWAY.z1; lz += 58) {
    lamps.push({ x: -RUNWAY.halfW - 7, z: lz, c: '#ffd98a' });
    lamps.push({ x: RUNWAY.halfW + 7, z: lz, c: '#ffd98a' });
  }
  for (var lx = -RUNWAY.halfW; lx <= RUNWAY.halfW; lx += 14) {
    lamps.push({ x: lx, z: RUNWAY.z0 - 6, c: '#7dff9a' });
    lamps.push({ x: lx, z: RUNWAY.z1 + 6, c: '#ff7d6b' });
  }

  SS.buildings = buildings;
  SS.trees = trees;
  SS.clouds = clouds;
  SS.boats = boats;
  SS.lamps = lamps;
})();
