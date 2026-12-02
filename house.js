(function (global) {
  'use strict';

  var LOGICAL_W = 640;
  var LOGICAL_H = 330;
  var GROUND_Y = 278;

  var PALETTE = {
    paper: '#F7F3EC',
    plasterWarm: '#FAF7F1',
    plasterShadow: '#EDE6DA',
    plasterMess: '#E2D9CB',
    travertine: '#D8CFC0',
    travertineLine: '#B9AE9C',
    poche: '#2E2B27',
    ink: '#2C2924',
    inkSoft: '#5A554E',
    inkMuted: '#888075',
    teal: '#2F5E6B',
    tealWash: '#DCE7E8',
    sienna: '#B85334',
    siennaSoft: '#D58468',
    brass: '#B98532',
    brassGlow: '#DBA74E',
    olive: '#5B7462',
    oliveDark: '#44594A',
    zinc: '#4E5A5E',
    oak: '#A07852',
    oakDark: '#755436'
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // 42 conserved minimalist geometric objects across 7 rooms (14 in Core Pavilion!)
  var ROOM_ITEM_COUNTS = {
    kitchen: 7,
    living: 7,
    study: 6,
    bedroom: 6,
    conservatory: 5,
    workshop: 6,
    observatory: 5
  };

  function computeRoomTargets(O, P) {
    var ratio = P > 0.01 ? clamp(O / P, 0, 1) : 0;
    return {
      kitchen: ratio,
      living: ratio,
      study: clamp(ratio - 0.03 * (1 - ratio), 0, 1),
      bedroom: clamp(ratio - 0.03 * (1 - ratio), 0, 1),
      conservatory: clamp(ratio - 0.05 * (1 - ratio), 0, 1),
      workshop: clamp(ratio - 0.06 * (1 - ratio), 0, 1),
      observatory: clamp(ratio - 0.06 * (1 - ratio), 0, 1)
    };
  }

  function initItemStates(P, O) {
    var targets = computeRoomTargets(O, P);
    var out = {};
    var rooms = Object.keys(ROOM_ITEM_COUNTS);
    for (var i = 0; i < rooms.length; i++) {
      var rk = rooms[i];
      var count = ROOM_ITEM_COUNTS[rk];
      out[rk] = [];
      for (var k = 0; k < count; k++) {
        out[rk].push(clamp(targets[rk], 0, 1));
      }
    }
    return out;
  }

  function createVisualState(initP, initO) {
    var p = typeof initP === 'number' ? initP : 16;
    var o = typeof initO === 'number' ? initO : 16;
    return {
      P: p,
      O: o,
      wing2: smoothstep(16.2, 27.5, p),
      wing3: smoothstep(27.8, 39.0, p),
      wing4: smoothstep(39.5, 49.5, p),
      wing5: smoothstep(50.0, 59.0, p),
      overCap: Math.max(0, p - 60),
      spark: 0,
      tick: 0,
      items: initItemStates(p, o)
    };
  }

  function advanceVisualState(vis, O, P, sparkIntensity, dt, reducedMotion) {
    var envRate = reducedMotion ? 1 : Math.min(1, dt * 18);
    var wingRate = reducedMotion ? 1 : Math.min(1, dt * 7.5);
    vis.O = lerp(vis.O, O, envRate);
    vis.P = lerp(vis.P, P, envRate);
    vis.wing2 = lerp(vis.wing2, smoothstep(16.2, 27.5, vis.P), wingRate);
    vis.wing3 = lerp(vis.wing3, smoothstep(27.8, 39.0, vis.P), wingRate);
    vis.wing4 = lerp(vis.wing4, smoothstep(39.5, 49.5, vis.P), wingRate);
    vis.wing5 = lerp(vis.wing5, smoothstep(50.0, 59.0, vis.P), wingRate);
    vis.overCap = lerp(vis.overCap, Math.max(0, vis.P - 60), wingRate);
    vis.spark = lerp(vis.spark, sparkIntensity || 0, reducedMotion ? 1 : Math.min(1, dt * 8.5));
    vis.tick += reducedMotion ? 0 : dt;

    var targets = computeRoomTargets(vis.O, vis.P);
    var rooms = Object.keys(ROOM_ITEM_COUNTS);
    for (var i = 0; i < rooms.length; i++) {
      var rk = rooms[i];
      var list = vis.items[rk];
      var rTarget = targets[rk];
      var n = list.length;
      for (var k = 0; k < n; k++) {
        // Spread items cleanly across [0.04 .. 0.96] so any shift in O/P moves multiple items crisply
        var lo = (k / n) * 0.68;
        var hi = lo + 0.32;
        var itemTarget = clamp((rTarget - lo) / (hi - lo), 0, 1);
        var itemRate = reducedMotion ? 1 : Math.min(1, dt * (10 + (k % 5) * 2.2));
        list[k] = lerp(list[k], itemTarget, itemRate);
      }
    }
  }

  // --- CANVAS SETUP & GEOMETRIC PRIMITIVES ---
  function setupCanvas(canvas, logicalW, logicalH) {
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var targetW = Math.round(logicalW * dpr);
    var targetH = Math.round(logicalH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawDraftingPaper(ctx) {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle museum monograph 24px architectural grid
    ctx.strokeStyle = 'rgba(44, 41, 36, 0.032)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (var gx = 20; gx < LOGICAL_W; gx += 24) {
      ctx.moveTo(gx, 8);
      ctx.lineTo(gx, LOGICAL_H - 8);
    }
    for (var gy = 14; gy < LOGICAL_H; gy += 24) {
      ctx.moveTo(8, gy);
      ctx.lineTo(LOGICAL_W - 8, gy);
    }
    ctx.stroke();
  }

  function drawGhostSlot(ctx, x, y, w, h, itemS) {
    if (itemS >= 0.86) return;
    var alpha = clamp((0.86 - itemS) / 0.4, 0, 1) * 0.34;
    ctx.save();
    ctx.strokeStyle = 'rgba(47, 94, 107, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 0.7;
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  function drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomOrder, sparkGlow, tick, reducedMotion) {
    ctx.fillStyle = roomOrder > 0.55 ? PALETTE.plasterWarm : PALETTE.plasterMess;
    ctx.fillRect(rx, ry, rw, rh);

    // Recessed architectural ceiling/wall shadow from poché frame
    var topShadow = ctx.createLinearGradient(0, ry, 0, ry + 7);
    topShadow.addColorStop(0, 'rgba(46, 43, 39, 0.075)');
    topShadow.addColorStop(1, 'rgba(46, 43, 39, 0)');
    ctx.fillStyle = topShadow;
    ctx.fillRect(rx, ry, rw, 7);

    // Cool parchment shadow & subtle baseboard clutter gradient when messy
    if (roomOrder < 0.78) {
      var haze = (0.78 - roomOrder) / 0.78;
      ctx.fillStyle = 'rgba(136, 128, 117, ' + (haze * 0.14).toFixed(3) + ')';
      ctx.fillRect(rx, ry, rw, rh);

      var baseGrad = ctx.createLinearGradient(0, ry + rh - 16, 0, ry + rh);
      baseGrad.addColorStop(0, 'rgba(184, 83, 52, 0)');
      baseGrad.addColorStop(1, 'rgba(184, 83, 52, ' + (haze * 0.12).toFixed(3) + ')');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(rx, ry + rh - 16, rw, 16);

      if (haze > 0.24) {
        ctx.fillStyle = 'rgba(136, 128, 117, ' + (haze * 0.34).toFixed(3) + ')';
        for (var m = 0; m < 3; m++) {
          var phase = reducedMotion ? 0 : tick * 1.1 + m * 2.1;
          var mx = rx + 12 + ((m * 29 + Math.sin(phase) * 6) % Math.max(14, rw - 24));
          var my = ry + rh - 14 - ((m * 13 + Math.cos(phase * 0.85) * 3) % Math.max(10, rh - 24));
          ctx.beginPath();
          ctx.arc(mx, my, 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Soft brushed brass inspiration wash during rapid dO/dt > vCrit
    if (sparkGlow > 0.02) {
      ctx.fillStyle = 'rgba(219, 167, 78, ' + (sparkGlow * 0.2).toFixed(3) + ')';
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  function drawArchitecturalWindow(ctx, x, y, w, h, arched, roomOrder, floorY) {
    ctx.save();
    ctx.beginPath();
    if (arched) {
      var r = w / 2;
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(x + r, y + r, r, Math.PI, 0, false);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fillStyle = roomOrder > 0.45 ? PALETTE.tealWash : '#D2D7D6';
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.stroke();

    // Slender architectural steel mullions
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + (arched ? 3 : 0));
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.56);
    ctx.lineTo(x + w, y + h * 0.56);
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = PALETTE.plasterWarm;
    ctx.stroke();

    // Soft daylight shaft when ordered
    var sunIntensity = clamp((roomOrder - 0.52) * 2.1, 0, 1);
    if (sunIntensity > 0.02) {
      ctx.globalAlpha = sunIntensity * 0.2;
      ctx.fillStyle = '#F5DA95';
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x + w, y + 4);
      ctx.lineTo(x + w + 20, floorY);
      ctx.lineTo(x + 6, floorY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBlueprintOverlay(ctx, x, y, w, h, presence, sparkGlow) {
    if (presence >= 0.97) return;
    var alpha = presence < 0.04 ? 0 : Math.min(1, (1 - presence) * 1.15);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha * (0.62 + sparkGlow * 0.38);
    ctx.fillStyle = 'rgba(185, 133, 50, 0.05)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 3.5]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);

    // Dimension line ticks along top edge
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + w, y - 5);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y - 2);
    ctx.moveTo(x + w, y - 8);
    ctx.lineTo(x + w, y - 2);
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();
  }

  // --- MODERNIST ROOM INTERIORS (42 Minimalist Geometric Items Clipped Inside Rooms) ---
  function drawKitchenBay(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawArchitecturalWindow(ctx, rx + 11, ry + 11, 22, 28, false, roomO, ry + rh);

    // Floating warm-oak linear credenza & upper wall shelf
    ctx.fillStyle = PALETTE.plasterShadow;
    ctx.fillRect(rx + 8, ry + rh - 18, 58, 18);
    ctx.fillStyle = PALETTE.oakDark;
    ctx.fillRect(rx + 6, ry + rh - 20, 62, 2.8);
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(rx + 42, ry + 20, 50, 2.5);

    // Slim architectural cylinder pendant lamp
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(rx + 78, ry);
    ctx.lineTo(rx + 78, ry + 9);
    ctx.stroke();
    ctx.fillStyle = roomO > 0.5 ? PALETTE.brassGlow : PALETTE.inkMuted;
    ctx.fillRect(rx + 74, ry + 9, 8, 5);

    // 7 minimalist items: 0-2 ceramic plates, 3-4 stoneware vessels, 5 carafe, 6 wall bowl/herb
    var plateColors = [PALETTE.teal, PALETTE.sienna, PALETTE.brass];
    for (var p = 0; p < 3; p++) {
      var sp = items[p];
      var hx = rx + 48 + p * 11;
      var hy = ry + 18;
      drawGhostSlot(ctx, hx, hy, 8, 3, sp);
      ctx.save();
      ctx.translate(lerp(rx + 16 + p * 9, hx, sp), lerp(ry + rh - 22, hy, sp));
      ctx.rotate(lerp((p - 1) * 0.42, 0, sp));
      ctx.fillStyle = PALETTE.plasterWarm;
      ctx.strokeStyle = plateColors[p];
      ctx.lineWidth = 1.1;
      ctx.fillRect(-4, -1.3, 8, 2.6);
      ctx.strokeRect(-4, -1.3, 8, 2.6);
      ctx.restore();
    }

    // 2 minimalist stoneware cups
    for (var m = 0; m < 2; m++) {
      var sm = items[3 + m];
      var mhx = rx + 79 + m * 8;
      var mhy = ry + 17;
      drawGhostSlot(ctx, mhx, mhy, 5, 6, sm);
      ctx.save();
      ctx.translate(lerp(rx + 44 + m * 10, mhx, sm), lerp(ry + rh - 22.5, mhy, sm));
      ctx.rotate(lerp(m === 0 ? 1.25 : -1.1, 0, sm));
      ctx.fillStyle = m === 0 ? PALETTE.teal : PALETTE.sienna;
      ctx.fillRect(-2, -3, 4, 6);
      ctx.restore();
    }

    // Item 5: Ceramic carafe (counter neat <-> floor tipped)
    var sc = items[5];
    drawGhostSlot(ctx, rx + 26, ry + rh - 25, 7, 10, sc);
    ctx.save();
    ctx.translate(lerp(rx + 84, rx + 26, sc), lerp(ry + rh - 3.5, ry + rh - 25, sc));
    ctx.rotate(lerp(-1.25, 0, sc));
    ctx.fillStyle = PALETTE.sienna;
    ctx.beginPath();
    ctx.moveTo(-3.2, 5);
    ctx.lineTo(-1.5, -5);
    ctx.lineTo(1.5, -5);
    ctx.lineTo(3.2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Item 6: Architectural botanical vase on sill
    var sv = items[6];
    drawGhostSlot(ctx, rx + 22, ry + 35, 7, 9, sv);
    ctx.save();
    ctx.translate(lerp(rx + 74, rx + 22, sv), lerp(ry + rh - 4.5, ry + 35, sv));
    ctx.rotate(lerp(0.95, 0, sv));
    ctx.fillStyle = PALETTE.travertine;
    ctx.fillRect(-2.8, 0, 5.6, 4.5);
    ctx.fillStyle = PALETTE.olive;
    ctx.beginPath();
    ctx.arc(0, -2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawLivingBay(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawArchitecturalWindow(ctx, rx + 10, ry + 11, 22, 30, true, roomO, ry + rh);

    // Woven travertine rug
    ctx.fillStyle = PALETTE.travertine;
    ctx.fillRect(rx + 10, ry + rh - 2.5, 62, 2.5);

    // Floor-to-ceiling minimalist architectural bookcase grid on right
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(rx + 75, ry + 13, 21, rh - 13);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(rx + 77, ry + 16, 17, 13);
    ctx.fillRect(rx + 77, ry + 32, 17, 13);

    // Low-profile modernist modular sofa
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(rx + 14, ry + rh - 16, 46, 8);
    ctx.fillStyle = '#244A54';
    ctx.fillRect(rx + 14, ry + rh - 9, 46, 6);
    ctx.fillRect(rx + 12, ry + rh - 13, 4, 10);
    ctx.fillRect(rx + 58, ry + rh - 13, 4, 10);

    // 7 minimalist items: 0-3 folios/books, 4-5 linen cushions, 6 geometric gallery canvas
    var bookColors = [PALETTE.sienna, PALETTE.brass, PALETTE.teal, PALETTE.olive];
    for (var b = 0; b < 4; b++) {
      var sb = items[b];
      var bhx = rx + 79 + b * 3.8;
      var bhy = ry + (b < 2 ? 24 : 40);
      drawGhostSlot(ctx, bhx, bhy, 4, 9, sb);
      ctx.save();
      ctx.translate(
        lerp(rx + 68 - b * 9, bhx, sb),
        lerp(ry + rh - 4, bhy, sb)
      );
      ctx.rotate(lerp((b - 1.5) * 0.72, 0, sb));
      ctx.fillStyle = bookColors[b];
      ctx.fillRect(-1.6, -4.5, 3.2, 9);
      ctx.restore();
    }

    // 2 linen cushions
    for (var cIdx = 0; cIdx < 2; cIdx++) {
      var sc = items[4 + cIdx];
      var chx = rx + 24 + cIdx * 23;
      var chy = ry + rh - 13;
      drawGhostSlot(ctx, chx, chy, 8, 6, sc);
      ctx.save();
      ctx.translate(lerp(rx + 19 + cIdx * 28, chx, sc), lerp(ry + rh - 4, chy, sc));
      ctx.rotate(lerp(cIdx === 0 ? -0.75 : 0.85, 0, sc));
      ctx.fillStyle = cIdx === 0 ? PALETTE.sienna : PALETTE.brassGlow;
      ctx.fillRect(-4, -3, 8, 6);
      ctx.restore();
    }

    // Geometric Bauhaus gallery canvas on wall
    var sf = items[6];
    ctx.save();
    ctx.translate(rx + 53, ry + 22);
    ctx.rotate(lerp(0.28, 0, sf));
    ctx.fillStyle = PALETTE.oakDark;
    ctx.fillRect(-9, -6.5, 18, 13);
    ctx.fillStyle = PALETTE.plasterWarm;
    ctx.fillRect(-7.5, -5, 15, 10);
    ctx.fillStyle = PALETTE.sienna;
    ctx.beginPath();
    ctx.arc(-2, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(2, -3.5, 3.5, 7);
    ctx.restore();

    ctx.restore();
  }

  function drawStudyMezzanine(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawArchitecturalWindow(ctx, rx + 11, ry + 10, 22, 24, true, roomO, ry + rh);

    // Floating shelf & cantilevered architect desk
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(rx + 46, ry + 17, 46, 2.5);
    ctx.fillStyle = PALETTE.oakDark;
    ctx.fillRect(rx + 40, ry + rh - 17, 52, 2.8);
    ctx.fillRect(rx + 43, ry + rh - 14, 2.5, 14);
    ctx.fillRect(rx + 88, ry + rh - 14, 2.5, 14);

    // Minimalist architectural chair
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(rx + 58, ry + rh - 11, 11, 2.2);
    ctx.fillRect(rx + 59, ry + rh - 20, 2.2, 11);
    ctx.fillRect(rx + 66.5, ry + rh - 11, 2, 11);

    // 6 minimalist items: 0-2 monographs, 3 desk lamp, 4 drafted roll, 5 elevation print
    var monoColors = [PALETTE.teal, PALETTE.sienna, PALETTE.brass];
    for (var j = 0; j < 3; j++) {
      var sj = items[j];
      var jhx = rx + 51 + j * 7;
      var jhy = ry + 13;
      drawGhostSlot(ctx, jhx, jhy, 4.5, 8, sj);
      ctx.save();
      ctx.translate(lerp(rx + 15 + j * 11, jhx, sj), lerp(ry + rh - 4, jhy, sj));
      ctx.rotate(lerp((j - 1) * 0.85, 0, sj));
      ctx.fillStyle = monoColors[j];
      ctx.fillRect(-2, -4, 4, 8);
      ctx.restore();
    }

    var sl = items[3];
    ctx.save();
    ctx.translate(rx + 80, ry + rh - 19);
    ctx.rotate(lerp(-0.45, 0, sl));
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-2, -5);
    ctx.lineTo(3, -8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.brassGlow;
    ctx.fillRect(1.5, -9, 4.5, 3);
    ctx.restore();

    var ss = items[4];
    drawGhostSlot(ctx, rx + 59, ry + rh - 19, 11, 3.5, ss);
    ctx.save();
    ctx.translate(lerp(rx + 28, rx + 59, ss), lerp(ry + rh - 2.5, ry + rh - 19, ss));
    ctx.rotate(lerp(0.55, 0, ss));
    ctx.fillStyle = PALETTE.plasterWarm;
    ctx.strokeStyle = PALETTE.oak;
    ctx.lineWidth = 0.9;
    ctx.fillRect(-5.5, -1.6, 11, 3.2);
    ctx.strokeRect(-5.5, -1.6, 11, 3.2);
    ctx.restore();

    var sk = items[5];
    ctx.save();
    ctx.translate(rx + 74, ry + 30);
    ctx.rotate(lerp(-0.26, 0, sk));
    ctx.fillStyle = PALETTE.plasterWarm;
    ctx.strokeStyle = PALETTE.inkMuted;
    ctx.lineWidth = 0.9;
    ctx.fillRect(-7, -5, 14, 10);
    ctx.strokeRect(-7, -5, 14, 10);
    ctx.strokeStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(0, -3);
    ctx.lineTo(4, 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawSanctuaryMezzanine(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);

    // Circular architectural oculus window with slender steel cross mullion
    ctx.fillStyle = roomO > 0.45 ? PALETTE.tealWash : '#D2D7D6';
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx + 76, ry + 20, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Low platform bed & floating ledge
    ctx.fillStyle = PALETTE.oakDark;
    ctx.fillRect(rx + 12, ry + rh - 15, 3, 15);
    ctx.fillRect(rx + 12, ry + rh - 7, 56, 7);
    ctx.fillStyle = PALETTE.plasterWarm;
    ctx.fillRect(rx + 15, ry + rh - 12, 51, 5);
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(rx + 73, ry + rh - 12, 16, 2.5);

    // 6 minimalist items: 0-1 pillows, 2 folded linen throw, 3 ceramic vessel, 4 bedside book, 5 geometric print
    for (var p = 0; p < 2; p++) {
      var sp = items[p];
      var phx = rx + 21 + p * 8;
      var phy = ry + rh - 14;
      drawGhostSlot(ctx, phx, phy, 9, 4.5, sp);
      ctx.save();
      ctx.translate(lerp(rx + 8 + p * 34, phx, sp), lerp(ry + rh - 3, phy, sp));
      ctx.rotate(lerp(p === 0 ? -0.65 : 0.8, -0.06, sp));
      ctx.fillStyle = p === 0 ? PALETTE.tealWash : '#FFFFFF';
      ctx.strokeStyle = PALETTE.inkMuted;
      ctx.lineWidth = 0.7;
      ctx.fillRect(-4.5, -2.2, 9, 4.4);
      ctx.strokeRect(-4.5, -2.2, 9, 4.4);
      ctx.restore();
    }

    var sq = items[2];
    drawGhostSlot(ctx, rx + 48, ry + rh - 10, 32, 7, sq);
    ctx.save();
    ctx.translate(lerp(rx + 42, rx + 48, sq), lerp(ry + rh - 4, ry + rh - 10, sq));
    ctx.rotate(lerp(-0.22, 0, sq));
    ctx.fillStyle = PALETTE.sienna;
    ctx.fillRect(-16, -3.5, 32, 7);
    ctx.restore();

    var sv = items[3];
    ctx.save();
    ctx.translate(lerp(rx + 84, rx + 81, sv), lerp(ry + rh - 3.5, ry + rh - 15.5, sv));
    ctx.rotate(lerp(0.95, 0, sv));
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(-2.2, -3, 4.4, 6);
    ctx.restore();

    var sb = items[4];
    ctx.save();
    ctx.translate(lerp(rx + 68, rx + 76, sb), lerp(ry + rh - 2.5, ry + rh - 14, sb));
    ctx.rotate(lerp(-0.4, 0, sb));
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(-4, -1.5, 8, 3);
    ctx.restore();

    var spr = items[5];
    ctx.save();
    ctx.translate(rx + 42, ry + 20);
    ctx.rotate(lerp(0.24, 0, spr));
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(-6.5, -5, 13, 10);
    ctx.fillStyle = PALETTE.brassGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawBotanicalAtrium(ctx, x, groundY, w, h, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;
    var wallTop = groundY - h;

    // Lean-to architectural steel & glass atrium meeting core wall cleanly
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, wallTop + 12);
    ctx.lineTo(x + w, wallTop - 16);
    ctx.lineTo(x + w, groundY);
    ctx.closePath();

    ctx.save();
    ctx.clip();
    drawRoomAtmosphere(ctx, x, wallTop - 16, w, h + 16, roomO, spark, tick, reducedMotion);
    ctx.fillStyle = roomO > 0.45 ? 'rgba(220, 231, 232, 0.42)' : 'rgba(194, 200, 198, 0.28)';
    ctx.fillRect(x, wallTop - 16, w, h + 16);

    // Long travertine bench
    ctx.fillStyle = PALETTE.travertine;
    ctx.fillRect(x + 10, groundY - 16, w - 18, 3);
    ctx.fillRect(x + 14, groundY - 13, 3, 13);
    ctx.fillRect(x + w - 16, groundY - 13, 3, 13);

    // 5 minimalist botanical vessels: 0-2 sculptural planters, 3 brass watering vessel, 4 suspended olive planter
    var floraColors = [PALETTE.olive, PALETTE.oliveDark, PALETTE.olive];
    for (var i = 0; i < 3; i++) {
      var sp = items[i];
      var px = x + 19 + i * 19;
      var py = groundY - 20;
      drawGhostSlot(ctx, px, py, 7, 10, sp);
      ctx.save();
      ctx.translate(lerp(x + 14 + i * 18, px, sp), lerp(groundY - 4, py, sp));
      ctx.rotate(lerp((i % 2 === 0 ? -1 : 1) * 1.1, 0, sp));
      ctx.fillStyle = PALETTE.sienna;
      ctx.fillRect(-3, -1, 6, 4.5);
      ctx.fillStyle = floraColors[i];
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(4, -1);
      ctx.lineTo(-4, -1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    var scan = items[3];
    ctx.save();
    ctx.translate(lerp(x + 56, x + 72, scan), lerp(groundY - 3.5, groundY - 19, scan));
    ctx.rotate(lerp(-0.95, 0, scan));
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(-3.5, -2.5, 7, 5);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(3.5, 0.5);
    ctx.lineTo(7, -3);
    ctx.stroke();
    ctx.restore();

    var sfern = items[4];
    ctx.save();
    ctx.translate(x + 42, lerp(groundY - 7, wallTop + 10, sfern));
    ctx.rotate(lerp(0.5, 0, sfern));
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.olive;
    ctx.beginPath();
    ctx.arc(0, 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Fine steel mullions & crisp structural poché frame
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 0.9;
    for (var m = 1; m <= 2; m++) {
      var mx = x + (w * m) / 3;
      var topY = lerp(wallTop + 12, wallTop - 16, m / 3);
      ctx.beginPath();
      ctx.moveTo(mx, groundY);
      ctx.lineTo(mx, topY);
      ctx.stroke();
    }

    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, wallTop + 12);
    ctx.lineTo(x + w, wallTop - 16);
    ctx.stroke();

    drawBlueprintOverlay(ctx, x, wallTop - 14, w, h + 14, presence, spark);
    ctx.restore();
  }

  function drawAtelierWing(ctx, x, groundY, w, h, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;
    var wallTop = groundY - h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, wallTop, w, h);
    ctx.clip();
    drawRoomAtmosphere(ctx, x, wallTop, w, h, roomO, spark, tick, reducedMotion);

    // Architectural drafting grid panel & cantilevered worktable
    ctx.fillStyle = PALETTE.plasterShadow;
    ctx.fillRect(x + 14, wallTop + 11, 56, 22);
    ctx.fillStyle = PALETTE.oak;
    ctx.fillRect(x + 10, groundY - 19, w - 20, 3);
    ctx.fillRect(x + 13, groundY - 16, 3, 16);
    ctx.fillRect(x + w - 16, groundY - 16, 3, 16);

    // 6 minimalist items: 0 T-square, 1 brass triangle, 2-3 pigment jars, 4 folio case, 5 rolled blueprint
    var st = items[0];
    ctx.save();
    ctx.translate(lerp(x + 26, x + 25, st), lerp(groundY - 21, wallTop + 21, st));
    ctx.rotate(lerp(1.15, 0, st));
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(4, -5);
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 6);
    ctx.stroke();
    ctx.restore();

    var stri = items[1];
    ctx.save();
    ctx.translate(lerp(x + 48, x + 46, stri), lerp(groundY - 21, wallTop + 21, stri));
    ctx.rotate(lerp(-0.8, 0, stri));
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, 4);
    ctx.lineTo(5, 4);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    var jarColors = [PALETTE.teal, PALETTE.sienna];
    for (var j = 0; j < 2; j++) {
      var sj = items[2 + j];
      ctx.save();
      ctx.translate(lerp(x + 20 + j * 42, x + 22 + j * 10, sj), lerp(groundY - 3.5, groundY - 23, sj));
      ctx.rotate(lerp(j === 0 ? -1.2 : 1.0, 0, sj));
      ctx.fillStyle = jarColors[j];
      ctx.fillRect(-2.2, -3.5, 4.4, 7);
      ctx.restore();
    }

    var sfolio = items[4];
    ctx.save();
    ctx.translate(lerp(x + 68, x + 64, sfolio), lerp(groundY - 4, groundY - 23, sfolio));
    ctx.rotate(lerp(0.32, 0, sfolio));
    ctx.fillStyle = PALETTE.oakDark;
    ctx.fillRect(-6, -4, 12, 8);
    ctx.restore();

    var sroll = items[5];
    ctx.save();
    ctx.translate(lerp(x + 36, x + 46, sroll), lerp(groundY - 3, groundY - 21, sroll));
    ctx.rotate(lerp(-0.45, 0, sroll));
    ctx.fillStyle = PALETTE.tealWash;
    ctx.fillRect(-5.5, -1.5, 11, 3);
    ctx.restore();

    ctx.restore();

    // Structural poché frame
    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, wallTop, w, h);

    // Double-bay sawtooth north-light skylight roof (matte zinc slopes + crisp clerestory glazing)
    var bayW = w / 2;
    for (var b = 0; b < 2; b++) {
      var bx = x + b * bayW;
      ctx.beginPath();
      ctx.moveTo(bx, wallTop);
      ctx.lineTo(bx + 11, wallTop - 21);
      ctx.lineTo(bx + bayW, wallTop);
      ctx.closePath();
      ctx.fillStyle = PALETTE.zinc;
      ctx.fill();
      ctx.strokeStyle = PALETTE.poche;
      ctx.lineWidth = 2;
      ctx.stroke();

      // North-facing vertical clerestory glazing strip
      ctx.beginPath();
      ctx.moveTo(bx + 2.5, wallTop - 1.5);
      ctx.lineTo(bx + 11, wallTop - 17);
      ctx.lineTo(bx + 14.5, wallTop - 1.5);
      ctx.closePath();
      ctx.fillStyle = PALETTE.tealWash;
      ctx.fill();
    }

    drawBlueprintOverlay(ctx, x, wallTop - 20, w, h + 20, presence, spark);
    ctx.restore();
  }

  function drawSkyLanternBelvedere(ctx, centerX, roofPeakY, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;

    var w = 74;
    var h = 30;
    var x = centerX - w / 2;
    var baseY = roofPeakY + 10;
    var topY = baseY - h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, topY, w, h);
    ctx.clip();
    drawRoomAtmosphere(ctx, x, topY, w, h, roomO, spark, tick, reducedMotion);

    // Panoramic clerestory glazing band
    ctx.fillStyle = roomO > 0.45 ? 'rgba(220, 231, 232, 0.55)' : 'rgba(195, 200, 198, 0.35)';
    ctx.fillRect(x + 6, topY + 5, w - 12, h - 10);

    // 5 minimalist items: 0 brass telescope, 1 celestial sphere, 2-3 star folios, 4 suspended brass light
    var st = items[0];
    ctx.save();
    ctx.translate(lerp(x + 18, x + 21, st), lerp(baseY - 3.5, baseY - 10, st));
    ctx.rotate(lerp(0.75, -0.38, st));
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6.5, 0);
    ctx.lineTo(7.5, 0);
    ctx.stroke();
    ctx.restore();

    var sg = items[1];
    ctx.save();
    ctx.translate(lerp(x + 56, x + 55, sg), lerp(baseY - 4, baseY - 9, sg));
    ctx.rotate(lerp(-0.85, 0, sg));
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -1, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (var a = 0; a < 2; a++) {
      var sa = items[2 + a];
      ctx.save();
      ctx.translate(lerp(x + 32 + a * 10, x + 36, sa), lerp(baseY - 2.5, baseY - 4 - a * 3, sa));
      ctx.rotate(lerp(a === 0 ? -0.35 : 0.45, 0, sa));
      ctx.fillStyle = a === 0 ? PALETTE.sienna : PALETTE.brass;
      ctx.fillRect(-4, -1.3, 8, 2.6);
      ctx.restore();
    }

    var sln = items[4];
    ctx.save();
    ctx.translate(centerX, lerp(baseY - 4, topY + 5, sln));
    ctx.fillStyle = PALETTE.brassGlow;
    ctx.fillRect(-3.5, -1.5, 7, 3);
    ctx.restore();

    ctx.restore();

    // Slender modernist mullions + overhanging flat floating canopy roof
    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, topY, w, h);

    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.33, topY);
    ctx.lineTo(x + w * 0.33, baseY);
    ctx.moveTo(x + w * 0.67, topY);
    ctx.lineTo(x + w * 0.67, baseY);
    ctx.stroke();

    // Floating cantilevered flat roof plane
    ctx.fillStyle = PALETTE.poche;
    ctx.fillRect(x - 8, topY - 4, w + 16, 4.5);
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(x - 6, topY - 6, w + 12, 2);

    drawBlueprintOverlay(ctx, x - 8, topY - 6, w + 16, h + 6, presence, spark);
    ctx.restore();
  }

  function drawMinimalistCypress(ctx, x, groundY, heightScale) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(heightScale, heightScale);
    // Fine hairline trunk + clean slender geometric olive silhouette
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -14);
    ctx.stroke();

    ctx.fillStyle = PALETTE.olive;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(6.5, -12);
    ctx.lineTo(-6.5, -12);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.oliveDark;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(6.5, -12);
    ctx.lineTo(0, -12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // --- BAUHAUS / ISOTYPE MINIMALIST ARCHITECTURAL FIGURES ---
  function drawWorker(ctx, x, groundY, role, energy, maxE, active, tired, sparkGlow) {
    var isCreative = role === 'creative';
    var pigment = isCreative ? PALETTE.sienna : PALETTE.teal;
    var fill = clamp(energy / maxE, 0, 1);
    var lean = tired ? 0.14 : active ? (isCreative ? -0.075 : -0.035) : 0;

    ctx.save();
    ctx.translate(x, groundY);
    ctx.rotate(lean);

    // Subtle concentric brass inspiration halo when Creative is sparking
    if (isCreative && sparkGlow > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(185, 133, 50, ' + (sparkGlow * 0.52).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, -34, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Minimalist geometric monolith body
    ctx.fillStyle = pigment;
    ctx.beginPath();
    if (isCreative) {
      // Dynamic architectural trapezoid
      ctx.moveTo(-13, 0);
      ctx.lineTo(-9.5, -42);
      ctx.lineTo(9.5, -42);
      ctx.lineTo(13, 0);
    } else {
      // Poised vertical column silhouette
      ctx.moveTo(-11, 0);
      ctx.lineTo(-11, -42);
      ctx.lineTo(11, -42);
      ctx.lineTo(11, 0);
    }
    ctx.closePath();
    ctx.fill();

    // Negative-space internal energy slot
    ctx.fillStyle = 'rgba(247, 243, 236, 0.24)';
    ctx.fillRect(-3.5, -35, 7, 27);
    ctx.fillStyle = active ? '#FFFFFF' : 'rgba(247, 243, 236, 0.85)';
    var slotH = Math.max(0, 27 * fill);
    ctx.fillRect(-3.5, -8 - slotH, 7, slotH);

    // Minimalist geometric circle head
    ctx.fillStyle = PALETTE.poche;
    ctx.beginPath();
    ctx.arc(0, -53, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Archetype geometric crown motif (horizontal datum bar vs diagonal Cat-hat prism bar)
    ctx.fillStyle = pigment;
    if (isCreative) {
      ctx.beginPath();
      ctx.moveTo(-9, -61);
      ctx.lineTo(7, -69);
      ctx.lineTo(8.5, -66);
      ctx.lineTo(-7.5, -58);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-9, -63.5, 18, 2.8);
    }

    ctx.restore();
  }

  function drawArchitecturalGauge(ctx, x, y, w, h, value, maxVal, markerVal, markerLabel, fillColor, title, alignLeft) {
    ctx.save();
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(title.toUpperCase(), x + w / 2, y - 10);

    // Clean architectural channel
    ctx.fillStyle = '#EAE3D6';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#C9BFAE';
    ctx.lineWidth = 0.85;
    ctx.strokeRect(x, y, w, h);

    // Subtle ruler graduation ticks
    ctx.strokeStyle = 'rgba(44, 41, 36, 0.18)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (var t = 1; t <= 4; t++) {
      var ty = y + (h * t) / 5;
      ctx.moveTo(x, ty);
      ctx.lineTo(x + 3.5, ty);
    }
    ctx.stroke();

    var fillRatio = clamp(value / maxVal, 0, 1);
    var fillH = fillRatio * h;
    if (fillH > 0.5) {
      ctx.fillStyle = fillColor;
      ctx.fillRect(x + 1.5, y + h - fillH, w - 3, fillH);
    }

    if (typeof markerVal === 'number') {
      var my = y + h - clamp(markerVal / maxVal, 0, 1) * h;
      ctx.strokeStyle = PALETTE.poche;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 4, my);
      ctx.lineTo(x + w + 4, my);
      ctx.stroke();

      ctx.font = '600 9px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = PALETTE.ink;
      if (alignLeft) {
        ctx.textAlign = 'right';
        ctx.fillText(markerLabel, x - 7, my + 3);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(markerLabel, x + w + 7, my + 3);
      }
    }

    ctx.restore();
  }

  function drawActionArc(ctx, x1, y1, cx, cy, x2, y2, isSpark, tick, reducedMotion) {
    ctx.save();
    ctx.strokeStyle = isSpark ? PALETTE.brass : PALETTE.teal;
    ctx.lineWidth = isSpark ? 2.1 : 1.35;
    ctx.globalAlpha = isSpark ? 0.85 : 0.6;
    ctx.setLineDash(isSpark ? [5, 4] : [3, 4]);
    if (!reducedMotion) {
      ctx.lineDashOffset = -(tick * (isSpark ? 42 : 22));
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isSpark ? PALETTE.brassGlow : PALETTE.teal;
    ctx.beginPath();
    ctx.arc(x2, y2, isSpark ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHorizontalSparkBadge(ctx, cx, y, dOPos, vHalf, isSparking) {
    ctx.save();
    var barW = 152;
    var barH = 6;
    var x = cx - barW / 2;
    var maxPace = 52;

    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('TIDYING PACE', x - 10, y + 6);

    ctx.fillStyle = '#EAE3D6';
    ctx.fillRect(x, y, barW, barH);
    ctx.strokeStyle = '#C9BFAE';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, barW, barH);

    var fillW = clamp(dOPos / maxPace, 0, 1) * barW;
    if (fillW > 0.5) {
      ctx.fillStyle = isSparking ? PALETTE.brassGlow : PALETTE.teal;
      ctx.fillRect(x, y, fillW, barH);
    }

    var critX = x + (vHalf / maxPace) * barW;
    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(critX, y - 3);
    ctx.lineTo(critX, y + barH + 3);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = isSparking ? PALETTE.brass : PALETTE.inkMuted;
    ctx.fillText(isSparking ? 'SPARKING' : 'SPARK LINE', x + barW + 10, y + 6);
    ctx.restore();
  }

  function drawScene(canvas, config) {
    if (!canvas) return;
    var ctx = setupCanvas(canvas, LOGICAL_W, LOGICAL_H);
    var vis = config.vis;
    var reduced = !!config.reducedMotion;

    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    drawDraftingPaper(ctx);

    // Subtle brushed brass ambient aura behind pavilion during dO/dt > vCrit spark
    if (vis.spark > 0.03) {
      var aura = ctx.createRadialGradient(320, 195, 24, 320, 195, 225);
      aura.addColorStop(0, 'rgba(219, 167, 78, ' + (vis.spark * 0.22).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(219, 167, 78, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(60, 20, 520, 270);
    }

    // Minimalist architectural ground datum & soft lawn wash
    ctx.fillStyle = config.stressed ? 'rgba(184, 83, 52, 0.12)' : 'rgba(216, 207, 192, 0.35)';
    ctx.fillRect(26, GROUND_Y, 588, 10);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(26, GROUND_Y);
    ctx.lineTo(614, GROUND_Y);
    ctx.stroke();

    // Slender architectural cypresses (slide smoothly outward as side wings expand)
    var leftTreeX = lerp(192, 114, vis.wing3);
    var rightTreeX = lerp(448, 528, vis.wing4);
    drawMinimalistCypress(ctx, leftTreeX, GROUND_Y, 0.95);
    drawMinimalistCypress(ctx, rightTreeX, GROUND_Y, 0.86);

    // Continuous stepped travertine foundation plinth directly under active volumes
    var plinthLeft = lerp(212, 128, vis.wing3);
    var plinthRight = lerp(428, 514, vis.wing4);
    ctx.fillStyle = PALETTE.travertine;
    ctx.fillRect(plinthLeft, GROUND_Y - 5, plinthRight - plinthLeft, 5);
    ctx.strokeStyle = PALETTE.travertineLine;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(plinthLeft, GROUND_Y - 5, plinthRight - plinthLeft, 5);

    // Core Pavilion geometry
    var coreX = 216;
    var coreW = 208;
    var bayW = 104;
    var groundFloorH = 66;
    var groundTopY = GROUND_Y - groundFloorH; // 212
    var secondFloorH = 64;
    var activeSecondH = secondFloorH * vis.wing2;
    var topCoreY = groundTopY - activeSecondH; // 212 -> 148

    var roomTargets = computeRoomTargets(vis.O, vis.P);

    // Overambitious blueprint ghosts looming outside if P > 60
    if (vis.overCap > 0.5) {
      var extraAlpha = clamp(vis.overCap / 30, 0, 0.6);
      ctx.save();
      ctx.globalAlpha = extraAlpha;
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 0.95;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(102, 198, 28, 80);
      ctx.strokeRect(514, 198, 28, 80);
      ctx.restore();
    }

    // Wing 3: West Botanical Atrium
    drawBotanicalAtrium(
      ctx,
      130,
      GROUND_Y,
      86,
      62,
      vis.wing3,
      roomTargets.conservatory,
      vis.items.conservatory,
      vis.spark,
      vis.tick,
      reduced
    );

    // Wing 4: East North-Light Atelier
    drawAtelierWing(
      ctx,
      424,
      GROUND_Y,
      88,
      66,
      vis.wing4,
      roomTargets.workshop,
      vis.items.workshop,
      vis.spark,
      vis.tick,
      reduced
    );

    // Volume 1: Core Pavilion Ground Bays
    drawKitchenBay(ctx, coreX, groundTopY, bayW, groundFloorH, roomTargets.kitchen, vis.items.kitchen, vis.spark, vis.tick, reduced);
    drawLivingBay(ctx, coreX + bayW, groundTopY, bayW, groundFloorH, roomTargets.living, vis.items.living, vis.spark, vis.tick, reduced);

    // Volume 2: Upper Study & Sanctuary Mezzanine
    if (vis.wing2 > 0.02) {
      ctx.save();
      ctx.globalAlpha = vis.wing2;
      drawStudyMezzanine(ctx, coreX, topCoreY, bayW, activeSecondH, roomTargets.study, vis.items.study, vis.spark, vis.tick, reduced);
      drawSanctuaryMezzanine(ctx, coreX + bayW, topCoreY, bayW, activeSecondH, roomTargets.bedroom, vis.items.bedroom, vis.spark, vis.tick, reduced);
      ctx.restore();
    }

    // Architectural Poché Section Cut Walls & Floor Slab
    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 3.4;
    ctx.strokeRect(coreX, topCoreY, coreW, GROUND_Y - topCoreY);

    ctx.fillStyle = PALETTE.poche;
    // Slender interior structural column
    ctx.fillRect(coreX + bayW - 1.25, topCoreY, 2.5, GROUND_Y - topCoreY);
    // Mid-level horizontal floor slab when Volume 2 exists
    if (vis.wing2 > 0.02) {
      ctx.fillRect(coreX, groundTopY - 1.5, coreW, 3.2);
    }

    if (vis.wing2 > 0.02 && vis.wing2 < 0.97) {
      drawBlueprintOverlay(ctx, coreX, topCoreY, coreW, activeSecondH, vis.wing2, vis.spark);
    }

    // Adaptive Modernist Cantilevered Gable Roof Slab (ALWAYS crowns topCoreY cleanly!)
    var roofPeakY = topCoreY - 36;
    // Minimalist architectural flue behind right roof slope
    var flueX = coreX + coreW - 34;
    ctx.fillStyle = PALETTE.poche;
    ctx.fillRect(flueX, roofPeakY + 3, 10, 22);
    ctx.fillStyle = PALETTE.travertine;
    ctx.fillRect(flueX - 1.5, roofPeakY + 1, 13, 2.5);

    // Volume 5: Rooftop Sky-Lantern Belvedere straddling peak
    drawSkyLanternBelvedere(
      ctx,
      320,
      roofPeakY,
      vis.wing5,
      roomTargets.observatory,
      vis.items.observatory,
      vis.spark,
      vis.tick,
      reduced
    );

    // Modernist terracotta roof deck + crisp dark poché soffit eaves
    ctx.beginPath();
    ctx.moveTo(coreX - 12, topCoreY + 1);
    ctx.lineTo(320, roofPeakY);
    ctx.lineTo(coreX + coreW + 12, topCoreY + 1);
    ctx.closePath();
    ctx.fillStyle = PALETTE.sienna;
    ctx.fill();

    ctx.strokeStyle = PALETTE.poche;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(coreX - 13, topCoreY + 1);
    ctx.lineTo(320, roofPeakY);
    ctx.lineTo(coreX + coreW + 13, topCoreY + 1);
    ctx.stroke();

    // --- WORKERS, GAUGES & EFFORT ARCS ---
    var dOPos = Math.max(0, config.dO || 0);
    var vHalf = config.vHalf || 22;
    var hillWeight = typeof config.hillWeight === 'number' ? config.hillWeight : vis.spark;
    var isSparking = hillWeight > 0.35;

    if (config.mode === 'solo' && config.worker1) {
      var w1 = config.worker1;
      drawArchitecturalGauge(
        ctx,
        16,
        92,
        14,
        160,
        w1.E,
        42,
        w1.eOn,
        'STARTS',
        w1.role === 'creative' ? PALETTE.sienna : PALETTE.teal,
        'Tank',
        false
      );
      drawWorker(ctx, 78, GROUND_Y, w1.role, w1.E, 42, w1.active, config.stressed, vis.spark);

      if (w1.active) {
        drawActionArc(ctx, 96, GROUND_Y - 40, 178, isSparking ? 124 : 186, 228, 234, isSparking, vis.tick, reduced);
      }

      if (config.showVelocityMeter) {
        drawArchitecturalGauge(
          ctx,
          596,
          92,
          14,
          160,
          dOPos,
          44,
          vHalf,
          'SPARK',
          isSparking ? PALETTE.brassGlow : PALETTE.teal,
          'Pace',
          true
        );
      }
    } else if (config.mode === 'team') {
      if (config.worker1) {
        var tw1 = config.worker1;
        drawArchitecturalGauge(
          ctx,
          14,
          104,
          12,
          148,
          tw1.E,
          42,
          tw1.eOn,
          'STARTS',
          tw1.role === 'creative' ? PALETTE.sienna : PALETTE.teal,
          'Tank',
          false
        );
        drawWorker(ctx, 68, GROUND_Y, tw1.role, tw1.E, 42, tw1.active, config.stressed, tw1.role === 'creative' ? vis.spark : 0);
        if (tw1.active) {
          drawActionArc(ctx, 86, GROUND_Y - 40, 160, isSparking ? 128 : 192, 228, 234, isSparking, vis.tick, reduced);
        }
      }
      if (config.worker2) {
        var tw2 = config.worker2;
        drawArchitecturalGauge(
          ctx,
          614,
          104,
          12,
          148,
          tw2.E,
          42,
          tw2.eOn,
          'STARTS',
          tw2.role === 'creative' ? PALETTE.sienna : PALETTE.teal,
          'Tank',
          true
        );
        drawWorker(ctx, 572, GROUND_Y, tw2.role, tw2.E, 42, tw2.active, config.stressed, tw2.role === 'creative' ? vis.spark : 0);
        if (tw2.active) {
          drawActionArc(ctx, 554, GROUND_Y - 40, 480, isSparking ? 128 : 192, 412, 234, isSparking, vis.tick, reduced);
        }
      }

      drawHorizontalSparkBadge(ctx, 320, 20, dOPos, vHalf, isSparking);
    }
  }

  function drawSparkline(canvas, historyPoints) {
    if (!canvas) return;
    var w = 640;
    var h = 84;
    var ctx = setupCanvas(canvas, w, h);
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#EFE9DE';
    roundedRectPath(ctx, 0, 0, w, h, 3);
    ctx.fill();

    // Hairline horizontal reference grid
    ctx.strokeStyle = 'rgba(44, 41, 36, 0.06)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(14, h * 0.35);
    ctx.lineTo(w - 14, h * 0.35);
    ctx.moveTo(14, h * 0.7);
    ctx.lineTo(w - 14, h * 0.7);
    ctx.stroke();

    if (!historyPoints || historyPoints.length < 2) return;

    var padL = 14;
    var padR = 14;
    var padT = 14;
    var padB = 12;
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;

    var maxVal = 40;
    for (var i = 0; i < historyPoints.length; i++) {
      if (historyPoints[i].P > maxVal) maxVal = historyPoints[i].P;
    }
    maxVal = Math.min(145, Math.ceil(maxVal / 10) * 10 + 5);

    var n = historyPoints.length;
    var getX = function (idx) {
      return padL + (idx / Math.max(1, n - 1)) * plotW;
    };
    var getY = function (val) {
      return padT + (1 - clamp(val / maxVal, 0, 1)) * plotH;
    };

    // Shaded Mess band (P - O)
    ctx.beginPath();
    for (var j = 0; j < n; j++) {
      var px = getX(j);
      var py = getY(historyPoints[j].P);
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (var k = n - 1; k >= 0; k--) {
      ctx.lineTo(getX(k), getY(historyPoints[k].O));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(184, 83, 52, 0.13)';
    ctx.fill();

    // Capacity P line
    ctx.beginPath();
    for (var pIdx = 0; pIdx < n; pIdx++) {
      var ppx = getX(pIdx);
      var ppy = getY(historyPoints[pIdx].P);
      if (pIdx === 0) ctx.moveTo(ppx, ppy);
      else ctx.lineTo(ppx, ppy);
    }
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Order O line
    ctx.beginPath();
    for (var oIdx = 0; oIdx < n; oIdx++) {
      var opx = getX(oIdx);
      var opy = getY(historyPoints[oIdx].O);
      if (oIdx === 0) ctx.moveTo(opx, opy);
      else ctx.lineTo(opx, opy);
    }
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.font = '600 9px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.brass;
    ctx.fillText('CAPACITY', padL + 2, 11);
    ctx.fillStyle = PALETTE.teal;
    ctx.fillText('ORDER', padL + 58, 11);
    ctx.fillStyle = PALETTE.sienna;
    ctx.fillText('MESS', padL + 100, 11);
  }

  global.HouseRenderer = {
    createVisualState: createVisualState,
    advanceVisualState: advanceVisualState,
    drawScene: drawScene,
    drawSparkline: drawSparkline
  };
})(window);
