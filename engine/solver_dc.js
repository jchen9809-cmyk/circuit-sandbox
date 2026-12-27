/* ============================================================
   engine/solver_dc.js — V4.7.2 輕量級直流節點電壓求解器（純 JS，嚴守物理定律）
   精準算出：
   1. 嚴守克希荷夫電流定律 (KCL)：顯示門檻下修至 1mA，低電量並聯支路不斷流
   2. 過壓燒斷真開路：4顆電池燒斷燈絲後重跑矩陣，迴路真正斷流 (0A)
   3. 拓撲短路偵測：半電量電池直連短路依然精準警報，排除並聯電池誤報
   4. 拓撲支路分解 (🌈 通路透視)：並聯燈泡、並聯電池、雙電路對比皆精準分色
   5. 國小單顆 1.5V 友善 LED（Vf=0.70V，0.55V 沒電電池不再誤導通）
   6. 完整支援理化元件：20Ω 電阻、多段開關、雙接地迴路、電容直流充放電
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
      // 階段一：正常工作平坦區 (100% -> 25%, 1.50V -> 1.15V)
      const u = (s - 0.25) / 0.75;
      emf = (1.15 + 0.35 * Math.pow(u, 0.75)) * scale;
      rInt = 0.45 + 1.25 * Math.pow(1 - u, 1.6);
    } else if (s >= 0.05) {
      // 階段二：低電量殘壓區 (25% -> 5%, 1.15V -> 0.55V；燈泡熄滅但仍有殘壓與微弱電流)
      const u = (s - 0.05) / 0.20;
      emf = (0.55 + 0.60 * Math.pow(u, 0.85)) * scale;
      rInt = 1.70 + 14.30 * Math.pow(1 - u, 1.8);
    } else {
      // 階段三：深度極化耗盡區 (5% -> 0%, 0.55V -> 0.00V；化學能徹底用盡，嚴守能量守恆)
      const u = s / 0.05;
      emf = (0.55 * Math.pow(u, 0.9)) * scale;
      rInt = 16.0 + 184.0 * Math.pow(1 - u, 2.0);
    }
    return { emf, rInt, soc: s };
  }

  function getBatterySoc(node) {
    const state = App.state;
    const st = state.simStates[node.id];
    if (st && typeof st.soc === 'number') return st.soc;
    // 隱藏「電力不足」故障預設為 5% 殘壓 (0.55V)，方便教學量測且仍可繼續放電歸零
    return node.fault === 'dead' ? 0.05 : 1.0;
  }

  function initBatteryChargeStates() {
    const state = App.state;
    state.nodes.forEach(n => {
      if (n.type === 'battery_aa' || n.type === 'dc') {
        const cur = state.simStates[n.id] || {};
        cur.soc = (n.fault === 'dead') ? 0.05 : 1.0;
        state.simStates[n.id] = cur;
      } else if (n.type === 'capacitor' || n.type === 'electrolytic_cap') {
        const cur = state.simStates[n.id] || {};
        cur.vc = 0;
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

  function shouldUseDCSolver() {
    const state = App.state;
    const hasAcOnly = state.nodes.some(n =>
      ['ac', 'transformer', 'bridge_rectifier', 'reg_7815', 'reg_7915', 'xc_2310', 'electrolytic_cap'].includes(n.type)
    );
    if (hasAcOnly) return false;
    return state.gradeMode === 'elementary' || state.profile === 'middle' || hasElementaryParts(state.nodes);
  }

  function isSwitchClosed(node) {
    const state = App.state;
    const st = state.simStates[node.id];
    // 編輯模式尚未模擬前，開關預設視為閉合（與按「啟動模擬」時的預設狀態完全一致）
    if (!state.isSimulating && (!st || st.closed === undefined)) return true;
    return Boolean(st && st.closed);
  }

  function getSwitchActivePins(node, st, pinIndex) {
    const p0 = pinIndex.get(`${node.id}:0`);
    if (p0 === undefined) return null;
    if (node.type === 'multi_switch') {
      const targetIdx = (st.pos ?? 0) === 1 ? 2 : 1;
      const pt = pinIndex.get(`${node.id}:${targetIdx}`);
      return pt !== undefined ? [p0, pt] : null;
    }
    if (node.type === 'switch_3way') {
      const targetIdx = ((st.pos ?? 0) % 3) + 1;
      const pt = pinIndex.get(`${node.id}:${targetIdx}`);
      return pt !== undefined ? [p0, pt] : null;
    }
    if (node.type === 'slide_switch') {
      const targetIdx = ((st.pos ?? 0) % 4) + 1;
      const pt = pinIndex.get(`${node.id}:${targetIdx}`);
      return pt !== undefined ? [p0, pt] : null;
    }
    return null;
  }

  function getCapDcParams(node) {
    const state = App.state;
    const st = state.simStates[node.id] || {};
    const vc = Number.isFinite(st.vc) ? st.vc : 0;
    const rEq = node.type === 'electrolytic_cap' ? 12.0 : 18.0;
    const tauSec = node.type === 'electrolytic_cap' ? 2.4 : 1.4;
    return { vc, rEq, tauSec };
  }

  function solveDC(options = {}) {
    const state = App.state;
    const nodes = state.nodes;
    const edges = state.edges;
    const activeEdges = new Map();
    const activeLoads = new Map();
    const emiEdges = new Set();
    const emiNodes = new Set();
    const shortEdges = new Set();

    if (!nodes.length) {
      return {
        activeEdges, activeLoads, emiEdges, emiNodes, shortEdges,
        wireMetrics: new Map(), anyLoop: false, anyActiveLoad: false,
        hasHiddenFault: false, opposingBatteries: false, reverseChargingBatts: [],
        statusText: '⚠️ 畫布目前為空，請放置元件或載入範本'
      };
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
      if (u === v) return;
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
      return {
        activeEdges, activeLoads, emiEdges, emiNodes, shortEdges,
        wireMetrics: new Map(), anyLoop: false, anyActiveLoad: false,
        hasHiddenFault: false, opposingBatteries: false, reverseChargingBatts: [],
        statusText: '⚠️ 沒有已連接的電路元件'
      };
    }

    const groundNodes = nodes.filter(n => n.type === 'ground' && !state.detachedNodeIds.has(n.id));
    const groundPins = groundNodes.map(g => pinIndex.get(`${g.id}:0`)).filter(p => p !== undefined);

    const ledConducting = new Map();
    const burnedBulbs = new Set();
    const overvoltBurnedSet = new Set();
    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
        ledConducting.set(n.id, true);
      }
      if ((n.type === 'bulb_tungsten' || n.type === 'heater') && n.fault === 'burned') {
        burnedBulbs.add(n.id);
      }
    });

    let V = new Array(N).fill(0);
    const R_WIRE = 0.02;
    const V_BATT = 1.5;

    const battParamsMap = new Map();
    nodes.forEach(n => {
      if ((n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id)) {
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

      // 多顆接地符號彼此連通構成共用大地參考點
      for (let i = 1; i < groundPins.length; i++) {
        unite(groundPins[0], groundPins[i]);
      }

      nodes.forEach(n => {
        if (state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        if (n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch') {
          const pair = getSwitchActivePins(n, st, pinIndex);
          if (pair) unite(pair[0], pair[1]);
          return;
        }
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
          case 'capacitor':
          case 'electrolytic_cap':
            unite(p0, p1);
            break;
          case 'bulb_tungsten':
          case 'heater':
            if (!burnedBulbs.has(n.id)) unite(p0, p1);
            break;
          case 'switch_knife':
          case 'switch':
            if (isSwitchClosed(n)) unite(p0, p1);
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

      const stampVSource = (pPos, pNeg, vVal, rSer) => {
        const g = 1 / rSer;
        stampR(pPos, pNeg, rSer);
        I[pPos] += vVal * g;
        I[pNeg] -= vVal * g;
      };

      for (let i = 0; i < N; i++) G[i][i] += 1e-12;

      islandInfo.islandFirstPin.forEach((firstPin, root) => {
        const batts = islandInfo.islandBatts.get(root);
        const gndInIsland = groundPins.find(gp => islandInfo.find(gp) === root);
        const gndIdx = gndInIsland !== undefined
          ? gndInIsland
          : ((batts && batts.length) ? pinIndex.get(`${batts[0].id}:1`) : firstPin);
        if (gndIdx !== undefined) G[gndIdx][gndIdx] += 1e6;
      });

      // 多顆接地符號彼此低阻共地
      for (let i = 1; i < groundPins.length; i++) {
        stampR(groundPins[0], groundPins[i], R_WIRE);
      }

      resolvedWires.forEach(w => {
        if (!w.isBroken) stampR(w.iu, w.iv, R_WIRE);
      });

      nodes.forEach(n => {
        if (state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        if (n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch') {
          const pair = getSwitchActivePins(n, st, pinIndex);
          if (pair) stampR(pair[0], pair[1], 0.02);
          return;
        }
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        if (p0 === undefined || p1 === undefined) return;

        switch (n.type) {
          case 'battery_aa':
          case 'dc': {
            const bp = battParamsMap.get(n.id) || getBatteryCurve(1.0, n.type === 'battery_aa' ? V_BATT : 3.0);
            stampVSource(p0, p1, bp.emf, bp.rInt);
            break;
          }
          case 'bulb_tungsten':
          case 'heater':
            if (!burnedBulbs.has(n.id)) stampR(p0, p1, 10.0);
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
            if (isSwitchClosed(n)) stampR(p0, p1, 0.02);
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
          case 'capacitor':
          case 'electrolytic_cap': {
            const { vc, rEq } = getCapDcParams(n);
            stampVSource(p0, p1, vc, rEq);
            break;
          }
          case 'led_elem':
          case 'led':
          case 'diode': {
            if (ledConducting.get(n.id)) {
              // 國小單顆 1.5V 友善順向壓降模型（Vf=0.70V, Ron=10Ω）：0.55V 沒電電池無法導通
              const vf = (n.type === 'diode') ? 0.65 : 0.70;
              const ron = (n.type === 'diode') ? 2.5 : 10.0;
              stampVSource(p0, p1, vf, ron);
            }
            break;
          }
        }
      });

      return solveLinearSystem(G, I);
    }

    // 迭代收斂：同步處理「LED 單向導通截止」與「過壓燒斷燈泡立即轉開路」
    for (let pass = 0; pass < 5; pass++) {
      V = runMatrixPass();
      let needRePass = false;

      nodes.forEach(n => {
        if (state.detachedNodeIds.has(n.id)) return;
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        if (p0 === undefined || p1 === undefined) return;
        const dv = (V[p0] || 0) - (V[p1] || 0);

        if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
          const vfCut = (n.type === 'diode') ? 0.60 : 0.65;
          const isOn = ledConducting.get(n.id);
          if (isOn && dv < vfCut) {
            ledConducting.set(n.id, false);
            needRePass = true;
          } else if (!isOn && dv > vfCut + 0.08) {
            ledConducting.set(n.id, true);
            needRePass = true;
          }
        } else if ((n.type === 'bulb_tungsten' || n.type === 'heater') && !burnedBulbs.has(n.id)) {
          if (Math.abs(dv) >= 4.4) {
            burnedBulbs.add(n.id);
            overvoltBurnedSet.add(n.id);
            needRePass = true;
          }
        }
      });

      if (!needRePass) break;
    }

    // 若需要步進電容直流充放電電壓 (dtCapSec > 0)
    const dtCapSec = options.dtCapSec || 0;
    if (dtCapSec > 0) {
      let capChanged = false;
      nodes.forEach(n => {
        if ((n.type !== 'capacitor' && n.type !== 'electrolytic_cap') || state.detachedNodeIds.has(n.id)) return;
        const p0 = pinIndex.get(`${n.id}:0`);
        const p1 = pinIndex.get(`${n.id}:1`);
        if (p0 === undefined || p1 === undefined) return;
        const { vc, rEq, tauSec } = getCapDcParams(n);
        const dvNow = (V[p0] || 0) - (V[p1] || 0);
        const alpha = 1 - Math.exp(-dtCapSec / Math.max(0.25, tauSec));
        const nextVc = vc + (dvNow - vc) * alpha;
        if (Math.abs(nextVc - vc) > 1e-4) {
          const st = state.simStates[n.id] || {};
          st.vc = nextVc;
          state.simStates[n.id] = st;
          capChanged = true;
        }
      });
      if (capChanged) V = runMatrixPass();
    }

    // ============================================================
    // 拓撲短路偵測（無負載低阻直通路徑，半電量電池短路也能 100% 揪出！）
    // ============================================================
    const copperParent = Array.from({ length: N }, (_, i) => i);
    const cFind = (x) => {
      while (copperParent[x] !== x) { copperParent[x] = copperParent[copperParent[x]]; x = copperParent[x]; }
      return x;
    };
    const cUnite = (a, b) => {
      if (a === undefined || b === undefined) return;
      const ra = cFind(a), rb = cFind(b);
      if (ra !== rb) copperParent[rb] = ra;
    };
    const copperAdj = new Map();
    const addCopperEdge = (a, b, edgeId) => {
      if (a === undefined || b === undefined) return;
      cUnite(a, b);
      if (!copperAdj.has(a)) copperAdj.set(a, []);
      if (!copperAdj.has(b)) copperAdj.set(b, []);
      copperAdj.get(a).push({ to: b, edgeId });
      copperAdj.get(b).push({ to: a, edgeId });
    };

    resolvedWires.forEach(w => {
      if (!w.isBroken) addCopperEdge(w.iu, w.iv, w.edge.id);
    });
    for (let i = 1; i < groundPins.length; i++) {
      addCopperEdge(groundPins[0], groundPins[i], null);
    }
    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      const st = state.simStates[n.id] || {};
      if (n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch') {
        const pair = getSwitchActivePins(n, st, pinIndex);
        if (pair) addCopperEdge(pair[0], pair[1], null);
        return;
      }
      const p0 = pinIndex.get(`${n.id}:0`);
      const p1 = pinIndex.get(`${n.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      if (n.type === 'switch_knife' || n.type === 'switch') {
        if (isSwitchClosed(n)) addCopperEdge(p0, p1, null);
      } else if (n.type === 'thermostat') {
        if (st.closed !== false) addCopperEdge(p0, p1, null);
      } else if (n.type === 'alligator_red' || n.type === 'alligator_black') {
        addCopperEdge(p0, p1, null);
      } else if (n.type === 'material_probe') {
        const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
        if (mat && mat.resistance <= 0.6) addCopperEdge(p0, p1, null);
      }
    });

    const activeBatts = nodes.filter(n => (n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id));
    const shortedBattIds = new Set();
    const shortedNets = new Set();

    // (A) 單顆電池自身正負極落在同一個銅線等電位網 -> 直接短路
    activeBatts.forEach(b => {
      const p0 = pinIndex.get(`${b.id}:0`);
      const p1 = pinIndex.get(`${b.id}:1`);
      if (p0 !== undefined && p1 !== undefined && cFind(p0) === cFind(p1)) {
        shortedBattIds.add(b.id);
        shortedNets.add(cFind(p0));
      }
    });

    // (B) 多顆同向串聯電池構成零負載環路 (例如 B1+ -> B2-, B2+ -> B1-) -> 串聯短路
    const netOutBatts = new Map();
    activeBatts.forEach(b => {
      const p0 = pinIndex.get(`${b.id}:0`);
      const p1 = pinIndex.get(`${b.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const rNeg = cFind(p1), rPos = cFind(p0);
      if (rNeg === rPos) return;
      if (!netOutBatts.has(rNeg)) netOutBatts.set(rNeg, []);
      netOutBatts.get(rNeg).push({ batt: b, fromNet: rNeg, toNet: rPos });
    });
    activeBatts.forEach(startB => {
      if (shortedBattIds.has(startB.id)) return;
      const p0 = pinIndex.get(`${startB.id}:0`);
      const p1 = pinIndex.get(`${startB.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const startNet = cFind(p0);
      const targetNet = cFind(p1);
      // 找是否能只經過「其他同向電池」從 startNet 回到 targetNet
      const visited = new Set([startNet]);
      const q = [{ net: startNet, pathBatts: [startB], pathNets: [startNet] }];
      while (q.length) {
        const cur = q.shift();
        const outs = netOutBatts.get(cur.net) || [];
        for (const step of outs) {
          if (cur.pathBatts.includes(step.batt)) continue;
          if (step.toNet === targetNet) {
            cur.pathBatts.forEach(x => shortedBattIds.add(x.id));
            shortedBattIds.add(step.batt.id);
            cur.pathNets.forEach(rn => shortedNets.add(rn));
            shortedNets.add(targetNet);
            return;
          }
          if (!visited.has(step.toNet)) {
            visited.add(step.toNet);
            q.push({
              net: step.toNet,
              pathBatts: [...cur.pathBatts, step.batt],
              pathNets: [...cur.pathNets, step.toNet]
            });
          }
        }
      }
    });

    // 追蹤直接短路的銅線路徑（BFS 最短路徑＋承載高比例短路電流之同網導線）
    const topoShortEdgeIds = new Set();
    activeBatts.forEach(b => {
      if (!shortedBattIds.has(b.id)) return;
      const p0 = pinIndex.get(`${b.id}:0`);
      const p1 = pinIndex.get(`${b.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      if (cFind(p0) === cFind(p1)) {
        const prev = new Map();
        const q = [p0];
        prev.set(p0, null);
        while (q.length) {
          const cur = q.shift();
          if (cur === p1) break;
          for (const nb of (copperAdj.get(cur) || [])) {
            if (!prev.has(nb.to)) {
              prev.set(nb.to, { from: cur, edgeId: nb.edgeId });
              q.push(nb.to);
            }
          }
        }
        let step = prev.get(p1);
        while (step) {
          if (step.edgeId) topoShortEdgeIds.add(step.edgeId);
          step = prev.get(step.from);
        }
      }
    });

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

    // 先計算電池電流，讓短路導線判定能參考真實短路電流
    const battCurrentMap = new Map();
    let maxShortBattI = 0;
    activeBatts.forEach(b => {
      const p0 = pinIndex.get(`${b.id}:0`);
      const p1 = pinIndex.get(`${b.id}:1`);
      const bp = battParamsMap.get(b.id);
      const dv = (V[p0] || 0) - (V[p1] || 0);
      const iBatt = (bp.emf - dv) / bp.rInt;
      battCurrentMap.set(b.id, iBatt);
      if (shortedBattIds.has(b.id)) maxShortBattI = Math.max(maxShortBattI, Math.abs(iBatt));
    });

    let anyLoop = false;
    let anyOverheat = false;
    let anyOvervoltBurned = overvoltBurnedSet.size > 0;
    const wireMetrics = new Map();
    const I_DISPLAY_THRESH = 0.001; // 1 mA：嚴守 KCL，0.55V 並聯支路 13mA 亦精準呈現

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

      const iWire = ((V[w.iu] || 0) - (V[w.iv] || 0)) / R_WIRE;
      const absI = Math.abs(iWire);
      const inShortNet = shortedNets.has(cFind(w.iu)) && shortedNets.has(cFind(w.iv));
      const isShort = absI >= 1.65
        || topoShortEdgeIds.has(w.edge.id)
        || (inShortNet && maxShortBattI > 0.02 && absI >= Math.max(0.015, maxShortBattI * 0.35));
      const dir = iWire >= 0 ? 'forward' : 'reverse';
      const weakTrickle = !isShort && absI >= I_DISPLAY_THRESH && absI < 0.035;

      wireMetrics.set(w.edge.id, {
        current: absI >= 0.0005 ? absI : 0,
        voltage: Math.abs(vAvg) < 0.005 ? 0 : Math.abs(vAvg),
        vStart,
        vEnd,
        dir,
        isShort,
        weakTrickle,
        fromId: w.edge.from,
        toId: w.edge.to
      });

      if (absI >= I_DISPLAY_THRESH) {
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
    const reverseChargingBatts = [];

    nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      const p0 = pinIndex.get(`${n.id}:0`);
      const p1 = pinIndex.get(`${n.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const dv = (V[p0] || 0) - (V[p1] || 0);
      const absV = Math.abs(dv);

      if (n.type === 'battery_aa' || n.type === 'dc') {
        const bp = battParamsMap.get(n.id) || getBatteryCurve(1.0, n.type === 'battery_aa' ? V_BATT : 3.0);
        const iBatt = battCurrentMap.get(n.id) ?? ((bp.emf - dv) / bp.rInt);
        const isShortedBatt = shortedBattIds.has(n.id);
        const overheat = Math.abs(iBatt) >= 1.65 || (isShortedBatt && Math.abs(iBatt) >= 0.35);
        if (overheat) anyOverheat = true;
        if (iBatt < -0.02) reverseChargingBatts.push({ node: n, current: iBatt });
        const isLow = bp.soc <= 0.12;
        if (isLow) {
          anyDrainedBatt = true;
          lowestDrainedEmf = Math.min(lowestDrainedEmf, bp.emf);
        }
        activeLoads.set(n.id, {
          current: iBatt,
          overheat,
          shorted: isShortedBatt,
          soc: bp.soc,
          emf: bp.emf,
          rInt: bp.rInt,
          terminalV: absV,
          hiddenDead: n.fault === 'dead'
        });
      } else if (n.type === 'bulb_tungsten' || n.type === 'heater') {
        const hiddenBurned = n.fault === 'burned';
        const overvoltBurned = overvoltBurnedSet.has(n.id);
        const burned = hiddenBurned || overvoltBurned;
        let level = 0;
        if (!burned) {
          if (absV >= 2.15) level = 3;
          else if (absV >= 1.05) level = 2;
          else if (absV >= 0.35) level = 1;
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
          hiddenBurned,
          overvoltBurned
        });
      } else if (n.type === 'motor_fan' || n.type === 'motor') {
        const iM = dv / 12.0;
        const running = Math.abs(iM) >= 0.03;
        const speed = Math.min(2.4, Math.abs(iM) / 0.11);
        if (running) anyActiveLoad = true;
        activeLoads.set(n.id, { running, direction: iM >= 0 ? 1 : -1, speed });
      } else if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
        const isOn = Boolean(ledConducting.get(n.id));
        const vf = (n.type === 'diode') ? 0.65 : 0.70;
        const ron = (n.type === 'diode') ? 2.5 : 10.0;
        const iLed = isOn ? Math.max(0, (dv - vf) / ron) : 0;
        const lit = isOn && iLed >= 0.005;
        const blocking = !isOn && dv < -0.15;
        if (lit) anyActiveLoad = true;
        activeLoads.set(n.id, { lit, conducting: lit, blocking, current: iLed, voltage: dv });
      } else if (n.type === 'capacitor' || n.type === 'electrolytic_cap') {
        const { vc, rEq } = getCapDcParams(n);
        const iCap = (dv - vc) / rEq;
        const capState = iCap > 0.008 ? 'charging' : (iCap < -0.008 ? 'discharging' : 'holding');
        activeLoads.set(n.id, { capState, capVoltage: vc, capCurrent: iCap });
      }
    });

    // 偵測「串聯電池正負極反接互相抵銷」：排除單純並聯電池開關斷開的情況，僅在串聯閉迴路中電動勢互相抵銷時觸發
    let opposingBatteries = false;
    islandInfo.islandBatts.forEach((batts) => {
      if (batts.length < 2) return;
      const allNearZero = batts.every(b => Math.abs(battCurrentMap.get(b.id) || 0) < 0.003);
      if (!allNearZero) return;
      // 若全部電池的正極在同一銅網且負極也在同一銅網，代表是「正常並聯電池組（外部斷路/開關開）」，不誤判為反接
      const rPos0 = cFind(pinIndex.get(`${batts[0].id}:0`));
      const rNeg0 = cFind(pinIndex.get(`${batts[0].id}:1`));
      const allPureParallel = batts.every(b =>
        cFind(pinIndex.get(`${b.id}:0`)) === rPos0 &&
        cFind(pinIndex.get(`${b.id}:1`)) === rNeg0
      );
      if (allPureParallel) return;
      // 檢查孤島內這些電池是否真的形成閉迴路（移除一顆電池後它的兩端仍連通）
      const b0 = batts[0];
      const p0 = pinIndex.get(`${b0.id}:0`);
      const p1 = pinIndex.get(`${b0.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const adj = new Map();
      const link = (a, b) => {
        if (a === undefined || b === undefined) return;
        if (!adj.has(a)) adj.set(a, []);
        if (!adj.has(b)) adj.set(b, []);
        adj.get(a).push(b); adj.get(b).push(a);
      };
      resolvedWires.forEach(w => { if (!w.isBroken) link(w.iu, w.iv); });
      nodes.forEach(n => {
        if (n.id === b0.id || state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        if (n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch') {
          const pair = getSwitchActivePins(n, st, pinIndex);
          if (pair) link(pair[0], pair[1]);
          return;
        }
        const a = pinIndex.get(`${n.id}:0`), b = pinIndex.get(`${n.id}:1`);
        if (a === undefined || b === undefined) return;
        if ((n.type === 'bulb_tungsten' || n.type === 'heater') && burnedBulbs.has(n.id)) return;
        if ((n.type === 'switch_knife' || n.type === 'switch') && !isSwitchClosed(n)) return;
        if (n.type === 'thermostat' && st.closed === false) return;
        if (n.type === 'material_probe') {
          const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
          if (!mat || mat.resistance >= 1e8) return;
        }
        if ((n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') && !ledConducting.get(n.id)) return;
        link(a, b);
      });
      const seen = new Set([p0]);
      const q = [p0];
      while (q.length) {
        const u = q.shift();
        if (u === p1) { opposingBatteries = true; break; }
        for (const nx of (adj.get(u) || [])) {
          if (!seen.has(nx)) { seen.add(nx); q.push(nx); }
        }
      }
    });

    // ============================================================
    // 🌈 有向克希荷夫流量分解 (Directed KCL Flow Decomposition)
    // 嚴格保證：N 條獨立並聯迴圈 ＝ 嚴格 N 種顏色；
    // 共用幹線同時攜帶所有經過該幹線的迴圈色彩 (branchColors = [col1, col2...])，
    // 讓學生清楚看見兩色電流在幹線並肩同行、於接點分流、再於匯流點合流！
    // ============================================================
    const activeWires = resolvedWires.filter(w => activeEdges.has(w.edge.id));
    if (activeWires.length > 0) {
      const wiresByIsland = new Map();
      activeWires.forEach(w => {
        const r = islandInfo.find(w.iu);
        if (!wiresByIsland.has(r)) wiresByIsland.set(r, []);
        wiresByIsland.get(r).push(w);
      });

      let globalLoopColorIdx = 0;

      wiresByIsland.forEach((islandWires) => {
        // 1. 建立有向流圖（所有邊都沿實際正向電流方向 u -> v 建邊）
        const flowEdges = [];
        const usedPins = new Set();

        islandWires.forEach(w => {
          const info = activeEdges.get(w.edge.id);
          const u = info.dir === 'reverse' ? w.iv : w.iu;
          const v = info.dir === 'reverse' ? w.iu : w.iv;
          usedPins.add(u); usedPins.add(v);
          flowEdges.push({
            id: `w:${w.edge.id}`,
            kind: 'wire',
            edgeId: w.edge.id,
            u, v,
            rem: info.current
          });
        });

        // 元件內部的有向電流邊（電池內部由負極 p1 -> 正極 p0，其餘導通元件由高電位 -> 低電位）
        nodes.forEach(n => {
          if (state.detachedNodeIds.has(n.id)) return;
          const st = state.simStates[n.id] || {};
          let pA, pB;
          if (n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch') {
            const pair = getSwitchActivePins(n, st, pinIndex);
            if (!pair) return;
            pA = pair[0]; pB = pair[1];
          } else {
            pA = pinIndex.get(`${n.id}:0`);
            pB = pinIndex.get(`${n.id}:1`);
          }
          if (pA === undefined || pB === undefined) return;
          if (!usedPins.has(pA) || !usedPins.has(pB)) return;

          if (n.type === 'battery_aa' || n.type === 'dc') {
            const iOut = battCurrentMap.get(n.id) || 0;
            if (Math.abs(iOut) >= I_DISPLAY_THRESH) {
              // 正常供電：內部電流由負極 (pB=1) 流向正極 (pA=0)
              flowEdges.push({
                id: `c:${n.id}`,
                kind: 'comp',
                u: iOut >= 0 ? pB : pA,
                v: iOut >= 0 ? pA : pB,
                rem: Math.abs(iOut)
              });
            }
            return;
          }

          if ((n.type === 'bulb_tungsten' || n.type === 'heater') && burnedBulbs.has(n.id)) return;
          if ((n.type === 'switch_knife' || n.type === 'switch') && !isSwitchClosed(n)) return;
          if (n.type === 'thermostat' && st.closed === false) return;
          if ((n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') && !ledConducting.get(n.id)) return;

          const dv = (V[pA] || 0) - (V[pB] || 0);
          let iComp = 0;
          if (n.type === 'bulb_tungsten' || n.type === 'heater') iComp = dv / 10.0;
          else if (n.type === 'motor_fan' || n.type === 'motor') iComp = dv / 12.0;
          else if (n.type === 'resistor') iComp = dv / 20.0;
          else if (n.type === 'switch_knife' || n.type === 'switch' || n.type === 'thermostat'
            || n.type === 'multi_switch' || n.type === 'switch_3way' || n.type === 'slide_switch'
            || n.type === 'alligator_red' || n.type === 'alligator_black') iComp = dv / 0.02;
          else if (n.type === 'material_probe') {
            const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
            if (mat && mat.resistance < 1e8) iComp = dv / Math.max(0.05, mat.resistance);
          } else if (n.type === 'led_elem' || n.type === 'led' || n.type === 'diode') {
            const vf = n.type === 'diode' ? 0.65 : 0.70;
            const ron = n.type === 'diode' ? 2.5 : 10.0;
            iComp = Math.max(0, (dv - vf) / ron);
          } else if (n.type === 'capacitor' || n.type === 'electrolytic_cap') {
            const { vc, rEq } = getCapDcParams(n);
            iComp = (dv - vc) / rEq;
          }

          if (Math.abs(iComp) >= I_DISPLAY_THRESH * 0.5) {
            flowEdges.push({
              id: `c:${n.id}`,
              kind: 'comp',
              u: iComp >= 0 ? pA : pB,
              v: iComp >= 0 ? pB : pA,
              rem: Math.abs(iComp)
            });
          }
        });

        // 多接地符號間的回流邊
        if (groundPins.length > 1) {
          for (let i = 1; i < groundPins.length; i++) {
            const dvg = (V[groundPins[0]] || 0) - (V[groundPins[i]] || 0);
            const ig = dvg / R_WIRE;
            if (Math.abs(ig) >= I_DISPLAY_THRESH * 0.5) {
              flowEdges.push({
                id: `g:${i}`,
                kind: 'comp',
                u: ig >= 0 ? groundPins[0] : groundPins[i],
                v: ig >= 0 ? groundPins[i] : groundPins[0],
                rem: Math.abs(ig)
              });
            }
          }
        }

        // 2. 反覆萃取最小殘餘流量的基本有向迴圈 (Elementary Directed Cycle)
        const wireColorsMap = new Map();
        const EPS = 0.0008;

        for (let guard = 0; guard < 16; guard++) {
          let seed = null;
          for (const fe of flowEdges) {
            if (fe.kind === 'wire' && fe.rem > EPS) {
              if (!seed || fe.rem < seed.rem) seed = fe;
            }
          }
          if (!seed) break;

          // BFS 找從 seed.v 回到 seed.u 的最短有向路徑（僅走 rem > EPS 的殘餘邊）
          const outMap = new Map();
          flowEdges.forEach(fe => {
            if (fe.rem <= EPS) return;
            if (!outMap.has(fe.u)) outMap.set(fe.u, []);
            outMap.get(fe.u).push(fe);
          });

          const prevEdge = new Map();
          const visited = new Set([seed.v]);
          const q = [seed.v];
          let found = false;
          while (q.length && !found) {
            const cur = q.shift();
            for (const nxtEdge of (outMap.get(cur) || [])) {
              if (nxtEdge === seed) continue;
              if (nxtEdge.v === seed.u) {
                prevEdge.set(seed.u, nxtEdge);
                found = true;
                break;
              }
              if (!visited.has(nxtEdge.v)) {
                visited.add(nxtEdge.v);
                prevEdge.set(nxtEdge.v, nxtEdge);
                q.push(nxtEdge.v);
              }
            }
          }

          if (!found) {
            seed.rem = 0;
            continue;
          }

          // 重組此條獨立迴圈
          const cycle = [seed];
          let ptr = seed.u;
          while (ptr !== seed.v) {
            const pe = prevEdge.get(ptr);
            if (!pe) break;
            cycle.push(pe);
            ptr = pe.u;
          }

          let minFlow = Infinity;
          cycle.forEach(fe => { if (fe.rem < minFlow) minFlow = fe.rem; });

          const loopCol = BRANCH_PALETTE[globalLoopColorIdx % BRANCH_PALETTE.length];
          globalLoopColorIdx++;

          cycle.forEach(fe => {
            fe.rem = Math.max(0, fe.rem - minFlow);
            if (fe.rem < EPS) fe.rem = 0;
            if (fe.kind === 'wire') {
              if (!wireColorsMap.has(fe.edgeId)) wireColorsMap.set(fe.edgeId, []);
              const arr = wireColorsMap.get(fe.edgeId);
              if (!arr.includes(loopCol)) arr.push(loopCol);
            }
          });
        }

        // 寫回每條導線的 branchColors（支路＝1色，共用幹線＝多色陣列！）
        islandWires.forEach(w => {
          const info = activeEdges.get(w.edge.id);
          const cols = wireColorsMap.get(w.edge.id);
          const finalCols = (cols && cols.length) ? cols : [BRANCH_PALETTE[0]];
          info.branchColors = finalCols;
          info.branchColor = finalCols[0];
        });
      });
    }

    const hasHiddenFault = nodes.some(n => !state.detachedNodeIds.has(n.id) && Boolean(n.fault)) ||
      edges.some(e => !state.detachedEdgeIds.has(e.id) && e.fault === 'broken');

    let statusText = '';
    if (anyOverheat || shortEdges.size > 0) {
      statusText = '🚨 小心短路！電池正負極直接連在一起正在發燙（請快點檢查紅線！）';
    } else if (anyOvervoltBurned) {
      statusText = '💥 電池串太強了！小燈泡燈絲燒斷變成斷路了，試著減少電池顆數！';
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
    } else if (opposingBatteries) {
      statusText = '⚖️ 電池正負極裝反互相抵銷了！兩股推動力相等反向，電流為 0A。';
    } else if (state.simElapsedMin > 0 && anyDrainedBatt) {
      const emfVal = Number.isFinite(lowestDrainedEmf) ? lowestDrainedEmf : 0;
      if (emfVal < 0.03) {
        statusText = '🪫 電池電量已完全耗盡（0.00V / 0.00A），化學反應結束不再供電！點「🔋 換新電池」繼續實驗';
      } else {
        statusText = `🪫 電壓降到約 ${emfVal.toFixed(2)}V（尚有殘餘電量與微弱電流），推不動燈泡；繼續快轉將完全耗盡歸零`;
      }
    } else if (hasHiddenFault) {
      statusText = '🕵️ 奇怪，外觀看起來沒錯卻沒亮！試試點電線量測電壓，或用「🔬 X光透視」抓出故障！';
    } else if (anyLoop) {
      statusText = '⚡ 通電中：迴路中有微弱電流流動（點電線可量測 mA 數值）！';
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
      opposingBatteries,
      reverseChargingBatts,
      statusText
    };
  }

  function advanceDCCapacitors(dtSec) {
    if (!dtSec || dtSec <= 0) return null;
    return solveDC({ dtCapSec: dtSec });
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
        const iOut = info ? (info.current || 0) : 0;
        if (Math.abs(iOut) > 1e-6) {
          anyFlow = true;
          const st = state.simStates[b.id] || {};
          const curSoc = (typeof st.soc === 'number') ? st.soc : (b.fault === 'dead' ? 0.05 : 1.0);
          // 僅對外放電時扣減容量；進入深度極化區 (<5%) 後加速崩跌至完全 0.00V 歸零
          if (iOut > 1e-6 && curSoc > 0) {
            const effDrain = (curSoc > 0.05) ? iOut : (iOut * 2.5 + 0.025);
            st.soc = Math.max(0, curSoc - (effDrain * stepMin) / BATT_CAP_AMIN);
            if (st.soc < 0.0015) st.soc = 0;
            state.simStates[b.id] = st;
          }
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
  App.engine.shouldUseDCSolver = shouldUseDCSolver;
  App.engine.isSwitchClosed = isSwitchClosed;
  App.engine.getBatteryCurve = getBatteryCurve;
  App.engine.getBatterySoc = getBatterySoc;
  App.engine.initBatteryChargeStates = initBatteryChargeStates;
  App.engine.resetBatteryDischarge = resetBatteryDischarge;
  App.engine.advanceBatteryDischarge = advanceBatteryDischarge;
  App.engine.advanceDCCapacitors = advanceDCCapacitors;
  App.engine.solveDC = solveDC;
})(window.CircuitApp);
