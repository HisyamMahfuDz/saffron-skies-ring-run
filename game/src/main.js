// Saffron Skies — game shell: state machine (title / play / pause / end),
// keyboard + mouse + touch input, particles, banners, win/lose judgement and
// the deterministic ?shot= poses used for screenshots. Rendering lives in
// render.js, instruments in hud.js, physics in flight-model.js.
(function () {
  'use strict';
  var SS = window.SS;
  var clamp = SS.clamp;

  var canvas = document.getElementById('sky');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 800, DPR = 1;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
  }
  window.addEventListener('resize', resize);
  resize();

  function freshMission() {
    return {
      ringIndex: 0, ringCooldown: 0, score: 0, combo: 0, comboTimer: 0,
      bestCombo: 0, stars: 0, starsTaken: SS.STARS.map(function () { return false; }),
      fuel: SS.MISSION.startFuel, integrity: 100,
      timeLeft: SS.MISSION.timeLimit, bumpCooldown: 0,
      smoothLanding: false, landed: false
    };
  }

  var g = {
    state: 'title', time: 0, plane: SS.newPlane(), mission: freshMission(),
    cam: { mode: 'chase', heading: 0, pitch: 0.02, roll: 0 },
    input: { pitch: 0, roll: 0, throttleDelta: 0, boost: false },
    particles: [], banner: '', bannerTimer: 0, shake: 0,
    planeScreen: { x: 0, y: 0 }, project: null, endReason: ''
  };
  window.__saffron = g;

  var keys = {};
  var mouse = { active: false, x: 0.5, y: 0.5 };
  var touch = { pitch: 0, roll: 0, boost: false };

  function show(id, on) {
    document.getElementById(id).classList.toggle('hidden', !on);
  }
  function syncScreens() {
    show('screen-title', g.state === 'title');
    show('screen-pause', g.state === 'pause');
    show('screen-end', g.state === 'end');
    document.getElementById('touch').classList.toggle('on', g.state === 'play');
  }

  function resetFlight() {
    g.plane = SS.newPlane();
    g.mission = freshMission();
    g.particles = [];
    g.cam.heading = 0; g.cam.pitch = 0.02; g.cam.roll = 0;
    g.banner = 'Ring 1 · Airfield gate — straight ahead';
    g.bannerTimer = 4;
    g.shake = 0;
  }

  function startGame() {
    SS.audio.unlock();
    SS.audio.click();
    resetFlight();
    g.state = 'play';
    syncScreens();
  }

  function endGame(won, reason) {
    g.state = 'end';
    g.endReason = reason;
    var m = g.mission;
    var title = document.getElementById('end-title');
    var gradeEl = document.getElementById('end-grade');
    var scoreEl = document.getElementById('end-score');
    var stats = document.getElementById('end-stats');
    if (won) {
      var judged = SS.gradeFor(g);
      m.score = judged.total;
      title.textContent = m.smoothLanding ? 'A silk-smooth homecoming' : 'Home before dark';
      gradeEl.textContent = judged.grade;
      gradeEl.style.display = '';
      scoreEl.textContent = judged.total.toLocaleString('en-US');
      var t = Math.max(0, Math.ceil(m.timeLeft));
      stats.innerHTML =
        'Rings 8/8 · best combo ×' + Math.max(1, m.bestCombo) + '<br>' +
        'Fuel stars ' + m.stars + '/10 · fuel left ' + Math.round(m.fuel) + '% · hull ' +
        Math.round(m.integrity) + '%<br>' +
        'Dusk to spare ' + Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2) +
        (m.smoothLanding ? ' · smooth-landing bonus +1,500' : '');
      SS.audio.fanfare();
      burst(g.plane.x, g.plane.y + 14, g.plane.z, 90, ['#ffd23e', '#7dff9a', '#ffc456', '#ff9a7d']);
    } else {
      title.textContent = reason;
      gradeEl.style.display = 'none';
      scoreEl.textContent = m.score.toLocaleString('en-US');
      stats.innerHTML =
        'Rings ' + m.ringIndex +
        '/8 · fuel stars ' + m.stars + '/10<br>' +
        'Best combo ×' + Math.max(1, m.bestCombo) + ' · hull ' + Math.round(m.integrity) +
        '% · fuel ' + Math.round(m.fuel) + '%<br>' +
        'The mail can wait for tomorrow\'s sunset. Press Enter to try again.';
      SS.audio.crash();
    }
    SS.audio.engine(0, 0, false);
    syncScreens();
  }

  function burst(x, y, z, count, colors) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2, sp = 14 + Math.random() * 46;
      g.particles.push({
        x: x, y: y, z: z,
        vx: Math.cos(a) * sp, vy: Math.random() * 44 - 6, vz: Math.sin(a) * sp,
        life: 0.9 + Math.random() * 0.9, maxLife: 1.8,
        size: 1.6 + Math.random() * 2.6,
        color: colors[(Math.random() * colors.length) | 0]
      });
    }
  }

  function readInput() {
    var pitch = 0, roll = 0, thr = 0;
    if (keys.KeyW || keys.ArrowUp) pitch += 1;
    if (keys.KeyS || keys.ArrowDown) pitch -= 1;
    if (keys.KeyA || keys.ArrowLeft) roll -= 1;
    if (keys.KeyD || keys.ArrowRight) roll += 1;
    if (keys.KeyR || keys.ShiftLeft || keys.ShiftRight) thr += 1;
    if (keys.KeyF || keys.ControlLeft || keys.ControlRight) thr -= 1;
    if (mouse.active && g.state === 'play') {
      roll += clamp((mouse.x - 0.5) * 2.6, -1, 1);
      pitch += clamp((0.5 - mouse.y) * 2.2, -1, 1);
    }
    pitch += touch.pitch; roll += touch.roll;
    g.input.pitch = clamp(pitch, -1, 1);
    g.input.roll = clamp(roll, -1, 1);
    g.input.throttleDelta = thr;
    g.input.boost = !!(keys.Space || touch.boost);
  }

  function update(dt) {
    g.time += dt;
    g.bannerTimer = Math.max(0, g.bannerTimer - dt);
    // Particles always drift, even behind the title card.
    for (var i = g.particles.length - 1; i >= 0; i--) {
      var pt = g.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { g.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 26 * dt;
    }
    if (g.state === 'title') {
      // Slow cinematic orbit over the harbour behind the title card.
      var a = g.time * 0.045;
      g.plane.x = Math.sin(a) * 780;
      g.plane.z = -420 + Math.cos(a) * 780;
      g.plane.y = 300 + Math.sin(g.time * 0.3) * 26;
      g.plane.heading = a + Math.PI / 2;
      g.plane.roll = 0.34;
      g.plane.pitch = 0.0;
      g.plane.propAngle += dt * 34;
      syncCamera(dt, 1.6);
      return;
    }
    if (g.state !== 'play') { SS.audio.engine(0, 0, false); return; }

    readInput();
    SS.stepFlight(g, g.input, dt);
    var events = [];
    SS.updateMission(g, dt, events);
    handleEvents(events);
    g.mission.timeLeft -= dt;

    // Exhaust puffs, denser under boost.
    if (Math.random() < 0.75) {
      var p = g.plane;
      g.particles.push({
        x: p.x - Math.sin(p.heading) * 18, y: p.y - 1, z: p.z - Math.cos(p.heading) * 18,
        vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4,
        life: 0.55, maxLife: 0.55, size: p.boost > 0.2 ? 2.6 : 1.5,
        color: p.boost > 0.2 ? '#ffb35c' : 'rgba(255,240,220,0.85)'
      });
    }

    syncCamera(dt, 5.2);
    g.planeScreen.x += (g.input.roll * 0.8 - g.planeScreen.x) * (1 - Math.exp(-dt * 4));
    g.planeScreen.y += (-g.input.pitch * 0.7 - g.planeScreen.y) * (1 - Math.exp(-dt * 4));
    SS.audio.engine(g.plane.throttle, g.plane.speed, true);
    if (g.mission.fuel < 22 && g.mission.fuel > 0) SS.audio.alarm();

    checkGroundAndEnd();
  }

  function syncCamera(dt, rate) {
    var p = g.plane;
    var k = 1 - Math.exp(-dt * rate);
    var dh = ((p.heading - g.cam.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    g.cam.heading += dh * k;
    var targetPitch = g.cam.mode === 'cockpit' ? p.pitch : p.pitch * 0.72 - 0.055;
    g.cam.pitch += (targetPitch - g.cam.pitch) * k;
    var targetRoll = g.cam.mode === 'cockpit' ? p.roll : p.roll * 0.42;
    g.cam.roll += (targetRoll - g.cam.roll) * (1 - Math.exp(-dt * 3.4));
  }

  function handleEvents(events) {
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.type === 'ring') {
        SS.audio.ring(e.combo);
        burst(e.x, e.y, e.z, 46, ['#ffc456', '#ffd23e', '#fff3cf']);
        g.banner = e.name + ' clear · +' + e.points.toLocaleString('en-US') +
          (e.combo > 1 ? ' · combo ×' + e.combo : '');
        g.bannerTimer = 3.2;
      } else if (e.type === 'star') {
        SS.audio.star();
        burst(e.x, e.y, e.z, 30, ['#ffd23e', '#fff3cf']);
        g.banner = 'Fuel star · +' + SS.MISSION.starFuel + '% fuel · +250';
        g.bannerTimer = 2.4;
      } else if (e.type === 'bump') {
        SS.audio.bump();
        g.shake = 0.85;
        burst(e.x, e.y, e.z, 26, ['#ff9a7d', '#f6ecd8']);
        g.banner = 'Bump! Hull ' + Math.round(g.mission.integrity) + '% — combo lost';
        g.bannerTimer = 2.6;
      } else if (e.type === 'all-rings') {
        g.banner = 'All 8 rings clear — bring her home to the lit runway';
        g.bannerTimer = 5;
      }
    }
  }

  function checkGroundAndEnd() {
    var p = g.plane, m = g.mission;
    if (m.integrity <= 0) { endGame(false, 'The little mail plane gave up'); return; }
    if (m.timeLeft <= 0) { endGame(false, 'Dusk fell over Port Lumen'); return; }
    var ground = Math.max(SS.heightAt(p.x, p.z), 0);
    if (p.y <= ground + 7) {
      var landing = SS.judgeLanding(g);
      if (m.ringIndex >= SS.RINGS.length && landing.ok) {
        m.smoothLanding = landing.smooth;
        m.landed = true;
        p.y = ground + 7;
        endGame(true, '');
      } else if (landing.onStrip && landing.aligned && landing.gentle && m.ringIndex < SS.RINGS.length) {
        // Touch-and-go before the circuit is done: bounce back into the sky.
        p.y = ground + 26;
        p.pitch = 0.24;
        g.banner = 'Touch-and-go! Finish the rings first, then land';
        g.bannerTimer = 3;
        SS.audio.click();
      } else {
        burst(p.x, p.y + 6, p.z, 70, ['#ff9a7d', '#f2a541', '#8d7d74']);
        g.shake = 1.2;
        endGame(false, ground <= 1 ? 'A very wet landing' : 'Down in the patchwork fields');
      }
    }
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    SS.render(g, ctx, W, H);
    if (g.state === 'play' || g.state === 'pause') SS.drawHud(g, ctx, W, H);
  }

  var last = performance.now();
  var shotFrozen = false;
  function frame(now) {
    var dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!shotFrozen) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---- input wiring ---------------------------------------------------------
  window.addEventListener('keydown', function (ev) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(ev.code) >= 0) ev.preventDefault();
    keys[ev.code] = true;
    if (ev.repeat) return;
    SS.audio.unlock();
    if (ev.code === 'Enter') {
      if (g.state === 'title' || g.state === 'end') startGame();
      else if (g.state === 'pause') { g.state = 'play'; syncScreens(); }
    } else if (ev.code === 'KeyC') toggleCamera();
    else if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
    else if (ev.code === 'KeyM') toggleSound();
    else if (ev.code === 'KeyF' && ev.shiftKey) toggleFullscreen();
  });
  window.addEventListener('keyup', function (ev) { keys[ev.code] = false; });
  canvas.addEventListener('pointermove', function (ev) {
    if (ev.pointerType === 'mouse') {
      mouse.active = true;
      mouse.x = ev.clientX / W; mouse.y = ev.clientY / H;
    }
  });
  canvas.addEventListener('pointerleave', function () { mouse.active = false; });
  canvas.addEventListener('pointerdown', function () { SS.audio.unlock(); });

  function toggleCamera() {
    g.cam.mode = g.cam.mode === 'chase' ? 'cockpit' : 'chase';
    document.getElementById('btn-camera').textContent =
      g.cam.mode === 'chase' ? 'Camera (C)' : 'Cockpit (C)';
    SS.audio.click();
  }
  function togglePause() {
    if (g.state === 'play') { g.state = 'pause'; syncScreens(); }
    else if (g.state === 'pause') { g.state = 'play'; syncScreens(); }
  }
  function toggleSound() {
    var muted = SS.audio.setMuted(!SS.audio.isMuted());
    document.getElementById('btn-sound').textContent = muted ? 'Sound: off' : 'Sound: on';
  }
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-again').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart-pause').addEventListener('click', startGame);
  document.getElementById('btn-camera').addEventListener('click', function () { SS.audio.unlock(); toggleCamera(); });
  document.getElementById('btn-sound').addEventListener('click', function () { SS.audio.unlock(); toggleSound(); });
  document.getElementById('btn-pause').addEventListener('click', togglePause);

  var touchBtns = document.querySelectorAll('#touch button');
  Array.prototype.forEach.call(touchBtns, function (btn) {
    var k = btn.getAttribute('data-k');
    function on(ev) {
      ev.preventDefault(); SS.audio.unlock();
      if (k === 'left') touch.roll = -1;
      if (k === 'right') touch.roll = 1;
      if (k === 'up') touch.pitch = 1;
      if (k === 'down') touch.pitch = -1;
      if (k === 'boost') touch.boost = true;
    }
    function off(ev) {
      ev.preventDefault();
      if (k === 'left' || k === 'right') touch.roll = 0;
      if (k === 'up' || k === 'down') touch.pitch = 0;
      if (k === 'boost') touch.boost = false;
    }
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('pointerleave', off);
  });

  // ---- deterministic screenshot poses ---------------------------------------
  // Each pose is a state reachable in normal play (same plane, mission and
  // particle systems), frozen so the frame is identical on every capture.
  function applyShot(name) {
    shotFrozen = true;
    g.time = 42.5;
    if (name === 'title') {
      g.state = 'title';
      g.plane.x = -420; g.plane.z = -1420; g.plane.y = 300;
      g.plane.heading = 0.5; g.plane.pitch = -0.02; g.plane.roll = 0.28;
      g.plane.speed = 84; g.plane.throttle = 0.7;
      g.cam.heading = 0.5; g.cam.pitch = -0.07; g.cam.roll = 0.12;
    } else if (name === 'cockpit') {
      // Final approach, a different beat from the cover: every ring banked,
      // gear lamp lit, throttle eased back, lit strip filling the glass.
      resetFlight();
      g.state = 'play';
      g.cam.mode = 'cockpit';
      document.getElementById('btn-camera').textContent = 'Cockpit (C)';
      g.mission.ringIndex = 7;
      g.mission.score = 16950;
      g.mission.combo = 5; g.mission.comboTimer = 12; g.mission.bestCombo = 5;
      g.mission.stars = 6;
      g.mission.fuel = 34; g.mission.integrity = 88;
      g.mission.timeLeft = 74;
      g.plane.x = 18; g.plane.z = -1430; g.plane.y = 178;
      g.plane.heading = 0.03; g.plane.pitch = -0.04; g.plane.roll = 0.05;
      g.plane.speed = 71; g.plane.throttle = 0.58; g.plane.boost = 0;
      g.plane.vy = -2.4;
      g.banner = 'Final ring ahead — then the lit runway!';
      g.bannerTimer = 4;
      g.cam.heading = g.plane.heading;
      g.cam.pitch = g.plane.pitch;
      g.cam.roll = g.plane.roll;
    } else if (name === 'play') {
      resetFlight();
      g.state = 'play';
      // Mid-circuit: two rings banked, combo alive, diving toward the
      // harbour-town ring with the runway and lit town in frame.
      g.mission.ringIndex = 1;
      g.mission.score = 3250;
      g.mission.combo = 2; g.mission.comboTimer = 19; g.mission.bestCombo = 2;
      g.mission.stars = 2;
      g.mission.starsTaken[0] = true; g.mission.starsTaken[7] = true;
      g.mission.fuel = 78; g.mission.integrity = 92;
      g.mission.timeLeft = 187;
      g.plane.x = 120; g.plane.z = -880; g.plane.y = 235;
      g.plane.heading = 0.62; g.plane.pitch = -0.04; g.plane.roll = -0.3;
      g.plane.speed = 96; g.plane.throttle = 0.78; g.plane.boost = 0.55;
      g.plane.vy = -4;
      g.input.roll = -0.5; g.input.pitch = 0.2;
      g.banner = 'Ring 1 threaded — combo alive!';
      g.bannerTimer = 3;
      g.cam.heading = g.plane.heading;
      g.cam.pitch = g.cam.mode === 'cockpit' ? g.plane.pitch : g.plane.pitch * 0.72 - 0.055;
      g.cam.roll = g.cam.mode === 'cockpit' ? g.plane.roll : g.plane.roll * 0.42;
      burst(430, 232, -470, 40, ['#ffc456', '#ffd23e', '#fff3cf']);
      for (var i = 0; i < 26; i++) {
        g.particles.push({
          x: g.plane.x - Math.sin(g.plane.heading) * (20 + i * 7) + (Math.random() - 0.5) * 8,
          y: g.plane.y - 1 + Math.random() * 4,
          z: g.plane.z - Math.cos(g.plane.heading) * (20 + i * 7) + (Math.random() - 0.5) * 8,
          vx: 0, vy: 2, vz: 0, life: 0.5, maxLife: 0.55,
          size: 2.2, color: '#ffb35c'
        });
      }
    } else if (name === 'win') {
      resetFlight();
      g.state = 'play';
      g.mission.ringIndex = 8;
      g.mission.score = 21900;
      g.mission.bestCombo = 5; g.mission.stars = 6;
      g.mission.fuel = 41; g.mission.integrity = 84;
      g.mission.timeLeft = 63;
      g.mission.smoothLanding = true;
      g.plane.x = 0; g.plane.z = -560; g.plane.y = 15;
      g.plane.heading = 0; g.plane.pitch = 0.03; g.plane.roll = 0;
      g.plane.speed = 52; g.plane.throttle = 0.3;
      g.cam.heading = 0; g.cam.pitch = -0.03; g.cam.roll = 0;
      endGame(true, '');
      shotFrozen = true;
    }
    syncScreens();
    draw();
  }

  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot) applyShot(shot);
  else syncScreens();

  // Test hooks (develop-web-game skill): deterministic stepping + text state.
  window.advanceTime = function (ms) {
    var steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (var i = 0; i < steps; i++) update(1 / 60);
    draw();
  };
  window.render_game_to_text = function () {
    var p = g.plane, m = g.mission;
    return JSON.stringify({
      note: 'x east, z north, y altitude; heading 0=north clockwise',
      state: g.state, camera: g.cam.mode,
      plane: {
        x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
        headingDeg: Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360),
        knots: Math.round(p.speed * 1.94), throttle: +p.throttle.toFixed(2)
      },
      mission: {
        ring: m.ringIndex + '/8', score: m.score, combo: m.combo,
        stars: m.stars, fuel: Math.round(m.fuel),
        integrity: Math.round(m.integrity), timeLeft: Math.round(m.timeLeft)
      },
      particles: g.particles.length, banner: g.banner
    });
  };

  requestAnimationFrame(frame);
})();
