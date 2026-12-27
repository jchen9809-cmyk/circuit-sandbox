/* ============================================================
   engine/solver_ac.js — V4.5 真實物理分層求解器 (KCL 節點電壓 + 電容充放電 + 二極體 + 7815/7915)
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  // 電容跨壓記憶（跨幀保存，才能真實呈現先吸電充電、再放電濾波！）
  const capVoltages = new Map();
  let lastPhysicsTick = -1;

  function resetCapStates() {
    capVoltages.clear();
    lastPhysicsTick = -1;
  }

  // 連續正弦相位 (0 ~ 2π)，讓電容在波峰吸電、波谷放電！
  function getAcPhaseAngle() {
    if (state.acPhaseMode === 'pos') return Math.PI * 0.5;
    if (state.acPhaseMode === 'neg') return Math.PI * 1.5;
    // 約每 220 tick 走完一個完整正負週期（視覺從容清楚，能看清充電 ➔ 放電切換）
    return ((state.animTick || 0) / 110) * Math.PI;
  }

  function getCurrentHalfCycle() {
    if (state.acPhaseMode === 'pos') return 1;
    if (state.acPhaseMode === 'neg') return -1;
    return Math.sin(getAcPhaseAngle()) >= 0 ? 1 : -1;
  }

  // 輕量高斯消去法（附主元選取）
  function solveLinear(A, b) {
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

  function solveCircuit(halfCycleOverride) {
    const activeEdges = new Map();
    const activeLoads = new Map();
    const emiEdges = new Set();
    const emiNodes = new Set();
    const wireMetrics = new Map();

    if (!state.nodes.length || !state.edges.length) {
      return {
        activeEdges, activeLoads, emiEdges, emiNodes, wireMetrics,
        anyLoop: false, statusText: '⚠️ 畫布目前為空，請載入範本或放置元件'
      };
    }

    const nodeMap = {};
    state.nodes.forEach(n => { nodeMap[n.id] = n; });

    // 計算瞬時 AC 正弦波係數 (-1 ~ +1)
    let sinVal;
    if (halfCycleOverride === 1 && state.acPhaseMode === 'pos') sinVal = 1.0;
    else if (halfCycleOverride === -1 && state.acPhaseMode === 'neg') sinVal = -1.0;
    else if (typeof halfCycleOverride === 'number' && state.acPhaseMode !== 'auto') sinVal = halfCycleOverride;
    else sinVal = Math.sin(getAcPhaseAngle());

    // 若外部測試顯式指定 +1 / -1 且 animTick 還沒跑，直接用指定波峰
    if (typeof halfCycleOverride === 'number' && (state.animTick || 0) === 0) {
      sinVal = halfCycleOverride;
    }

    const halfCycle = sinVal >= 0 ? 1 : -1;
    const isAutoSine = (state.acPhaseMode === 'auto');

    // 建立接腳索引
    const pinIndex = new Map();
    const getPin = (k) => {
      if (!pinIndex.has(k)) pinIndex.set(k, pinIndex.size);
      return pinIndex.get(k);
    };

    const resolvedWires = [];
    state.edges.forEach(edge => {
      if (state.detachedEdgeIds && state.detachedEdgeIds.has(edge.id)) return;
      if (state.detachedNodeIds && (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to))) return;
      const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
      if (!res) return;
      const u = `${edge.from}:${res.fIdx}`;
      const v = `${edge.to}:${res.tIdx}`;
      resolvedWires.push({ edge, u, v, iu: getPin(u), iv: getPin(v) });
    });

    state.nodes.forEach(n => {
      if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
      const def = App.data.COMPONENT_DEF[n.type];
      if (!def || !def.anchors) return;
      def.anchors.forEach((_, idx) => getPin(`${n.id}:${idx}`));
    });

    const N = pinIndex.size;
    if (N === 0) {
      return { activeEdges, activeLoads, emiEdges, emiNodes, wireMetrics, anyLoop: false, statusText: '⚠️ 沒有已連接的元件' };
    }

    // 整理所有單向二極體元件（含橋式整流內部 4 顆二極體與 XC-2310 1 檔半波二極體）
    const diodeList = [];
    state.nodes.forEach(n => {
      if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
      const st = state.simStates[n.id] || {};
      const p = (i) => pinIndex.get(`${n.id}:${i}`);
      if (n.type === 'diode') {
        diodeList.push({ id: n.id, kind: 'diode', a: p(0), k: p(1), vf: 0.7, ron: 1.5, on: false });
      } else if (n.type === 'led' || n.type === 'led_elem') {
        diodeList.push({ id: n.id, kind: 'led', a: p(0), k: p(1), vf: 1.8, ron: 8.0, on: false });
      } else if (n.type === 'bridge_rectifier') {
        // 0=~L, 1=~R, 2=+(上), 3=-(下)
        diodeList.push({ id: `${n.id}_d1`, parent: n.id, kind: 'br', a: p(0), k: p(2), vf: 0.7, ron: 1.0, on: false });
        diodeList.push({ id: `${n.id}_d2`, parent: n.id, kind: 'br', a: p(1), k: p(2), vf: 0.7, ron: 1.0, on: false });
        diodeList.push({ id: `${n.id}_d3`, parent: n.id, kind: 'br', a: p(3), k: p(0), vf: 0.7, ron: 1.0, on: false });
        diodeList.push({ id: `${n.id}_d4`, parent: n.id, kind: 'br', a: p(3), k: p(1), vf: 0.7, ron: 1.0, on: false });
      } else if (n.type === 'xc_2310' && (st.gear ?? 2) === 1) {
        diodeList.push({ id: `${n.id}_half`, parent: n.id, kind: 'xc1', a: p(4), k: p(7), vf: 0.7, ron: 0.5, on: false });
      }
    });

    const R_WIRE = 0.05;

    // 判斷每顆電容目前等效伴隨模型參數（Backward Euler）
    function getCapParams(n) {
      const vc = capVoltages.get(n.id) || 0;
      if (n.type === 'electrolytic_cap') {
        // 大濾波電解電容：在波峰快速充電、波谷緩慢放電撐住 7815 電壓
        return { vc, rEq: 8.0, leak: 0.01 };
      }
      // 小容量陶瓷/安規電容
      return { vc, rEq: 220.0, leak: 0.15 };
    }

    // 多回合求解：收斂所有二極體導通／截止狀態＋變壓器次級感應電壓＋7815/7915 輸出
    let V = new Array(N).fill(0);
    let trSecVolt = new Map(); // transformer id -> secondary half-winding voltage

    function stampMatrixPass() {
      const G = Array.from({ length: N }, () => new Array(N).fill(0));
      const I = new Array(N).fill(0);

      const stampR = (a, b, R) => {
        if (a === undefined || b === undefined) return;
        const g = 1 / R;
        G[a][a] += g; G[b][b] += g;
        G[a][b] -= g; G[b][a] -= g;
      };
      const stampVSource = (pPos, pNeg, volt, rInt) => {
        if (pPos === undefined || pNeg === undefined) return;
        const g = 1 / rInt;
        stampR(pPos, pNeg, rInt);
        I[pPos] += volt * g;
        I[pNeg] -= volt * g;
      };

      // 極小對地洩漏防止浮接奇異矩陣（100 MΩ，不產生可見電流）
      for (let i = 0; i < N; i++) G[i][i] += 1e-8;

      // 導線
      resolvedWires.forEach(w => { if (w.edge.fault !== 'broken') stampR(w.iu, w.iv, R_WIRE); });

      // 所有 ground 符號共接 0V 參考地（單顆 ground 嚴格 0A；並為未接地的獨立群組自動補弱參考錨定避免漂移）
      const gndNodes = state.nodes.filter(n => n.type === 'ground' && !(state.detachedNodeIds && state.detachedNodeIds.has(n.id)));
      if (gndNodes.length === 1) {
        const gp = pinIndex.get(`${gndNodes[0].id}:0`);
        if (gp !== undefined) G[gp][gp] += 1e-5;
      } else if (gndNodes.length > 1) {
        gndNodes.forEach(gn => {
          const gp = pinIndex.get(`${gn.id}:0`);
          if (gp !== undefined) G[gp][gp] += 1e3;
        });
      }

      const ufParent = Array.from({ length: N }, (_, i) => i);
      const ufFind = (x) => { while (ufParent[x] !== x) { ufParent[x] = ufParent[ufParent[x]]; x = ufParent[x]; } return x; };
      const ufUnite = (a, b) => { if (a === undefined || b === undefined) return; const ra = ufFind(a), rb = ufFind(b); if (ra !== rb) ufParent[rb] = ra; };
      resolvedWires.forEach(w => { if (w.edge.fault !== 'broken') ufUnite(w.iu, w.iv); });
      state.nodes.forEach(n => {
        if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
        const p = (i) => pinIndex.get(`${n.id}:${i}`);
        if (n.type === 'transformer') { ufUnite(p(0), p(1)); ufUnite(p(2), p(3)); ufUnite(p(3), p(4)); }
        else if (n.type === 'bridge_rectifier') { ufUnite(p(0), p(2)); ufUnite(p(1), p(2)); ufUnite(p(3), p(0)); }
        else if (n.type === 'reg_7815' || n.type === 'reg_7915') { ufUnite(p(0), p(1)); ufUnite(p(1), p(2)); }
        else if (p(0) !== undefined && p(1) !== undefined) ufUnite(p(0), p(1));
      });
      const groundedRoots = new Set();
      gndNodes.forEach(gn => { const gp = pinIndex.get(`${gn.id}:0`); if (gp !== undefined) groundedRoots.add(ufFind(gp)); });
      const anchoredRoots = new Set(groundedRoots);
      state.nodes.forEach(n => {
        if ((n.type === 'ac' || n.type === 'dc' || n.type === 'battery_aa') && !(state.detachedNodeIds && state.detachedNodeIds.has(n.id))) {
          const pNeg = pinIndex.get(`${n.id}:1`);
          if (pNeg !== undefined) {
            const r = ufFind(pNeg);
            if (!anchoredRoots.has(r)) {
              G[pNeg][pNeg] += 1e-5;
              anchoredRoots.add(r);
            }
          }
        }
      });

      // 元件壓印
      state.nodes.forEach(n => {
        if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
        const st = state.simStates[n.id] || {};
        const p = (i) => pinIndex.get(`${n.id}:${i}`);

        switch (n.type) {
          case 'ac': {
            const vAc = 110.0 * sinVal;
            stampVSource(p(0), p(1), vAc, 0.5);
            break;
          }
          case 'dc': {
            stampVSource(p(0), p(1), 15.0, 0.4);
            break;
          }
          case 'battery_aa': {
            stampVSource(p(0), p(1), 1.5, 0.45);
            break;
          }
          case 'transformer': {
            // 初級線圈阻抗
            stampR(p(0), p(1), 40.0);
            // 次級 18V-0V-18V（RMS 18V -> 峰值約 25.4V）
            const vSec = trSecVolt.get(n.id) || 0;
            stampVSource(p(2), p(3), vSec, 0.8);
            stampVSource(p(3), p(4), vSec, 0.8);
            break;
          }
          case 'resistor':
            stampR(p(0), p(1), 20.0);
            break;
          case 'bulb_tungsten':
            if (n.fault !== 'burned') stampR(p(0), p(1), 10.0);
            break;
          case 'material_probe': {
            const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
            if (mat && mat.resistance < 1e8) stampR(p(0), p(1), Math.max(0.05, mat.resistance));
            break;
          }
          case 'heater':
            stampR(p(0), p(1), 25.0);
            break;
          case 'motor':
          case 'motor_fan':
            stampR(p(0), p(1), 30.0);
            break;
          case 'alligator_red':
          case 'alligator_black':
            stampR(p(0), p(1), 0.05);
            break;
          case 'switch':
          case 'switch_knife':
            if (App.engine.isSwitchClosed ? App.engine.isSwitchClosed(n) : Boolean(st.closed)) stampR(p(0), p(1), 0.05);
            break;
          case 'thermostat':
            if (st.closed !== false) stampR(p(0), p(1), 0.05);
            break;
          case 'multi_switch':
            stampR(p(0), p((st.pos ?? 0) === 1 ? 2 : 1), 0.05);
            break;
          case 'switch_3way':
          case 'slide_switch':
            stampR(p(0), p((st.pos ?? 0) + 1), 0.05);
            break;
          case 'xc_2310': {
            const gear = st.gear ?? 2;
            if (gear === 2) stampR(p(4), p(7), 0.05);
            // gear === 1 由 diodeList 處理單向半波導通；gear === 0 斷開
            break;
          }
          case 'electrolytic_cap':
          case 'capacitor': {
            const { vc, rEq } = getCapParams(n);
            // 真實電容伴隨模型：跨壓為 vc 的電壓源串聯 rEq
            // 當外部電壓 > vc ➔ 電流流入 p(0)（吸電充電）
            // 當外部電壓 < vc ➔ 電流流出 p(0)（放電補電）
            stampVSource(p(0), p(1), vc, rEq);
            break;
          }
          case 'reg_7815': {
            // 0=IN, 1=GND, 2=OUT
            const vin = (V[p(0)] || 0) - (V[p(1)] || 0);
            if (vin > 2.5) {
              const vOut = Math.min(15.0, vin - 2.0);
              // 穩壓輸出端（相對 GND 提供 +15V），同時靜態電流與主負載電流由 IN 流入
              stampVSource(p(2), p(1), vOut, 0.35);
              // 模擬線性穩壓器由 IN 汲取與 OUT 相等之負載電流
              stampR(p(0), p(2), Math.max(1.5, (vin - vOut) / 0.16));
              stampR(p(0), p(1), 1200.0); // 靜態電流僅約數 mA，遠小於主負載
            } else {
              stampR(p(0), p(1), 1e5);
            }
            break;
          }
          case 'reg_7915': {
            // 0=IN(-), 1=GND, 2=OUT(-15V)
            const vinNeg = (V[p(1)] || 0) - (V[p(0)] || 0);
            if (vinNeg > 2.5) {
              const vOutNeg = Math.min(15.0, vinNeg - 2.0);
              stampVSource(p(1), p(2), vOutNeg, 0.35);
              stampR(p(2), p(0), Math.max(1.5, (vinNeg - vOutNeg) / 0.16));
              stampR(p(1), p(0), 1200.0);
            } else {
              stampR(p(1), p(0), 1e5);
            }
            break;
          }
        }
      });

      // 壓印目前導通中的二極體
      diodeList.forEach(d => {
        if (d.on) {
          stampVSource(d.a, d.k, d.vf, d.ron); // 順向壓降 vf：V_a - V_k = vf + I*ron
        } else {
          stampR(d.a, d.k, 1e7);
        }
      });

      return solveLinear(G, I);
    }

    // 迭代收斂（先算變壓器初級 -> 次級，再迭代收斂二極體與穩壓器）
    for (let iter = 0; iter < 6; iter++) {
      V = stampMatrixPass();

      // 更新變壓器次級感應電壓
      state.nodes.forEach(n => {
        if (n.type === 'transformer') {
          const vPri = (V[pinIndex.get(`${n.id}:0`)] || 0) - (V[pinIndex.get(`${n.id}:1`)] || 0);
          trSecVolt.set(n.id, (vPri / 110.0) * 25.4);
        }
      });

      // 依最新節點電壓更新每顆二極體的導通／截止狀態
      let changed = false;
      diodeList.forEach(d => {
        const dv = (V[d.a] || 0) - (V[d.k] || 0);
        const shouldOn = d.on ? (dv > d.vf - 0.15) : (dv > d.vf + 0.05);
        if (shouldOn !== d.on) {
          d.on = shouldOn;
          changed = true;
        }
      });
      if (iter >= 2 && !changed) break;
    }

    // 依真實時間步進更新每顆電容的儲電電壓 V_c（先吸電上升、波谷放電微降）
    const curTick = state.animTick || 0;
    const shouldAdvanceCap = (curTick !== lastPhysicsTick);
    if (shouldAdvanceCap) lastPhysicsTick = curTick;

    state.nodes.forEach(n => {
      if (n.type !== 'electrolytic_cap' && n.type !== 'capacitor') return;
      const p0 = pinIndex.get(`${n.id}:0`);
      const p1 = pinIndex.get(`${n.id}:1`);
      if (p0 === undefined || p1 === undefined) return;
      const { vc, rEq, leak } = getCapParams(n);
      const dvNow = (V[p0] || 0) - (V[p1] || 0);
      const iCap = (dvNow - vc) / rEq; // >0 吸電充電，<0 放電供電

      // 計算平滑更新後的新跨壓
      let nextVc = vc;
      if (shouldAdvanceCap) {
        const isCharging = Math.abs(dvNow) > Math.abs(vc);
        const alpha = n.type === 'electrolytic_cap'
          ? (isCharging ? 0.55 : 0.14)
          : 0.45;
        nextVc = vc + (dvNow - vc) * alpha;
        nextVc *= (1 - leak * 0.015);
        capVoltages.set(n.id, nextVc);
      }

      const capState = iCap > 0.012 ? 'charging' : (iCap < -0.012 ? 'discharging' : 'holding');
      activeLoads.set(n.id, {
        capState,
        capVoltage: nextVc,
        capCurrent: iCap
      });
    });

    // 結算每條導線的真實電流、電壓與方向（嚴格遵守 KCL，零假電流！）
    let anyLoop = false;
    const I_THRESH = 0.008; // 8mA 以上才顯示動態電流球（濾掉極微小靜態/洩漏電流，GND 嚴格為 0）

    resolvedWires.forEach(w => {
      const v0 = V[w.iu] || 0;
      const v1 = V[w.iv] || 0;
      const iWire = w.edge.fault === 'broken' ? 0 : (v0 - v1) / R_WIRE;
      const absI = Math.abs(iWire);
      const dir = iWire >= 0 ? 'forward' : 'reverse';
      const vAvg = (v0 + v1) / 2;

      // 檢查是否連接到單腳 GND（單顆接地符號嚴格顯示 0A）
      const nFrom = nodeMap[w.edge.from], nTo = nodeMap[w.edge.to];
      const isSingleGndWire = (
        (nFrom?.type === 'ground' || nTo?.type === 'ground') &&
        state.nodes.filter(x => x.type === 'ground').length === 1
      );

      const effI = isSingleGndWire ? 0 : absI;

      wireMetrics.set(w.edge.id, {
        current: effI > 0.002 ? effI : 0,
        voltage: Math.abs(vAvg) < 0.01 ? 0 : vAvg,
        dir,
        isShort: effI > 15.0,
        fromId: w.edge.from,
        toId: w.edge.to
      });

      if (effI >= I_THRESH) {
        anyLoop = true;
        // 若這條線直接連到電容，標記充放電顏色屬性方便視覺區分
        let capFlow = null;
        if (nFrom?.type === 'electrolytic_cap' || nFrom?.type === 'capacitor') {
          capFlow = activeLoads.get(nFrom.id)?.capState || null;
        } else if (nTo?.type === 'electrolytic_cap' || nTo?.type === 'capacitor') {
          capFlow = activeLoads.get(nTo.id)?.capState || null;
        }
        activeEdges.set(w.edge.id, {
          dir,
          isDC: true,
          current: effI,
          voltage: vAvg,
          capFlow
        });
      }
    });

    // 結算負載狀態（LED、二極體、發熱絲、馬達、變壓器）
    state.nodes.forEach(n => {
      if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
      const p0 = pinIndex.get(`${n.id}:0`);
      const p1 = pinIndex.get(`${n.id}:1`);
      if (n.type === 'transformer') {
        const vPri = Math.abs((V[p0] || 0) - (V[p1] || 0));
        if (vPri > 5) activeLoads.set(n.id, { energized: true });
      } else if (n.type === 'heater') {
        const iH = Math.abs((V[p0] || 0) - (V[p1] || 0)) / 22.0;
        if (iH > 0.05) {
          const xcNode = state.nodes.find(x => x.type === 'xc_2310');
          const gear = xcNode ? (state.simStates[xcNode.id]?.gear ?? 2) : 2;
          activeLoads.set(n.id, { powerLevel: gear === 1 ? 1 : 2 });
        }
      } else if (n.type === 'bulb_tungsten') {
        const absV = Math.abs((V[p0] || 0) - (V[p1] || 0));
        const hiddenBurned = n.fault === 'burned';
        const burned = hiddenBurned;
        let level = 0;
        if (!burned) {
          if (absV >= 2.15) level = 3;
          else if (absV >= 1.05) level = 2;
          else if (absV >= 0.35) level = 1;
        }
        activeLoads.set(n.id, { voltage: absV, level, burned, hiddenBurned });
      } else if (n.type === 'motor' || n.type === 'motor_fan') {
        const dv = (V[p0] || 0) - (V[p1] || 0);
        if (Math.abs(dv) > 1.0) {
          activeLoads.set(n.id, { running: true, direction: dv >= 0 ? 1 : -1, speed: Math.min(2.2, Math.abs(dv) / 12) });
        }
      }
    });

    diodeList.forEach(d => {
      if (d.kind === 'led') {
        const dv = (V[d.a] || 0) - (V[d.k] || 0);
        activeLoads.set(d.id, { lit: d.on && dv > 1.2, blocking: !d.on && dv < -0.5 });
      } else if (d.kind === 'diode') {
        const dv = (V[d.a] || 0) - (V[d.k] || 0);
        activeLoads.set(d.id, { conducting: d.on, blocking: !d.on && dv < -0.5 });
      }
    });

    // 狀態文字
    const xcNode = state.nodes.find(n => n.type === 'xc_2310');
    const thermoTripped = state.nodes.some(n => n.type === 'thermostat' && state.simStates[n.id]?.closed === false);
    const anyCharging = [...activeLoads.values()].some(v => v.capState === 'charging');
    const anyDischarging = [...activeLoads.values()].some(v => v.capState === 'discharging');

    let statusText = '';
    if (state.diagReport && state.diagReport.shortEdges.size > 0) {
      statusText = '🚨 嚴重警告：偵測到電源短路！請立即檢查紅色閃爍導線！';
    } else if (thermoTripped) {
      statusText = '🚨 溫控器已過熱跳脫 (OPEN)，主迴路已切斷保護！';
    } else if (xcNode && (state.simStates[xcNode.id]?.gear ?? 2) === 0) {
      statusText = '⏹ XC-2310 開關位於 0 檔 (OFF)，電路斷開';
    } else if (anyLoop) {
      const capTag = anyCharging ? '｜⚡ 電容吸電充電中' : (anyDischarging ? '｜🔋 電容放電撐壓濾波中' : '');
      statusText = halfCycle === 1
        ? `🟡 AC 正半週 (L ➔ N) 物理求解中${capTag}`
        : `🔵 AC 負半週 (N ➔ L) 物理求解中${capTag}`;
    } else if (xcNode && (state.simStates[xcNode.id]?.gear ?? 2) === 1 && halfCycle === -1) {
      statusText = '🔵 負半週：1 檔半波整流阻擋負半週電流（功率減半＝溫風）';
    } else {
      statusText = '⚠️ 目前未形成閉合迴路（請檢查開關狀態或接線）';
    }

    return { activeEdges, activeLoads, emiEdges, emiNodes, wireMetrics, anyLoop, statusText };
  }

  Object.assign(App.engine, {
    getCurrentHalfCycle,
    getAcPhaseAngle,
    resetCapStates,
    solveCircuit
  });
})(window.CircuitApp);
