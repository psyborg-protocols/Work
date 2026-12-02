(function () {
  'use strict';

  var Sim = window.WorkSim;
  var House = window.HouseRenderer;
  var C = Sim.CONSTANTS;

  // --- REDUCED MOTION TRACKING ---
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reducedMotion = motionQuery ? motionQuery.matches : false;
  if (motionQuery) {
    var onMotionChange = function (e) {
      reducedMotion = e.matches;
    };
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', onMotionChange);
    } else if (motionQuery.addListener) {
      motionQuery.addListener(onMotionChange);
    }
  }

  // --- SLIDER SYNC UTILITY (modern-web-guidance compliant) ---
  function syncSlider(slider, formattedText) {
    slider.style.setProperty('--attr-min', slider.min || '0');
    slider.style.setProperty('--attr-max', slider.max || '100');
    slider.style.setProperty('--control-value', slider.value);
    if (formattedText) {
      slider.setAttribute('aria-valuetext', formattedText);
    }
  }

  // --- INTERSECTION OBSERVER TO PAUSE OFFSCREEN LOOPS ---
  var visibilityMap = new WeakMap();
  var observer = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      function (entries) {
        for (var i = 0; i < entries.length; i++) {
          visibilityMap.set(entries[i].target, entries[i].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
  }

  function observeSection(el) {
    visibilityMap.set(el, true);
    if (observer && el) {
      observer.observe(el);
    }
  }

  function isVisible(el) {
    return !observer || visibilityMap.get(el) !== false;
  }

  // --- PROGRESSIVE 7-PART REVEAL ---
  var revealedUpTo = 1;
  var footerEl = document.getElementById('show-all-footer');
  var partSections = [];
  for (var p = 1; p <= 7; p++) {
    partSections[p] = document.getElementById('part-' + p);
  }

  function revealTo(targetStep, scrollTarget) {
    revealedUpTo = Math.max(revealedUpTo, targetStep);
    for (var i = 2; i <= 7; i++) {
      var sec = partSections[i];
      if (!sec) continue;
      if (i <= revealedUpTo) {
        if (sec.hidden) {
          sec.hidden = false;
          sec.classList.add('is-revealed');
          observeSection(sec);
        }
      }
    }

    // Hide "continue" button on already-revealed steps
    var revealBtns = document.querySelectorAll('.reveal-btn');
    for (var b = 0; b < revealBtns.length; b++) {
      var next = parseInt(revealBtns[b].getAttribute('data-reveal'), 10);
      revealBtns[b].hidden = next <= revealedUpTo;
    }

    if (footerEl) {
      footerEl.hidden = revealedUpTo >= 7;
    }

    if (scrollTarget && partSections[scrollTarget]) {
      partSections[scrollTarget].scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }

  var allRevealBtns = document.querySelectorAll('.reveal-btn');
  for (var rb = 0; rb < allRevealBtns.length; rb++) {
    allRevealBtns[rb].addEventListener('click', function () {
      var nextStep = parseInt(this.getAttribute('data-reveal'), 10);
      revealTo(nextStep, nextStep);
    });
  }

  var showAllBtn = document.getElementById('show-all-btn');
  if (showAllBtn) {
    showAllBtn.addEventListener('click', function () {
      revealTo(7, null);
    });
  }

  observeSection(partSections[1]);

  // ==========================================================================
  // PART I: ORDER & MESS (Fixed P=28 Family Home, gentle breakdown)
  // ==========================================================================
  var p1Canvas = document.getElementById('p1-canvas');
  var p1OrderEl = document.getElementById('p1-order');
  var p1MessEl = document.getElementById('p1-mess');
  var p1RestoreBtn = document.getElementById('p1-restore');
  var p1PauseBtn = document.getElementById('p1-pause');
  var p1Scrub = document.getElementById('p1-scrub');
  var p1ScrubVal = document.getElementById('p1-scrub-val');

  var p1 = {
    fixedP: 28,
    O: 28,
    hold: 22,
    paused: false,
    vis: House.createVisualState(28, 28)
  };

  function updateP1Readout() {
    var oRound = Math.round(p1.O);
    var mRound = p1.fixedP - oRound;
    p1OrderEl.textContent = String(oRound);
    p1MessEl.textContent = String(mRound);
    p1Scrub.value = p1.O.toFixed(1);
    p1ScrubVal.textContent = oRound + ' / ' + p1.fixedP;
    syncSlider(p1Scrub, 'Order ' + oRound + ' out of ' + p1.fixedP);
  }

  p1RestoreBtn.addEventListener('click', function () {
    p1.O = p1.fixedP;
    p1.hold = 22;
    p1.paused = false;
    p1PauseBtn.textContent = 'Pause';
    updateP1Readout();
  });

  p1PauseBtn.addEventListener('click', function () {
    p1.paused = !p1.paused;
    p1PauseBtn.textContent = p1.paused ? 'Resume' : 'Pause';
  });

  p1Scrub.addEventListener('input', function () {
    p1.paused = true;
    p1PauseBtn.textContent = 'Resume';
    p1.O = parseFloat(p1Scrub.value);
    updateP1Readout();
  });

  updateP1Readout();

  // ==========================================================================
  // PART II: CAPACITY (No workers; 0-worker equations dO = -delta*O, dP = -rho*(P-O))
  // ==========================================================================
  var p2Canvas = document.getElementById('p2-canvas');
  var p2CapEl = document.getElementById('p2-cap');
  var p2OrderEl = document.getElementById('p2-order');
  var p2MessEl = document.getElementById('p2-mess');
  var p2PauseBtn = document.getElementById('p2-pause');
  var p2ScaleBtns = document.querySelectorAll('.p2-scale');

  var p2 = {
    state: Sim.createTeamState(null, null, 16, 16),
    hold: 22,
    paused: false,
    vis: House.createVisualState(16, 16)
  };

  function selectP2Scale(scale) {
    for (var i = 0; i < p2ScaleBtns.length; i++) {
      var val = parseInt(p2ScaleBtns[i].getAttribute('data-scale'), 10);
      p2ScaleBtns[i].setAttribute('aria-pressed', val === scale ? 'true' : 'false');
    }
    p2.state = Sim.createTeamState(null, null, scale, scale);
    p2.hold = 22;
    p2.paused = false;
    p2PauseBtn.textContent = 'Pause';
    updateP2Readout();
  }

  function updateP2Readout() {
    var pRound = Math.round(p2.state.P);
    var oRound = Math.round(p2.state.O);
    p2CapEl.textContent = String(pRound);
    p2OrderEl.textContent = String(oRound);
    p2MessEl.textContent = String(Math.max(0, pRound - oRound));
  }

  for (var sb = 0; sb < p2ScaleBtns.length; sb++) {
    p2ScaleBtns[sb].addEventListener('click', function () {
      selectP2Scale(parseInt(this.getAttribute('data-scale'), 10));
    });
  }

  p2PauseBtn.addEventListener('click', function () {
    p2.paused = !p2.paused;
    p2PauseBtn.textContent = p2.paused ? 'Resume' : 'Pause';
  });

  updateP2Readout();

  // ==========================================================================
  // PART III: SOLO ORDERLY (Exact 3-equation model with 1 low-threshold worker)
  // ==========================================================================
  var p3Canvas = document.getElementById('p3-canvas');
  var p3OrderEl = document.getElementById('p3-order');
  var p3PaceEl = document.getElementById('p3-pace');
  var p3StatusEl = document.getElementById('p3-status');
  var p3MessBtn = document.getElementById('p3-mess-btn');
  var p3PauseBtn = document.getElementById('p3-pause');

  var p3 = {
    state: Sim.createTeamState(C.E_ON_ORDERLY, null, 16, 14),
    paused: false,
    vis: House.createVisualState(16, 14)
  };

  p3MessBtn.addEventListener('click', function () {
    p3.state.O = Math.max(5.2, p3.state.O - 5.5);
  });

  p3PauseBtn.addEventListener('click', function () {
    p3.paused = !p3.paused;
    p3PauseBtn.textContent = p3.paused ? 'Resume' : 'Pause';
  });

  // ==========================================================================
  // PART IV: SOLO CREATIVE (Exact 3-equation model with 1 high-threshold worker)
  // ==========================================================================
  var p4Canvas = document.getElementById('p4-canvas');
  var p4CapEl = document.getElementById('p4-cap');
  var p4OrderEl = document.getElementById('p4-order');
  var p4PaceEl = document.getElementById('p4-pace');
  var p4StatusEl = document.getElementById('p4-status');
  var p4SurgeBtn = document.getElementById('p4-surge-btn');
  var p4ResetBtn = document.getElementById('p4-reset-btn');
  var p4PauseBtn = document.getElementById('p4-pause');

  function makeP4Initial() {
    var st = Sim.createTeamState(C.E_ON_CREATIVE, null, 16, 14);
    st.E1 = 18;
    return st;
  }

  var p4 = {
    state: makeP4Initial(),
    paused: false,
    vis: House.createVisualState(16, 14)
  };

  p4SurgeBtn.addEventListener('click', function () {
    p4.state.E1 = C.E_ON_CREATIVE - 0.35;
    p4.state.a1 = false;
    if (p4.paused) {
      p4.paused = false;
      p4PauseBtn.textContent = 'Pause';
    }
  });

  p4ResetBtn.addEventListener('click', function () {
    p4.state = makeP4Initial();
    p4.vis = House.createVisualState(16, 14);
  });

  p4PauseBtn.addEventListener('click', function () {
    p4.paused = !p4.paused;
    p4PauseBtn.textContent = p4.paused ? 'Resume' : 'Pause';
  });

  // ==========================================================================
  // PART V & PART VI: TEAM CONTROLLERS (Shared helper to avoid duplication)
  // ==========================================================================
  function getPairingThresholds(pair) {
    if (pair === 'orderly') return [C.E_ON_ORDERLY, C.E_ON_ORDERLY];
    if (pair === 'creative') return [C.E_ON_CREATIVE, C.E_ON_CREATIVE];
    return [C.E_ON_ORDERLY, C.E_ON_CREATIVE];
  }

  function createTeamController(cfg) {
    var ctrl = {
      pairing: 'mixed',
      alpha: cfg.alpha,
      c: cfg.c,
      rho: cfg.rho,
      paused: false,
      lastHistT: -1,
      state: Sim.createTeamState(C.E_ON_ORDERLY, C.E_ON_CREATIVE, C.DEFAULT_P0, C.DEFAULT_O0),
      vis: House.createVisualState(C.DEFAULT_P0, C.DEFAULT_O0),
      hist: Sim.createHistory(240)
    };
    Sim.pushHistory(ctrl.hist, ctrl.state);

    function setPairing(nextPair) {
      ctrl.pairing = nextPair;
      for (var i = 0; i < cfg.pairBtns.length; i++) {
        var val = cfg.pairBtns[i].getAttribute('data-pair');
        cfg.pairBtns[i].setAttribute('aria-pressed', val === nextPair ? 'true' : 'false');
      }
      resetSim();
    }

    function resetSim() {
      var th = getPairingThresholds(ctrl.pairing);
      ctrl.state = Sim.createTeamState(th[0], th[1], C.DEFAULT_P0, C.DEFAULT_O0);
      ctrl.vis = House.createVisualState(C.DEFAULT_P0, C.DEFAULT_O0);
      ctrl.hist = Sim.createHistory(240);
      ctrl.lastHistT = -1;
      Sim.pushHistory(ctrl.hist, ctrl.state);
      updateCaption();
    }

    function updateCaption() {
      if (!cfg.captionEl) return;
      var tired = ctrl.state.effR < C.BASE_R * 0.55;
      if (ctrl.pairing === 'orderly') {
        cfg.captionEl.textContent =
          'Two Orderly workers keep Order steady—yet their daily pace never crosses the Spark line, so Capacity gradually erodes down to a minimal cottage.';
      } else if (ctrl.pairing === 'creative') {
        cfg.captionEl.textContent =
          'Two Creative workers trigger dramatic surges—yet while both recharge in the mess between sprints, Capacity erodes and Order plunges.';
      } else if (tired) {
        cfg.captionEl.textContent =
          'Mutual burnout: Rapid expansion widened the gap between Capacity and Order faster than Orderly could fill it. Deep Mess choked both partners’ rest, dragging Order below Two Orderly.';
      } else {
        cfg.captionEl.textContent =
          'Complementarity in action: Creative’s rapid cleanup waves blast past the Spark line to grow new rooms, while Orderly holds Order right behind—protecting rest and locking gains in.';
      }
    }

    for (var i = 0; i < cfg.pairBtns.length; i++) {
      cfg.pairBtns[i].addEventListener('click', function () {
        setPairing(this.getAttribute('data-pair'));
      });
    }

    cfg.pauseBtn.addEventListener('click', function () {
      ctrl.paused = !ctrl.paused;
      cfg.pauseBtn.textContent = ctrl.paused ? 'Resume' : 'Pause';
    });

    cfg.resetBtn.addEventListener('click', function () {
      resetSim();
    });

    ctrl.setPairing = setPairing;
    ctrl.resetSim = resetSim;
    ctrl.updateCaption = updateCaption;
    return ctrl;
  }

  var p5 = createTeamController({
    alpha: C.HARMONY.alpha,
    c: C.HARMONY.c,
    rho: C.HARMONY.rho,
    pairBtns: document.querySelectorAll('.p5-pair'),
    pauseBtn: document.getElementById('p5-pause'),
    resetBtn: document.getElementById('p5-reset'),
    captionEl: document.getElementById('p5-caption')
  });
  var p5Canvas = document.getElementById('p5-canvas');
  var p5Sparkline = document.getElementById('p5-sparkline');
  var p5CapEl = document.getElementById('p5-cap');
  var p5OrderEl = document.getElementById('p5-order');
  var p5MessEl = document.getElementById('p5-mess');
  var p5AvgEl = document.getElementById('p5-avg');

  var p6 = createTeamController({
    alpha: C.HARMONY.alpha,
    c: C.HARMONY.c,
    rho: C.HARMONY.rho,
    pairBtns: document.querySelectorAll('.p6-pair'),
    pauseBtn: document.getElementById('p6-pause'),
    resetBtn: document.getElementById('p6-reset'),
    captionEl: document.getElementById('p6-caption')
  });
  var p6Canvas = document.getElementById('p6-canvas');
  var p6Sparkline = document.getElementById('p6-sparkline');
  var p6CapEl = document.getElementById('p6-cap');
  var p6OrderEl = document.getElementById('p6-order');
  var p6MessEl = document.getElementById('p6-mess');
  var p6AvgEl = document.getElementById('p6-avg');
  var p6PresetBtns = document.querySelectorAll('.p6-preset');
  var p6AlphaSlider = document.getElementById('p6-alpha');
  var p6AlphaVal = document.getElementById('p6-alpha-val');
  var p6DragSlider = document.getElementById('p6-drag');
  var p6DragVal = document.getElementById('p6-drag-val');

  function syncP6Sliders() {
    p6AlphaSlider.value = p6.alpha.toFixed(1);
    p6AlphaVal.textContent = p6.alpha.toFixed(1);
    syncSlider(p6AlphaSlider, 'Inspiration leap alpha ' + p6.alpha.toFixed(1));

    p6DragSlider.value = p6.c.toFixed(2);
    p6DragVal.textContent = p6.c.toFixed(2);
    syncSlider(p6DragSlider, 'Mess drain on rest ' + p6.c.toFixed(2));
  }

  function applyP6Preset(presetName) {
    for (var i = 0; i < p6PresetBtns.length; i++) {
      var nm = p6PresetBtns[i].getAttribute('data-preset');
      p6PresetBtns[i].setAttribute('aria-pressed', nm === presetName ? 'true' : 'false');
    }
    if (presetName === 'burnout') {
      p6.alpha = C.BURNOUT.alpha;
      p6.c = C.BURNOUT.c;
      p6.rho = C.BURNOUT.rho;
    } else {
      p6.alpha = C.HARMONY.alpha;
      p6.c = C.HARMONY.c;
      p6.rho = C.HARMONY.rho;
    }
    syncP6Sliders();
    p6.resetSim();
  }

  for (var pb = 0; pb < p6PresetBtns.length; pb++) {
    p6PresetBtns[pb].addEventListener('click', function () {
      applyP6Preset(this.getAttribute('data-preset'));
    });
  }

  function clearP6PresetActive() {
    for (var i = 0; i < p6PresetBtns.length; i++) {
      p6PresetBtns[i].setAttribute('aria-pressed', 'false');
    }
  }

  p6AlphaSlider.addEventListener('input', function () {
    clearP6PresetActive();
    p6.alpha = parseFloat(p6AlphaSlider.value);
    syncP6Sliders();
  });

  p6DragSlider.addEventListener('input', function () {
    clearP6PresetActive();
    p6.c = parseFloat(p6DragSlider.value);
    syncP6Sliders();
  });

  syncP6Sliders();

  // ==========================================================================
  // MAIN UNIFIED ANIMATION LOOP (Only advances visible & unpaused sections)
  // ==========================================================================
  function stepAndDrawTeam(ctrl, canvas, sparkCanvas, capEl, orderEl, messEl, avgEl, dt) {
    var th = getPairingThresholds(ctrl.pairing);
    if (!ctrl.paused) {
      // 4 substeps per frame for lively, real-time synergy & burnout dynamics
      for (var k = 0; k < 4; k++) {
        ctrl.state = Sim.stepSystem(
          ctrl.state,
          {
            eOn1: th[0],
            eOn2: th[1],
            alpha: ctrl.alpha,
            c: ctrl.c,
            rho: ctrl.rho
          },
          dt
        );
      }
      if (ctrl.state.t - ctrl.lastHistT >= 0.45) {
        Sim.pushHistory(ctrl.hist, ctrl.state);
        ctrl.lastHistT = ctrl.state.t;
      }
      House.advanceVisualState(ctrl.vis, ctrl.state.O, ctrl.state.P, ctrl.state.sparkIntensity, dt * 4, reducedMotion);
      ctrl.updateCaption();
    }

    var s = ctrl.state;
    var capR = Math.round(s.P);
    var ordR = Math.round(s.O);
    capEl.textContent = String(capR);
    orderEl.textContent = String(ordR);
    messEl.textContent = String(Math.max(0, capR - ordR));
    avgEl.textContent = s.avgOrder.toFixed(1);

    House.drawScene(canvas, {
      vis: ctrl.vis,
      stressed: s.effR < C.BASE_R * 0.55,
      mode: 'team',
      worker1: {
        role: th[0] > 12 ? 'creative' : 'orderly',
        E: s.E1,
        eOn: th[0],
        active: s.a1
      },
      worker2: {
        role: th[1] > 12 ? 'creative' : 'orderly',
        E: s.E2,
        eOn: th[1],
        active: s.a2
      },
      dO: s.dO,
      vHalf: C.V_HALF,
      hillWeight: s.hillWeight,
      reducedMotion: reducedMotion
    });
    House.drawSparkline(sparkCanvas, ctrl.hist.points);
  }

  function frameLoop() {
    var dt = 0.018;

    // Part I
    if (isVisible(partSections[1])) {
      if (!p1.paused) {
        if (p1.hold > 0) {
          p1.hold -= 1;
        } else {
          p1.O = Math.max(0, p1.O - dt * (1.1 + p1.O * 0.16));
          updateP1Readout();
        }
      }
      House.advanceVisualState(p1.vis, p1.O, p1.fixedP, 0, dt * 2.5, reducedMotion);
      House.drawScene(p1Canvas, {
        vis: p1.vis,
        stressed: false,
        mode: 'house',
        reducedMotion: reducedMotion
      });
    }

    // Part II
    if (revealedUpTo >= 2 && isVisible(partSections[2])) {
      if (!p2.paused) {
        if (p2.hold > 0) {
          p2.hold -= 1;
        } else {
          for (var k2 = 0; k2 < 3; k2++) {
            p2.state = Sim.stepSystem(
              p2.state,
              {
                eOn1: null,
                eOn2: null,
                rho: 0.065,
                delta: 0.26,
                pMin: 12.0
              },
              dt
            );
          }
          updateP2Readout();
        }
      }
      House.advanceVisualState(p2.vis, p2.state.O, p2.state.P, 0, dt * 3, reducedMotion);
      House.drawScene(p2Canvas, {
        vis: p2.vis,
        stressed: false,
        mode: 'house',
        reducedMotion: reducedMotion
      });
    }

    // Part III
    if (revealedUpTo >= 3 && isVisible(partSections[3])) {
      if (!p3.paused) {
        for (var k3 = 0; k3 < 3; k3++) {
          p3.state = Sim.stepSystem(
            p3.state,
            {
              eOn1: C.E_ON_ORDERLY,
              eOn2: null,
              alpha: C.HARMONY.alpha,
              c: C.HARMONY.c,
              rho: 0.018,
              pMin: 14.0
            },
            dt
          );
        }
        House.advanceVisualState(p3.vis, p3.state.O, p3.state.P, p3.state.sparkIntensity, dt * 3, reducedMotion);
      }
      p3OrderEl.textContent = String(Math.round(p3.state.O));
      p3PaceEl.textContent = Math.max(0, p3.state.dO).toFixed(1);
      p3StatusEl.textContent = p3.state.a1 ? 'Tidying steadily' : 'Recharging briefly';

      House.drawScene(p3Canvas, {
        vis: p3.vis,
        stressed: false,
        mode: 'solo',
        worker1: {
          role: 'orderly',
          E: p3.state.E1,
          eOn: C.E_ON_ORDERLY,
          active: p3.state.a1
        },
        dO: p3.state.dO,
        vHalf: C.V_HALF,
        hillWeight: p3.state.hillWeight,
        showVelocityMeter: true,
        reducedMotion: reducedMotion
      });
    }

    // Part IV
    if (revealedUpTo >= 4 && isVisible(partSections[4])) {
      if (!p4.paused) {
        for (var k4 = 0; k4 < 4; k4++) {
          p4.state = Sim.stepSystem(
            p4.state,
            {
              eOn1: C.E_ON_CREATIVE,
              eOn2: null,
              alpha: 1.9,
              c: 0.025,
              rho: 0.032,
              pMin: 16.0
            },
            dt
          );
        }
        House.advanceVisualState(p4.vis, p4.state.O, p4.state.P, p4.state.sparkIntensity, dt * 4, reducedMotion);
      }
      p4CapEl.textContent = String(Math.round(p4.state.P));
      p4OrderEl.textContent = String(Math.round(p4.state.O));
      p4PaceEl.textContent = Math.max(0, p4.state.dO).toFixed(1);
      p4StatusEl.textContent = p4.state.a1
        ? p4.state.hillWeight > 0.35
          ? 'Sparking expansion!'
          : 'Sweeping up mess'
        : 'Charging quietly…';

      House.drawScene(p4Canvas, {
        vis: p4.vis,
        stressed: p4.state.effR < C.BASE_R * 0.55,
        mode: 'solo',
        worker1: {
          role: 'creative',
          E: p4.state.E1,
          eOn: C.E_ON_CREATIVE,
          active: p4.state.a1
        },
        dO: p4.state.dO,
        vHalf: C.V_HALF,
        hillWeight: p4.state.hillWeight,
        showVelocityMeter: true,
        reducedMotion: reducedMotion
      });
    }

    // Part V
    if (revealedUpTo >= 5 && isVisible(partSections[5])) {
      stepAndDrawTeam(p5, p5Canvas, p5Sparkline, p5CapEl, p5OrderEl, p5MessEl, p5AvgEl, dt);
    }

    // Part VI
    if (revealedUpTo >= 6 && isVisible(partSections[6])) {
      stepAndDrawTeam(p6, p6Canvas, p6Sparkline, p6CapEl, p6OrderEl, p6MessEl, p6AvgEl, dt);
    }

    window.requestAnimationFrame(frameLoop);
  }

  window.requestAnimationFrame(frameLoop);
})();
