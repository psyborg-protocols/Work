(function (global) {
  'use strict';

  var LOGICAL_W = 640;
  var LOGICAL_H = 330;
  var GROUND_Y = 278;

  var PALETTE = {
    paper: '#FAF7F2',
    paperWarm: '#FFFBF3',
    paperCool: '#E9E1D4',
    ink: '#2B2927',
    inkSoft: '#57534E',
    inkMuted: '#8A8277',
    plaster: '#F4ECE0',
    plasterDark: '#E5DAC8',
    workshopWall: '#EFE0C6',
    roof: '#C86443',
    roofLight: '#DC8567',
    roofDark: '#A74E31',
    teal: '#3D7A8A',
    tealSoft: '#D6E6E8',
    terracotta: '#C86443',
    sage: '#6E8F78',
    sageDark: '#516F5A',
    gold: '#C9943E',
    goldBright: '#DFAD52',
    wood: '#9D734C',
    woodDark: '#785334',
    glass: '#D6E7E7',
    verdigris: '#5B8F8E',
    stone: '#DDD4C5',
    stoneLine: '#BFB39F'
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

  function computeRoomTargets(O, P) {
    // Ground cottage holds 16 capacity; Wing2 holds 12 (16..28); Wing3 holds 12 (28..40);
    // Wing4 holds 10 (40..50); Wing5 holds 10 (50..60).
    // Core rooms fill slightly ahead of outer newly-framed wings, while still reflecting overall O/P.
    var ratio = P > 0.01 ? clamp(O / P, 0, 1) : 0;
    var r1 = clamp(ratio * 1.12, 0, 1);
    var r2 = clamp(ratio * 1.04 - 0.03, 0, 1);
    var r3 = clamp(ratio * 0.98 - 0.05, 0, 1);
    var r4 = clamp(ratio * 0.94 - 0.07, 0, 1);
    var r5 = clamp(ratio * 0.90 - 0.09, 0, 1);
    // Blend toward pure O/P at extremes so 0% is truly 0% everywhere and 100% is 100% everywhere
    var endBlend = ratio < 0.15 ? ratio / 0.15 : ratio > 0.85 ? (1 - ratio) / 0.15 : 1;
    return {
      kitchen: lerp(ratio, r1, endBlend),
      living: lerp(ratio, r1, endBlend),
      study: lerp(ratio, r2, endBlend),
      bedroom: lerp(ratio, r2, endBlend),
      conservatory: lerp(ratio, r3, endBlend),
      workshop: lerp(ratio, r4, endBlend),
      observatory: lerp(ratio, r5, endBlend)
    };
  }

  // 36 distinct conserved items inside rooms (5-6 per room)
  var ROOM_ITEM_DEFS = {
    kitchen: [
      { id: 'plate1', dx: 0 },
      { id: 'plate2', dx: 1 },
      { id: 'kettle', dx: 2 },
      { id: 'mug', dx: 3 },
      { id: 'herb', dx: 4 },
      { id: 'pan', dx: 5 }
    ],
    living: [
      { id: 'book1', dx: 0 },
      { id: 'book2', dx: 1 },
      { id: 'book3', dx: 2 },
      { id: 'cushion1', dx: 3 },
      { id: 'cushion2', dx: 4 },
      { id: 'frame', dx: 5 }
    ],
    study: [
      { id: 'journal1', dx: 0 },
      { id: 'journal2', dx: 1 },
      { id: 'lamp', dx: 2 },
      { id: 'scroll', dx: 3 },
      { id: 'sketch', dx: 4 }
    ],
    bedroom: [
      { id: 'pillow1', dx: 0 },
      { id: 'pillow2', dx: 1 },
      { id: 'quilt', dx: 2 },
      { id: 'clock', dx: 3 },
      { id: 'print', dx: 4 }
    ],
    conservatory: [
      { id: 'pot1', dx: 0 },
      { id: 'pot2', dx: 1 },
      { id: 'pot3', dx: 2 },
      { id: 'can', dx: 3 },
      { id: 'fern', dx: 4 }
    ],
    workshop: [
      { id: 'mallet', dx: 0 },
      { id: 'square', dx: 1 },
      { id: 'jar1', dx: 2 },
      { id: 'jar2', dx: 3 },
      { id: 'crate', dx: 4 }
    ],
    observatory: [
      { id: 'scope', dx: 0 },
      { id: 'globe', dx: 1 },
      { id: 'atlas1', dx: 2 },
      { id: 'atlas2', dx: 3 },
      { id: 'lantern', dx: 4 }
    ]
  };

  function initItemStates(P, O) {
    var targets = computeRoomTargets(O, P);
    var out = {};
    var rooms = Object.keys(ROOM_ITEM_DEFS);
    for (var i = 0; i < rooms.length; i++) {
      var rk = rooms[i];
      var defs = ROOM_ITEM_DEFS[rk];
      out[rk] = [];
      for (var k = 0; k < defs.length; k++) {
        out[rk].push(clamp(targets[rk], 0, 1));
      }
    }
    return out;
  }

  function advanceVisualState(vis, O, P, sparkIntensity, dt, reducedMotion) {
    var rate = reducedMotion ? 1 : Math.min(1, dt * 4.5);
    vis.O = lerp(vis.O, O, rate);
    vis.P = lerp(vis.P, P, rate);
    vis.wing2 = lerp(vis.wing2, smoothstep(16.2, 27.5, vis.P), rate);
    vis.wing3 = lerp(vis.wing3, smoothstep(27.8, 39.0, vis.P), rate);
    vis.wing4 = lerp(vis.wing4, smoothstep(39.5, 49.5, vis.P), rate);
    vis.wing5 = lerp(vis.wing5, smoothstep(50.0, 59.0, vis.P), rate);
    vis.overCap = lerp(vis.overCap, Math.max(0, vis.P - 60), rate);
    vis.spark = lerp(vis.spark, sparkIntensity || 0, reducedMotion ? 1 : Math.min(1, dt * 6.5));
    vis.tick += reducedMotion ? 0 : dt;

    var targets = computeRoomTargets(vis.O, vis.P);
    var rooms = Object.keys(ROOM_ITEM_DEFS);
    for (var i = 0; i < rooms.length; i++) {
      var rk = rooms[i];
      var list = vis.items[rk];
      var rTarget = targets[rk];
      var n = list.length;
      for (var k = 0; k < n; k++) {
        // Stagger items smoothly across room orderliness [0, 1]
        var lo = (k / n) * 0.55;
        var hi = lo + 0.45;
        var itemTarget = clamp((rTarget - lo) / (hi - lo), 0, 1);
        var itemRate = reducedMotion ? 1 : Math.min(1, dt * (3.2 + k * 0.45));
        list[k] = lerp(list[k], itemTarget, itemRate);
      }
    }
  }

  // --- DRAWING HELPERS ---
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

  function drawSunbeam(ctx, wx, wy, ww, wh, floorY, intensity) {
    if (intensity <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = intensity * 0.22;
    ctx.fillStyle = '#F7D78A';
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + ww, wy);
    ctx.lineTo(wx + ww + 24, floorY);
    ctx.lineTo(wx + 6, floorY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomOrder, sparkGlow, tick, reducedMotion) {
    // Wall fill shifts smoothly from cool dusty tint (mess) to sunlit warm cream (order)
    ctx.fillStyle = roomOrder > 0.5 ? PALETTE.paperWarm : PALETTE.paperCool;
    ctx.fillRect(rx, ry, rw, rh);

    // Soft cool clutter haze when messy
    if (roomOrder < 0.72) {
      var haze = (0.72 - roomOrder) / 0.72;
      ctx.fillStyle = 'rgba(130, 118, 104, ' + (haze * 0.16).toFixed(3) + ')';
      ctx.fillRect(rx, ry, rw, rh);
      // Baseboard clutter shadow
      var grad = ctx.createLinearGradient(0, ry + rh - 18, 0, ry + rh);
      grad.addColorStop(0, 'rgba(184, 93, 67, 0)');
      grad.addColorStop(1, 'rgba(184, 93, 67, ' + (haze * 0.14).toFixed(3) + ')');
      ctx.fillStyle = grad;
      ctx.fillRect(rx, ry + rh - 18, rw, 18);

      // Gentle dust motes when messy
      if (haze > 0.25) {
        ctx.fillStyle = 'rgba(138, 130, 119, ' + (haze * 0.35).toFixed(3) + ')';
        for (var m = 0; m < 4; m++) {
          var phase = reducedMotion ? 0 : tick * 0.7 + m * 1.9;
          var mx = rx + 14 + ((m * 23 + Math.sin(phase) * 5) % Math.max(12, rw - 24));
          var my = ry + rh - 14 - ((m * 11 + Math.cos(phase * 0.8) * 3) % Math.max(10, rh - 24));
          ctx.beginPath();
          ctx.arc(mx, my, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Golden inspiration wash during rapid dO/dt > vCrit surge
    if (sparkGlow > 0.02) {
      ctx.fillStyle = 'rgba(223, 173, 82, ' + (sparkGlow * 0.22).toFixed(3) + ')';
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  function drawWindow(ctx, x, y, w, h, arched, roomOrder) {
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
    ctx.fillStyle = roomOrder > 0.4 ? '#DCE9EA' : '#CFD7D6';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.stroke();

    // Mullions
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + (arched ? 3 : 0));
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.54);
    ctx.lineTo(x + w, y + h * 0.54);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = '#FAF7F2';
    ctx.stroke();
    ctx.restore();
  }

  function drawBlueprintOverlay(ctx, x, y, w, h, presence, sparkGlow) {
    if (presence >= 0.97) return;
    var alpha = presence < 0.05 ? 0 : Math.min(1, (1 - presence) * 1.15);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha * (0.58 + sparkGlow * 0.42);
    ctx.fillStyle = 'rgba(201, 148, 62, 0.07)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    // Corner architectural crosshairs
    var cs = 4;
    var corners = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h]
    ];
    for (var i = 0; i < corners.length; i++) {
      var cx = corners[i][0];
      var cy = corners[i][1];
      ctx.beginPath();
      ctx.moveTo(cx - cs, cy);
      ctx.lineTo(cx + cs, cy);
      ctx.moveTo(cx, cy - cs);
      ctx.lineTo(cx, cy + cs);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- INDIVIDUAL ROOM RENDERERS (Strictly Clipped Inside Room Walls) ---
  function drawKitchen(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawWindow(ctx, rx + 14, ry + 13, 24, 24, false, roomO);
    drawSunbeam(ctx, rx + 14, ry + 13, 24, 24, ry + rh, clamp((roomO - 0.5) * 2, 0, 1));

    // Upper shelf
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(rx + 46, ry + 21, 44, 3.5);
    // Countertop & lower cabinets
    ctx.fillStyle = '#E5DAC8';
    ctx.fillRect(rx + 8, ry + rh - 21, 56, 21);
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(rx + 6, ry + rh - 23, 60, 3.5);
    // Pendant lamp
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + 74, ry);
    ctx.lineTo(rx + 74, ry + 10);
    ctx.stroke();
    ctx.fillStyle = roomO > 0.45 ? PALETTE.goldBright : '#B9B0A2';
    ctx.beginPath();
    ctx.moveTo(rx + 68, ry + 14);
    ctx.lineTo(rx + 80, ry + 14);
    ctx.lineTo(rx + 76, ry + 9);
    ctx.lineTo(rx + 72, ry + 9);
    ctx.closePath();
    ctx.fill();

    // Conserved items inside Kitchen:
    // 0: plate1, 1: plate2, 2: kettle, 3: mug, 4: herb, 5: pan
    var s0 = items[0], s1 = items[1], s2 = items[2], s3 = items[3], s4 = items[4], s5 = items[5];

    // Plate 1 & Plate 2 (shelf -> tilted pile on counter)
    drawMiniPlate(ctx, lerp(rx + 18, rx + 53, s0), lerp(ry + rh - 26, ry + 19.5, s0), lerp(-0.35, 0, s0), PALETTE.teal);
    drawMiniPlate(ctx, lerp(rx + 25, rx + 61, s1), lerp(ry + rh - 28, ry + 19.5, s1), lerp(0.42, 0, s1), PALETTE.terracotta);

    // Copper kettle (tipped on floor -> upright on counter)
    ctx.save();
    ctx.translate(lerp(rx + 80, rx + 24, s2), lerp(ry + rh - 5, ry + rh - 27, s2));
    ctx.rotate(lerp(-0.65, 0, s2));
    ctx.fillStyle = PALETTE.terracotta;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, Math.PI, 0);
    ctx.lineTo(5, 4);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Mug (spilled near counter -> upright on shelf)
    ctx.save();
    ctx.translate(lerp(rx + 42, rx + 73, s3), lerp(ry + rh - 25, ry + 18, s3));
    ctx.rotate(lerp(1.3, 0, s3));
    ctx.fillStyle = PALETTE.paperWarm;
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-2.5, -3, 5, 6);
    ctx.strokeRect(-2.5, -3, 5, 6);
    ctx.restore();

    // Potted herb (tipped -> upright on windowsill)
    ctx.save();
    ctx.translate(lerp(rx + 56, rx + 26, s4), lerp(ry + rh - 26, ry + 34, s4));
    ctx.rotate(lerp(0.8, 0, s4));
    ctx.fillStyle = PALETTE.terracotta;
    ctx.fillRect(-3, 0, 6, 4.5);
    ctx.fillStyle = PALETTE.sage;
    ctx.beginPath();
    ctx.arc(-2, -2, 2.8, 0, Math.PI * 2);
    ctx.arc(2, -2.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Hanging pan (dropped to floor -> hooked on wall)
    ctx.save();
    ctx.translate(lerp(rx + 84, rx + 88, s5), lerp(ry + rh - 3.5, ry + 33, s5));
    ctx.rotate(lerp(1.4, 0, s5));
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillRect(-0.8, -6, 1.6, 6);
    ctx.beginPath();
    ctx.arc(0, 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawMiniPlate(ctx, x, y, rot, rimColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#FAF7F2';
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawLivingRoom(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawWindow(ctx, rx + 14, ry + 13, 24, 28, true, roomO);
    drawSunbeam(ctx, rx + 14, ry + 13, 24, 28, ry + rh, clamp((roomO - 0.5) * 2, 0, 1));

    // Woven rug on floor
    ctx.fillStyle = '#DECBB2';
    ctx.fillRect(rx + 12, ry + rh - 3.5, 62, 3.5);

    // Tall wooden bookshelf on right
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(rx + 74, ry + 15, 21, rh - 15);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(rx + 76, ry + 18, 17, 13);
    ctx.fillRect(rx + 76, ry + 34, 17, 13);

    // Cozy teal sofa
    ctx.fillStyle = PALETTE.teal;
    roundedRectPath(ctx, rx + 16, ry + rh - 20, 44, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#326573';
    ctx.fillRect(rx + 16, ry + rh - 11, 44, 7);
    ctx.fillRect(rx + 14, ry + rh - 16, 5, 12);
    ctx.fillRect(rx + 57, ry + rh - 16, 5, 12);

    // Items: 0-2 books, 3-4 cushions, 5 framed picture
    var bookColors = [PALETTE.terracotta, PALETTE.gold, PALETTE.sage];
    for (var b = 0; b < 3; b++) {
      var sb = items[b];
      ctx.save();
      ctx.translate(
        lerp(rx + 62 - b * 9, rx + 79 + b * 4.5, sb),
        lerp(ry + rh - 4.5, ry + 26, sb)
      );
      ctx.rotate(lerp((b - 1) * 0.9, 0, sb));
      ctx.fillStyle = bookColors[b];
      ctx.fillRect(-2, -5, 4, 10);
      ctx.restore();
    }

    // Cushions
    for (var cIdx = 0; cIdx < 2; cIdx++) {
      var sc = items[3 + cIdx];
      ctx.save();
      ctx.translate(
        lerp(rx + 25 + cIdx * 24, rx + 26 + cIdx * 22, sc),
        lerp(ry + rh - 4.5, ry + rh - 14, sc)
      );
      ctx.rotate(lerp(cIdx === 0 ? -0.8 : 0.7, 0, sc));
      ctx.fillStyle = cIdx === 0 ? PALETTE.terracotta : PALETTE.goldBright;
      roundedRectPath(ctx, -4.5, -4, 9, 8, 2);
      ctx.fill();
      ctx.restore();
    }

    // Framed wall painting (tilted -> level)
    var sf = items[5];
    ctx.save();
    ctx.translate(rx + 56, ry + 22);
    ctx.rotate(lerp(0.32, 0, sf));
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(-8, -6, 16, 12);
    ctx.fillStyle = '#E6EFEA';
    ctx.fillRect(-6, -4, 12, 8);
    ctx.fillStyle = PALETTE.sage;
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(-1, -1);
    ctx.lineTo(3, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawStudy(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);
    drawWindow(ctx, rx + 12, ry + 11, 24, 24, true, roomO);
    drawSunbeam(ctx, rx + 12, ry + 11, 24, 24, ry + rh, clamp((roomO - 0.5) * 2, 0, 1));

    // Shelf + Writing desk
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(rx + 46, ry + 18, 44, 3);
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(rx + 42, ry + rh - 18, 48, 3.5);
    ctx.fillRect(rx + 45, ry + rh - 15, 3, 15);
    ctx.fillRect(rx + 84, ry + rh - 15, 3, 15);

    // Desk chair
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(rx + 58, ry + rh - 12, 12, 3);
    ctx.fillRect(rx + 60, ry + rh - 22, 3, 12);
    ctx.fillRect(rx + 67, ry + rh - 12, 2.5, 12);

    // Items: 0-1 journals, 2 lamp, 3 scroll, 4 wall sketch
    for (var j = 0; j < 2; j++) {
      var sj = items[j];
      ctx.save();
      ctx.translate(lerp(rx + 18 + j * 14, rx + 52 + j * 8, sj), lerp(ry + rh - 4, ry + 14, sj));
      ctx.rotate(lerp(j === 0 ? -0.9 : 0.7, 0, sj));
      ctx.fillStyle = j === 0 ? PALETTE.teal : PALETTE.terracotta;
      ctx.fillRect(-3, -4.5, 6, 9);
      ctx.restore();
    }

    var sl = items[2];
    ctx.save();
    ctx.translate(lerp(rx + 78, rx + 80, sl), lerp(ry + rh - 22, ry + rh - 22, sl));
    ctx.rotate(lerp(-0.5, 0, sl));
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(-2, -4);
    ctx.lineTo(3, -7);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(4, -6, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var ss = items[3];
    ctx.save();
    ctx.translate(lerp(rx + 36, rx + 60, ss), lerp(ry + rh - 3, ry + rh - 20, ss));
    ctx.rotate(lerp(0.6, 0, ss));
    ctx.fillStyle = '#EFE3CA';
    ctx.strokeStyle = PALETTE.wood;
    ctx.lineWidth = 1;
    ctx.fillRect(-6, -2, 12, 4);
    ctx.strokeRect(-6, -2, 12, 4);
    ctx.restore();

    var sk = items[4];
    ctx.save();
    ctx.translate(rx + 75, ry + 30);
    ctx.rotate(lerp(-0.28, 0, sk));
    ctx.fillStyle = PALETTE.paperWarm;
    ctx.strokeStyle = PALETTE.inkMuted;
    ctx.lineWidth = 1;
    ctx.fillRect(-7, -5, 14, 10);
    ctx.strokeRect(-7, -5, 14, 10);
    ctx.restore();

    ctx.restore();
  }

  function drawBedroom(ctx, rx, ry, rw, rh, roomO, items, spark, tick, reducedMotion) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    drawRoomAtmosphere(ctx, rx, ry, rw, rh, roomO, spark, tick, reducedMotion);

    // Round dormer window
    ctx.fillStyle = roomO > 0.4 ? '#DCE9EA' : '#CFD7D6';
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(rx + 74, ry + 21, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bed frame
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(rx + 14, ry + rh - 19, 4, 19); // headboard
    ctx.fillRect(rx + 64, ry + rh - 14, 3, 14); // footboard
    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(rx + 18, ry + rh - 15, 46, 8);
    // Nightstand
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(rx + 74, ry + rh - 14, 14, 14);

    // Items: 0-1 pillows, 2 quilt, 3 clock, 4 wall print
    for (var p = 0; p < 2; p++) {
      var sp = items[p];
      ctx.save();
      ctx.translate(lerp(rx + 10 + p * 35, rx + 24 + p * 8, sp), lerp(ry + rh - 4, ry + rh - 16, sp));
      ctx.rotate(lerp(p === 0 ? -0.7 : 0.9, -0.1, sp));
      ctx.fillStyle = p === 0 ? PALETTE.tealSoft : '#FFFFFF';
      ctx.strokeStyle = PALETTE.inkMuted;
      ctx.lineWidth = 0.8;
      roundedRectPath(ctx, -5, -3, 10, 6, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    var sq = items[2];
    ctx.save();
    ctx.translate(lerp(rx + 42, rx + 46, sq), lerp(ry + rh - 5, ry + rh - 11.5, sq));
    ctx.rotate(lerp(-0.25, 0, sq));
    ctx.fillStyle = PALETTE.terracotta;
    roundedRectPath(ctx, -17, -4.5, 34, 9, 2);
    ctx.fill();
    ctx.restore();

    var sck = items[3];
    ctx.save();
    ctx.translate(lerp(rx + 88, rx + 81, sck), lerp(ry + rh - 17, ry + rh - 18, sck));
    ctx.rotate(lerp(0.85, 0, sck));
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var spr = items[4];
    ctx.save();
    ctx.translate(rx + 40, ry + 22);
    ctx.rotate(lerp(0.28, 0, spr));
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(-7, -5.5, 14, 11);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawConservatory(ctx, x, groundY, w, h, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;
    var wallTop = groundY - h;

    // Glass conservatory shell with curved roof slope meeting main cottage wall on the right
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, wallTop + 14);
    ctx.quadraticCurveTo(x + 12, wallTop - 18, x + w, wallTop - 20);
    ctx.lineTo(x + w, groundY);
    ctx.closePath();

    ctx.save();
    ctx.clip();
    drawRoomAtmosphere(ctx, x, wallTop - 20, w, h + 20, roomO, spark, tick, reducedMotion);
    // Soft greenhouse glass sky tint
    ctx.fillStyle = roomO > 0.4 ? 'rgba(182, 214, 214, 0.34)' : 'rgba(160, 174, 174, 0.25)';
    ctx.fillRect(x, wallTop - 20, w, h + 20);

    // Potting bench
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(x + 10, groundY - 17, w - 20, 3.5);
    ctx.fillRect(x + 14, groundY - 14, 3, 14);
    ctx.fillRect(x + w - 18, groundY - 14, 3, 14);

    // Items: 0-2 pots, 3 watering can, 4 hanging fern
    var potColors = [PALETTE.sage, PALETTE.sageDark, PALETTE.gold];
    for (var i = 0; i < 3; i++) {
      var sp = items[i];
      ctx.save();
      ctx.translate(
        lerp(x + 16 + i * 20, x + 20 + i * 19, sp),
        lerp(groundY - 4, groundY - 21, sp)
      );
      ctx.rotate(lerp((i % 2 === 0 ? -1 : 1) * 1.15, 0, sp));
      ctx.fillStyle = PALETTE.terracotta;
      ctx.fillRect(-3.5, -1, 7, 5);
      ctx.fillStyle = potColors[i];
      ctx.beginPath();
      ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var scan = items[3];
    ctx.save();
    ctx.translate(lerp(x + 60, x + 70, scan), lerp(groundY - 4, groundY - 21, scan));
    ctx.rotate(lerp(-0.9, 0, scan));
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-4, -3, 8, 6);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, 1);
    ctx.lineTo(8, -3);
    ctx.stroke();
    ctx.restore();

    var sfern = items[4];
    ctx.save();
    ctx.translate(x + 42, lerp(groundY - 8, wallTop + 6, sfern));
    ctx.rotate(lerp(0.55, 0, sfern));
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.sage;
    ctx.beginPath();
    ctx.arc(0, 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Mullions & Outer frame
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.2;
    for (var m = 1; m <= 2; m++) {
      var mx = x + (w * m) / 3;
      ctx.beginPath();
      ctx.moveTo(mx, groundY);
      ctx.lineTo(mx, wallTop - 10);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, wallTop + 14);
    ctx.quadraticCurveTo(x + 12, wallTop - 18, x + w, wallTop - 20);
    ctx.lineTo(x + w, groundY);
    ctx.stroke();

    drawBlueprintOverlay(ctx, x, wallTop - 16, w, h + 16, presence, spark);
    ctx.restore();
  }

  function drawWorkshop(ctx, x, groundY, w, h, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;
    var wallTop = groundY - h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, wallTop, w, h);
    ctx.clip();
    drawRoomAtmosphere(ctx, x, wallTop, w, h, roomO, spark, tick, reducedMotion);
    // Warm ochre workshop tint
    ctx.fillStyle = 'rgba(217, 166, 87, 0.12)';
    ctx.fillRect(x, wallTop, w, h);

    // Pegboard & Workbench
    ctx.fillStyle = '#D9C9B2';
    ctx.fillRect(x + 14, wallTop + 12, 54, 22);
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(x + 10, groundY - 20, w - 20, 4);
    ctx.fillRect(x + 13, groundY - 16, 4, 16);
    ctx.fillRect(x + w - 17, groundY - 16, 4, 16);

    // Items: 0 mallet, 1 square, 2-3 paint jars, 4 crate
    var sm = items[0];
    ctx.save();
    ctx.translate(lerp(x + 28, x + 26, sm), lerp(groundY - 23, wallTop + 22, sm));
    ctx.rotate(lerp(1.2, 0, sm));
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(-1, -6, 2, 12);
    ctx.fillStyle = PALETTE.terracotta;
    ctx.fillRect(-4.5, -8, 9, 4.5);
    ctx.restore();

    var ssq = items[1];
    ctx.save();
    ctx.translate(lerp(x + 48, x + 46, ssq), lerp(groundY - 23, wallTop + 22, ssq));
    ctx.rotate(lerp(-0.85, 0, ssq));
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(4, -5);
    ctx.lineTo(4, 5);
    ctx.stroke();
    ctx.restore();

    var jarColors = [PALETTE.teal, PALETTE.terracotta];
    for (var j = 0; j < 2; j++) {
      var sj = items[2 + j];
      ctx.save();
      ctx.translate(lerp(x + 24 + j * 38, x + 22 + j * 11, sj), lerp(groundY - 4, groundY - 24, sj));
      ctx.rotate(lerp(j === 0 ? -1.3 : 1.1, 0, sj));
      ctx.fillStyle = jarColors[j];
      ctx.fillRect(-2.5, -4, 5, 8);
      ctx.restore();
    }

    var scr = items[4];
    ctx.save();
    ctx.translate(lerp(x + 66, x + 64, scr), lerp(groundY - 5, groundY - 25, scr));
    ctx.rotate(lerp(0.35, 0, scr));
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(-6, -4.5, 12, 9);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 1;
    ctx.strokeRect(-6, -4.5, 12, 9);
    ctx.restore();

    ctx.restore();

    // Workshop walls
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x, wallTop, w, h);

    // Sawtooth North-light skylight roof (2 crisp bays)
    var bayW = w / 2;
    for (var b = 0; b < 2; b++) {
      var bx = x + b * bayW;
      ctx.beginPath();
      ctx.moveTo(bx, wallTop);
      ctx.lineTo(bx + 12, wallTop - 22);
      ctx.lineTo(bx + bayW, wallTop);
      ctx.closePath();
      ctx.fillStyle = PALETTE.teal;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Glass pane highlight
      ctx.beginPath();
      ctx.moveTo(bx + 3, wallTop - 2);
      ctx.lineTo(bx + 12, wallTop - 17);
      ctx.lineTo(bx + 17, wallTop - 2);
      ctx.closePath();
      ctx.fillStyle = PALETTE.glass;
      ctx.fill();
    }

    drawBlueprintOverlay(ctx, x, wallTop - 20, w, h + 20, presence, spark);
    ctx.restore();
  }

  function drawObservatory(ctx, centerX, roofPeakY, presence, roomO, items, spark, tick, reducedMotion) {
    if (presence <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = presence;

    var w = 74;
    var h = 34;
    var x = centerX - w / 2;
    var baseY = roofPeakY + 12;
    var topY = baseY - h;

    // Observatory room box integrated cleanly onto the ridge
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, topY, w, h);
    ctx.clip();
    drawRoomAtmosphere(ctx, x, topY, w, h, roomO, spark, tick, reducedMotion);
    drawWindow(ctx, centerX - 10, topY + 6, 20, 20, true, roomO);

    // Items: 0 telescope, 1 globe, 2-3 star atlases, 4 lantern
    var st = items[0];
    ctx.save();
    ctx.translate(lerp(x + 18, x + 22, st), lerp(baseY - 4, baseY - 12, st));
    ctx.rotate(lerp(0.8, -0.45, st));
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.restore();

    var sg = items[1];
    ctx.save();
    ctx.translate(lerp(x + 56, x + 54, sg), lerp(baseY - 5, baseY - 10, sg));
    ctx.rotate(lerp(-0.9, 0, sg));
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.arc(0, -2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(-3, 2.5, 6, 2);
    ctx.restore();

    for (var a = 0; a < 2; a++) {
      var sa = items[2 + a];
      ctx.save();
      ctx.translate(lerp(x + 32 + a * 10, x + 32 + a * 6, sa), lerp(baseY - 3, baseY - 5 - a * 3, sa));
      ctx.rotate(lerp((a === 0 ? -0.4 : 0.5), 0, sa));
      ctx.fillStyle = a === 0 ? PALETTE.terracotta : PALETTE.gold;
      ctx.fillRect(-4, -1.5, 8, 3);
      ctx.restore();
    }

    var sln = items[4];
    ctx.save();
    ctx.translate(centerX, lerp(baseY - 4, topY + 6, sln));
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, topY, w, h);

    // Verdigris ribbed dome
    ctx.beginPath();
    ctx.moveTo(x - 3, topY);
    ctx.bezierCurveTo(x - 3, topY - 28, x + 16, topY - 36, centerX, topY - 36);
    ctx.bezierCurveTo(x + w - 16, topY - 36, x + w + 3, topY - 28, x + w + 3, topY);
    ctx.closePath();
    ctx.fillStyle = PALETTE.verdigris;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Dome rib highlight & brass finial
    ctx.beginPath();
    ctx.moveTo(centerX - 8, topY);
    ctx.quadraticCurveTo(centerX - 6, topY - 28, centerX, topY - 35);
    ctx.quadraticCurveTo(centerX + 6, topY - 28, centerX + 8, topY);
    ctx.strokeStyle = 'rgba(250, 247, 242, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, topY - 36);
    ctx.lineTo(centerX, topY - 50);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(centerX, topY - 44, 3, 0, Math.PI * 2);
    ctx.fill();

    drawBlueprintOverlay(ctx, x - 3, topY - 36, w + 6, h + 36, presence, spark);
    ctx.restore();
  }

  function drawCypress(ctx, x, groundY, scale) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(-2, -10, 4, 10);
    ctx.fillStyle = PALETTE.sage;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(9, -30, 10, -14, 5, -7);
    ctx.lineTo(-5, -7);
    ctx.bezierCurveTo(-10, -14, -9, -30, 0, -44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.inkSoft;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }

  function drawWorker(ctx, x, groundY, role, energy, maxE, active, tired, sparkGlow) {
    var isCreative = role === 'creative';
    var coat = isCreative ? PALETTE.terracotta : PALETTE.teal;
    var collar = isCreative ? '#F3D5C8' : PALETTE.tealSoft;
    var fill = clamp(energy / maxE, 0, 1);
    var lean = tired ? 0.16 : active ? (isCreative ? -0.09 : -0.04) : 0;

    ctx.save();
    ctx.translate(x, groundY - 34);
    ctx.rotate(lean);

    // Subtle spark aura around Creative during surge
    if (isCreative && sparkGlow > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 148, 62, ' + (sparkGlow * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, -4, 31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Coat
    ctx.fillStyle = coat;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-19, 34);
    ctx.lineTo(-14, -6);
    ctx.lineTo(14, -8);
    ctx.lineTo(19, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Collar
    ctx.fillStyle = collar;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(7, -8);
    ctx.lineTo(3, 5);
    ctx.lineTo(-3, 4);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#F2E6D8';
    ctx.beginPath();
    ctx.arc(0, -20, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair / Cap
    ctx.fillStyle = isCreative ? '#3B3531' : '#4A433E';
    ctx.beginPath();
    if (isCreative) {
      ctx.moveTo(-10, -23);
      ctx.lineTo(-3, -34);
      ctx.lineTo(11, -29);
      ctx.lineTo(9, -20);
      ctx.closePath();
    } else {
      ctx.arc(0, -21, 10, Math.PI, 0, false);
      ctx.lineTo(10, -25);
      ctx.lineTo(-10, -25);
      ctx.closePath();
    }
    ctx.fill();

    // Mini chest gauge
    ctx.fillStyle = 'rgba(43, 41, 39, 0.2)';
    roundedRectPath(ctx, -6.5, 7, 13, 19, 2);
    ctx.fill();
    ctx.fillStyle = active ? '#FFFFFF' : 'rgba(250, 247, 242, 0.78)';
    var innerH = Math.max(0, 16 * fill);
    roundedRectPath(ctx, -5, 8.5 + (16 - innerH), 10, innerH, 1);
    ctx.fill();

    ctx.restore();
  }

  function drawVerticalGauge(ctx, x, y, w, h, value, maxVal, markerVal, markerLabel, fillColor, title, alignLeft) {
    ctx.save();
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y - 9);

    // Recessed gauge track
    ctx.fillStyle = '#EAE3D7';
    ctx.strokeStyle = '#CFC4B2';
    ctx.lineWidth = 1;
    roundedRectPath(ctx, x, y, w, h, 3);
    ctx.fill();
    ctx.stroke();

    var fillRatio = clamp(value / maxVal, 0, 1);
    var fillH = fillRatio * (h - 4);
    if (fillH > 0.5) {
      ctx.fillStyle = fillColor;
      roundedRectPath(ctx, x + 2, y + h - 2 - fillH, w - 4, fillH, 2);
      ctx.fill();
    }

    if (typeof markerVal === 'number') {
      var my = y + h - clamp(markerVal / maxVal, 0, 1) * h;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 4, my);
      ctx.lineTo(x + w + 4, my);
      ctx.stroke();

      ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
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
    ctx.strokeStyle = isSpark ? PALETTE.gold : PALETTE.teal;
    ctx.lineWidth = isSpark ? 2.6 : 1.8;
    ctx.globalAlpha = isSpark ? 0.85 : 0.65;
    ctx.setLineDash(isSpark ? [6, 5] : [4, 4]);
    if (!reducedMotion) {
      ctx.lineDashOffset = -(tick * (isSpark ? 36 : 18));
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isSpark ? PALETTE.goldBright : PALETTE.teal;
    ctx.beginPath();
    ctx.arc(x2, y2, isSpark ? 4.2 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Main scene drawer.
   * config: {
   *   vis,
   *   stressed: bool,
   *   mode: 'house' | 'solo' | 'team',
   *   worker1: { role, E, eOn, active, u } | null,
   *   worker2: { role, E, eOn, active, u } | null,
   *   dO: number,
   *   vCrit: number,
   *   showVelocityMeter: bool,
   *   reducedMotion: bool
   * }
   */
  function drawScene(canvas, config) {
    if (!canvas) return;
    var ctx = setupCanvas(canvas, LOGICAL_W, LOGICAL_H);
    var vis = config.vis;
    var reduced = !!config.reducedMotion;

    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle paper grain wash
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Ambient golden aura behind house during rapid dO/dt > vCrit spark
    if (vis.spark > 0.03) {
      var aura = ctx.createRadialGradient(320, 195, 25, 320, 195, 220);
      aura.addColorStop(0, 'rgba(223, 173, 82, ' + (vis.spark * 0.24).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(223, 173, 82, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(60, 20, 520, 270);
    }

    // Ground strip & continuous foundation plinth
    ctx.fillStyle = config.stressed ? '#E6CCC4' : '#EAE3D7';
    roundedRectPath(ctx, 28, GROUND_Y, 584, 14, 3);
    ctx.fill();

    // Flanking garden cypresses (slide smoothly outward when side wings grow)
    var leftTreeX = lerp(194, 114, vis.wing3);
    var rightTreeX = lerp(444, 528, vis.wing4);
    drawCypress(ctx, leftTreeX, GROUND_Y, 0.92);
    drawCypress(ctx, rightTreeX, GROUND_Y, 0.85);

    // Continuous stepped stone foundation directly under active wings
    var plinthLeft = lerp(214, 130, vis.wing3);
    var plinthRight = lerp(426, 514, vis.wing4);
    ctx.fillStyle = PALETTE.stone;
    ctx.strokeStyle = PALETTE.stoneLine;
    ctx.lineWidth = 1.2;
    ctx.fillRect(plinthLeft, GROUND_Y - 5, plinthRight - plinthLeft, 6);
    ctx.strokeRect(plinthLeft, GROUND_Y - 5, plinthRight - plinthLeft, 6);

    // Core center coordinates
    var coreX = 218;
    var coreW = 204;
    var roomW = 102;
    var groundFloorH = 64;
    var groundTopY = GROUND_Y - groundFloorH; // 214
    var secondFloorH = 62;
    var activeSecondH = secondFloorH * vis.wing2;
    var topCoreY = groundTopY - activeSecondH; // smoothly glides from 214 -> 152

    var roomTargets = computeRoomTargets(vis.O, vis.P);

    // Over-ambitious expansion blueprints looming outside if P > 60
    if (vis.overCap > 0.5) {
      var extraAlpha = clamp(vis.overCap / 30, 0, 0.65);
      ctx.save();
      ctx.globalAlpha = extraAlpha;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(102, 198, 28, 80);
      ctx.strokeRect(514, 198, 28, 80);
      ctx.restore();
    }

    // Wing 3: Left Glass Conservatory
    drawConservatory(
      ctx,
      132,
      GROUND_Y,
      86,
      60,
      vis.wing3,
      roomTargets.conservatory,
      vis.items.conservatory,
      vis.spark,
      vis.tick,
      reduced
    );

    // Wing 4: Right Artisan Workshop
    drawWorkshop(
      ctx,
      422,
      GROUND_Y,
      90,
      64,
      vis.wing4,
      roomTargets.workshop,
      vis.items.workshop,
      vis.spark,
      vis.tick,
      reduced
    );

    // Wing 1: Ground Cottage (Kitchen + Living Room)
    drawKitchen(ctx, coreX, groundTopY, roomW, groundFloorH, roomTargets.kitchen, vis.items.kitchen, vis.spark, vis.tick, reduced);
    drawLivingRoom(ctx, coreX + roomW, groundTopY, roomW, groundFloorH, roomTargets.living, vis.items.living, vis.spark, vis.tick, reduced);

    // Wing 2: Upper Study & Bedroom (slides cleanly upward beneath the rising roof)
    if (vis.wing2 > 0.02) {
      ctx.save();
      ctx.globalAlpha = vis.wing2;
      drawStudy(ctx, coreX, topCoreY, roomW, activeSecondH, roomTargets.study, vis.items.study, vis.spark, vis.tick, reduced);
      drawBedroom(ctx, coreX + roomW, topCoreY, roomW, activeSecondH, roomTargets.bedroom, vis.items.bedroom, vis.spark, vis.tick, reduced);
      ctx.restore();
    }

    // Core Cutaway Architectural Frame & Interior Divider
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(coreX, topCoreY, coreW, GROUND_Y - topCoreY);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    // Vertical center wall
    ctx.moveTo(coreX + roomW, topCoreY);
    ctx.lineTo(coreX + roomW, GROUND_Y);
    // Horizontal floor joist when 2nd floor exists
    if (vis.wing2 > 0.02) {
      ctx.moveTo(coreX, groundTopY);
      ctx.lineTo(coreX + coreW, groundTopY);
    }
    ctx.stroke();

    if (vis.wing2 > 0.02 && vis.wing2 < 0.97) {
      drawBlueprintOverlay(ctx, coreX, topCoreY, coreW, activeSecondH, vis.wing2, vis.spark);
    }

    // Adaptive Pitched Terracotta Roof & Chimney (ALWAYS crowns topCoreY cleanly!)
    var roofPeakY = topCoreY - 40;
    // Chimney tucked neatly behind roof slope on right
    var chimX = coreX + coreW - 38;
    ctx.fillStyle = PALETTE.roofDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.fillRect(chimX, roofPeakY + 4, 14, 24);
    ctx.strokeRect(chimX, roofPeakY + 4, 14, 24);
    ctx.fillStyle = PALETTE.plaster;
    ctx.fillRect(chimX - 2, roofPeakY + 2, 18, 4);
    ctx.strokeRect(chimX - 2, roofPeakY + 2, 18, 4);

    // Wing 5: Observatory Cupola sits cleanly straddling the ridge peak
    drawObservatory(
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

    // Pitched Roof Polygon
    ctx.beginPath();
    ctx.moveTo(coreX - 10, topCoreY + 2);
    ctx.lineTo(320, roofPeakY);
    ctx.lineTo(coreX + coreW + 10, topCoreY + 2);
    ctx.closePath();
    ctx.fillStyle = PALETTE.roof;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Subtle roof ridge & tile trim lines
    ctx.strokeStyle = PALETTE.roofLight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(coreX + 4, topCoreY - 3);
    ctx.lineTo(320, roofPeakY + 4);
    ctx.lineTo(coreX + coreW - 4, topCoreY - 3);
    ctx.stroke();

    // --- WORKERS, GAUGES & EFFORT ARCS ---
    var dOPos = Math.max(0, config.dO || 0);
    var vCrit = config.vCrit || 11;
    var isSparking = dOPos > vCrit;

    if (config.mode === 'solo' && config.worker1) {
      var w1 = config.worker1;
      drawVerticalGauge(
        ctx,
        16,
        92,
        16,
        160,
        w1.E,
        42,
        w1.eOn,
        'Starts',
        w1.role === 'creative' ? PALETTE.terracotta : PALETTE.teal,
        'Tank',
        false
      );
      drawWorker(ctx, 78, GROUND_Y, w1.role, w1.E, 42, w1.active, config.stressed, vis.spark);

      if (w1.active) {
        drawActionArc(ctx, 98, GROUND_Y - 40, 178, isSparking ? 120 : 185, 232, 232, isSparking, vis.tick, reduced);
      }

      if (config.showVelocityMeter) {
        drawVerticalGauge(
          ctx,
          594,
          92,
          16,
          160,
          dOPos,
          28,
          vCrit,
          'Spark',
          isSparking ? PALETTE.goldBright : PALETTE.teal,
          'Pace',
          true
        );
      }
    } else if (config.mode === 'team') {
      if (config.worker1) {
        var tw1 = config.worker1;
        drawVerticalGauge(
          ctx,
          14,
          104,
          13,
          148,
          tw1.E,
          42,
          tw1.eOn,
          'Starts',
          tw1.role === 'creative' ? PALETTE.terracotta : PALETTE.teal,
          'Tank',
          false
        );
        drawWorker(ctx, 68, GROUND_Y, tw1.role, tw1.E, 42, tw1.active, config.stressed, tw1.role === 'creative' ? vis.spark : 0);
        if (tw1.active) {
          drawActionArc(ctx, 88, GROUND_Y - 40, 160, isSparking ? 126 : 192, 232, 232, isSparking, vis.tick, reduced);
        }
      }
      if (config.worker2) {
        var tw2 = config.worker2;
        drawVerticalGauge(
          ctx,
          613,
          104,
          13,
          148,
          tw2.E,
          42,
          tw2.eOn,
          'Starts',
          tw2.role === 'creative' ? PALETTE.terracotta : PALETTE.teal,
          'Tank',
          true
        );
        drawWorker(ctx, 572, GROUND_Y, tw2.role, tw2.E, 42, tw2.active, config.stressed, tw2.role === 'creative' ? vis.spark : 0);
        if (tw2.active) {
          drawActionArc(ctx, 552, GROUND_Y - 40, 480, isSparking ? 126 : 192, 408, 232, isSparking, vis.tick, reduced);
        }
      }

      // Compact horizontal Pace/Spark indicator centered at top
      drawHorizontalSparkBadge(ctx, 320, 22, dOPos, vCrit, isSparking);
    }
  }

  function drawHorizontalSparkBadge(ctx, cx, y, dOPos, vCrit, isSparking) {
    ctx.save();
    var barW = 148;
    var barH = 8;
    var x = cx - barW / 2;
    var maxPace = 32;

    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText('Tidying pace', x - 8, y + 7);

    ctx.fillStyle = '#EAE3D7';
    ctx.strokeStyle = '#CFC4B2';
    ctx.lineWidth = 1;
    roundedRectPath(ctx, x, y, barW, barH, 4);
    ctx.fill();
    ctx.stroke();

    var fillW = clamp(dOPos / maxPace, 0, 1) * barW;
    if (fillW > 0.5) {
      ctx.fillStyle = isSparking ? PALETTE.goldBright : PALETTE.teal;
      roundedRectPath(ctx, x, y, fillW, barH, 4);
      ctx.fill();
    }

    var critX = x + (vCrit / maxPace) * barW;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(critX, y - 3);
    ctx.lineTo(critX, y + barH + 3);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = isSparking ? '#A36F1B' : PALETTE.inkMuted;
    ctx.fillText(isSparking ? 'Sparking!' : 'Spark line', x + barW + 8, y + 7);
    ctx.restore();
  }

  function drawSparkline(canvas, historyPoints) {
    if (!canvas) return;
    var w = 640;
    var h = 84;
    var ctx = setupCanvas(canvas, w, h);
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#F3EFE6';
    roundedRectPath(ctx, 0, 0, w, h, 4);
    ctx.fill();

    if (!historyPoints || historyPoints.length < 2) return;

    var padL = 14;
    var padR = 14;
    var padT = 12;
    var padB = 14;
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

    // Soft terracotta fill between P and O (Mess)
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
    ctx.fillStyle = 'rgba(200, 100, 67, 0.14)';
    ctx.fill();

    // Capacity P line (Gold)
    ctx.beginPath();
    for (var pIdx = 0; pIdx < n; pIdx++) {
      var ppx = getX(pIdx);
      var ppy = getY(historyPoints[pIdx].P);
      if (pIdx === 0) ctx.moveTo(ppx, ppy);
      else ctx.lineTo(ppx, ppy);
    }
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Order O line (Teal)
    ctx.beginPath();
    for (var oIdx = 0; oIdx < n; oIdx++) {
      var opx = getX(oIdx);
      var opy = getY(historyPoints[oIdx].O);
      if (oIdx === 0) ctx.moveTo(opx, opy);
      else ctx.lineTo(opx, opy);
    }
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Tiny legend top-left
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('Capacity', padL + 4, 11);
    ctx.fillStyle = PALETTE.teal;
    ctx.fillText('Order', padL + 56, 11);
    ctx.fillStyle = PALETTE.terracotta;
    ctx.fillText('Mess (shaded)', padL + 94, 11);
  }

  global.HouseRenderer = {
    createVisualState: createVisualState,
    advanceVisualState: advanceVisualState,
    drawScene: drawScene,
    drawSparkline: drawSparkline
  };
})(window);
