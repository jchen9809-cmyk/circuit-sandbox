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
  if (!state.isSimulating && totalHiddenFaults > 0 && state.flags.showFaultEditor && !(App.isStudentEdition && App.isStudentEdition())) {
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

  // 檢查開關打開 / 不良導體 / LED 反接 / 通電沒電 / 偵探題線索
  if (batts.length > 0 && shortEdges.size === 0 && !sim.anyActiveLoad) {
    const openSw = state.nodes.find(n => (n.type === 'switch_knife' || n.type === 'switch') && !state.detachedNodeIds.has(n.id) && !state.simStates[n.id]?.closed);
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
        items.push({
          severity: 'info',
          title: `🪫 電池電壓下降到 ${inf.emf.toFixed(2)}V（並非完全 0V！）`,
          desc: '長時間通電讓電池內部化學物質消耗、內阻變大，雖然還測得到殘餘電壓，但已不足以點亮小燈泡囉！點「🔋 換新電池」試試看。',
          nodeId: lowBatt.id
        });
      }
    } else if (state.isSimulating && totalHiddenFaults > 0) {
      items.push({
        severity: 'info',
        title: '🕵️ 故障偵探線索：外觀正常卻沒亮！',
        desc: '接線看起來都正確，但裡面可能藏著故障（電池電力不足、燈絲燒斷或電線內部銅線斷裂）。快打開「🔬 X光透視」檢查每個元件和電線，或點電線量測電壓！'
      });
    }
  }

  const errorCount = items.filter(i => i.severity === 'error').length;
  const warnCount = items.filter(i => i.severity === 'warning').length;
  const infoCount = items.filter(i => i.severity === 'info').length;

  if (errorCount === 0 && warnCount === 0) {
    items.unshift({
      severity: 'ok',
      title: '🟢 電路檢查通過！接法很棒喔！',
      desc: sim.anyLoop
        ? '這是一個完整又安全的通路，快觀察燈泡亮度和電流流動方向吧！'
        : '接線沒有危險短路，按下「⚡ 啟動模擬」就能測試通電效果。'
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
    } else if (n.type === 'switch' && st.closed) {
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
      desc: '畫布中有 LED 指示燈但未配置限流電阻。實務接線時必須串聯電阻（如 1kΩ），否則過大電流會燒毀 LED。',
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
  if (state.gradeMode === 'elementary' || App.engine.hasElementaryParts(state.nodes)) {
    return runElementaryDiagnostics();
  }
  return runAdvancedDiagnostics();
}

App.engine.runOfflineDiagnostics = runOfflineDiagnostics;
})(window.CircuitApp);
