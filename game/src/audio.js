// Saffron Skies — procedural WebAudio: a puttering propeller engine whose
// pitch follows the throttle, ring chimes, a fuel-star sparkle, a low-fuel
// alarm and a soft thud for bumps. No audio files, everything synthesised.
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};

  var ctx = null, master = null, engineOsc = null, engineOsc2 = null,
    engineGain = null, engineFilter = null, muted = false, alarmAt = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, gain tied to throttle.
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'square';
    engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineOsc2.start();
    return true;
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ensure()) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, cutoff) {
    if (!ensure()) return;
    var n = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 900;
    var gn = ctx.createGain(); gn.gain.value = vol || 0.3;
    src.connect(f); f.connect(gn); gn.connect(master);
    src.start();
  }

  SS.audio = {
    unlock: function () { ensure(); },
    setMuted: function (v) {
      muted = v;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    isMuted: function () { return muted; },
    // Called every frame while flying; cheap parameter ramps only.
    engine: function (throttle, speed, flying) {
      if (!ctx || !engineOsc) return;
      var t = ctx.currentTime;
      var base = 52 + throttle * 74 + speed * 0.22;
      engineOsc.frequency.setTargetAtTime(base, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.08);
      engineFilter.frequency.setTargetAtTime(320 + throttle * 760, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.075 : 0, t, 0.12);
    },
    ring: function (combo) {
      var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];
      var root = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
      tone(root, 0.5, 'sine', 0.26, 0);
      tone(root * 1.5, 0.55, 'sine', 0.2, 0.07);
      tone(root * 2, 0.7, 'triangle', 0.16, 0.14);
    },
    star: function () {
      tone(1318.5, 0.28, 'triangle', 0.2, 0);
      tone(1760, 0.4, 'triangle', 0.18, 0.08);
    },
    bump: function () { noiseBurst(0.28, 0.4, 520); tone(96, 0.32, 'sine', 0.32, 0, 52); },
    alarm: function () {
      var now = performance.now();
      if (now - alarmAt < 1400) return;
      alarmAt = now;
      tone(880, 0.16, 'square', 0.07, 0);
      tone(880, 0.16, 'square', 0.07, 0.22);
    },
    fanfare: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.55, 'triangle', 0.24, i * 0.16);
    },
    crash: function () { noiseBurst(0.8, 0.5, 700); tone(140, 0.9, 'sawtooth', 0.2, 0, 38); },
    click: function () { tone(740, 0.09, 'triangle', 0.14, 0); }
  };
})();
