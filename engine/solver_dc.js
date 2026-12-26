/* ============================================================
   engine/solver_dc.js — V4.7.0 輕量級直流節點電壓求解器（純 JS，免外部套件）
   精準算出：真實亮度分級、串並聯分壓、馬達正反轉速、4顆電池燒斷、真短路分流、
   多組獨立電路並排零偏差（獨立孤島各自接地與基準電位）、獨立通路著色、
   隱藏故障（低電量殘壓／隱藏燒斷／電線內斷）與電池放電曲線
   ============================================================ */
(function (App) {
  'use strict';

  const BRANCH_PALETTE = ['#f59e0b', '#06b6d4', '#a855f7', '#10b981', '#f43f5e', '#3b82f6'];
  const BATT_CAP_AMIN = 32.0;

  function getBatteryCurve(soc, nominalV = 1.5) {
    const s = Math.max(0, Math.min(1, Number.isFinite(soc) ? soc : 1));
    const scale = nominalV / 1.5;
    let emf, rInt;
    if (s >= 0.25) {
      const u = (s - 0.25) / 0.75;
      emf = (1.15 + 0.35 * Math.pow(u, 0.75)) * scale;
      rInt = 0.45 + 1.25 * Math.pow(1 - u, 1.6);
    } else {
      const u = s / 0.25;
      emf = (0.55 + 0.60 * Math.pow(u, 0.85)) * scale;
      rInt = 1.70 + 14.30 * Math.pow(1 - u, 1.8);
    }
    return { emf, rInt, soc: s };
  }

  function getBatterySoc(node) {
    const state = App.state;
    const st = state.simStates[node.id];
    if (st && typeof st.soc === 'number') return st.soc;
    return node.fault === 'dead' ? 0.0 : 1.0;
  }

  function initBatteryChargeStates() {
    const state = App.state;
    state.nodes.forEach(n => {
      if (n.type === 'battery_aa' || n.type === 'dc') {
        const cur = state.simStates[n.id] || {};
        cur.soc = (n.fault === 'dead') ? 0.0 : 1.0;
        state.simStates[n.id] = cur;
      }
    });
    state.simElapsedMin = 0;
  }

  function resetBatteryDischarge() {
    initBatteryChargeStates();
  }

  function solveLinearSystem(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
      }
      if (Math.abs(M[pivot][col]) < 1e-12) continue;
      [M[col], M[pivot]] = [M[pivot], M[col]];
      const div = M[col][col];
      for (let j = col; j <= n; j++) M[col][j] /= div;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const factor = M[r][col];
        if (Math.abs(factor) < 1e-15) continue;
        for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
      }
    }
    return M.map(row => row[n]);
  }

  function hasElementaryParts(nodes) {
    return nodes.some(n =>
      ['battery_aa', 'bulb_tungsten', 'motor_fan', 'led_elem', 'switch_knife', 'material_probe'].includes(n.type)
    );
  }

  function solveDC() {
    const state = App.state;
    const nodes = state.nodes;
    const edges = state.edges;
    const activeEdges = new Map();
    const activeLoads = new Map();
    const emiEdges = new Set();
    const emiNodes = new Set();
    const shortEdges = new Set();

    if (!nodes.length) {
      return { activeEdges, activeLoads, emiEdges, emiNodes, shortEdges, anyLoop: false, statusText: '⚠️ 畫布目前為空，請放置元件或載入範本' };
    }

    const nodeMap = {};
    nodes.forEach(n => { nodeMap[n.id] = n; });

    const pinIndex = new Map();
    const getPinIdx = (pinKey) => {
      if (!pinIndex.has(pinKey)) pinIndex.set(pinKey, pinIndex.size);
      return pinIndex.get(pinKey);
    };

    const resolvedWires = [];
    edges.forEach(edge => {
      if (state.detachedEdgeIds.has(edge.id)) return;
      if (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to)) return;
      const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
      if (!res) return;
      const u = `${edge.from}:${res.fIdx}`;
      const v = `${edge.to}:${res.tIdx}`;
      resolvedWires.push({ edge, u, v, iu: getPinIdx(u), iv: getPinIdx(v), isBroken: edge.fault === 'broken' });
    });

    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      const def = App.data.COMPONENT_DEF[n.type];
      if (!def || !def.anchors) return;
      def.anchors.forEach((_, idx) => getPinIdx(`${n.id}:${idx}`));
    });

    const N = pinIndex.size;
    if (N === 0) {
      return { activeEdges, activeLoads, emiEdges, emiNodes, shortEdges, anyLoop: false, statusText: '⚠️ 沒有已連接的電路元件' };
    }

    const ledConducting = new Map();
    nodes.forEach(n => {
      if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
        ledConducting.set(n.id, true);
      }
    });

    let V = new Array(N).fill(0);
    const R_WIRE = 0.02;
    const V_BATT = 1.5;

    const battParamsMap = new Map();
    nodes.forEach(n => {
      if (n.type === 'battery_aa' || n.type === 'dc') {
        const nom = n.type === 'battery_aa' ? V_BATT : 3.0;
        const soc = getBatterySoc(n);
        battParamsMap.set(n.id, getBatteryCurve(soc, nom));
      }
    });

    function computeIslands() {
      const parent = Array.from({ length: N }, (_, i) => i);
      const find = (x) => {
        while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
        return x;
      };
      const unite = (a, b) => {
        if (a === undefined || b === undefined) return;
        const ra = find(a), rb = find(b);
        if (ra !== rb) parent[rb] = ra;
      };

      resolvedWires.forEach(w => {
        if (!w.isBroken) unite(w.iu, w.iv);
      });

      nodes.forEach(n => {
        if (state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        if (p0 === undefined || p1 === undefined) return;
        switch (n.type) {
          case 'battery_aa':
          case 'dc':
          case 'motor_fan':
          case 'motor':
          case 'resistor':
          case 'alligator_red':
          case 'alligator_black':
            unite(p0, p1);
            break;
          case 'bulb_tungsten':
          case 'heater':
            if (n.fault !== 'burned') unite(p0, p1);
            break;
          case 'switch_knife':
          case 'switch':
            if (st.closed) unite(p0, p1);
            break;
          case 'thermostat':
            if (st.closed !== false) unite(p0, p1);
            break;
          case 'material_probe': {
            const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
            if (mat && mat.resistance < 1e8) unite(p0, p1);
            break;
          }
          case 'led_elem':
          case 'led':
          case 'diode':
            if (ledConducting.get(n.id)) unite(p0, p1);
            break;
        }
      });

      const islandBatts = new Map();
      const islandFirstPin = new Map();
      for (let i = 0; i < N; i++) {
        const r = find(i);
        if (!islandFirstPin.has(r)) islandFirstPin.set(r, i);
      }
      nodes.forEach(n => {
        if ((n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id)) {
          const pNeg = pinIndex.get(`${n.id}:1`);
          if (pNeg === undefined) return;
          const r = find(pNeg);
          if (!islandBatts.has(r)) islandBatts.set(r, []);
          islandBatts.get(r).push(n);
        }
      });
      return { find, islandBatts, islandFirstPin };
    }

    let islandInfo = null;

    function runMatrixPass() {
      islandInfo = computeIslands();
      const G = Array.from({ length: N }, () => new Array(N).fill(0));
      const I = new Array(N).fill(0);

      const stampR = (a, b, R) => {
        const g = 1 / R;
        G[a][a] += g;
        G[b][b] += g;
        G[a][b] -= g;
        G[b][a] -= g;
      };

      for (let i = 0; i < N; i++) G[i][i] += 1e-12;

      islandInfo.islandFirstPin.forEach((firstPin, root) => {
        const batts = islandInfo.islandBatts.get(root);
        const gndIdx = (batts && batts.length) ? pinIndex.get(`${batts[0].id}:1`) : firstPin;
        if (gndIdx !== undefined) G[gndIdx][gndIdx] += 1e6;
      });

      resolvedWires.forEach(w => {
        if (!w.isBroken) stampR(w.iu, w.iv, R_WIRE);
      });

      nodes.forEach(n => {
        if (state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        if (p0 === undefined || p1 === undefined) return;

        switch (n.type) {
          case 'battery_aa':
          case 'dc': {
            const bp = battParamsMap.get(n.id) || getBatteryCurve(1.0, n.type === 'battery_aa' ? V_BATT : 3.0);
            const g = 1 / bp.rInt;
            stampR(p0, p1, bp.rInt);
            I[p0] += bp.emf * g;
            I[p1] -= bp.emf * g;
            break;
          }
          case 'bulb_tungsten':
          case 'heater':
            if (n.fault !== 'burned') stampR(p0, p1, 10.0);
            break;
          case 'motor_fan':
          case 'motor':
            stampR(p0, p1, 12.0);
            break;
          case 'resistor':
            stampR(p0, p1, 20.0);
            break;
          case 'switch_knife':
          case 'switch':
            if (st.closed) stampR(p0, p1, 0.02);
            break;
          case 'thermostat':
            if (st.closed !== false) stampR(p0, p1, 0.02);
            break;
          case 'alligator_red':
          case 'alligator_black':
            stampR(p0, p1, 0.02);
            break;
          case 'material_probe': {
            const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
            if (mat && mat.resistance < 1e8) {
              stampR(p0, p1, Math.max(0.05, mat.resistance));
            }
            break;
          }
          case 'led_elem':
          case 'led':
          case 'diode': {
            if (ledConducting.get(n.id)) {
              stampR(p0, p1, 12.0);
            }
            break;
          }
        }
      });

      return solveLinearSystem(G, I);
    }

    V = runMatrixPass();

    let needRePass = false;
    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        const dv = V[p0] - V[p1];
        if (dv < 0.15) {
          ledConducting.set(n.id, false);
          needRePass = true;
        }
      }
    });
    if (needRePass) V = runMatrixPass();

    const islandVRef = new Map();
    islandInfo.islandFirstPin.forEach((_, root) => {
      const batts = islandInfo.islandBatts.get(root);
      if (batts && batts.length) {
        const minNegV = Math.min(...batts.map(b => V[pinIndex.get(`${b.id}:1`)] || 0));
        islandVRef.set(root, minNegV);
      } else {
        islandVRef.set(root, 0);
      }
    });
    const getPinVoltage = (pIdx) => {
      const root = islandInfo.find(pIdx);
      const vRef = islandVRef.get(root) || 0;
      return Math.max(0, (V[pIdx] || 0) - vRef);
    };

    let anyLoop = false;
    let anyOverheat = false;
    let anyOvervoltBurned = false;
    const wireMetrics = new Map();

    resolvedWires.forEach(w => {
      const vStart = getPinVoltage(w.iu);
      const vEnd = getPinVoltage(w.iv);
      const vAvg = (vStart + vEnd) / 2;

      if (w.isBroken) {
        const vMeas = Math.max(vStart, vEnd);
        wireMetrics.set(w.edge.id, {
          current: 0,
          voltage: vMeas < 0.005 ? 0 : vMeas,
          vStart,
          vEnd,
          dir: 'forward',
          isShort: false,
          isBroken: true,
          fromId: w.edge.from,
          toId: w.edge.to
        });
        return;
      }

      const iWire = (V[w.iu] - V[w.iv]) / R_WIRE;
      const absI = Math.abs(iWire);
      const isShort = absI >= 1.65;
      const dir = iWire >= 0 ? 'forward' : 'reverse';
      const weakTrickle = absI > 0.015 && absI < 0.034;

      wireMetrics.set(w.edge.id, {
        current: absI > 0.005 ? absI : 0,
        voltage: Math.abs(vAvg) < 0.005 ? 0 : Math.abs(vAvg),
        vStart,
        vEnd,
        dir,
        isShort,
        weakTrickle,
        fromId: w.edge.from,
        toId: w.edge.to
      });

      if (absI > 0.015) {
        anyLoop = true;
        if (isShort) shortEdges.add(w.edge.id);
        activeEdges.set(w.edge.id, {
          dir,
          isDC: true,
          current: absI,
          voltage: Math.abs(vAvg),
          isShort,
          weakTrickle
        });
      }
    });

    const litBulbs = [];
    let anyActiveLoad = false;
    let anyDrainedBatt = false;
    let lowestDrainedEmf = Infinity;

    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      const p0 = pinIndex.get(`${n.id}:0`);
      const p1 = pinIndex.get(`${n.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const dv = V[p0] - V[p1];
      const absV = Math.abs(dv);

      if (n.type === 'battery_aa' || n.type === 'dc') {
        const bp = battParamsMap.get(n.id) || getBatteryCurve(1.0, n.type === 'battery_aa' ? V_BATT : 3.0);
        const iBatt = (bp.emf - dv) / bp.rInt;
        const overheat = Math.abs(iBatt) >= 1.65;
        if (overheat) anyOverheat = true;
        const isLow = bp.soc <= 0.12;
        if (isLow) {
          anyDrainedBatt = true;
          lowestDrainedEmf = Math.min(lowestDrainedEmf, bp.emf);
        }
        activeLoads.set(n.id, {
          current: iBatt,
          overheat,
          soc: bp.soc,
          emf: bp.emf,
          rInt: bp.rInt,
          terminalV: absV,
          hiddenDead: n.fault === 'dead'
        });
      } else if (n.type === 'bulb_tungsten' || n.type === 'heater') {
        const hiddenBurned = n.fault === 'burned';
        const overvoltBurned = !hiddenBurned && absV >= 4.4;
        const burned = hiddenBurned || overvoltBurned;
        let level = 0;
        if (!burned) {
          if (absV >= 2.15) level = 3;
          else if (absV >= 1.05) level = 2;
          else if (absV >= 0.35) level = 1;
        } else if (overvoltBurned) {
          anyOvervoltBurned = true;
        }
        if (level > 0) {
          litBulbs.push(level);
          anyActiveLoad = true;
        }
        activeLoads.set(n.id, {
          voltage: absV,
          level,
          powerLevel: level >= 2 ? 2 : level,
          burned,
          hiddenBurned
        });
      } else if (n.type === 'motor_fan' || n.type === 'motor') {
        const iM = dv / 12.0;
        const running = Math.abs(iM) >= 0.03;
        const speed = Math.min(2.4, Math.abs(iM) / 0.11);
        if (running) anyActiveLoad = true;
        activeLoads.set(n.id, { running, direction: iM >= 0 ? 1 : -1, speed });
      } else if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
        const lit = ledConducting.get(n.id) && dv >= 0.25;
        const blocking = !lit && dv < -0.15;
        if (lit) anyActiveLoad = true;
        activeLoads.set(n.id, { lit, conducting: lit, blocking });
      }
    });

    const activeWires = resolvedWires.filter(w => activeEdges.has(w.edge.id));
    if (activeWires.length > 0) {
      const pinActiveWires = new Map();
      activeWires.forEach(w => {
        if (!pinActiveWires.has(w.iu)) pinActiveWires.set(w.iu, []);
        if (!pinActiveWires.has(w.iv)) pinActiveWires.set(w.iv, []);
        pinActiveWires.get(w.iu).push(w);
        pinActiveWires.get(w.iv).push(w);
      });

      const wiresByIsland = new Map();
      activeWires.forEach(w => {
        const r = islandInfo.find(w.iu);
        if (!wiresByIsland.has(r)) wiresByIsland.set(r, []);
        wiresByIsland.get(r).push(w);
      });

      const edgeBranchColor = new Map();
      const loadTypes = new Set(['bulb_tungsten', 'motor_fan', 'led_elem', 'heater', 'motor', 'led']);

      wiresByIsland.forEach((islandWires, root) => {
        const islandLitLoads = nodes.filter(n => {
          if (!loadTypes.has(n.type) || state.detachedNodeIds.has(n.id)) return false;
          const p0 = pinIndex.get(`${n.id}:0`);
          if (p0 === undefined || islandInfo.find(p0) !== root) return false;
          const st = activeLoads.get(n.id);
          return st && ((st.level > 0) || st.running || st.lit);
        });

        const hasJunction = islandWires.some(w =>
          (pinActiveWires.get(w.iu)?.length || 0) >= 3 ||
          (pinActiveWires.get(w.iv)?.length || 0) >= 3
        );

        if (hasJunction && islandLitLoads.length >= 2) {
          islandLitLoads.forEach((ln, idx) => {
            const col = BRANCH_PALETTE[idx % BRANCH_PALETTE.length];
            const visited = new Set();
            const q = [];
            [0, 1].forEach(pinIdx => {
              const pi = pinIndex.get(`${ln.id}:${pinIdx}`);
              if (pi !== undefined) q.push(pi);
            });
            while (q.length) {
              const curPin = q.shift();
              if (visited.has(curPin)) continue;
              visited.add(curPin);
              const adj = pinActiveWires.get(curPin) || [];
              if (adj.length >= 3) continue;
              adj.forEach(w => {
                edgeBranchColor.set(w.edge.id, col);
                const nextPin = (w.iu === curPin) ? w.iv : w.iu;
                const nextNodeId = (w.iu === curPin) ? w.edge.to : w.edge.from;
                const nextNode = nodeMap[nextNodeId];
                if (nextNode && nextNode.type !== 'battery_aa' && nextNode.type !== 'dc') {
                  if ((pinActiveWires.get(nextPin)?.length || 0) < 3) {
                    q.push(nextPin);
                  }
                }
              });
            }
          });
        }

        islandWires.forEach(w => {
          const info = activeEdges.get(w.edge.id);
          info.branchColor = edgeBranchColor.get(w.edge.id) || BRANCH_PALETTE[0];
        });
      });
    }

    const hasHiddenFault = nodes.some(n => !state.detachedNodeIds.has(n.id) && Boolean(n.fault)) ||
      edges.some(e => !state.detachedEdgeIds.has(e.id) && e.fault === 'broken');

    let statusText = '';
    if (anyOverheat || shortEdges.size > 0) {
      statusText = '🚨 小心短路！電池正負極直接連在一起正在發燙（請快點檢查紅線！）';
    } else if (anyOvervoltBurned) {
      statusText = '💥 電池串太強了！小燈泡燈絲燒斷了，試著減少電池顆數！';
    } else if (anyActiveLoad) {
      const maxLvl = litBulbs.length ? Math.max(...litBulbs) : 0;
      const minLvl = litBulbs.length ? Math.min(...litBulbs) : 0;
      const lvlName = { 1: '微暗', 2: '正常亮', 3: '超亮' };
      if (litBulbs.length >= 2 && minLvl < maxLvl) {
        statusText = `💡 對比觀察中：畫面上同時出現「${lvlName[minLvl]}」與「${lvlName[maxLvl]}」的燈泡，點電線比較看看吧！`;
      } else if (maxLvl === 3) {
        statusText = '✨ 通電中：電池串聯威力加倍，燈泡「超亮」！';
      } else if (maxLvl === 2) {
        statusText = '💡 通電中：形成完整通路，燈泡「正常發亮」！';
      } else if (maxLvl === 1) {
        statusText = state.simElapsedMin > 0 && anyDrainedBatt
          ? '🕯️ 電壓下降中：電池電力變弱，小燈泡轉為「微暗」了！'
          : '🕯️ 通電中：電流分擔變小，燈泡呈現「微暗」！';
      } else {
        statusText = '⚡ 通電中：電流正在完整迴路裡流動！';
      }
    } else if (state.simElapsedMin > 0 && anyDrainedBatt) {
      const emfTxt = Number.isFinite(lowestDrainedEmf) ? lowestDrainedEmf.toFixed(2) : '0.60';
      statusText = `🪫 通電太久電壓降到約 ${emfTxt}V（不是完全 0V！），推不動小燈泡發亮了`;
    } else if (hasHiddenFault) {
      statusText = '🕵️ 奇怪，外觀看起來沒錯卻沒亮！試試點電線量測電壓，或用「🔬 X光透視」抓出故障！';
    } else if (anyLoop) {
      statusText = '⚡ 通電中：電流正在完整迴路裡流動！';
    } else {
      statusText = '⚠️ 目前沒有通電（斷路）——點一下右上角「🩺 小醫生」看看原因！';
    }

    return {
      activeEdges,
      activeLoads,
      emiEdges,
      emiNodes,
      shortEdges,
      wireMetrics,
      anyLoop,
      anyActiveLoad,
      hasHiddenFault,
      statusText
    };
  }

  function advanceBatteryDischarge(dtMin) {
    const state = App.state;
    if (!dtMin || dtMin <= 0) return null;
    const batts = state.nodes.filter(n => (n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id));
    if (!batts.length) return solveDC();

    const subSteps = Math.max(1, Math.ceil(dtMin / 5));
    const stepMin = dtMin / subSteps;
    let res = null;
    for (let s = 0; s < subSteps; s++) {
      res = solveDC();
      let anyFlow = false;
      batts.forEach(b => {
        const info = res.activeLoads.get(b.id);
        const iAbs = info ? Math.abs(info.current || 0) : 0;
        if (iAbs > 0.005) {
          anyFlow = true;
          const st = state.simStates[b.id] || {};
          const curSoc = (typeof st.soc === 'number') ? st.soc : (b.fault === 'dead' ? 0.0 : 1.0);
          st.soc = Math.max(0, curSoc - (iAbs * stepMin) / BATT_CAP_AMIN);
          state.simStates[b.id] = st;
        }
      });
      state.simElapsedMin = (state.simElapsedMin || 0) + stepMin;
      if (!anyFlow && subSteps > 1) {
        state.simElapsedMin += stepMin * (subSteps - 1 - s);
        break;
      }
    }
    return solveDC();
  }

  App.engine.hasElementaryParts = hasElementaryParts;
  App.engine.getBatteryCurve = getBatteryCurve;
  App.engine.getBatterySoc = getBatterySoc;
  App.engine.initBatteryChargeStates = initBatteryChargeStates;
  App.engine.resetBatteryDischarge = resetBatteryDischarge;
  App.engine.advanceBatteryDischarge = advanceBatteryDischarge;
  App.engine.solveDC = solveDC;
})(window.CircuitApp);
