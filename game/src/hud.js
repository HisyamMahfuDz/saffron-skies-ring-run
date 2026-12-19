// Saffron Skies — heads-up display: compass ribbon, speed and altitude
// tapes, variometer, throttle, mission banner, score/combo, dusk timer,
// fuel and hull bars, island minimap and the off-screen ring arrow.
// Everything is anchored to screen edges and scales with the short side,
// so the same HUD works on a desktop monitor and a phone (game-ui-ux).
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};
  var clamp = SS.clamp;

  function panel(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(22,26,52,0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function bar(ctx, x, y, w, h, frac, color, label, valueText, fs) {
    ctx.fillStyle = 'rgba(255,247,232,0.92)';
    ctx.font = '700 ' + fs + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + h / 2);
    var bx = x + fs * 3.4, bw = w - fs * 3.4;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(bx, y, bw, h);
    ctx.fillStyle = color;
    ctx.fillRect(bx, y, bw * clamp(frac, 0, 1), h);
    ctx.strokeStyle = 'rgba(255,217,138,0.6)';
    ctx.strokeRect(bx, y, bw, h);
    ctx.fillStyle = '#fff7e8';
    ctx.textAlign = 'right';
    ctx.fillText(valueText, bx + bw - 4, y + h / 2);
  }

  SS.drawHud = function (g, ctx, w, h) {
    var p = g.plane, m = g.mission;
    var u = clamp(Math.min(w, h) / 800, 0.52, 1.25); // HUD scale unit
    var fs = Math.round(15 * u);
    ctx.save();
    ctx.textBaseline = 'middle';

    drawCompass(g, ctx, w, u, fs);
    drawMissionBanner(g, ctx, w, u, fs);
    drawScore(g, ctx, u, fs);
    if (g.cam.mode !== 'cockpit') { // cockpit gauges carry these instead
      drawTape(ctx, 14 * u, h * 0.3, 86 * u, h * 0.4, 'ALT ft', Math.round(p.y * 3.28), 200, u, fs, '#ffd98a');
      drawTape(ctx, w - 100 * u, h * 0.3, 86 * u, h * 0.4, 'KNOTS', Math.round(p.speed * 1.94), 40, u, fs, '#7fd4ff');
      drawVariometer(g, ctx, w, h, u, fs);
      drawBars(g, ctx, w, h, u, fs);
      drawMinimap(g, ctx, w, h, u);
    } else {
      drawTimerOnly(g, ctx, w, u);
    }
    drawRingArrow(g, ctx, w, h, u, fs);
    drawReticle(g, ctx, w, h, u);

    // Warnings stack above the bars.
    var warnings = [];
    if (m.fuel <= 0) warnings.push('OUT OF FUEL — GLIDE TO THE STRIP');
    else if (m.fuel < 22) warnings.push('LOW FUEL — FIND A GOLD STAR');
    if (m.integrity < 35) warnings.push('HULL CRITICAL');
    if (p.speed < 48 && g.state === 'play') warnings.push('STALL SPEED');
    if (m.timeLeft < 30 && g.state === 'play') warnings.push('DUSK IS FALLING — LAND NOW');
    ctx.textAlign = 'center';
    for (var i = 0; i < warnings.length; i++) {
      if ((g.time * 1.6 + i * 0.3) % 1 < 0.72) {
        ctx.font = '800 ' + Math.round(19 * u) + 'px "Trebuchet MS", sans-serif';
        var tw = ctx.measureText(warnings[i]).width;
        panel(ctx, w / 2 - tw / 2 - 16 * u, h * 0.78 + i * 34 * u, tw + 32 * u, 30 * u, 9 * u);
        ctx.fillStyle = '#ff9a7d';
        ctx.fillText(warnings[i], w / 2, h * 0.78 + i * 34 * u + 16 * u);
      }
    }
    ctx.restore();
  };

  function headingDeg(p) {
    var d = Math.round(p.heading * 180 / Math.PI) % 360;
    return d < 0 ? d + 360 : d;
  }

  function drawCompass(g, ctx, w, u, fs) {
    var pw = Math.min(w * 0.44, 460 * u), ph = 40 * u;
    var x = w / 2 - pw / 2, y = 12 * u;
    panel(ctx, x, y, pw, ph, 10 * u);
    var deg = headingDeg(g.plane);
    var pxPerDeg = pw / 120;
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 4, y + 2, pw - 8, ph - 4); ctx.clip();
    ctx.textAlign = 'center';
    for (var hdAbs = Math.ceil((deg - 70) / 5) * 5; hdAbs <= deg + 70; hdAbs += 5) {
      var d = hdAbs - deg;
      var hd = ((hdAbs % 360) + 360) % 360;
      var tx = w / 2 + d * pxPerDeg;
      var major = hd % 45 === 0, mid = hd % 15 === 0;
      ctx.strokeStyle = major ? '#ffd98a' : 'rgba(255,233,196,0.55)';
      ctx.lineWidth = major ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(tx, y + ph - 6 * u);
      ctx.lineTo(tx, y + ph - (major ? 18 : mid ? 13 : 9) * u);
      ctx.stroke();
      if (major) {
        var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
        ctx.fillStyle = hd === 0 ? '#ff9a7d' : '#ffe9c4';
        ctx.font = '800 ' + Math.round(15 * u) + 'px "Trebuchet MS", sans-serif';
        ctx.fillText(names[hd], tx, y + 13 * u);
      }
    }
    ctx.restore();
    // Centre caret + digital heading.
    ctx.fillStyle = '#ffc456';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 8 * u, y - 2); ctx.lineTo(w / 2 + 8 * u, y - 2); ctx.lineTo(w / 2, y + 9 * u);
    ctx.closePath(); ctx.fill();
    ctx.font = '800 ' + fs + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff7e8';
    if (w > 700) ctx.fillText('HDG ' + ('00' + deg).slice(-3) + '°', x + pw + 12 * u, y + ph / 2);
  }

  function drawMissionBanner(g, ctx, w, u, fs) {
    var m = g.mission;
    var text;
    if (g.bannerTimer > 0 && g.banner) text = g.banner;
    else if (m.ringIndex < SS.RINGS.length) {
      var ring = SS.RINGS[m.ringIndex];
      var dist = Math.round(SS.dist3(g.plane.x, g.plane.y, g.plane.z, ring.x, ring.y, ring.z));
      text = 'Ring ' + (m.ringIndex + 1) + '/8 · ' + ring.name + ' · ' + dist + ' m';
    } else {
      text = 'All rings clear — land on the lit runway, heading north';
    }
    ctx.font = '800 ' + Math.round(18 * u) + 'px "Trebuchet MS", sans-serif';
    var tw = ctx.measureText(text).width;
    var pw = tw + 44 * u, ph = 38 * u;
    var bannerY = w < 620 ? 92 : 60 * u;
    panel(ctx, w / 2 - pw / 2, bannerY, pw, ph, 12 * u);
    // Ring pips.
    for (var i = 0; i < SS.RINGS.length; i++) {
      ctx.beginPath();
      ctx.arc(w / 2 - pw / 2 + 18 * u + i * 0, bannerY + ph / 2, 0.1, 0, 1);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, bannerY + ph / 2 + 1);
    // Progress pips under the banner.
    var pipY = bannerY + ph + 12 * u;
    for (var j = 0; j < SS.RINGS.length; j++) {
      var px = w / 2 + (j - 3.5) * 26 * u;
      ctx.beginPath(); ctx.arc(px, pipY, 8 * u, 0, Math.PI * 2);
      ctx.fillStyle = j < m.ringIndex ? '#7dff9a' : (j === m.ringIndex ? '#ffc456' : 'rgba(255,255,255,0.25)');
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,26,52,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#26304f';
      ctx.font = '800 ' + Math.round(11 * u) + 'px "Trebuchet MS", sans-serif';
      ctx.fillText(String(j + 1), px, pipY + 0.5);
    }
  }

  function drawScore(g, ctx, u, fs) {
    var m = g.mission;
    panel(ctx, 14 * u, 12 * u, 208 * u, 86 * u, 12 * u);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf87';
    ctx.font = '700 ' + Math.round(13 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText('SCORE', 28 * u, 32 * u);
    ctx.fillStyle = '#fff7e8';
    ctx.font = '800 ' + Math.round(30 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText(m.score.toLocaleString('en-US'), 28 * u, 62 * u);
    if (m.combo > 1) {
      ctx.fillStyle = '#ffc456';
      ctx.font = '800 ' + Math.round(17 * u) + 'px "Trebuchet MS", sans-serif';
      ctx.fillText('COMBO ×' + m.combo, 128 * u, 34 * u);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(128 * u, 46 * u, 78 * u, 6 * u);
      ctx.fillStyle = '#ffc456';
      ctx.fillRect(128 * u, 46 * u, 78 * u * clamp(m.comboTimer / SS.MISSION.comboWindow, 0, 1), 6 * u);
    }
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '700 ' + Math.round(13.5 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText('★ ' + m.stars + '/10 fuel stars', 28 * u, 88 * u);
  }

  function drawTape(ctx, x, y, w, h, label, value, step, u, fs, color) {
    panel(ctx, x, y, w, h, 10 * u);
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 2, y + 2, w - 4, h - 4); ctx.clip();
    ctx.textAlign = 'center';
    var pxPerUnit = (h * 0.42) / step;
    var base = Math.round(value / step) * step;
    for (var v = base - step * 3; v <= base + step * 3; v += step / 2) {
      if (v < 0) continue;
      var ty = y + h / 2 - (v - value) * pxPerUnit;
      if (ty < y + 8 || ty > y + h - 8) continue;
      var major = Math.abs(v % step) < 0.01;
      ctx.strokeStyle = 'rgba(255,233,196,0.65)';
      ctx.lineWidth = major ? 2 : 1.1;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.14, ty);
      ctx.lineTo(x + w * (major ? 0.4 : 0.3), ty);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#ffe9c4';
        ctx.font = '700 ' + Math.round(13 * u) + 'px "Trebuchet MS", sans-serif';
        ctx.fillText(String(v), x + w * 0.68, ty);
      }
    }
    ctx.restore();
    // Current-value window.
    ctx.fillStyle = '#b4552d';
    var wy = y + h / 2 - 17 * u;
    ctx.beginPath();
    ctx.moveTo(x + 3, wy); ctx.lineTo(x + w - 14 * u, wy); ctx.lineTo(x + w - 3, y + h / 2);
    ctx.lineTo(x + w - 14 * u, wy + 34 * u); ctx.lineTo(x + 3, wy + 34 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.font = '800 ' + Math.round(19 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(value), x + w / 2 - 5 * u, y + h / 2 + 1);
    ctx.fillStyle = color;
    ctx.font = '800 ' + Math.round(13 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText(label, x + w / 2, y - 12 * u);
  }

  function drawVariometer(g, ctx, w, h, u, fs) {
    var x = 14 * u, y = h * 0.3 + h * 0.4 + 22 * u;
    panel(ctx, x, y, 86 * u, 44 * u, 10 * u);
    var fpm = Math.round(g.plane.vy * 197);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf87';
    ctx.font = '700 ' + Math.round(11.5 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText('VARIO fpm', x + 43 * u, y + 13 * u);
    ctx.fillStyle = fpm >= 0 ? '#7dff9a' : '#ff9a7d';
    ctx.font = '800 ' + Math.round(18 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText((fpm > 0 ? '+' : '') + fpm, x + 43 * u, y + 33 * u);
  }

  function drawBars(g, ctx, w, h, u, fs) {
    var m = g.mission, p = g.plane;
    var bw = 300 * u, bh = 20 * u, x = 14 * u, y = h - 96 * u;
    panel(ctx, x - 6 * u, y - 12 * u, bw + 12 * u, 96 * u, 12 * u);
    bar(ctx, x, y, bw, bh, p.throttle, '#7fd4ff', 'THR', Math.round(p.throttle * 100) + '%', fs);
    bar(ctx, x, y + 28 * u, bw, bh, m.fuel / 100, m.fuel < 22 ? '#ff7d6b' : '#f2a541', 'FUEL', Math.round(m.fuel) + '%', fs);
    bar(ctx, x, y + 56 * u, bw, bh, m.integrity / 100, m.integrity < 35 ? '#ff7d6b' : '#c9a7ff', 'HULL', Math.round(m.integrity) + '%', fs);
    drawTimerOnly(g, ctx, w, u);
  }

  function drawTimerOnly(g, ctx, w, u) {
    var m = g.mission;
    var t = Math.max(0, Math.ceil(m.timeLeft));
    var mm = Math.floor(t / 60), ss = ('0' + (t % 60)).slice(-2);
    var timerY = w < 620 ? 44 : 54 * u;
    panel(ctx, w - 172 * u, timerY, 158 * u, 52 * u, 12 * u);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf87';
    ctx.font = '700 ' + Math.round(12 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText('DUSK TIMER', w - 93 * u, timerY + 16 * u);
    ctx.fillStyle = t < 30 ? '#ff9a7d' : '#fff7e8';
    ctx.font = '800 ' + Math.round(26 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.fillText(mm + ':' + ss, w - 93 * u, timerY + 40 * u);
  }

  function drawMinimap(g, ctx, w, h, u) {
    var size = 168 * u, x = w - size - 14 * u, y = h - size - 14 * u;
    panel(ctx, x - 6 * u, y - 6 * u, size + 12 * u, size + 12 * u, 14 * u);
    var scale = size / 4600;
    function mx(wx) { return x + size / 2 + wx * scale; }
    function mz(wz) { return y + size / 2 - wz * scale; }
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
    ctx.fillStyle = '#2e6f8e'; ctx.fillRect(x, y, size, size);
    // Island blob.
    ctx.beginPath();
    ctx.ellipse(mx(0), mz(60), 2100 * scale, 1850 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8fae4e'; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx(760), mz(1150), 560 * scale, 560 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#a08a7a'; ctx.fill();
    // River + town + runway.
    ctx.strokeStyle = '#3d8fa8'; ctx.lineWidth = Math.max(2, 5 * u);
    ctx.beginPath();
    for (var z = -1400; z <= 1400; z += 140) {
      var rx = SS.riverX(z);
      if (z === -1400) ctx.moveTo(mx(rx), mz(z)); else ctx.lineTo(mx(rx), mz(z));
    }
    ctx.stroke();
    ctx.fillStyle = '#e8b98d';
    ctx.fillRect(mx(330), mz(-60), 640 * scale, 920 * scale);
    ctx.fillStyle = '#3c414d';
    ctx.fillRect(mx(-34), mz(-250), 68 * scale, 700 * scale);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(mx(-4), mz(-250), 8 * scale, 700 * scale);
    // Stars, balloons, rings.
    var i;
    ctx.fillStyle = '#ffd23e';
    for (i = 0; i < SS.STARS.length; i++) {
      if (g.mission.starsTaken[i]) continue;
      ctx.beginPath(); ctx.arc(mx(SS.STARS[i].x), mz(SS.STARS[i].z), 3.2 * u, 0, Math.PI * 2); ctx.fill();
    }
    for (i = 0; i < SS.BALLOONS.length; i++) {
      var bp = SS.balloonPos(SS.BALLOONS[i], g.time);
      ctx.beginPath(); ctx.arc(mx(bp.x), mz(bp.z), 4.4 * u, 0, Math.PI * 2);
      ctx.fillStyle = SS.BALLOONS[i].hue; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (i = 0; i < SS.RINGS.length; i++) {
      var ring = SS.RINGS[i];
      ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), (i === g.mission.ringIndex ? 8 : 5.5) * u, 0, Math.PI * 2);
      ctx.fillStyle = i < g.mission.ringIndex ? '#7dff9a' : (i === g.mission.ringIndex ? '#ffc456' : 'rgba(255,255,255,0.75)');
      ctx.fill();
      ctx.fillStyle = '#26304f';
      ctx.font = '800 ' + Math.round(9 * u) + 'px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), mx(ring.x), mz(ring.z) + 0.5);
    }
    // The plane, as a heading wedge.
    var p = g.plane;
    ctx.save();
    ctx.translate(mx(p.x), mz(p.z));
    ctx.rotate(p.heading);
    ctx.beginPath();
    ctx.moveTo(0, -11 * u); ctx.lineTo(7 * u, 8 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-7 * u, 8 * u);
    ctx.closePath();
    ctx.fillStyle = '#fff7e8'; ctx.fill();
    ctx.strokeStyle = '#b4552d'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = '#ffcf87';
    ctx.font = '700 ' + Math.round(11.5 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('PORT LUMEN', x + 2 * u, y - 14 * u);
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', x + size, y - 14 * u);
  }

  function drawRingArrow(g, ctx, w, h, u, fs) {
    var m = g.mission;
    var target = m.ringIndex < SS.RINGS.length
      ? SS.RINGS[m.ringIndex]
      : { x: 0, y: 30, z: -600 };
    if (!g.project) return;
    var s = g.project(target.x, target.y, target.z);
    var onScreen = s && s.x > 70 && s.x < w - 70 && s.y > 90 && s.y < h - 70;
    if (onScreen) return;
    // Bearing relative to the nose, drawn as an edge arrow.
    var p = g.plane;
    var bearing = Math.atan2(target.x - p.x, target.z - p.z);
    var rel = ((bearing - p.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    var cxp = w / 2, cyp = h * 0.46;
    var rad = Math.min(w, h) * 0.34;
    var ax = cxp + Math.sin(rel) * rad;
    var ay = cyp - Math.cos(rel) * rad * 0.72;
    var dist = Math.round(SS.dist3(p.x, p.y, p.z, target.x, target.y, target.z));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -22 * u); ctx.lineTo(15 * u, 12 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-15 * u, 12 * u);
    ctx.closePath();
    ctx.fillStyle = '#ffc456'; ctx.fill();
    ctx.strokeStyle = '#b4552d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '800 ' + Math.round(14 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(dist + ' m', ax, ay + 30 * u);
  }

  function drawReticle(g, ctx, w, h, u) {
    if (g.cam.mode !== 'cockpit') return;
    ctx.strokeStyle = 'rgba(255,217,138,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w / 2, h * 0.46, 16 * u, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w / 2 - 30 * u, h * 0.46); ctx.lineTo(w / 2 - 18 * u, h * 0.46);
    ctx.moveTo(w / 2 + 18 * u, h * 0.46); ctx.lineTo(w / 2 + 30 * u, h * 0.46);
    ctx.stroke();
  }
})();
