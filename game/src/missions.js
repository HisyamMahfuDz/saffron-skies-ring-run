// Saffron Skies — mission layout: the eight-ring sunset circuit, fuel stars,
// festival balloons to dodge, scoring, combo and the landing judgement.
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};

  // Ring circuit: starts over the runway, sweeps the town, climbs past Mount
  // Cinder, crosses the river valley and lines up for the final approach.
  // `face` is the heading (radians, 0 = north) the ring opening points along.
  var RINGS = [
    { x: 0,     z: -620,  y: 170, r: 62, face: 0.0,  name: 'Airfield gate' },
    { x: 520,   z: -430,  y: 230, r: 58, face: 1.15, name: 'Harbour town' },
    { x: 980,   z: 120,   y: 320, r: 58, face: 0.55, name: 'East headland' },
    { x: 620,   z: 820,   y: 470, r: 64, face: -0.45, name: 'Mount Cinder shoulder' },
    { x: -180,  z: 1080,  y: 430, r: 62, face: -1.35, name: 'North meadows' },
    { x: -880,  z: 520,   y: 330, r: 58, face: -2.25, name: 'West ridge' },
    { x: -760,  z: -380,  y: 240, r: 58, face: 2.75, name: 'River bend' },
    { x: 0,     z: -1230, y: 165, r: 66, face: 0.0,  name: 'Final approach' }
  ];
  SS.RINGS = RINGS;

  // Golden fuel stars sit a little off the racing line: detour or run dry.
  var STARS = [
    { x: 300, z: -760, y: 200 }, { x: 830, z: -180, y: 280 },
    { x: 880, z: 560, y: 430 }, { x: 180, z: 980, y: 470 },
    { x: -560, z: 880, y: 380 }, { x: -980, z: 60, y: 300 },
    { x: -420, z: -700, y: 210 }, { x: 240, z: -1180, y: 190 },
    { x: -240, z: 240, y: 360 }, { x: 1180, z: -520, y: 260 }
  ];
  SS.STARS = STARS;

  // Festival balloons drift on slow circles; touching one costs integrity.
  var BALLOONS = [
    { x: 380, z: -250, y: 300, r: 34, hue: '#e2574c', drift: 0.0 },
    { x: 760, z: 380, y: 420, r: 38, hue: '#f2a541', drift: 1.7 },
    { x: -40, z: 760, y: 500, r: 36, hue: '#7a4a9e', drift: 3.1 },
    { x: -700, z: 120, y: 360, r: 34, hue: '#3d8fa8', drift: 4.4 },
    { x: -420, z: -980, y: 250, r: 32, hue: '#c94f7c', drift: 2.3 },
    { x: 1150, z: -80, y: 350, r: 36, hue: '#5d9e57', drift: 5.2 }
  ];
  SS.BALLOONS = BALLOONS;

  SS.MISSION = {
    timeLimit: 240,          // seconds of dusk
    startFuel: 100,
    fuelPerSecond: 0.62,     // at full throttle; idle sips
    starFuel: 22,
    ringPoints: 1000,
    starPoints: 250,
    comboWindow: 26          // seconds to keep a combo alive between rings
  };

  function dist3(ax, ay, az, bx, by, bz) {
    var dx = ax - bx, dy = ay - by, dz = az - bz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  SS.dist3 = dist3;

  // Advance mission state for one frame. `events` collects one-shot happenings
  // ('ring', 'star', 'bump', 'all-rings') for sound, particles and banners.
  SS.updateMission = function (g, dt, events) {
    var p = g.plane, m = g.mission;
    m.comboTimer = Math.max(0, m.comboTimer - dt);
    if (m.comboTimer === 0) m.combo = 0;

    var ring = RINGS[m.ringIndex];
    if (ring) {
      // A ring counts when the plane crosses its disc: close to the centre in
      // the ring plane and near the plane itself along the facing axis.
      var fx = Math.sin(ring.face), fz = Math.cos(ring.face);
      var along = (p.x - ring.x) * fx + (p.z - ring.z) * fz;
      var side = (p.x - ring.x) * fz - (p.z - ring.z) * fx;
      var up = p.y - ring.y;
      var inDisc = Math.sqrt(side * side + up * up) < ring.r;
      if (inDisc && Math.abs(along) < 34 && m.ringCooldown <= 0) {
        m.ringIndex++;
        m.combo = Math.min(8, m.combo + 1);
        m.comboTimer = SS.MISSION.comboWindow;
        m.bestCombo = Math.max(m.bestCombo, m.combo);
        var pts = SS.MISSION.ringPoints * m.combo;
        m.score += pts;
        m.ringCooldown = 1.2;
        events.push({ type: 'ring', points: pts, combo: m.combo, name: ring.name, x: ring.x, y: ring.y, z: ring.z });
        if (m.ringIndex >= RINGS.length) events.push({ type: 'all-rings' });
      }
    }
    m.ringCooldown = Math.max(0, m.ringCooldown - dt);

    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      if (m.starsTaken[i]) continue;
      if (dist3(p.x, p.y, p.z, s.x, s.y, s.z) < 52) {
        m.starsTaken[i] = true;
        m.stars++;
        m.fuel = Math.min(100, m.fuel + SS.MISSION.starFuel);
        m.score += SS.MISSION.starPoints;
        events.push({ type: 'star', x: s.x, y: s.y, z: s.z });
      }
    }

    // Balloon bumps: shove the plane away, dent integrity, brief invulnerability.
    if (m.bumpCooldown <= 0) {
      for (var b = 0; b < BALLOONS.length; b++) {
        var bal = balloonPos(BALLOONS[b], g.time);
        if (dist3(p.x, p.y, p.z, bal.x, bal.y, bal.z) < BALLOONS[b].r + 16) {
          m.integrity = Math.max(0, m.integrity - 18);
          m.combo = 0; m.comboTimer = 0;
          m.bumpCooldown = 1.6;
          p.pitch = Math.min(0.5, p.pitch + 0.22);
          p.roll += (p.x < bal.x ? -0.7 : 0.7);
          events.push({ type: 'bump', x: bal.x, y: bal.y, z: bal.z });
          break;
        }
      }
      // Harbour tower is solid too.
      var tw = SS.TOWER;
      if (Math.abs(p.x - tw.x) < 30 && Math.abs(p.z - tw.z) < 30 && p.y < tw.y + tw.h) {
        m.integrity = Math.max(0, m.integrity - 25);
        m.bumpCooldown = 1.6;
        p.x += p.x < tw.x ? -46 : 46;
        events.push({ type: 'bump', x: tw.x, y: p.y, z: tw.z });
      }
    }
    m.bumpCooldown = Math.max(0, m.bumpCooldown - dt);
  };

  function balloonPos(bal, time) {
    return {
      x: bal.x + Math.sin(time * 0.11 + bal.drift) * 70,
      y: bal.y + Math.sin(time * 0.23 + bal.drift * 2) * 16,
      z: bal.z + Math.cos(time * 0.09 + bal.drift) * 70
    };
  }
  SS.balloonPos = balloonPos;

  // Judge a touchdown: on the strip, lined up, gentle sink, sane speed.
  SS.judgeLanding = function (g) {
    var p = g.plane, rw = SS.RUNWAY;
    var onStrip = Math.abs(p.x - rw.x) < rw.halfW && p.z > rw.z0 - 110 && p.z < rw.z1 + 60;
    var headingErr = Math.abs(((p.heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    var aligned = headingErr < 0.38 || headingErr > Math.PI - 0.38;
    var gentle = p.vy > -23 && Math.abs(p.roll) < 0.6;
    var slowEnough = p.speed < 96;
    return {
      onStrip: onStrip, aligned: aligned, gentle: gentle, slowEnough: slowEnough,
      ok: onStrip && aligned && gentle && slowEnough,
      smooth: onStrip && aligned && p.vy > -10 && p.speed < 70
    };
  };

  SS.gradeFor = function (g) {
    var m = g.mission;
    var total = m.score + Math.round(m.timeLeft) * 12 + Math.round(m.fuel) * 8
      + Math.round(m.integrity) * 10 + (m.smoothLanding ? 1500 : 0);
    var grade = total >= 26000 ? 'S' : total >= 21000 ? 'A' : total >= 16000 ? 'B'
      : total >= 11000 ? 'C' : 'D';
    return { total: total, grade: grade };
  };
})();
