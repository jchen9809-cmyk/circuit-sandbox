/* ============================================================
   engine/diagnostics.js — 離線局部規則診斷器 (Step 1 將擴充兒童白話版)
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

// ============================================================
function runElementaryDiagnostics() {
  const items = [];
  const shortEdges = new Set();

  if (!state.nodes.length) {
    return {
      items: [{ severity: 'info', title: '📋 實驗桌還是空的喔！', desc: '點左上角「➕ 元件庫」放一顆乾電池和一顆小燈泡，或是直接載入教學範本試試看！' }],
      shortEdges, errorCount: 0, warnCount: 0, infoCount: 1
    };
  }

  const nodeMap = {};
  state.nodes.forEach(n => { nodeMap[n.id] = n; });

  const pinConnCount = {};
  const edgeByNode = {};
  state.edges.forEach(edge => {
    if (state.detachedEdgeIds.has(edge.id)) return;
    if (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to)) return;
    const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
    if (!res) return;
    const u = `${edge.from}:${res.fIdx}`, v = `${edge.to}:${res.tIdx}`;
    pinConnCount[u] = (pinConnCount[u] || 0) + 1;
    pinConnCount[v] = (pinConnCount[v] || 0) + 1;
    (edgeByNode[edge.from] = edgeByNode[edge.from] || []).push(res.fIdx);
    (edgeByNode[edge.to] = edgeByNode[edge.to] || []).push(res.tIdx);
  });

  // 跑一次 DC 物理求解確認真實短路、燒斷與通電狀況
  const sim = App.engine.solveDC();
  sim.shortEdges.forEach(id => shortEdges.add(id));

  const batts = state.nodes.filter(n => (n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id));
  if (batts.length === 0) {
    items.push({
      severity: 'warning',
      title: '🔋 還沒有放電池喔！',
      desc: '沒有電池就沒有電力來源，去左上角「➕ 元件庫」放一顆乾電池吧！'
    });
  }

  if (shortEdges.size > 0) {
    const hotBatt = batts.find(b => sim.activeLoads.get(b.id)?.overheat) || batts[0];
    items.push({
      severity: 'error',
      title: '🚨 小心短路！電池會發燙喔！',
      desc: '電線把電池的正極和負極直接連起來（或跳過了燈泡），電都抄捷徑跑掉了！請把紅色閃爍的電線改接到燈泡的兩個接點上。',
      nodeId: hotBatt ? hotBatt.id : null
    });
  }

  // 檢查現場過壓燈絲燒斷（不含老師預設的隱藏燒斷故障，避免破梗）
  state.nodes.forEach(n => {
    if (state.detachedNodeIds.has(n.id)) return;
    const info = sim.activeLoads.get(n.id);
    if (n.type === 'bulb_tungsten' && info && info.burned && !info.hiddenBurned) {
      items.push({
        severity: 'error',
        title: '💥 小燈泡燈絲燒斷了！',
        desc: '串聯太多顆電池讓電力太強，把燈絲燒斷囉！減少電池顆數或改用並聯試試看。',
        nodeId: n.id
      });
    }
  });

  // 老師編輯模式：列出目前設定了幾個隱藏故障方便備課確認
  const hiddenFaultNodes = state.nodes.filter(n => !state.detachedNodeIds.has(n.id) && Boolean(n.fault));
  const hiddenFaultEdges = state.edges.filter(e => !state.detachedEdgeIds.has(e.id) && e.fault === 'broken');
  const totalHiddenFaults = hiddenFaultNodes.length + hiddenFaultEdges.length;
  if (!state.isSimulating && totalHiddenFaults > 0 && state.flags.showFaultEditor) {
    items.push({
      severity: 'info',
      title: `🕵️ 老師備課模式：已設定 ${totalHiddenFaults} 個隱藏故障`,
      desc: '啟動模擬後紫色故障標記會自動隱藏，學生需透過「🔬 X光透視」或點電線量測電壓來找出問題元件！'
    });
  }

  // 檢查小燈泡接點迷思（核心四年級痛點！）
  state.nodes.forEach(n => {
    if (state.detachedNodeIds.has(n.id)) return;
    if (n.type === 'node') return;
    const def = App.data.COMPONENT_DEF[n.type];
    if (!def || !def.anchors) return;

    const c0 = pinConnCount[`${n.id}:0`] || 0;
    const c1 = pinConnCount[`${n.id}:1`] || 0;
    if (n.type === 'bulb_tungsten') {
      if (c0 === 0 && c1 === 0) {
        items.push({
          severity: 'warning',
          title: '💡 小燈泡還沒接電線喔！',
          desc: '記得把電線分別接到燈泡的「側邊螺紋」和「底部灰點」兩個地方。',
          nodeId: n.id
        });
      } else if (c0 === 0 || c1 === 0) {
        const missing = c0 === 0 ? '側邊螺紋金屬體' : '底部灰色連接點';
        const used = c0 > 0 ? '側邊螺紋' : '底部灰點';
        items.push({
          severity: 'warning',
          title: `💡 燈泡忘了接「${missing}」！`,
          desc: `目前電線只接到「${used}」，電流進得去但出不來喔！兩條電線要分開接在側邊螺紋和底部灰點。`,
          nodeId: n.id
        });
      }
    } else if (def.anchors.length === 2 && (c0 === 0 || c1 === 0)) {
      const p0Name = def.anchors[0].pinName || '左邊接點';
      const p1Name = def.anchors[1].pinName || '右邊接點';
      const missName = (c0 === 0 && c1 === 0) ? '兩端都還沒接電線' : (c0 === 0 ? `「${p0Name}」還沒接線` : `「${p1Name}」還沒接線`);
      items.push({
        severity: 'warning',
        title: `🟡 ${def.label}還沒接好`,
        desc: `${def.label}的${missName}，接上去才能連成完整通路喔！`,
        nodeId: n.id
      });
    }
  });

  // 檢查電池反接互相抵銷 / 新舊電池並聯壓差倒灌
  if (sim.opposingBatteries && shortEdges.size === 0) {
    items.push({
      severity: 'warning',
      title: '⚖️ 電池正負極反接互相抵銷了！',
      desc: '兩顆電池正對正或負對負接在一起，推動力大小相等、方向相反，互相抵銷讓電流變成 0A！把其中一顆轉向（正接負）就能串聯通電囉！',
      nodeId: batts[0] ? batts[0].id : undefined
    });
  }
  if (sim.reverseChargingBatts && sim.reverseChargingBatts.length > 0 && shortEdges.size === 0) {
    const rb = sim.reverseChargingBatts[0];
    items.push({
      severity: 'warning',
      title: '⚠️ 新舊電池並聯產生「壓差倒灌電流」',
      desc: '高電量電池正在往低電量電池內部倒灌電流（約 ' + Math.round(Math.abs(rb.current) * 1000) + ' mA）。現實中把新舊乾電池混裝並聯，會讓舊電池發熱、漏液甚至損壞！',
      nodeId: rb.node.id
    });
  }

  // 科學模型邊界說明：國小單顆 1.5V 電池點亮 LED 的簡化設定
  const litLeds = state.nodes.filter(n =>
    (n.type === 'led_elem' || n.type === 'led') &&
    !state.detachedNodeIds.has(n.id) &&
    sim.activeLoads.get(n.id)?.lit
  );
  if (litLeds.length > 0) {
    const lowVoltLed = litLeds.find(l => (sim.activeLoads.get(l.id)?.voltage || 0) < 1.8);
    if (lowVoltLed) {
      items.push({
        severity: 'info',
        title: '🔬 科學模型邊界：單顆 1.5V 電池點亮 LED 屬於教學簡化',
        desc: '為了讓國小實驗方便用 1 顆電池觀察 LED 單向導電特性，本教具調低了啟動門檻；但這其實不符合真實物理狀況——現實中的紅光 LED 需要約 1.8V～2.0V（藍／白光約 3V）的順向導通壓降，通常得串聯 2 顆 1.5V 電池才會亮喔！',
        nodeId: lowVoltLed.id
      });
    }
  }

  // ----------------------------------------------------------
  // V4.7.5 全域拓撲探針 1：同電位自閉環偵測（抓出「燈泡兩隻腳全接在電池同一頭」等假接通！）
  // ----------------------------------------------------------
  const copperParent = new Map();
  const cFind = (k) => {
    if (!copperParent.has(k)) copperParent.set(k, k);
    let r = k;
    while (copperParent.get(r) !== r) r = copperParent.get(r);
    let cur = k;
    while (copperParent.get(cur) !== r) {
      const nxt = copperParent.get(cur);
      copperParent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const cUnite = (a, b) => {
    const ra = cFind(a), rb = cFind(b);
    if (ra !== rb) copperParent.set(rb, ra);
  };

  // 建立純銅線＋閉合開關等電位網（注意：老師隱藏電線內斷在拓撲上視為完整，確保盲測絕不破梗）
  state.edges.forEach(edge => {
    if (state.detachedEdgeIds.has(edge.id)) return;
    if (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to)) return;
    const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
    if (!res) return;
    const u = `${edge.from}:${res.fIdx}`, v = `${edge.to}:${res.tIdx}`;
    if (u !== v) cUnite(u, v);
  });
  const gndList = state.nodes.filter(n => n.type === 'ground' && !state.detachedNodeIds.has(n.id));
  for (let i = 1; i < gndList.length; i++) {
    cUnite(`${gndList[0].id}:0`, `${gndList[i].id}:0`);
  }
  state.nodes.forEach(n => {
    if (state.detachedNodeIds.has(n.id)) return;
    const st = state.simStates[n.id] || {};
    if (n.type === 'switch_knife' || n.type === 'switch') {
      if (App.engine.isSwitchClosed ? App.engine.isSwitchClosed(n) : Boolean(st.closed)) cUnite(`${n.id}:0`, `${n.id}:1`);
    } else if (n.type === 'thermostat') {
      if (st.closed !== false) cUnite(`${n.id}:0`, `${n.id}:1`);
    } else if (n.type === 'alligator_red' || n.type === 'alligator_black') {
      cUnite(`${n.id}:0`, `${n.id}:1`);
    } else if (n.type === 'multi_switch') {
      cUnite(`${n.id}:0`, `${n.id}:${(st.pos ?? 0) === 1 ? 2 : 1}`);
    } else if (n.type === 'switch_3way' || n.type === 'slide_switch') {
      const mod = n.type === 'switch_3way' ? 3 : 4;
      cUnite(`${n.id}:0`, `${n.id}:${((st.pos ?? 0) % mod) + 1}`);
    } else if (n.type === 'material_probe') {
      const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
      if (mat && mat.resistance <= 0.6) cUnite(`${n.id}:0`, `${n.id}:1`);
    }
  });

  // 逐一檢查雙腳負載：若兩端皆有接線、卻落在同一個等電位銅網（且非電源本身短路），代表被接成「同極自閉環」或「被導線直接旁路」！
  const selfLoopLoadTypes = new Set(['bulb_tungsten', 'motor_fan', 'motor', 'led_elem', 'led', 'resistor', 'heater']);
  const selfLoopNodeIds = new Set();
  if (shortEdges.size === 0) {
    state.nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id) || !selfLoopLoadTypes.has(n.type)) return;
      const c0 = pinConnCount[`${n.id}:0`] || 0;
      const c1 = pinConnCount[`${n.id}:1`] || 0;
      if (c0 > 0 && c1 > 0 && cFind(`${n.id}:0`) === cFind(`${n.id}:1`)) {
        selfLoopNodeIds.add(n.id);
        const def = App.data.COMPONENT_DEF[n.type];
        items.push({
          severity: 'warning',
          title: `💡 ${def.label}的兩端連在同一邊囉！`,
          desc: `這顆${def.label}的兩個接點直接透過導線連在同一個電位上（兩邊推動力一樣大），電流沒有理由流進去喔！必須一端往正極方向、另一端往負極方向接，才能形成完整迴路。`,
          nodeId: n.id
        });
      }
    });
  }

  // ----------------------------------------------------------
  // V4.7.5 全域拓撲探針 2：電池正極 (＋) ➔ 負極 (－) 結構連通性驗證（嚴格盲測不破梗）
  // ----------------------------------------------------------
  let hasStructuralBatteryLoop = false;
  if (batts.length > 0) {
    const structAdj = new Map();
    const sLink = (a, b) => {
      if (!a || !b || a === b) return;
      if (!structAdj.has(a)) structAdj.set(a, []);
      if (!structAdj.has(b)) structAdj.set(b, []);
      structAdj.get(a).push(b);
      structAdj.get(b).push(a);
    };
    state.edges.forEach(edge => {
      if (state.detachedEdgeIds.has(edge.id)) return;
      if (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to)) return;
      const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
      if (!res) return;
      sLink(`${edge.from}:${res.fIdx}`, `${edge.to}:${res.tIdx}`);
    });
    for (let i = 1; i < gndList.length; i++) {
      sLink(`${gndList[0].id}:0`, `${gndList[i].id}:0`);
    }
    state.nodes.forEach(n => {
      if (state.detachedNodeIds.has(n.id)) return;
      if (n.type === 'battery_aa' || n.type === 'dc') return; // 外部路徑不穿越電池自身
      const st = state.simStates[n.id] || {};
      if (n.type === 'switch_knife' || n.type === 'switch') {
        if (App.engine.isSwitchClosed ? App.engine.isSwitchClosed(n) : Boolean(st.closed)) sLink(`${n.id}:0`, `${n.id}:1`);
      } else if (n.type === 'thermostat') {
        if (st.closed !== false) sLink(`${n.id}:0`, `${n.id}:1`);
      } else if (n.type === 'multi_switch') {
        sLink(`${n.id}:0`, `${n.id}:${(st.pos ?? 0) === 1 ? 2 : 1}`);
      } else if (n.type === 'switch_3way' || n.type === 'slide_switch') {
        const mod = n.type === 'switch_3way' ? 3 : 4;
        sLink(`${n.id}:0`, `${n.id}:${((st.pos ?? 0) % mod) + 1}`);
      } else if (n.type === 'material_probe') {
        const mat = App.data.getMaterialById(st.materialId || n.materialId || 'iron_ruler');
        if (mat && mat.resistance < 1e8) sLink(`${n.id}:0`, `${n.id}:1`);
      } else if (n.type === 'bulb_tungsten' || n.type === 'heater') {
        // 現場過壓燒斷視為斷路；老師隱藏燒斷在結構上視為原本完整（絕不破梗）
        const lInfo = sim.activeLoads.get(n.id);
        if (!(lInfo && lInfo.overvoltBurned)) sLink(`${n.id}:0`, `${n.id}:1`);
      } else if (['motor_fan', 'motor', 'resistor', 'alligator_red', 'alligator_black', 'led_elem', 'led', 'diode', 'capacitor', 'electrolytic_cap'].includes(n.type)) {
        sLink(`${n.id}:0`, `${n.id}:1`);
      }
    });

    // 檢查是否至少有一顆電池的正極能經由外部元件（可串過其他電池）走回自己的負極
    for (const b of batts) {
      const start = `${b.id}:0`;
      const target = `${b.id}:1`;
      const visited = new Set([start]);
      const q = [start];
      while (q.length) {
        const cur = q.shift();
        if (cur === target) { hasStructuralBatteryLoop = true; break; }
        for (const nx of (structAdj.get(cur) || [])) {
          if (!visited.has(nx)) { visited.add(nx); q.push(nx); }
        }
        // 也允許串聯經過「其他顆」電池
        for (const ob of batts) {
          if (ob.id === b.id) continue;
          if (cur === `${ob.id}:0` && !visited.has(`${ob.id}:1`)) { visited.add(`${ob.id}:1`); q.push(`${ob.id}:1`); }
          if (cur === `${ob.id}:1` && !visited.has(`${ob.id}:0`)) { visited.add(`${ob.id}:0`); q.push(`${ob.id}:0`); }
        }
      }
      if (hasStructuralBatteryLoop) break;
    }
  }

  // 檢查開關打開 / 不良導體 / LED 反接 / 通電沒電 / 偵探題線索
  if (batts.length > 0 && shortEdges.size === 0 && !sim.anyActiveLoad) {
    const openSw = state.nodes.find(n => (n.type === 'switch_knife' || n.type === 'switch') && !state.detachedNodeIds.has(n.id) && !(App.engine.isSwitchClosed ? App.engine.isSwitchClosed(n) : Boolean(state.simStates[n.id]?.closed)));
    const insul = state.nodes.find(n => {
      if (n.type !== 'material_probe' || state.detachedNodeIds.has(n.id)) return false;
      const mat = App.data.getMaterialById(state.simStates[n.id]?.materialId || n.materialId);
      return mat && !mat.conductor;
    });
    const revLed = state.nodes.find(n => (n.type === 'led_elem' || n.type === 'led') && sim.activeLoads.get(n.id)?.blocking);

    if (openSw) {
      items.push({
        severity: 'info',
        title: '🔘 開關現在是打開的（斷路）',
        desc: '啟動模擬後，直接點一下開關把閘刀壓下去，電流就能通過囉！',
        nodeId: openSw.id
      });
    } else if (insul) {
      const mat = App.data.getMaterialById(state.simStates[insul.id]?.materialId || insul.materialId);
      items.push({
        severity: 'info',
        title: `🧱 「${mat.name}」是不良導體喔！`,
        desc: `電流沒辦法通過${mat.name}，所以燈泡不會亮。點一下測試物可以換鐵尺、迴紋針或銅幣試試看！`,
        nodeId: insul.id
      });
    } else if (revLed) {
      items.push({
        severity: 'warning',
        title: '🔴 LED 燈泡接反了喔！',
        desc: 'LED 只能讓電流單向通過：長腳（＋）要接電池正極那邊，短腳（－）接負極那邊才會亮。',
        nodeId: revLed.id
      });
    } else if (state.isSimulating && state.simElapsedMin > 0) {
      const lowBatt = batts.find(b => {
        const inf = sim.activeLoads.get(b.id);
        return inf && inf.soc <= 0.12;
      });
      if (lowBatt) {
        const inf = sim.activeLoads.get(lowBatt.id);
        if (inf.emf < 0.03) {
          items.push({
            severity: 'info',
            title: '🪫 電池已完全耗盡 (0.00V)',
            desc: '長時間通電把電池內的化學能完全消耗完畢，現在電壓與電流都已經歸零！點「🔋 換新電池」就能恢復亮光。',
            nodeId: lowBatt.id
          });
        } else {
          items.push({
            severity: 'info',
            title: `🪫 電池電壓下降到 ${inf.emf.toFixed(2)}V（尚有殘壓，還沒完全 0V！）`,
            desc: '電池內部化學物質快用完、內阻變大，雖然還測得到殘餘電壓與微弱電流，但已推不動小燈泡；繼續快轉最終會徹底降到 0.00V。',
            nodeId: lowBatt.id
          });
        }
      }
    } else if (hasStructuralBatteryLoop && state.isSimulating && totalHiddenFaults > 0) {
      items.push({
        severity: 'info',
        title: '🕵️ 故障偵探線索：外觀正常卻沒亮！',
        desc: '接線看起來都正確，但裡面可能藏著故障（電池電力不足、燈絲燒斷或電線內部銅線斷裂）。快打開「🔬 X光透視」檢查每個元件和電線，或點電線量測電壓！'
      });
    } else if (!hasStructuralBatteryLoop && !sim.opposingBatteries && selfLoopNodeIds.size === 0) {
      items.push({
        severity: 'warning',
        title: '🟡 還沒連成完整的一圈喔！',
        desc: '電流從電池正極（＋）出發後，還找不到路回到電池負極（－）！檢查看看左右兩邊是不是斷開沒有連起來。',
        nodeId: batts[0] ? batts[0].id : undefined
      });
    }
  }

  const errorCount = items.filter(i => i.severity === 'error').length;
  const warnCount = items.filter(i => i.severity === 'warning').length;
  const infoCount = items.filter(i => i.severity === 'info').length;

  if (errorCount === 0 && warnCount === 0) {
    const okDesc = sim.anyLoop
      ? '這是一個完整又安全的通路，快觀察燈泡亮度和電流流動方向吧！'
      : (state.isSimulating
          ? '接線結構沒有短路或漏接，看看下方「💡 發現筆記」的線索繼續實驗吧！'
          : '接線結構完整且沒有短路，按下「⚡ 啟動模擬」就能測試通電效果。');
    items.unshift({
      severity: 'ok',
      title: '🟢 電路檢查通過！接法很棒喔！',
      desc: okDesc
    });
  }

  return { items, shortEdges, errorCount, warnCount, infoCount };
}

function runAdvancedDiagnostics() {
  const items = [];
  const shortEdges = new Set();

  if (!state.nodes.length) {
    return {
      items: [{ severity: 'info', title: '📋 畫布目前為空白', desc: '請從左上角「➕ 元件庫」加入元件，或從「📁 檔案」載入教學範本開始診斷。' }],
      shortEdges, errorCount: 0, warnCount: 0, infoCount: 1
    };
  }

  const nodeMap = {};
  state.nodes.forEach(n => { nodeMap[n.id] = n; });

  // 統計每個元件各接腳的連線數
  const pinConnCount = {};
  const resolvedEdges = [];
  state.edges.forEach(edge => {
    if (state.detachedEdgeIds && state.detachedEdgeIds.has(edge.id)) return;
    if (state.detachedNodeIds && (state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to))) return;
    const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
    if (!res) return;
    const u = `${edge.from}:${res.fIdx}`, v = `${edge.to}:${res.tIdx}`;
    resolvedEdges.push({ edge, u, v });
    pinConnCount[u] = (pinConnCount[u] || 0) + 1;
    pinConnCount[v] = (pinConnCount[v] || 0) + 1;
  });

  // ----------------------------------------------------------
  // 規則 1：🔴 電源短路偵測 (零電阻路徑，不含任何負載)
  // ----------------------------------------------------------
  const zeroAdj = {};
  const addZeroDir = (u, v, edgeId = null) => {
    if (!zeroAdj[u]) zeroAdj[u] = [];
    zeroAdj[u].push({ to: v, edgeId });
  };
  const addZeroBidir = (u, v, edgeId = null) => {
    addZeroDir(u, v, edgeId);
    addZeroDir(v, u, edgeId);
  };

  resolvedEdges.forEach(({ edge, u, v }) => addZeroBidir(u, v, edge.id));

  state.nodes.forEach(n => {
    const st = state.simStates[n.id] || {};
    const p = (i) => `${n.id}:${i}`;
    // 只有零電阻導通元件（開關、溫控器、鱷魚夾、順向二極體）才加入短路圖
    if (n.type === 'alligator_red' || n.type === 'alligator_black') {
      addZeroBidir(p(0), p(1));
    } else if ((n.type === 'switch' || n.type === 'switch_knife') && (App.engine.isSwitchClosed ? App.engine.isSwitchClosed(n) : Boolean(st.closed))) {
      addZeroBidir(p(0), p(1));
    } else if (n.type === 'thermostat' && st.closed !== false) {
      addZeroBidir(p(0), p(1));
    } else if (n.type === 'multi_switch') {
      addZeroBidir(p(0), p((st.pos ?? 0) === 1 ? 2 : 1));
    } else if (n.type === 'switch_3way' || n.type === 'slide_switch') {
      addZeroBidir(p(0), p((st.pos ?? 0) + 1));
    } else if (n.type === 'xc_2310') {
      const gear = st.gear ?? 2;
      if (gear === 1) addZeroDir(p(4), p(7));
      else if (gear === 2) addZeroBidir(p(4), p(7));
    } else if (n.type === 'diode') {
      addZeroDir(p(0), p(1));
    }
  });

  const findShortPath = (startPin, targetPin) => {
    const parent = new Map([[startPin, null]]);
    const q = [startPin];
    while (q.length) {
      const u = q.shift();
      if (u === targetPin) {
        const pathEdges = [];
        let cur = targetPin;
        while (cur !== startPin) {
          const info = parent.get(cur);
          if (info.edgeId) pathEdges.push(info.edgeId);
          cur = info.prev;
        }
        return pathEdges;
      }
      for (const step of (zeroAdj[u] || [])) {
        if (!parent.has(step.to)) {
          parent.set(step.to, { prev: u, edgeId: step.edgeId });
          q.push(step.to);
        }
      }
    }
    return null;
  };

  const sources = state.nodes.filter(n => n.type === 'ac' || n.type === 'dc');
  sources.forEach(src => {
    const path1 = findShortPath(`${src.id}:0`, `${src.id}:1`);
    const path2 = src.type === 'ac' ? findShortPath(`${src.id}:1`, `${src.id}:0`) : null;
    const hit = path1 || path2;
    if (hit && hit.length > 0) {
      hit.forEach(eid => shortEdges.add(eid));
      items.push({
        severity: 'error',
        title: `🔴 電源短路警報 (${App.data.COMPONENT_DEF[src.type].label})`,
        desc: `偵測到 ${App.data.COMPONENT_DEF[src.type].label} 的正負極 (L/N) 之間存在「無負載直通路徑」！請串聯電阻、發熱絲或馬達，避免燒毀電源。`,
        nodeId: src.id
      });
    }
  });

  // ----------------------------------------------------------
  // 規則 2：🟡 浮接腳位與斷路原因診斷
  // ----------------------------------------------------------
  if (sources.length === 0) {
    items.push({
      severity: 'warning',
      title: '🟡 尚未放置電源',
      desc: '畫布中沒有 AC 或 DC 電源，無法進行通電模擬。請從「⚡ 電源與接地」加入電源。'
    });
  }

  state.nodes.forEach(n => {
    if (state.detachedNodeIds && state.detachedNodeIds.has(n.id)) return;
    if (n.type === 'node' || n.type === 'ground') return;
    const def = App.data.COMPONENT_DEF[n.type];
    if (!def || !def.anchors) return;

    // 多段開關 / XC-2310 允許部分閒置接腳，只檢查是否完全未接線
    const isMultiPinSwitch = ['multi_switch', 'switch_3way', 'slide_switch', 'xc_2310', 'transformer'].includes(n.type);
    let connectedCount = 0;
    const missingPins = [];
    def.anchors.forEach((_, idx) => {
      if (pinConnCount[`${n.id}:${idx}`] > 0) connectedCount++;
      else missingPins.push(idx + 1);
    });

    if (connectedCount === 0) {
      items.push({
        severity: 'warning',
        title: `🟡 元件未接線：${def.label}`,
        desc: `此元件目前完全浮接（未連接任何導線），請使用「🔗 連線」工具接入電路。`,
        nodeId: n.id
      });
    } else if (!isMultiPinSwitch && missingPins.length > 0) {
      items.push({
        severity: 'warning',
        title: `🟡 浮接腳位：${def.label}`,
        desc: `尚有 ${missingPins.length} 個接腳未連接（腳位 #${missingPins.join(', #')}），可能導致迴路斷開。`,
        nodeId: n.id
      });
    }
  });

  // 檢查是否形成閉合迴路（以正負半週各測一次）
  if (sources.length > 0 && shortEdges.size === 0) {
    const simPos = App.engine.solveCircuit(1);
    const simNeg = App.engine.solveCircuit(-1);
    if (!simPos.anyLoop && !simNeg.anyLoop) {
      const thermoTripped = state.nodes.find(n => n.type === 'thermostat' && state.simStates[n.id]?.closed === false);
      const xcOff = state.nodes.find(n => n.type === 'xc_2310' && (state.simStates[n.id]?.gear ?? 2) === 0);
      const swOff = state.nodes.find(n => n.type === 'switch' && !state.simStates[n.id]?.closed);

      if (thermoTripped) {
        items.push({
          severity: 'warning',
          title: '🟡 斷路原因：溫控器已跳脫',
          desc: '溫控器處於過熱斷開狀態，因此主迴路無法通電。在模擬模式下點擊溫控器即可復歸。',
          nodeId: thermoTripped.id
        });
      } else if (xcOff) {
        items.push({
          severity: 'info',
          title: '💡 斷路原因：XC-2310 位於 0 檔',
          desc: '吹風機開關目前在 0 檔 (OFF)，請切換至 1 檔或 2 檔即可形成閉合迴路。',
          nodeId: xcOff.id
        });
      } else if (swOff) {
        items.push({
          severity: 'info',
          title: '💡 斷路原因：單切開關未閉合',
          desc: '單切開關目前為斷開狀態，在模擬模式下點擊開關即可閉合通電。',
          nodeId: swOff.id
        });
      } else {
        items.push({
          severity: 'warning',
          title: '🟡 電路未形成閉合迴路',
          desc: '電流無法從電源正極 (L) 流回負極 (N)。請檢查是否缺少回流導線，或二極體方向是否裝反。',
          nodeId: sources[0].id
        });
      }
    }
  }

  // ----------------------------------------------------------
  // 規則 3：🟠 教學安全與元件規範檢查
  // ----------------------------------------------------------
  const leds = state.nodes.filter(n => n.type === 'led');
  const resistors = state.nodes.filter(n => n.type === 'resistor');
  if (leds.length > 0 && resistors.length === 0) {
    items.push({
      severity: 'warning',
      title: '🟠 LED 缺少限流電阻',
      desc: '畫布中有 LED 指示燈但未配置限流電阻。實務接線時必須串聯限流電阻，否則過大電流會燒毀 LED。',
      nodeId: leds[0].id
    });
  }

  const heaters = state.nodes.filter(n => n.type === 'heater');
  const thermostats = state.nodes.filter(n => n.type === 'thermostat');
  if (heaters.length > 0 && thermostats.length === 0) {
    items.push({
      severity: 'warning',
      title: '🟠 發熱絲建議加裝溫控保護',
      desc: '偵測到發熱絲但未配置溫控器 (t°)。家電發熱電路（如吹風機）應串聯溫控開關以防止過熱起火。',
      nodeId: heaters[0].id
    });
  }

  const emiParts = state.nodes.filter(n => n.type === 'capacitor' || n.type === 'electrolytic_cap' || n.type === 'ground');
  if (emiParts.length > 0) {
    items.push({
      severity: 'info',
      title: `💡 濾波與接地支路說明 (${emiParts.length} 個元件)`,
      desc: '電容與接地 (GND) 主要負責濾除馬達火花雜訊 (EMI) 或穩壓濾波，不走主工作大電流。模擬時以紫色虛線獨立呈現。',
      nodeId: emiParts[0].id
    });
  }

  // 若完全無錯誤與警告，給予綠色通過卡
  const errorCount = items.filter(i => i.severity === 'error').length;
  const warnCount = items.filter(i => i.severity === 'warning').length;
  const infoCount = items.filter(i => i.severity === 'info').length;

  if (errorCount === 0 && warnCount === 0) {
    items.unshift({
      severity: 'ok',
      title: '🟢 電路結構健康！無短路或浮接異常',
      desc: `共檢測 ${state.nodes.length} 個元件、${state.edges.length} 條導線，所有接腳與安全規範皆通過離線檢查。`
    });
  }

  return { items, shortEdges, errorCount, warnCount, infoCount };
}

  function runOfflineDiagnostics() {
  if (App.engine.shouldUseDCSolver ? App.engine.shouldUseDCSolver() : (state.gradeMode === 'elementary' || App.engine.hasElementaryParts(state.nodes))) {
    return runElementaryDiagnostics();
  }
  return runAdvancedDiagnostics();
}

App.engine.runOfflineDiagnostics = runOfflineDiagnostics;
})(window.CircuitApp);
