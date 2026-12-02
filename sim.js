(function (global) {
  'use strict';

  var CONSTANTS = {
    BASE_R: 2.0,
    KAPPA: 1.0,
    E_FLOOR: 2.5,
    E_ON_ORDERLY: 5.0,
    E_ON_CREATIVE: 38.0,
    ETA: 4.8,
    DELTA: 0.22,
    V_HALF: 22.0,
    HILL_N: 4,
    P_MIN: 12.0,
    P_MAX: 140.0,
    DEFAULT_P0: 20.0,
    DEFAULT_O0: 16.0,
    HARMONY: {
      alpha: 2.2,
      c: 0.04,
      rho: 0.055
    },
    BURNOUT: {
      alpha: 7.2,
      c: 0.26,
      rho: 0.045
    }
  };

  /**
   * Create initial state for 0, 1, or 2 workers.
   * Pass null/undefined/Infinity for an absent worker slot.
   */
  function createTeamState(eOn1, eOn2, initP, initO) {
    var P0 = typeof initP === 'number' ? initP : CONSTANTS.DEFAULT_P0;
    var O0 = typeof initO === 'number' ? initO : CONSTANTS.DEFAULT_O0;
    var has1 = typeof eOn1 === 'number' && isFinite(eOn1) && eOn1 > 0;
    var has2 = typeof eOn2 === 'number' && isFinite(eOn2) && eOn2 > 0;

    return {
      t: 0,
      O: Math.max(0, Math.min(P0, O0)),
      P: Math.max(CONSTANTS.P_MIN, Math.min(CONSTANTS.P_MAX, P0)),
      dO: 0,
      dP: 0,
      E1: has1 ? CONSTANTS.E_FLOOR + 0.2 * eOn1 : 0,
      E2: has2 ? CONSTANTS.E_FLOOR + 0.7 * eOn2 : 0,
      a1: false,
      a2: false,
      u1: 0,
      u2: 0,
      effR: CONSTANTS.BASE_R,
      hillWeight: 0,
      sparkIntensity: 0,
      avgOrder: Math.max(0, Math.min(P0, O0)),
      sumOrder: 0,
      elapsedEval: 0
    };
  }

  /**
   * Advance the 3-equation interdependent system by dt:
   *   1) dO/dt = eta * (u1 + u2) * (1 - O / P) - delta * O
   *   2) dP/dt = alpha * v_+ * (v_+^n / (v_+^n + v_0^n)) - rho * (P - O)
   *   3) dE_i/dt = r / (1 + c * (P - O)) - u_i(t)
   */
  function stepSystem(state, params, dt) {
    var eta = typeof params.eta === 'number' ? params.eta : CONSTANTS.ETA;
    var delta = typeof params.delta === 'number' ? params.delta : CONSTANTS.DELTA;
    var alpha = typeof params.alpha === 'number' ? params.alpha : CONSTANTS.HARMONY.alpha;
    var vHalf = typeof params.vHalf === 'number' ? params.vHalf : CONSTANTS.V_HALF;
    var hillN = typeof params.hillN === 'number' ? params.hillN : CONSTANTS.HILL_N;
    var rho = typeof params.rho === 'number' ? params.rho : CONSTANTS.HARMONY.rho;
    var c = typeof params.c === 'number' ? params.c : CONSTANTS.HARMONY.c;
    var baseR = typeof params.r === 'number' ? params.r : CONSTANTS.BASE_R;
    var kappa = typeof params.kappa === 'number' ? params.kappa : CONSTANTS.KAPPA;
    var eFloor = typeof params.eFloor === 'number' ? params.eFloor : CONSTANTS.E_FLOOR;
    var pMin = typeof params.pMin === 'number' ? params.pMin : CONSTANTS.P_MIN;
    var pMax = typeof params.pMax === 'number' ? params.pMax : CONSTANTS.P_MAX;

    var thresholds = [params.eOn1, params.eOn2];
    var E = [state.E1, state.E2];
    var active = [state.a1, state.a2];
    var u = [0, 0];

    for (var i = 0; i < 2; i++) {
      var th = thresholds[i];
      if (typeof th !== 'number' || !isFinite(th) || th <= 0) {
        active[i] = false;
        E[i] = 0;
        u[i] = 0;
        continue;
      }

      if (!active[i] && E[i] >= th) {
        active[i] = true;
      } else if (active[i] && E[i] <= eFloor) {
        active[i] = false;
      }

      if (active[i] && E[i] > 0) {
        u[i] = kappa * E[i];
      }
    }

    var uTot = u[0] + u[1];
    var P = Math.max(1e-6, state.P);
    var O = Math.max(0, Math.min(P, state.O));
    var headroom = Math.max(0, 1 - O / P);

    // 1. Order ODE
    var dO = eta * uTot * headroom - delta * O;

    // 2. Capacity ODE (smooth Hill dimmer instead of binary threshold)
    var mess = Math.max(0, P - O);
    var dOPos = Math.max(0, dO);
    var vPow = dOPos > 0 ? Math.pow(dOPos, hillN) : 0;
    var hillWeight = dOPos > 0 ? vPow / (vPow + Math.pow(vHalf, hillN)) : 0;
    var dP = alpha * dOPos * hillWeight - rho * mess;

    // 3. Energy ODEs
    var effR = baseR / (1 + c * mess);
    for (var j = 0; j < 2; j++) {
      var thJ = thresholds[j];
      if (typeof thJ !== 'number' || !isFinite(thJ) || thJ <= 0) {
        continue;
      }
      E[j] = Math.max(0, E[j] + (effR - u[j]) * dt);
      if (E[j] <= 0.05) {
        active[j] = false;
      }
    }

    var nextP = Math.max(pMin, Math.min(pMax, P + dP * dt));
    var nextO = Math.max(0, Math.min(nextP, O + dO * dt));

    // Smooth visual spark intensity tracks Hill dimmer weight in [0, 1]
    var targetSpark = hillWeight;
    var blend = Math.min(1, dt * (targetSpark > state.sparkIntensity ? 10 : 3.5));
    var nextSpark = state.sparkIntensity + (targetSpark - state.sparkIntensity) * blend;

    var nextT = state.t + dt;
    var nextSum = state.sumOrder + nextO * dt;
    var nextElapsed = state.elapsedEval + dt;

    return {
      t: nextT,
      O: nextO,
      P: nextP,
      dO: dO,
      dP: dP,
      E1: E[0],
      E2: E[1],
      a1: active[0],
      a2: active[1],
      u1: u[0],
      u2: u[1],
      effR: effR,
      hillWeight: hillWeight,
      sparkIntensity: nextSpark,
      sumOrder: nextSum,
      elapsedEval: nextElapsed,
      avgOrder: nextElapsed > 0 ? nextSum / nextElapsed : nextO
    };
  }

  function createHistory(maxLen) {
    return {
      maxLen: maxLen || 260,
      points: []
    };
  }

  function pushHistory(hist, point) {
    hist.points.push({
      t: point.t,
      O: point.O,
      P: point.P
    });
    if (hist.points.length > hist.maxLen) {
      hist.points.shift();
    }
  }

  global.WorkSim = {
    CONSTANTS: CONSTANTS,
    createTeamState: createTeamState,
    stepSystem: stepSystem,
    createHistory: createHistory,
    pushHistory: pushHistory
  };
})(window);
