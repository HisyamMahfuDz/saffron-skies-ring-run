// Saffron Skies — arcade flight model. Forgiving on purpose: the plane always
// wants to fly level, banking is what turns it, and the throttle trades speed
// against climb. Input is a plain object so keyboard, mouse and touch agree.
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};
  var clamp = SS.clamp;

  SS.newPlane = function () {
    return {
      x: 0, y: 185, z: -1520,       // south of the island, lined up on the strip
      heading: 0,                    // radians, 0 = north, clockwise from above
      pitch: 0.02, roll: 0,
      speed: 74,                     // m/s-ish; HUD shows knots
      throttle: 0.62,
      vy: 0, boost: 0, propAngle: 0
    };
  };

  // input: {pitch:-1..1 (1 = nose up), roll:-1..1 (1 = bank right),
  //         throttleDelta:-1..1, boost:boolean}
  SS.stepFlight = function (g, input, dt) {
    var p = g.plane, m = g.mission;

    p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
    var powered = m.fuel > 0;
    var targetSpeed = powered ? 34 + p.throttle * 78 : 30;
    if (input.boost && powered && m.fuel > 1) {
      targetSpeed += 34;
      p.boost = Math.min(1, p.boost + dt * 3);
      m.fuel = Math.max(0, m.fuel - dt * 2.6);
    } else {
      p.boost = Math.max(0, p.boost - dt * 2);
    }
    // Climbing bleeds speed, diving gains it.
    targetSpeed -= Math.sin(p.pitch) * 26;
    p.speed += (targetSpeed - p.speed) * (1 - Math.exp(-dt * 0.55));
    p.speed = clamp(p.speed, 24, 158);

    // Controls bite harder with airspeed; the airframe self-levels gently.
    var authority = clamp(p.speed / 80, 0.45, 1.25);
    p.pitch += input.pitch * dt * 1.05 * authority;
    p.pitch -= p.pitch * dt * 0.35;
    p.pitch = clamp(p.pitch, -0.72, 0.62);
    p.roll += input.roll * dt * 2.5 * authority;
    p.roll -= p.roll * dt * 1.9;
    p.roll = clamp(p.roll, -1.15, 1.15);

    // Banked lift turns the nose; a little rudder keeps it feeling coordinated.
    p.heading += Math.sin(p.roll) * dt * 0.92 * authority;
    if (p.heading > Math.PI) p.heading -= Math.PI * 2;
    if (p.heading < -Math.PI) p.heading += Math.PI * 2;

    var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    var horiz = Math.cos(p.pitch) * p.speed;
    p.x += fx * horiz * dt;
    p.z += fz * horiz * dt;
    p.vy = Math.sin(p.pitch) * p.speed - Math.max(0, 46 - p.speed) * 0.16;
    // Ground-effect flare: the last metres cushion the sink rate so a
    // lined-up approach settles onto the strip instead of slamming it.
    var clearance = p.y - Math.max(SS.heightAt(p.x, p.z), 0);
    if (clearance < 55 && p.vy < 0) p.vy *= 0.45 + 0.55 * Math.max(0, clearance) / 55;
    p.y += p.vy * dt;
    if (p.y > 980) { p.y = 980; p.pitch = Math.min(p.pitch, 0); }
    // Soft world edge: a sea breeze pushes you back toward the island.
    var rr = Math.sqrt(p.x * p.x + p.z * p.z);
    if (rr > 2900) {
      var toCentre = Math.atan2(-p.x, -p.z);
      var diff = ((toCentre - p.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.heading += clamp(diff, -1, 1) * dt * 0.8;
      g.banner = 'Sea breeze — turning back to Port Lumen';
      g.bannerTimer = Math.max(g.bannerTimer, 1.6);
    }
    p.propAngle += dt * (14 + p.throttle * 46 + p.boost * 22);

    // Fuel burn follows the throttle; gliding home on fumes is possible.
    if (powered) m.fuel = Math.max(0, m.fuel - dt * SS.MISSION.fuelPerSecond * (0.25 + p.throttle));
  };

  // Camera basis for the renderer: forward / right / up unit vectors from a
  // heading and pitch, with the chase camera lagging the roll a little so the
  // horizon tilts without making the player seasick (camera-systems skill:
  // exponential smoothing, look-ahead toward the next ring).
  SS.cameraBasis = function (heading, pitch, roll) {
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var f = { x: Math.sin(heading) * cp, y: sp, z: Math.cos(heading) * cp };
    var r0 = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
    var u0 = { // up = forward × right (northbound: (0,0,1)×(1,0,0) = (0,1,0))
      x: f.y * r0.z - f.z * r0.y,
      y: f.z * r0.x - f.x * r0.z,
      z: f.x * r0.y - f.y * r0.x
    };
    var cr = Math.cos(roll), sr = Math.sin(roll);
    return {
      f: f,
      r: { x: r0.x * cr + u0.x * sr, y: r0.y * cr + u0.y * sr, z: r0.z * cr + u0.z * sr },
      u: { x: u0.x * cr - r0.x * sr, y: u0.y * cr - r0.y * sr, z: u0.z * cr - r0.z * sr }
    };
  };
})();
