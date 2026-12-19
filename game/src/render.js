// Saffron Skies — renderer. A hand-rolled perspective projection over a
// painter-sorted polygon world: sunset sky, sea, island terrain, harbour
// town, runway with lamps, balloons, rings and fuel stars, then the mail
// plane itself (big in chase view) or its lit cockpit. No libraries.
(function () {
  'use strict';
  var SS = window.SS = window.SS || {};
  var clamp = SS.clamp;

  var shadeCache = {};
  function shade(hex, f) {
    var key = hex + '|' + f.toFixed(2);
    if (shadeCache[key]) return shadeCache[key];
    var n = parseInt(hex.slice(1), 16);
    var r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
    var gg = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
    var b = clamp((n & 255) * f, 0, 255) | 0;
    // Sunset grade: push everything a touch warm.
    r = clamp(r * 1.06 + 8, 0, 255) | 0; b = clamp(b * 0.94, 0, 255) | 0;
    var out = 'rgb(' + r + ',' + gg + ',' + b + ')';
    shadeCache[key] = out;
    return out;
  }

  SS.render = function (g, ctx, w, h) {
    var p = g.plane, cam = g.cam;
    var basis = SS.cameraBasis(cam.heading, cam.pitch, cam.roll);
    var focal = h * 0.98, cx = w / 2, cy = h * 0.52;
    var camPos;
    if (cam.mode === 'cockpit') {
      camPos = { x: p.x + basis.f.x * 5, y: p.y + 3.2, z: p.z + basis.f.z * 5 };
    } else {
      camPos = {
        x: p.x - basis.f.x * 62 + basis.u.x * 15,
        y: p.y - basis.f.y * 62 + 15,
        z: p.z - basis.f.z * 62 + basis.u.z * 15
      };
    }
    g.shake = Math.max(0, g.shake - 0.016);
    var shX = g.shake > 0 ? (Math.random() - 0.5) * g.shake * 26 : 0;
    var shY = g.shake > 0 ? (Math.random() - 0.5) * g.shake * 26 : 0;

    function project(x, y, z) {
      var dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z;
      var depth = dx * basis.f.x + dy * basis.f.y + dz * basis.f.z;
      if (depth < 3) return null;
      var rx = dx * basis.r.x + dy * basis.r.y + dz * basis.r.z;
      var uy = dx * basis.u.x + dy * basis.u.y + dz * basis.u.z;
      return {
        x: cx + shX + (rx / depth) * focal,
        y: cy + shY - (uy / depth) * focal,
        depth: depth, scale: focal / depth
      };
    }
    g.project = project; // HUD uses it for the ring arrow

    drawSky(g, ctx, w, h, basis, focal, cx, cy);

    var polys = [];
    function quad(a, b, c, d, fill) {
      var pa = project(a[0], a[1], a[2]), pb = project(b[0], b[1], b[2]);
      var pc = project(c[0], c[1], c[2]), pd = project(d[0], d[1], d[2]);
      if (!pa || !pb || !pc || !pd) return;
      var depth = (pa.depth + pb.depth + pc.depth + pd.depth) / 4;
      if (depth > 4600) return;
      polys.push({ pts: [pa, pb, pc, pd], depth: depth + (quad.bias || 0), fill: fill });
    }
    function tri(a, b, c, fill) {
      var pa = project(a[0], a[1], a[2]), pb = project(b[0], b[1], b[2]), pc = project(c[0], c[1], c[2]);
      if (!pa || !pb || !pc) return;
      polys.push({ pts: [pa, pb, pc], depth: (pa.depth + pb.depth + pc.depth) / 3, fill: fill });
    }

    // Sea: broad quads with a checker of sunset glints.
    var seaStep = 300;
    for (var sx = -3600; sx < 3600; sx += seaStep) {
      for (var sz = -3600; sz < 3600; sz += seaStep) {
        var ecx = (sx + seaStep / 2) / 2100, ecz = (sz + seaStep / 2 - 60) / 1850;
        if (ecx * ecx + ecz * ecz < 0.86) continue; // island terrain covers this
        var glint = ((sx / seaStep + sz / seaStep) % 2 + 2) % 2;
        quad([sx, 0, sz], [sx + seaStep, 0, sz], [sx + seaStep, 0, sz + seaStep], [sx, 0, sz + seaStep],
          glint ? '#2e6f8e' : '#357d9c');
      }
    }

    // Island terrain grid, shaded by slope toward the setting sun (west).
    var step = 95, ext = 2185;
    var grid = {};
    function vertex(gx, gz) {
      var key = gx + ',' + gz;
      if (!grid[key]) {
        var x = -ext + gx * step, z = -ext + gz * step;
        grid[key] = [x, SS.heightAt(x, z), z];
      }
      return grid[key];
    }
    var n = Math.floor((ext * 2) / step);
    for (var ix = 0; ix < n; ix++) {
      for (var iz = 0; iz < n; iz++) {
        var a = vertex(ix, iz), b = vertex(ix + 1, iz), c = vertex(ix + 1, iz + 1), d = vertex(ix, iz + 1);
        var midH = (a[1] + b[1] + c[1] + d[1]) / 4;
        if (midH < -14) continue; // deep under the sea quads already
        var slope = clamp(1 + ((a[1] + d[1]) - (b[1] + c[1])) / 130, 0.62, 1.28);
        var mx = (a[0] + c[0]) / 2, mz = (a[2] + c[2]) / 2;
        quad(a, b, c, d, shade(SS.surfaceColor(mx, mz, midH), slope));
      }
    }

    quad.bias = -60; drawRunway(quad, project, polys, g); quad.bias = 0;
    drawTown(quad, tri, project, polys, g, camPos);
    drawTrees(tri, project, polys, g);
    drawBoats(quad, tri, g);
    drawTower(quad, tri, project, polys, g);

    polys.sort(function (u, v) { return v.depth - u.depth; });
    for (var i = 0; i < polys.length; i++) {
      var poly = polys[i];
      ctx.beginPath();
      ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (var j = 1; j < poly.pts.length; j++) ctx.lineTo(poly.pts[j].x, poly.pts[j].y);
      ctx.closePath();
      ctx.fillStyle = poly.fill;
      ctx.fill();
    }

    drawLamps(ctx, project, g);
    drawBillboards(g, ctx, project, basis);   // clouds, balloons, stars, rings
    drawParticles(g, ctx, project);

    if (cam.mode === 'cockpit') drawCockpit(g, ctx, w, h);
    else drawPlaneChase(g, ctx, w, h);
  };

  function drawSky(g, ctx, w, h, basis, focal, cx, cy) {
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#26356b');
    grad.addColorStop(0.34, '#6b4479');
    grad.addColorStop(0.55, '#c95d63');
    grad.addColorStop(0.72, '#ef8f4c');
    grad.addColorStop(1, '#f7b267');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Early stars up high.
    ctx.fillStyle = 'rgba(255,244,214,0.8)';
    for (var i = 0; i < 70; i++) {
      var sx = (i * 173.3) % w, sy = (i * 97.7) % (h * 0.34);
      var tw = 0.5 + 0.5 * Math.sin(g.time * 2 + i * 1.7);
      ctx.globalAlpha = 0.25 + 0.55 * tw;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // The sun sits low in the west-northwest; project its direction.
    var sunDir = { x: -0.82, y: 0.13, z: 0.42 };
    var depth = sunDir.x * basis.f.x + sunDir.y * basis.f.y + sunDir.z * basis.f.z;
    if (depth > 0.08) {
      var rx = sunDir.x * basis.r.x + sunDir.y * basis.r.y + sunDir.z * basis.r.z;
      var uy = sunDir.x * basis.u.x + sunDir.y * basis.u.y + sunDir.z * basis.u.z;
      var px = cx + (rx / depth) * focal, py = cy - (uy / depth) * focal;
      var glow = ctx.createRadialGradient(px, py, 4, px, py, h * 0.42);
      glow.addColorStop(0, 'rgba(255,226,160,0.95)');
      glow.addColorStop(0.18, 'rgba(255,178,102,0.55)');
      glow.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - h * 0.42, py - h * 0.42, h * 0.84, h * 0.84);
      ctx.beginPath();
      ctx.arc(px, py, h * 0.045, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9b8';
      ctx.fill();
    }
  }

  function drawRunway(quad, project, polys, g) {
    var rw = SS.RUNWAY, y = 8.2;
    quad([-rw.halfW, y, rw.z0], [rw.halfW, y, rw.z0], [rw.halfW, y, rw.z1], [-rw.halfW, y, rw.z1], '#3c414d');
    quad([-rw.halfW - 26, y - 0.4, rw.z0 - 30], [rw.halfW + 26, y - 0.4, rw.z0 - 30],
      [rw.halfW + 26, y - 0.4, rw.z1 + 30], [-rw.halfW - 26, y - 0.4, rw.z1 + 30], '#9aa0a4');
    // Centreline dashes and threshold piano keys.
    for (var z = rw.z0 + 40; z < rw.z1 - 30; z += 64) {
      quad([-2.4, y + 0.3, z], [2.4, y + 0.3, z], [2.4, y + 0.3, z + 34], [-2.4, y + 0.3, z + 34], '#f6ecd8');
    }
    for (var x = -rw.halfW + 6; x < rw.halfW - 4; x += 12) {
      quad([x, y + 0.3, rw.z0 + 8], [x + 6, y + 0.3, rw.z0 + 8], [x + 6, y + 0.3, rw.z0 + 52], [x, y + 0.3, rw.z0 + 52], '#f6ecd8');
    }
    // Hangar + windsock beside the strip.
    quad([86, 8, -760], [196, 8, -760], [196, 8, -640], [86, 8, -640], '#7a4a63');
    quad([86, 46, -760], [196, 46, -760], [196, 46, -640], [86, 46, -640], '#96502f');
    quad([86, 8, -640], [196, 8, -640], [196, 46, -640], [86, 46, -640], shade('#e8b98d', 0.92));
    quad([196, 8, -760], [196, 8, -640], [196, 46, -640], [196, 46, -760], shade('#e8b98d', 0.72));
  }

  function drawTown(quad, tri, project, polys, g, camPos) {
    for (var i = 0; i < SS.buildings.length; i++) {
      var b = SS.buildings[i];
      var dx = b.x - camPos.x, dz = b.z - camPos.z;
      if (dx * dx + dz * dz > 2600 * 2600) continue;
      var x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
      var y0 = b.y - 4, y1 = b.y + b.h;
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], shade(b.wall, 0.98)); // south
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], shade(b.wall, 0.74)); // east
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], shade(b.wall, 0.86)); // north
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], shade(b.wall, 1.08)); // west, sunlit
      if (b.spire) {
        tri([x0 - 4, y1, z1 + 4], [x1 + 4, y1, z1 + 4], [b.x, y1 + 74, b.z], shade(b.roof, 1.0));
        tri([x1 + 4, y1, z1 + 4], [x1 + 4, y1, z0 - 4], [b.x, y1 + 74, b.z], shade(b.roof, 0.78));
        tri([x0 - 4, y1, z0 - 4], [x0 - 4, y1, z1 + 4], [b.x, y1 + 74, b.z], shade(b.roof, 1.12));
      } else {
        // Gabled roof: ridge along z.
        quad([x0 - 3, y1, z0 - 3], [b.x, y1 + b.w * 0.34, z0 - 3], [b.x, y1 + b.w * 0.34, z1 + 3], [x0 - 3, y1, z1 + 3], shade(b.roof, 1.1));
        quad([b.x, y1 + b.w * 0.34, z0 - 3], [x1 + 3, y1, z0 - 3], [x1 + 3, y1, z1 + 3], [b.x, y1 + b.w * 0.34, z1 + 3], shade(b.roof, 0.8));
      }
      b._near = Math.sqrt(dx * dx + dz * dz);
    }
  }

  function drawTrees(tri, project, polys, g) {
    var p = g.plane;
    for (var i = 0; i < SS.trees.length; i++) {
      var t = SS.trees[i];
      var dx = t.x - p.x, dz = t.z - p.z;
      if (dx * dx + dz * dz > 1700 * 1700) continue;
      var s = t.s, tone = t.tone > 0.5 ? '#3f6b3a' : '#527a3e';
      // Two stacked pine triangles, billboarded around the vertical axis.
      var ang = Math.atan2(p.x - t.x, p.z - t.z);
      var rx = Math.cos(ang), rz = -Math.sin(ang);
      tri([t.x - rx * s * 0.62, t.y + s * 0.25, t.z - rz * s * 0.62],
          [t.x + rx * s * 0.62, t.y + s * 0.25, t.z + rz * s * 0.62],
          [t.x, t.y + s * 1.5, t.z], shade(tone, 0.95));
      tri([t.x - rx * s * 0.42, t.y + s * 0.95, t.z - rz * s * 0.42],
          [t.x + rx * s * 0.42, t.y + s * 0.95, t.z + rz * s * 0.42],
          [t.x, t.y + s * 2.05, t.z], shade(tone, 1.12));
    }
  }

  function drawBoats(quad, tri, g) {
    for (var i = 0; i < SS.boats.length; i++) {
      var b = SS.boats[i];
      var fx = Math.sin(b.heading), fz = Math.cos(b.heading);
      var rx = Math.cos(b.heading), rz = -Math.sin(b.heading);
      var bob = Math.sin(g.time * 0.9 + b.seed) * 1.6;
      quad([b.x - fx * 26 - rx * 8, 2 + bob, b.z - fz * 26 - rz * 8],
           [b.x - fx * 26 + rx * 8, 2 + bob, b.z - fz * 26 + rz * 8],
           [b.x + fx * 34, 5 + bob, b.z + fz * 34],
           [b.x + fx * 34, 5 + bob, b.z + fz * 34], '#8a4a34');
      tri([b.x, 8 + bob, b.z], [b.x - fx * 22, 10 + bob, b.z - fz * 22],
          [b.x, 52 + bob, b.z], '#f6ecd8');
      tri([b.x, 8 + bob, b.z], [b.x + fx * 26, 10 + bob, b.z + fz * 26],
          [b.x, 44 + bob, b.z], '#eecfa8');
    }
  }

  function drawTower(quad, tri, project, polys, g) {
    var t = SS.TOWER, y0 = t.y - 4, y1 = t.y + t.h;
    // Striped harbour tower: four faces, alternating bands.
    var bands = 5;
    for (var i = 0; i < bands; i++) {
      var ya = y0 + (y1 - y0) * i / bands, yb = y0 + (y1 - y0) * (i + 1) / bands;
      var ra = 17 - i * 1.6, rb = 17 - (i + 1) * 1.6;
      var col = i % 2 ? '#f2dfc0' : '#c94f4c';
      quad([t.x - ra, ya, t.z + ra], [t.x + ra, ya, t.z + ra], [t.x + rb, yb, t.z + rb], [t.x - rb, yb, t.z + rb], shade(col, 0.98));
      quad([t.x + ra, ya, t.z + ra], [t.x + ra, ya, t.z - ra], [t.x + rb, yb, t.z - rb], [t.x + rb, yb, t.z + rb], shade(col, 0.74));
      quad([t.x - ra, ya, t.z - ra], [t.x - ra, ya, t.z + ra], [t.x - rb, yb, t.z + rb], [t.x - rb, yb, t.z - rb], shade(col, 1.1));
    }
    quad([t.x - 13, y1, t.z + 13], [t.x + 13, y1, t.z + 13], [t.x + 13, y1 + 18, t.z + 13], [t.x - 13, y1 + 18, t.z + 13], '#ffd98a');
    tri([t.x - 16, y1 + 18, t.z + 16], [t.x + 16, y1 + 18, t.z + 16], [t.x, y1 + 46, t.z], '#3c414d');
  }

  function drawLamps(ctx, project, g) {
    for (var i = 0; i < SS.lamps.length; i++) {
      var l = SS.lamps[i];
      var s = project(l.x, 11, l.z);
      if (!s || s.depth > 2400) continue;
      var r = clamp(2.6 * s.scale / 6, 1.4, 6);
      ctx.beginPath(); ctx.arc(s.x, s.y, r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,205,110,0.22)'; ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = l.c; ctx.fill();
    }
    // Lit town windows on the nearest buildings.
    var drawn = 0;
    for (var b = 0; b < SS.buildings.length && drawn < 46; b++) {
      var bd = SS.buildings[b];
      if (!bd._near || bd._near > 1500) continue;
      drawn++;
      var cols = 3, rows = Math.max(2, Math.floor(bd.h / 26));
      for (var cxI = 0; cxI < cols; cxI++) {
        for (var ry = 0; ry < rows; ry++) {
          var litSeed = Math.sin(bd.seed + cxI * 12.9 + ry * 78.2) * 43758.5;
          if ((litSeed - Math.floor(litSeed)) > bd.lit) continue;
          var wx = bd.x - bd.w / 2 + (cxI + 0.5) * bd.w / cols;
          var wy = bd.y + 12 + ry * 24;
          var s2 = project(wx, wy, bd.z + bd.d / 2 + 0.6);
          if (!s2) continue;
          var sz = clamp(s2.scale * 2.6, 1.2, 7);
          ctx.fillStyle = 'rgba(255,205,110,0.92)';
          ctx.fillRect(s2.x - sz / 2, s2.y - sz / 2, sz, sz * 1.25);
        }
      }
    }
    // Tower beacon sweep.
    var tw = SS.TOWER;
    var bc = project(tw.x, tw.y + tw.h + 9, tw.z);
    if (bc && bc.depth < 3200) {
      var pulse = 0.55 + 0.45 * Math.sin(g.time * 2.4);
      ctx.beginPath(); ctx.arc(bc.x, bc.y, clamp(bc.scale * 9, 3, 26) * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,233,184,0.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(bc.x, bc.y, clamp(bc.scale * 2.6, 1.6, 7), 0, Math.PI * 2);
      ctx.fillStyle = '#fff3cf'; ctx.fill();
    }
  }

  function drawBillboards(g, ctx, project, basis) {
    var items = [];
    var i, s;
    for (i = 0; i < SS.clouds.length; i++) {
      var c = SS.clouds[i];
      var driftX = ((c.x + g.time * 7 + 2600) % 5200) - 2600;
      s = project(driftX, c.y, c.z);
      if (s && s.depth < 5200) items.push({ depth: s.depth, kind: 'cloud', s: s, c: c });
    }
    for (i = 0; i < SS.BALLOONS.length; i++) {
      var bal = SS.BALLOONS[i], pos = SS.balloonPos(bal, g.time);
      s = project(pos.x, pos.y, pos.z);
      if (s) items.push({ depth: s.depth, kind: 'balloon', s: s, bal: bal });
    }
    for (i = 0; i < SS.STARS.length; i++) {
      if (g.mission.starsTaken[i]) continue;
      var st = SS.STARS[i];
      s = project(st.x, st.y + Math.sin(g.time * 1.6 + i) * 5, st.z);
      if (s) items.push({ depth: s.depth, kind: 'star', s: s, i: i });
    }
    for (i = 0; i < SS.RINGS.length; i++) {
      var ring = SS.RINGS[i];
      s = project(ring.x, ring.y, ring.z);
      if (s) items.push({ depth: s.depth, kind: 'ring', s: s, ring: ring, i: i });
    }
    items.sort(function (a, b) { return b.depth - a.depth; });
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind === 'cloud') drawCloud(ctx, it);
      else if (it.kind === 'balloon') drawBalloon(ctx, it);
      else if (it.kind === 'star') drawStar(ctx, it, g);
      else drawRing(ctx, it, g, project);
    }
  }

  function drawCloud(ctx, it) {
    var s = it.s, wdt = it.c.s * s.scale;
    if (wdt < 14) return;
    ctx.save();
    ctx.globalAlpha = clamp(0.36 - s.depth / 11000, 0.1, 0.36);
    var puffs = [[0, 0, 0.5], [-0.34, 0.06, 0.36], [0.34, 0.05, 0.38], [-0.14, -0.1, 0.34], [0.16, -0.12, 0.3]];
    for (var i = 0; i < puffs.length; i++) {
      ctx.beginPath();
      ctx.ellipse(s.x + puffs[i][0] * wdt, s.y + puffs[i][1] * wdt,
        puffs[i][2] * wdt, puffs[i][2] * wdt * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#f7c8a8' : '#fde3c8';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBalloon(ctx, it) {
    var s = it.s, r = it.bal.r * s.scale;
    if (r < 3) return;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r * 0.86, r, 0, 0, Math.PI * 2);
    ctx.clip();
    var stripes = [it.bal.hue, '#f6ecd8', it.bal.hue, '#f2a541', it.bal.hue, '#f6ecd8', it.bal.hue];
    for (var i = 0; i < stripes.length; i++) {
      ctx.fillStyle = stripes[i];
      ctx.fillRect(s.x - r + (2 * r * i) / stripes.length, s.y - r, (2 * r) / stripes.length + 1, r * 2);
    }
    var shadeG = ctx.createLinearGradient(s.x - r, 0, s.x + r, 0);
    shadeG.addColorStop(0, 'rgba(255,220,170,0.35)');
    shadeG.addColorStop(0.55, 'rgba(0,0,0,0)');
    shadeG.addColorStop(1, 'rgba(30,16,50,0.38)');
    ctx.fillStyle = shadeG;
    ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(60,36,20,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.beginPath();
    ctx.moveTo(s.x - r * 0.34, s.y + r * 0.82); ctx.lineTo(s.x - r * 0.2, s.y + r * 1.34);
    ctx.moveTo(s.x + r * 0.34, s.y + r * 0.82); ctx.lineTo(s.x + r * 0.2, s.y + r * 1.34);
    ctx.stroke();
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(s.x - r * 0.24, s.y + r * 1.34, r * 0.48, r * 0.36);
    // Warning pennant so players read balloons as hazards.
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - r * 1.02); ctx.lineTo(s.x + r * 0.42, s.y - r * 0.9);
    ctx.lineTo(s.x, s.y - r * 0.78); ctx.closePath(); ctx.fill();
  }

  function drawStar(ctx, it, g) {
    var s = it.s, r = clamp(17 * s.scale, 3, 64);
    var rot = g.time * 1.8 + it.i;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,205,110,0.20)'; ctx.fill();
    ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 ? r * 0.46 : r;
      var ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      var px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#b4552d';
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawRing(ctx, it, g, project) {
    var ring = it.ring, idx = it.i;
    var state = idx < g.mission.ringIndex ? 'done' : (idx === g.mission.ringIndex ? 'next' : 'future');
    var rx = Math.cos(ring.face), rz = -Math.sin(ring.face);
    var pts = [];
    for (var i = 0; i <= 36; i++) {
      var ang = (i / 36) * Math.PI * 2;
      var px = ring.x + rx * Math.cos(ang) * ring.r;
      var pz = ring.z + rz * Math.cos(ang) * ring.r;
      var py = ring.y + Math.sin(ang) * ring.r;
      var s = project(px, py, pz);
      if (!s) return;
      pts.push(s);
    }
    var pulse = state === 'next' ? 1 + Math.sin(g.time * 4.2) * 0.1 : 1;
    ctx.save();
    if (state === 'next') {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,196,86,0.13)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath();
    ctx.lineWidth = clamp(it.s.scale * 5.2 * pulse, 2, 26);
    ctx.strokeStyle = state === 'next' ? '#ffc456' : (state === 'done' ? 'rgba(125,255,154,0.5)' : 'rgba(255,233,196,0.55)');
    ctx.shadowColor = state === 'next' ? '#f2a541' : 'transparent';
    ctx.shadowBlur = state === 'next' ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Number badge at the top of the ring.
    var top = pts[9];
    var badgeR = clamp(it.s.scale * 11, 8, 30);
    ctx.beginPath(); ctx.arc(top.x, top.y, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = state === 'next' ? '#b4552d' : 'rgba(40,44,72,0.82)';
    ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff7e8';
    ctx.font = '800 ' + Math.round(badgeR * 1.15) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), top.x, top.y + 1);
    ctx.restore();
  }

  function drawParticles(g, ctx, project) {
    for (var i = 0; i < g.particles.length; i++) {
      var pt = g.particles[i];
      var s = project(pt.x, pt.y, pt.z);
      if (!s) continue;
      var r = clamp(pt.size * s.scale, 0.8, 15);
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * 0.9;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pt.color; ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The hero: a big cream-and-saffron mail plane seen from behind-above.
  function drawPlaneChase(g, ctx, w, h) {
    var p = g.plane;
    var span = Math.min(w * 0.62, h * 0.78);
    var px = w / 2 + g.planeScreen.x * w * 0.05;
    var py = h * 0.66 + g.planeScreen.y * h * 0.05;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-p.roll * 0.82);
    var u = span / 100; // one unit = 1% of wingspan

    // Boost flames.
    if (p.boost > 0.05) {
      for (var side = -1; side <= 1; side += 2) {
        var fl = (16 + Math.random() * 12) * p.boost * u;
        var fg = ctx.createLinearGradient(0, 8 * u, 0, 8 * u + fl);
        fg.addColorStop(0, 'rgba(255,233,184,0.95)');
        fg.addColorStop(0.4, 'rgba(242,165,65,0.8)');
        fg.addColorStop(1, 'rgba(226,87,76,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(side * 3.4 * u, 8 * u);
        ctx.lineTo(side * 6.4 * u, 8 * u);
        ctx.lineTo(side * 4.9 * u, 8 * u + fl);
        ctx.closePath(); ctx.fill();
      }
    }

    // Main wing with saffron tips and ailerons that bite with roll input.
    var ail = g.input.roll * 2.6 * u;
    wing(ctx, u, -1, ail); wing(ctx, u, 1, -ail);

    // Tailplane + fin.
    ctx.fillStyle = '#e8b98d';
    ctx.beginPath();
    ctx.moveTo(-17 * u, 15.5 * u); ctx.lineTo(17 * u, 15.5 * u);
    ctx.lineTo(13 * u, 19 * u); ctx.lineTo(-13 * u, 19 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,64,32,0.55)'; ctx.lineWidth = Math.max(1, u * 0.5); ctx.stroke();
    ctx.fillStyle = '#c94f4c';
    ctx.beginPath();
    ctx.moveTo(0, 6 * u); ctx.lineTo(2.6 * u, 17 * u); ctx.lineTo(-2.6 * u, 17 * u);
    ctx.closePath(); ctx.fill();

    // Fuselage: tapered body, saffron cheatline, mail sacks hinted by stripes.
    var body = ctx.createLinearGradient(-7 * u, 0, 7 * u, 0);
    body.addColorStop(0, '#d9a06b'); body.addColorStop(0.32, '#f6e3c2');
    body.addColorStop(0.55, '#fff3da'); body.addColorStop(1, '#c98d54');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -21 * u);
    ctx.bezierCurveTo(6.5 * u, -17 * u, 7.2 * u, -4 * u, 5.4 * u, 8 * u);
    ctx.bezierCurveTo(4.2 * u, 15 * u, 2.2 * u, 19.5 * u, 0, 20.5 * u);
    ctx.bezierCurveTo(-2.2 * u, 19.5 * u, -4.2 * u, 15 * u, -5.4 * u, 8 * u);
    ctx.bezierCurveTo(-7.2 * u, -4 * u, -6.5 * u, -17 * u, 0, -21 * u);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,64,32,0.6)'; ctx.lineWidth = Math.max(1, u * 0.55); ctx.stroke();
    ctx.fillStyle = '#f2a541';
    ctx.fillRect(-5.6 * u, 2.5 * u, 11.2 * u, 2.6 * u);
    ctx.fillStyle = '#7a4a63';
    ctx.font = '800 ' + Math.round(4.6 * u) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PL-7', 0, 12.5 * u);

    // Canopy glass with a sunset glint.
    var glass = ctx.createLinearGradient(0, -15 * u, 0, -2 * u);
    glass.addColorStop(0, '#ffe9b8'); glass.addColorStop(0.45, '#7fb6c9'); glass.addColorStop(1, '#2e4a6e');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -8.5 * u, 4.1 * u, 6.8 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,36,20,0.7)'; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-1.4 * u, -11.5 * u, 1.5 * u, 3 * u, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();

    // Propeller disc + blades at the nose (seen edge-on from behind-above).
    ctx.save();
    ctx.translate(0, -20.5 * u);
    ctx.beginPath();
    ctx.ellipse(0, 0, 15 * u, 3.4 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,210,0.20)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.45)'; ctx.lineWidth = Math.max(1, u * 0.6); ctx.stroke();
    var blade = Math.cos(p.propAngle) * 14.5 * u;
    ctx.strokeStyle = 'rgba(52,34,22,0.85)';
    ctx.lineWidth = Math.max(2, u * 1.7);
    ctx.beginPath(); ctx.moveTo(-blade, Math.sin(p.propAngle) * 1.6 * u);
    ctx.lineTo(blade, -Math.sin(p.propAngle) * 1.6 * u); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.3 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#b4552d'; ctx.fill();
    ctx.restore();

    // Navigation lights: red port, green starboard, white tail strobe.
    var blink = (g.time % 1.1) < 0.12;
    navLight(ctx, -49 * u, 1.5 * u, '#ff5a4e', u);
    navLight(ctx, 49 * u, 1.5 * u, '#51ff7e', u);
    if (blink) navLight(ctx, 0, 20 * u, '#ffffff', u * 1.3);
    ctx.restore();
  }

  function wing(ctx, u, side, ail) {
    var grad = ctx.createLinearGradient(0, -6 * u, 0, 7 * u);
    grad.addColorStop(0, '#f6e3c2'); grad.addColorStop(1, '#d9a06b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 4 * u, -5.5 * u);
    ctx.lineTo(side * 50 * u, -1.5 * u);
    ctx.lineTo(side * 50 * u, 3.4 * u + ail);
    ctx.lineTo(side * 30 * u, 5.6 * u + ail * 0.7);
    ctx.lineTo(side * 4 * u, 6.5 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,64,32,0.6)';
    ctx.lineWidth = Math.max(1, u * 0.55); ctx.stroke();
    // Saffron tip band + roundel.
    ctx.fillStyle = '#f2a541';
    ctx.beginPath();
    ctx.moveTo(side * 42 * u, -2.6 * u); ctx.lineTo(side * 50 * u, -1.5 * u);
    ctx.lineTo(side * 50 * u, 3.4 * u + ail); ctx.lineTo(side * 42 * u, 4.4 * u + ail * 0.85);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(side * 33 * u, 0.6 * u, 4.6 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#c94f4c'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 33 * u, 0.6 * u, 2.7 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#f6ecd8'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 33 * u, 0.6 * u, 1.3 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#f2a541'; ctx.fill();
  }

  function navLight(ctx, x, y, color, u) {
    ctx.beginPath(); ctx.arc(x, y, 3.4 * u, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = 0.28; ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, 1.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }

  // Cockpit: glareshield, six lit gauges, compass strip, throttle quadrant.
  function drawCockpit(g, ctx, w, h) {
    var p = g.plane, m = g.mission;
    // Windshield pillars + centre post.
    ctx.fillStyle = '#2c2438';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w * 0.075, 0); ctx.lineTo(w * 0.16, h); ctx.lineTo(0, h);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, 0); ctx.lineTo(w * 0.925, 0); ctx.lineTo(w * 0.84, h); ctx.lineTo(w, h);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(w / 2 - 4, 0, 8, h * 0.3);
    // Nose + prop blur low centre.
    ctx.fillStyle = '#e8b98d';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.72, w * 0.075, h * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.7, w * 0.17, h * 0.028, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,210,0.22)'; ctx.fill();

    var dashY = h * 0.7;
    var dash = ctx.createLinearGradient(0, dashY, 0, h);
    dash.addColorStop(0, '#4a3654'); dash.addColorStop(0.12, '#33263f'); dash.addColorStop(1, '#211a2e');
    ctx.fillStyle = dash;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h);
    ctx.lineTo(w * 0.1, dashY + h * 0.03);
    ctx.quadraticCurveTo(w / 2, dashY - h * 0.045, w * 0.9, dashY + h * 0.03);
    ctx.lineTo(w * 0.94, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.65)'; ctx.lineWidth = 2; ctx.stroke();

    var knots = Math.round(p.speed * 1.94);
    var feet = Math.round(p.y * 3.28);
    var gauges = [
      { label: 'KNOTS', value: knots, frac: clamp(knots / 300, 0, 1), color: '#7fd4ff' },
      { label: 'HORIZON', horizon: true },
      { label: 'FEET', value: feet, frac: clamp(feet / 3200, 0, 1), color: '#ffd98a' },
      { label: 'CLIMB', value: Math.round(p.vy * 197), frac: clamp(0.5 + p.vy / 90, 0, 1), color: '#7dff9a' },
      { label: 'FUEL', value: Math.round(m.fuel) + '%', frac: m.fuel / 100, color: m.fuel < 22 ? '#ff7d6b' : '#f2a541' },
      { label: 'HULL', value: Math.round(m.integrity) + '%', frac: m.integrity / 100, color: m.integrity < 35 ? '#ff7d6b' : '#c9a7ff' }
    ];
    var gr = Math.min(w, h) * 0.08;
    var spacing = gr * 2.14;
    var startX = w * 0.455 - spacing * (gauges.length - 1) / 2;
    var gy = dashY + h * 0.15;
    for (var i = 0; i < gauges.length; i++) {
      drawGauge(ctx, startX + i * spacing, gy, gr, gauges[i], p);
    }
    // Throttle quadrant: its own slot clear of the last dial.
    var tx = w * 0.872, ty0 = dashY + h * 0.115, ty1 = h * 0.905;
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.beginPath();
    ctx.roundRect(tx - gr * 0.42, ty0 - gr * 0.55, gr * 0.84, (ty1 - ty0) + gr * 1.1, gr * 0.3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,138,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(tx, ty0); ctx.lineTo(tx, ty1); ctx.stroke();
    for (var tick = 0; tick <= 4; tick++) {
      var tickY = ty1 - (ty1 - ty0) * tick / 4;
      ctx.beginPath();
      ctx.moveTo(tx - gr * 0.22, tickY); ctx.lineTo(tx + gr * 0.22, tickY);
      ctx.strokeStyle = 'rgba(255,233,196,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    var knobY = ty1 - (ty1 - ty0) * clamp(p.throttle, 0, 1);
    ctx.beginPath(); ctx.arc(tx, knobY, gr * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#f2a541'; ctx.fill();
    ctx.strokeStyle = '#7a3a1a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '800 ' + Math.round(gr * 0.36) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', tx, ty0 - gr * 0.78);
    ctx.fillText(Math.round(p.throttle * 100) + '%', tx, ty1 + gr * 0.72);
    // Annunciator chips: labelled pills on the dash brow, lit when active.
    var lamps = [
      { t: 'LOW FUEL', on: m.fuel < 22, color: '#ff5a4e' },
      { t: 'STALL', on: p.speed < 48, color: '#ff5a4e' },
      { t: 'GEAR', on: g.mission.ringIndex >= SS.RINGS.length, color: '#7dff9a' }
    ];
    var chipW = gr * 2.3, chipH = gr * 0.52;
    var chipY = dashY + h * 0.012;
    for (var li = 0; li < lamps.length; li++) {
      var chipX = w * 0.455 - chipW * 1.62 + li * chipW * 1.08;
      var lit = lamps[li].on && (lamps[li].color === '#7dff9a' || g.time % 0.8 < 0.55);
      ctx.beginPath();
      ctx.roundRect(chipX, chipY, chipW, chipH, chipH / 2);
      ctx.fillStyle = lit ? lamps[li].color : 'rgba(12,10,24,0.62)';
      ctx.fill();
      ctx.strokeStyle = lit ? 'rgba(255,255,255,0.85)' : 'rgba(255,196,86,0.45)';
      ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath();
      ctx.arc(chipX + chipH * 0.52, chipY + chipH / 2, chipH * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#241a10' : 'rgba(255,233,196,0.35)';
      ctx.fill();
      ctx.fillStyle = lit ? '#241a10' : 'rgba(255,233,196,0.72)';
      ctx.font = '800 ' + Math.round(gr * 0.3) + 'px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lamps[li].t, chipX + chipW / 2 + chipH * 0.3, chipY + chipH * 0.68);
    }
  }

  function drawGauge(ctx, x, y, r, gauge, p) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#171226'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,196,86,0.08)'; ctx.fill();
    if (gauge.horizon) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, Math.PI * 2); ctx.clip();
      ctx.translate(x, y + p.pitch * r * 0.9);
      ctx.rotate(-p.roll);
      ctx.fillStyle = '#5d8fc9'; ctx.fillRect(-r, -r * 1.4, r * 2, r * 1.4);
      ctx.fillStyle = '#a86a3c'; ctx.fillRect(-r, 0, r * 2, r * 1.4);
      ctx.fillStyle = '#fff7e8'; ctx.fillRect(-r, -1.5, r * 2, 3);
      ctx.restore();
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y);
      ctx.lineTo(x, y + r * 0.14); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y);
      ctx.stroke();
    } else {
      // Tick arc + needle.
      ctx.strokeStyle = 'rgba(255,233,196,0.55)'; ctx.lineWidth = 1.6;
      for (var i = 0; i <= 10; i++) {
        var ang = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(ang) * r * 0.74, y + Math.sin(ang) * r * 0.74);
        ctx.lineTo(x + Math.cos(ang) * r * 0.86, y + Math.sin(ang) * r * 0.86);
        ctx.stroke();
      }
      var na = Math.PI * 0.75 + clamp(gauge.frac, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = gauge.color; ctx.lineWidth = Math.max(2, r * 0.07);
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd98a'; ctx.fill();
      ctx.fillStyle = '#fff7e8';
      ctx.font = '800 ' + Math.round(r * 0.4) + 'px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(gauge.value), x, y + r * 0.58);
    }
    ctx.fillStyle = '#ffcf87';
    ctx.font = '700 ' + Math.round(r * 0.34) + 'px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(gauge.label, x, y + r * 1.32);
    ctx.restore();
  }
})();
