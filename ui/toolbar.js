/* ============================================================
   ui/toolbar.js — 頂部工具列、元件庫選單、檔案讀寫與應用程式啟動
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

function formatElapsedTime(totalMin) {
  const m = Math.max(0, Math.floor(totalMin || 0));
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function updateSimTimeUI() {
  const grp = document.getElementById('elem-time-group');
  if (!grp) return;
  const allowTime = !state.flags || state.flags.showTimeControls !== false;
  const hasBatt = state.nodes.some(n => (n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id));
  const isElem = App.engine.shouldUseDCSolver ? App.engine.shouldUseDCSolver() : (state.gradeMode === 'elementary' || state.profile === 'middle' || App.engine.hasElementaryParts(state.nodes));
  grp.classList.toggle('hidden', !(state.isSimulating && allowTime && isElem && hasBatt));
  if (!state.isSimulating || !allowTime || !isElem || !hasBatt) return;

  const clockEl = document.getElementById('sim-clock-pill');
  const rateBtn = document.getElementById('btn-sim-timerate');
  if (clockEl) {
    let vTag = '';
    if (state.simElapsedMin > 0 && state.simResult && state.simResult.activeLoads) {
      const normalBatts = state.nodes.filter(n => (n.type === 'battery_aa' || n.type === 'dc') && !state.detachedNodeIds.has(n.id) && n.fault !== 'dead');
      if (normalBatts.length) {
        const emfs = normalBatts.map(b => state.simResult.activeLoads.get(b.id)?.emf ?? 1.5);
        const minV = Math.min(...emfs);
        const maxV = Math.max(...emfs);
        vTag = (maxV - minV >= 0.03)
          ? `｜${minV.toFixed(2)}~${maxV.toFixed(2)}V`
          : `｜${minV.toFixed(2)}V`;
      }
    }
    clockEl.textContent = `⏱️ ${formatElapsedTime(state.simElapsedMin)}${vTag}`;
    clockEl.className = state.simTimeRate > 0 ? 'time-clock-pill running' : 'time-clock-pill';
  }
  if (rateBtn) {
    rateBtn.textContent = state.simTimeRate === 0 ? '⏩ 時間：靜止' : (state.simTimeRate === 10 ? '⏩ 快轉 10x' : '⏩ 極速 60x');
    rateBtn.className = state.simTimeRate > 0 ? 'mini-btn time-on' : 'mini-btn';
  }
}

function updateToolbarUI() {
  document.getElementById('btn-undo').disabled = state.historyIndex <= 0;
  document.getElementById('btn-redo').disabled = state.historyIndex >= state.history.length - 1;

  const modeMap = { select: 'tool-select', boxSelect: 'tool-box', connect: 'tool-connect', delete: 'tool-delete' };
  Object.entries(modeMap).forEach(([m, id]) => {
    document.getElementById(id).classList.toggle('active', state.mode === m);
  });

  App.dom.svgEl.classList.toggle('crosshair', !state.isSimulating && state.mode !== 'select');

  const lmMap = { curve: ['〰️', '軟線'], orthogonal: ['📐', '直角'], direct: ['📏', '直線'] };
  const [lmIcon, lmTxt] = lmMap[state.lineMode] || lmMap.orthogonal;
  document.getElementById('linemode-icon').textContent = lmIcon;
  document.getElementById('linemode-text').textContent = lmTxt;
  document.getElementById('connecting-badge').classList.toggle('hidden', !(state.mode === 'connect' && state.connectingFrom && !state.isSimulating));

  const selBar = document.getElementById('selection-bar');
  const matPicker = document.getElementById('sel-material-picker');
  const faultBtn = document.getElementById('btn-toggle-fault');
  const rotBtn = document.getElementById('btn-rotate-sel');
  const dupBtn = document.getElementById('btn-dup-sel');

  if (!state.isSimulating && state.mode === 'select' && (state.selectedIds.size > 0 || state.selectedEdgeId)) {
    selBar.classList.remove('hidden');
    if (state.selectedEdgeId) {
      const selEdge = state.edges.find(e => e.id === state.selectedEdgeId);
      if (!selEdge) {
        state.selectedEdgeId = null;
        selBar.classList.add('hidden');
      } else {
        document.getElementById('selection-count').textContent = '已選取 1 條電線';
        if (matPicker) matPicker.classList.add('hidden');
        if (rotBtn) rotBtn.classList.add('hidden');
        if (dupBtn) dupBtn.classList.add('hidden');
        const allowFault = (!state.flags || state.flags.showFaultEditor !== false);
        if (faultBtn) {
          if (!allowFault) {
            faultBtn.classList.add('hidden');
          } else {
            const isBroken = selEdge.fault === 'broken';
            faultBtn.classList.remove('hidden');
          faultBtn.className = isBroken ? 'btn btn-fault active' : 'btn btn-fault';
            faultBtn.textContent = isBroken ? '🕵️ 隱藏故障：內部斷裂中' : '🕵️ 設為內部斷裂';
          }
        }
      }
    } else {
      document.getElementById('selection-count').textContent = `已選取 ${state.selectedIds.size} 個元件`;
      if (rotBtn) rotBtn.classList.remove('hidden');
      if (dupBtn) dupBtn.classList.remove('hidden');
      const onlyId = state.selectedIds.size === 1 ? [...state.selectedIds][0] : null;
      const selNode = onlyId ? state.nodes.find(n => n.id === onlyId) : null;
      if (matPicker) {
        if (selNode && selNode.type === 'material_probe') {
          matPicker.classList.remove('hidden');
          matPicker.value = selNode.materialId || 'iron_ruler';
        } else {
          matPicker.classList.add('hidden');
        }
      }
      const allowFaultN = (!state.flags || state.flags.showFaultEditor !== false);
      if (faultBtn) {
        if (!allowFaultN) {
          faultBtn.classList.add('hidden');
        } else if (selNode && (selNode.type === 'battery_aa' || selNode.type === 'dc')) {
          const isDead = selNode.fault === 'dead';
          faultBtn.classList.remove('hidden');
          faultBtn.className = isDead ? 'btn btn-fault active' : 'btn btn-fault';
          faultBtn.textContent = isDead ? '🕵️ 隱藏故障：低電量殘壓' : '🕵️ 設為電力不足';
        } else if (selNode && selNode.type === 'bulb_tungsten') {
          const isBurned = selNode.fault === 'burned';
          faultBtn.classList.remove('hidden');
          faultBtn.className = isBurned ? 'btn btn-fault active' : 'btn btn-fault';
          faultBtn.textContent = isBurned ? '🕵️ 隱藏故障：燈絲燒斷中' : '🕵️ 設為燈絲燒斷';
        } else {
          faultBtn.classList.add('hidden');
        }
      }
    }
  } else {
    selBar.classList.add('hidden');
    if (matPicker) matPicker.classList.add('hidden');
    if (faultBtn) faultBtn.classList.add('hidden');
  }

  document.getElementById('edit-tools-group').classList.toggle('hidden', state.isSimulating);
  document.getElementById('sim-banner-inline').classList.toggle('hidden', !state.isSimulating);
  document.getElementById('sim-control-bar').classList.toggle('hidden', !state.isSimulating);

  const simBtn = document.getElementById('btn-toggle-sim');
  document.getElementById('btn-sim-label').textContent = state.isSimulating ? '✏️ 返回編輯' : '⚡ 啟動模擬';
  simBtn.className = state.isSimulating ? 'btn btn-dark' : 'btn btn-amber';

  const isElem = state.gradeMode === 'elementary';
  const advPhase = document.getElementById('adv-phase-group');
  const emiBtn = document.getElementById('btn-sim-emi');
  const detachBtn = document.getElementById('btn-sim-detach');
  const predictBtn = document.getElementById('btn-sim-predict');
  const rainbowBtn = document.getElementById('btn-sim-rainbow');
  const predictBanner = document.getElementById('predict-banner');

  if (advPhase) advPhase.classList.toggle('hidden', isElem);
  const f = state.flags || {};
  const camGrp = document.getElementById('cam-3d-group');
  if (camGrp) camGrp.classList.toggle('hidden', f.show3D === false);
  const btn3d = document.getElementById('btn-toggle-3d');
  if (btn3d) {
    btn3d.textContent = state.view3d ? '🧊 真 3D' : '📐 2D 平面';
    btn3d.className = state.view3d ? 'cam-btn active' : 'cam-btn';
  }
  if (emiBtn) emiBtn.classList.toggle('hidden', isElem);
  const xrayBtn = document.getElementById('btn-sim-xray');
  if (xrayBtn) {
    xrayBtn.classList.toggle('hidden', f.showXray === false);
    xrayBtn.textContent = state.xrayMode ? '🔬 X光：開(點元件/電線)' : '🔬 X光透視';
    xrayBtn.className = state.xrayMode ? 'mini-btn xray-on' : 'mini-btn';
  }
  const wmXrayBtn = document.getElementById('btn-wm-xray');
  if (wmXrayBtn) wmXrayBtn.classList.toggle('hidden', f.showXray === false);
  if (detachBtn) {
    detachBtn.classList.toggle('hidden', f.showDetach === false);
    detachBtn.textContent = state.detachMode ? '✂️ 快拆：開(點元件拔除)' : '✂️ 快拆：關';
    detachBtn.className = state.detachMode ? 'mini-btn detach-on' : 'mini-btn';
  }
  updateSimTimeUI();
  if (predictBtn) {
    predictBtn.classList.toggle('hidden', f.showPredict === false);
    predictBtn.textContent = state.predictMask ? '✨ 揭曉結果' : '🙈 預測遮罩';
    predictBtn.className = state.predictMask ? 'mini-btn predict-on' : 'mini-btn';
  }
  if (rainbowBtn) {
    rainbowBtn.classList.toggle('hidden', f.showRainbow === false);
    rainbowBtn.className = state.rainbowPaths ? 'mini-btn rainbow-on' : 'mini-btn';
  }
  if (predictBanner) {
    predictBanner.classList.toggle('hidden', !(state.isSimulating && state.predictMask));
  }

  if (state.isSimulating && state.simResult) {
    const stEl = document.getElementById('sim-status-text');
    stEl.textContent = state.simResult.statusText;
    stEl.className = state.diagReport.shortEdges.size > 0 ? 'sim-status-pill short' : 'sim-status-pill';

    const xcNode = state.nodes.find(n => n.type === 'xc_2310');
    const thermoNode = state.nodes.find(n => n.type === 'thermostat');
    const hdCtrl = document.getElementById('sim-hairdryer-controls');
    if (xcNode || thermoNode) {
      hdCtrl.classList.remove('hidden');
      const gear = xcNode ? (state.simStates[xcNode.id]?.gear ?? 2) : -1;
      document.querySelectorAll('.gear-btn').forEach(b => {
        const g = Number(b.dataset.gear);
        b.classList.toggle('hidden', !xcNode);
        b.className = `mini-btn gear-btn ${!xcNode ? 'hidden' : ''} ${g === gear ? 'amber' : ''}`;
      });
      const tBtn = document.getElementById('btn-sim-thermo');
      tBtn.classList.toggle('hidden', !thermoNode);
      if (thermoNode) {
        const closed = state.simStates[thermoNode.id]?.closed !== false;
        tBtn.textContent = closed ? '🌡️ 溫控：正常(點此跳脫)' : '🚨 溫控已跳脫(點此復歸)';
        tBtn.className = `mini-btn ${closed ? 'emerald' : 'danger'}`;
      }
    } else {
      hdCtrl.classList.add('hidden');
    }
  }
}

// ============================================================
function renderCompMenu() {
  const container = document.getElementById('menu-comp');
  const expandAll = state.gradeMode === 'elementary' && state.profile !== 'middle';
  let html = `
    <div class="comp-menu-head">
      <div class="comp-menu-title"><span>🧩 元件庫</span><span class="comp-menu-tip">可連續點選</span></div>
      <button id="btn-close-comp-menu" class="comp-menu-close" title="關閉元件庫">✖</button>
    </div>`;
  App.data.CATEGORIES.forEach(cat => {
    const isOpen = expandAll || state.openCategory === cat.id;
    html += `
      <div class="cat-box">
        <button data-cat="${cat.id}" class="cat-header">
          <span>${cat.title}</span>
          ${expandAll ? '' : `<span style="font-size:11px;color:#94a3b8;">${isOpen ? '▼' : '▶'}</span>`}
        </button>
        ${isOpen ? `
          <div class="cat-grid">
            ${cat.keys.map(k => {
              const c = App.data.COMPONENT_DEF[k];
              const dim = Math.max(c.width, c.height, 60) + 26;
              const off = dim / 2;
              return `
                <button data-add="${k}" class="comp-card">
                  <svg viewBox="-${off} -${off} ${dim} ${dim}">${c.render()}</svg>
                  <span>${c.label}</span>
                </button>`;
            }).join('')}
          </div>` : ''}
      </div>`;
  });
  container.innerHTML = html;

  const closeBtn = document.getElementById('btn-close-comp-menu');
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.add('hidden');
    });
  }
  if (!expandAll) {
    container.querySelectorAll('.cat-header').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.openCategory = state.openCategory === btn.dataset.cat ? null : btn.dataset.cat;
        renderCompMenu();
      });
    });
  }
  container.querySelectorAll('.comp-card').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      addComponent(btn.dataset.add);
    });
  });
}

let nodeUidSeq = 1;
function genNodeId() {
  return `node_${Date.now()}_${nodeUidSeq++}`;
}

function findFreeSpawnPos(baseX, baseY) {
  const isOccupied = (x, y) => state.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 62);
  if (!isOccupied(baseX, baseY)) return { x: baseX, y: baseY };
  // 依序向右／向下智慧錯開排列（每次間隔 100px，避免連續新增時重疊在同一個點上）
  const stepX = 100, stepY = 100;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 5; col++) {
      const cx = baseX + col * stepX;
      const cy = baseY + row * stepY;
      if (!isOccupied(cx, cy)) return { x: cx, y: cy };
    }
  }
  // 後備螺旋錯位
  for (let k = 1; k <= 24; k++) {
    const cx = baseX + (k % 5) * 40;
    const cy = baseY + Math.floor(k / 5) * 40;
    if (!isOccupied(cx, cy)) return { x: cx, y: cy };
  }
  return { x: baseX + 40, y: baseY + 40 };
}

function addComponent(type) {
  if (state.isSimulating) App.render.toggleSimulation();
  const rect = App.dom.svgEl.getBoundingClientRect();
  // 若左側元件庫正展開且螢幕寬度充足，自動將生成基準點偏移至未被面板遮擋的右側空曠畫布中央
  const compMenu = document.getElementById('menu-comp');
  let safeLeft = 0;
  if (compMenu && !compMenu.classList.contains('hidden') && rect.width > 640) {
    const mRect = compMenu.getBoundingClientRect();
    safeLeft = Math.min(rect.width * 0.48, Math.max(0, mRect.right - rect.left + 20));
  }
  const screenCx = safeLeft + (rect.width - safeLeft) * 0.42;
  const screenCy = rect.height * 0.42;
  const baseX = Math.round(((screenCx - state.pan.x) / state.zoom) / 20) * 20;
  const baseY = Math.round(((screenCy - state.pan.y) / state.zoom) / 20) * 20;
  const pos = findFreeSpawnPos(baseX, baseY);

  const id = genNodeId();
  state.nodes.push({ id, type, x: pos.x, y: pos.y, rotation: 0 });
  state.selectedIds = new Set([id]);
  state.selectedEdgeId = null;
  state.mode = 'select';
  // V4.7.6 常駐式連續點選：刻意不關閉元件庫，方便連續拿取多個元件（點空白畫布或右上角 ✖ 才關）
  App.engine.pushHistory();
  App.render.renderAll();
  const def = App.data.COMPONENT_DEF[type];
  App.engine.showToast(`➕ 已放置「${def ? def.label : type}」（可繼續點選其他元件）`);
}

function duplicateSelected() {
  if (state.isSimulating || !state.selectedIds.size) return;
  const selNodes = state.nodes.filter(n => state.selectedIds.has(n.id));
  if (!selNodes.length) return;

  // 尋找不與現有元件重疊的複製偏移量（連續按複製會自動斜向整齊排開）
  let offX = 40, offY = 40;
  for (let step = 1; step <= 10; step++) {
    const tx = step * 40, ty = step * 40;
    const clash = selNodes.some(sn =>
      state.nodes.some(en => Math.hypot(en.x - (sn.x + tx), en.y - (sn.y + ty)) < 26)
    );
    if (!clash) { offX = tx; offY = ty; break; }
  }

  const idMap = new Map();
  const newNodeIds = [];
  selNodes.forEach(sn => {
    const newId = genNodeId();
    idMap.set(sn.id, newId);
    newNodeIds.push(newId);
    const clone = JSON.parse(JSON.stringify(sn));
    clone.id = newId;
    clone.x = Math.round((sn.x + offX) / 20) * 20;
    clone.y = Math.round((sn.y + offY) / 20) * 20;
    state.nodes.push(clone);
  });

  // 同步複製框選群組內部的導線
  let edgeSeq = 1;
  state.edges.forEach(ed => {
    if (idMap.has(ed.from) && idMap.has(ed.to)) {
      const eClone = JSON.parse(JSON.stringify(ed));
      eClone.id = `edge_${Date.now()}_${edgeSeq++}`;
      eClone.from = idMap.get(ed.from);
      eClone.to = idMap.get(ed.to);
      if (Array.isArray(eClone.waypoints)) {
        eClone.waypoints = eClone.waypoints.map(wp => ({ x: wp.x + offX, y: wp.y + offY }));
      }
      state.edges.push(eClone);
    }
  });

  state.selectedEdgeId = null;
  state.selectedIds = new Set(newNodeIds);
  App.engine.pushHistory();
  App.render.renderAll();
  App.engine.showToast(`📄 已複製 ${newNodeIds.length} 個元件`);
}

function rotateSelected() {
  if (!state.selectedIds.size) return;
  if (state.selectedIds.size === 1) {
    const id = [...state.selectedIds][0];
    const n = state.nodes.find(x => x.id === id);
    if (n) n.rotation = ((n.rotation || 0) + 90) % 360;
  } else {
    const sel = state.nodes.filter(n => state.selectedIds.has(n.id));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    sel.forEach(n => {
      minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
    });
    const cx = Math.round(((minX + maxX) / 2) / 20) * 20;
    const cy = Math.round(((minY + maxY) / 2) / 20) * 20;
    sel.forEach(n => {
      const nx = cx - (n.y - cy);
      const ny = cy + (n.x - cx);
      n.x = nx; n.y = ny;
      n.rotation = ((n.rotation || 0) + 90) % 360;
    });
    state.edges.forEach(e => {
      if (state.selectedIds.has(e.from) && state.selectedIds.has(e.to) && e.waypoints && e.waypoints.length) {
        e.waypoints = e.waypoints.map(wp => ({ x: cx - (wp.y - cy), y: cy + (wp.x - cx) }));
      }
    });
  }
  App.engine.pushHistory();
  App.render.renderAll();
}

function deleteSelected() {
  if (state.selectedEdgeId) {
    state.edges = state.edges.filter(e => e.id !== state.selectedEdgeId);
    state.selectedEdgeId = null;
    App.engine.pushHistory();
    App.render.renderAll();
    return;
  }
  if (!state.selectedIds.size) return;
  state.nodes = state.nodes.filter(n => !state.selectedIds.has(n.id));
  state.edges = state.edges.filter(e => !state.selectedIds.has(e.from) && !state.selectedIds.has(e.to));
  state.selectedIds.clear();
  App.engine.pushHistory();
  App.render.renderAll();
}

function toggleSelectedFault() {
  if (state.isSimulating) return;
  if ((state.flags && state.flags.showFaultEditor === false)) return;
  if (state.selectedEdgeId) {
    const edge = state.edges.find(e => e.id === state.selectedEdgeId);
    if (!edge) return;
    if (edge.fault === 'broken') {
      delete edge.fault;
      App.engine.showToast('✅ 已恢復電線正常導通');
    } else {
      edge.fault = 'broken';
      App.engine.showToast('🕵️ 已設為「電線內部斷裂」（模擬時外觀正常，不破梗！）');
    }
    App.engine.pushHistory();
    App.render.renderAll();
    return;
  }
  if (state.selectedIds.size !== 1) return;
  const onlyId = [...state.selectedIds][0];
  const node = state.nodes.find(n => n.id === onlyId);
  if (!node) return;
  if (node.type === 'battery_aa' || node.type === 'dc') {
    if (node.fault === 'dead') {
      delete node.fault;
      App.engine.showToast('✅ 已恢復電池滿電狀態 (1.50V)');
    } else {
      node.fault = 'dead';
      App.engine.showToast('🕵️ 已設為「電池電力不足」（模擬時外觀正常，殘壓 0.55V 點不亮燈泡！）');
    }
  } else if (node.type === 'bulb_tungsten') {
    if (node.fault === 'burned') {
      delete node.fault;
      App.engine.showToast('✅ 已恢復小燈泡鎢絲正常');
    } else {
      node.fault = 'burned';
      App.engine.showToast('🕵️ 已設為「隱藏燈絲燒斷」（模擬時外觀正常，需用 X 光透視發現！）');
    }
  } else {
    return;
  }
  App.engine.pushHistory();
  App.render.renderAll();
}

  function closeAllMenus() {
    const mf = document.getElementById('menu-file');
    const mc = document.getElementById('menu-comp');
    const mt = document.getElementById('menu-templates');
    if (mf) mf.classList.add('hidden');
    if (mc) mc.classList.add('hidden');
    if (mt) mt.classList.add('hidden');
  }

  function bindToolbarEvents() {
    // ============================================================
    document.getElementById('btn-menu-file').addEventListener('click', (e) => {
      e.stopPropagation();
      const mc = document.getElementById('menu-comp'); if (mc) mc.classList.add('hidden');
      const mt = document.getElementById('menu-templates'); if (mt) mt.classList.add('hidden');
      document.getElementById('menu-file').classList.toggle('hidden');
    });
    document.getElementById('btn-menu-comp').addEventListener('click', (e) => {
      e.stopPropagation();
      const mf = document.getElementById('menu-file'); if (mf) mf.classList.add('hidden');
      const mt = document.getElementById('menu-templates'); if (mt) mt.classList.add('hidden');
      document.getElementById('menu-comp').classList.toggle('hidden');
    });
    const btnTplMenu = document.getElementById('btn-menu-templates');
    if (btnTplMenu) {
      btnTplMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const mf = document.getElementById('menu-file'); if (mf) mf.classList.add('hidden');
        const mc = document.getElementById('menu-comp'); if (mc) mc.classList.add('hidden');
        const mt = document.getElementById('menu-templates');
        if (mt) {
          if (mt.classList.contains('hidden') && App.ui.renderTemplateMenu) {
            App.ui.renderTemplateMenu();
          }
          mt.classList.toggle('hidden');
        }
      });
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-anchor')) closeAllMenus();
    });


    document.getElementById('act-new').addEventListener('click', () => {
      closeAllMenus();
      if (state.nodes.length > 0) document.getElementById('confirm-modal').classList.remove('hidden');
      else App.engine.showToast('📄 目前已經是空白畫布');
    });
    document.getElementById('btn-confirm-cancel').addEventListener('click', () => document.getElementById('confirm-modal').classList.add('hidden'));
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      document.getElementById('confirm-modal').classList.add('hidden');
      if (state.isSimulating) App.render.toggleSimulation();
      App.engine.resetHistory([], []);
      state.pan = { x: 0, y: 0 }; state.zoom = 1;
      App.render.renderAll();
      App.engine.showToast('📄 已開啟新畫布');
    });

    document.getElementById('act-open').addEventListener('click', () => {
      closeAllMenus();
      document.getElementById('file-input').click();
    });
    document.getElementById('file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          if (data && Array.isArray(data.nodes) && Array.isArray(data.edges)) {
            if (state.isSimulating) App.render.toggleSimulation();
            App.engine.resetHistory(data.nodes, data.edges);
            App.data.fitView(); App.render.renderAll();
            App.engine.showToast(`📂 已載入並自動鎖定接腳：${file.name}`);
          } else {
            App.engine.showToast('❌ JSON 格式不符，無法讀取', true);
          }
        } catch (err) {
          App.engine.showToast(`❌ 讀取失敗：${err.message}`, true);
        } finally { e.target.value = ''; }
      };
      reader.readAsText(file);
    });

    document.getElementById('act-save').addEventListener('click', () => {
      closeAllMenus();
      if (!state.nodes.length) return App.engine.showToast('⚠️ 畫布上沒有元件可儲存', true);
      const blob = new Blob([JSON.stringify({ nodes: state.nodes, edges: state.edges }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `電路圖_${Date.now()}.json`; a.click();
      URL.revokeObjectURL(url);
      App.engine.showToast('💾 電路圖 JSON 已下載！');
    });


    const setMode = (m) => {
      state.mode = m; state.connectingFrom = null; state.waypoints = []; state.livePos = null;
      if (m !== 'select') { state.selectedIds.clear(); state.selectedEdgeId = null; }
      App.render.renderAll();
    };
    document.getElementById('tool-select').addEventListener('click', () => setMode('select'));
    document.getElementById('tool-box').addEventListener('click', () => setMode('boxSelect'));
    document.getElementById('tool-connect').addEventListener('click', () => setMode('connect'));
    document.getElementById('tool-delete').addEventListener('click', () => setMode('delete'));
    document.getElementById('tool-linemode').addEventListener('click', () => {
      const order = ['curve', 'orthogonal', 'direct'];
      state.lineMode = order[(order.indexOf(state.lineMode) + 1) % order.length];
      setMode('connect');
    });
    document.getElementById('btn-cancel-wire').addEventListener('click', () => {
      state.connectingFrom = null; state.waypoints = []; state.livePos = null; App.render.renderAll();
    });
    document.getElementById('btn-undo').addEventListener('click', App.engine.undo);
    document.getElementById('btn-redo').addEventListener('click', App.engine.redo);
    const bFault = document.getElementById('btn-toggle-fault');
    if (bFault) bFault.addEventListener('click', toggleSelectedFault);
    const bDup = document.getElementById('btn-dup-sel');
    if (bDup) bDup.addEventListener('click', duplicateSelected);
    document.getElementById('btn-rotate-sel').addEventListener('click', rotateSelected);
    document.getElementById('btn-delete-sel').addEventListener('click', deleteSelected);
    document.getElementById('btn-clear-sel').addEventListener('click', () => { state.selectedIds.clear(); state.selectedEdgeId = null; App.render.renderAll(); });

    document.getElementById('btn-zoom-in').addEventListener('click', () => {
      if (state.view3d && App.render.zoom3D) App.render.zoom3D(1.2);
      else { state.zoom = Math.min(4, state.zoom * 1.2); App.render.updateViewportTransform(); }
    });
    document.getElementById('btn-zoom-out').addEventListener('click', () => {
      if (state.view3d && App.render.zoom3D) App.render.zoom3D(1 / 1.2);
      else { state.zoom = Math.max(0.25, state.zoom * 0.8); App.render.updateViewportTransform(); }
    });
    document.getElementById('btn-zoom-reset').addEventListener('click', () => {
      if (state.view3d && App.render.reset3DZoom) App.render.reset3DZoom();
      else { App.data.fitView(); App.render.updateViewportTransform(); }
    });

    // 離線診斷抽屜開關
    document.getElementById('btn-toggle-diag').addEventListener('click', () => { closeAllMenus(); App.ui.toggleDiagDrawer(); });
    document.getElementById('btn-diag-close').addEventListener('click', () => App.ui.toggleDiagDrawer(false));
    document.getElementById('btn-diag-rescan').addEventListener('click', () => {
      App.render.renderAll();
      App.engine.showToast('🩺 已完成離線電路規則掃描！');
    });

    // 模擬控制
    document.getElementById('btn-toggle-sim').addEventListener('click', App.render.toggleSimulation);
    document.querySelectorAll('.phase-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.acPhaseMode = btn.dataset.phase;
        document.querySelectorAll('.phase-btn').forEach(b => b.classList.toggle('active', b === btn));
        App.render.renderAll();
      });
    });
    document.getElementById('btn-sim-pause').addEventListener('click', (e) => {
      state.simPaused = !state.simPaused;
      e.currentTarget.textContent = state.simPaused ? '▶️ 播放' : '⏸️ 暫停';
    });
    document.getElementById('btn-sim-speed').addEventListener('click', (e) => {
      state.simSpeed = state.simSpeed === 'normal' ? 'slow' : 'normal';
      e.currentTarget.textContent = state.simSpeed === 'slow' ? '🐢 慢速' : '🐇 正常速度';
    });
    document.getElementById('btn-sim-emi').addEventListener('click', (e) => {
      state.showEmiLayer = !state.showEmiLayer;
      e.currentTarget.textContent = `✨ EMI 濾波層：${state.showEmiLayer ? '開' : '關'}`;
      e.currentTarget.className = state.showEmiLayer ? 'mini-btn purple' : 'mini-btn';
      App.render.renderAll();
    });
    document.querySelectorAll('.gear-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const xcNode = state.nodes.find(n => n.type === 'xc_2310');
        if (!xcNode) return;
        state.simStates[xcNode.id] = { ...(state.simStates[xcNode.id] || {}), gear: Number(btn.dataset.gear) };
        App.render.renderAll();
      });
    });
    document.getElementById('btn-sim-thermo').addEventListener('click', () => {
      const thermoNode = state.nodes.find(n => n.type === 'thermostat');
      if (!thermoNode) return;
      const curClosed = state.simStates[thermoNode.id]?.closed !== false;
      state.simStates[thermoNode.id] = { ...(state.simStates[thermoNode.id] || {}), closed: !curClosed };
      App.render.renderAll();
    });


    // V4.0 雙模式與實物/符號切換

    const bReal = document.getElementById('btn-vis-real');
    const bSym = document.getElementById('btn-vis-sym');
    if (bReal) bReal.addEventListener('click', () => setVisualStyle('realistic'));
    if (bSym) bSym.addEventListener('click', () => setVisualStyle('symbol'));

    // 國小範本按鈕
    const bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bindClick('tpl-elem-basic', App.data.loadElemBasicTemplate);
    bindClick('tpl-elem-cond', App.data.loadElemCondTemplate);
    bindClick('tpl-elem-bulb-series', App.data.loadElemBulbSeriesTemplate);
    bindClick('tpl-elem-bulb-parallel', App.data.loadElemBulbParallelTemplate);
    bindClick('tpl-elem-compare', App.data.loadElemCompareTemplate);
    bindClick('tpl-elem-batt-series', App.data.loadElemBattSeriesTemplate);
    bindClick('btn-launch-blank', () => {
      state.hideEmptyGuide = true;
      App.render.renderAll();
      document.getElementById('menu-comp').classList.remove('hidden');
      App.engine.showToast('✨ 已開啟空白實驗桌，點選元件就能開始接線！');
    });
    bindClick('btn-close-wm', () => inspectWire(null));

    // 導電測試物材質下拉選單
    const matPicker = document.getElementById('sel-material-picker');
    if (matPicker && App.data.MATERIALS) {
      matPicker.innerHTML = App.data.MATERIALS.map(m => `<option value="${m.id}">${m.name} (${m.conductor ? '導體' : '絕緣'})</option>`).join('');
      matPicker.addEventListener('change', () => {
        const onlyId = state.selectedIds.size === 1 ? [...state.selectedIds][0] : null;
        const n = onlyId ? state.nodes.find(x => x.id === onlyId) : null;
        if (n && n.type === 'material_probe') {
          n.materialId = matPicker.value;
          App.engine.pushHistory();
          App.render.renderAll();
        }
      });
    }

    // 模擬中三神器 + 2.5D 傾斜滑桿
    bindClick('btn-wm-xray', () => {
      if (state.inspectedEdgeId && App.render.openWireXray) {
        App.render.openWireXray(state.inspectedEdgeId);
      }
    });
    bindClick('btn-sim-timerate', () => {
      const order = [0, 10, 60];
      state.simTimeRate = order[(order.indexOf(state.simTimeRate) + 1) % order.length];
      updateSimTimeUI();
      const msg = state.simTimeRate === 0
        ? '⏸️ 通電時間已靜止（電池電量保持目前狀態）'
        : `⏩ 已啟動通電快轉 ${state.simTimeRate}x（每秒＝${state.simTimeRate} 分鐘），觀察電壓與燈泡變化！`;
      App.engine.showToast(msg);
    });
    bindClick('btn-sim-jump1h', () => {
      if (!state.isSimulating || !App.engine.advanceBatteryDischarge) return;
      state.simResult = App.engine.advanceBatteryDischarge(60);
      App.render.renderAll();
      App.engine.showToast(`⏭️ 已快轉 1 小時（累積通電 ${formatElapsedTime(state.simElapsedMin)}）`);
    });
    bindClick('btn-sim-reset-batt', () => {
      if (!App.engine.resetBatteryDischarge) return;
      App.engine.resetBatteryDischarge();
      state.simTimeRate = 0;
      App.render.renderAll();
      App.engine.showToast('🔋 已換上全新滿電電池（1.50V）並歸零通電時間！');
    });
    bindClick('btn-sim-xray', () => {
      state.xrayMode = !state.xrayMode;
      if (state.xrayMode) state.detachMode = false;
      App.render.renderAll();
      App.engine.showToast(state.xrayMode ? '🔬 X 光透視開啟：點任一國小元件或「電線」都能照出內部！' : '🔬 已關閉 X 光透視模式');
    });
    bindClick('btn-close-xray', () => App.render.closeXray && App.render.closeXray());
    bindClick('xray-backdrop', () => App.render.closeXray && App.render.closeXray());
    bindClick('btn-sim-detach', () => {
      state.detachMode = !state.detachMode;
      if (state.detachMode) state.xrayMode = false;
      App.render.renderAll();
      App.engine.showToast(state.detachMode ? '✂️ 快拆模式開啟：點任一元件或電線即可暫時拔除' : '✂️ 已關閉快拆模式');
    });
    const togglePredict = () => {
      state.predictMask = !state.predictMask;
      App.render.renderAll();
    };
    bindClick('btn-sim-predict', togglePredict);
    bindClick('btn-reveal-predict', togglePredict);
    bindClick('btn-sim-rainbow', () => {
      state.rainbowPaths = !state.rainbowPaths;
      App.render.renderAll();
      App.engine.showToast(state.rainbowPaths ? '🌈 通路透視已開啟：數數看有幾種顏色！' : '🌈 已關閉通路透視');
    });
    bindClick('btn-toggle-3d', () => {
      App.render.set3DMode(!state.view3d);
      App.render.renderAll();
      App.engine.showToast(state.view3d ? '🧊 已切換至真 3D 互動實驗桌' : '📐 已切換回 2D 平面模擬');
    });
    bindClick('btn-cam-iso', () => { if (!state.view3d) App.render.set3DMode(true); App.render.setCameraPreset('iso'); });
    bindClick('btn-cam-side', () => { if (!state.view3d) App.render.set3DMode(true); App.render.setCameraPreset('side'); });
    bindClick('btn-cam-top', () => { if (!state.view3d) App.render.set3DMode(true); App.render.setCameraPreset('top'); });
    bindClick('btn-cam-spin', () => {
      if (!state.view3d) App.render.set3DMode(true);
      const on = App.render.toggleAutoSpin();
      const b = document.getElementById('btn-cam-spin');
      if (b) b.className = on ? 'cam-btn active' : 'cam-btn';
    });

    window.addEventListener('keydown', (e) => {
      const inTypingField = Boolean(e.target && e.target.closest && e.target.closest('input, textarea, select'));
      if (e.key === 'Escape') {
        if ((state.xrayNodeId || state.xrayEdgeId) && App.render.closeXray) { App.render.closeXray(); return; }
        if (state.settingsOpen && App.ui.toggleSettingsDrawer) { App.ui.toggleSettingsDrawer(false); return; }
        if (state.diagOpen && App.ui.toggleDiagDrawer) { App.ui.toggleDiagDrawer(false); return; }
        state.connectingFrom = null; state.waypoints = []; state.livePos = null;
        closeAllMenus(); App.render.renderAll();
        return;
      }
      if (inTypingField) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (state.isSimulating) return;
        e.preventDefault(); if (e.shiftKey) App.engine.redo(); else App.engine.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (state.isSimulating) return;
        e.preventDefault(); App.engine.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (state.isSimulating || !state.selectedIds.size) return;
        e.preventDefault(); duplicateSelected();
      } else if (!state.isSimulating && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (state.selectedIds.size > 0 || state.selectedEdgeId) {
          e.preventDefault();
          deleteSelected();
        }
      } else if (!state.isSimulating && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'r') {
        if (state.selectedIds.size > 0) {
          e.preventDefault();
          rotateSelected();
        }
      }
    });
  }


  function setGradeMode(mode, silent = false) {
    state.gradeMode = mode === 'advanced' ? 'advanced' : 'elementary';
    const isElem = state.gradeMode === 'elementary';
    if (state.profile === 'middle' && isElem && App.data.CATEGORIES_MID) {
      App.data.CATEGORIES = App.data.CATEGORIES_MID;
    } else {
      App.data.CATEGORIES = isElem ? App.data.CATEGORIES_ELEM : App.data.CATEGORIES_ADV;
    }
    state.openCategory = App.data.CATEGORIES[0] ? App.data.CATEGORIES[0].id : null;
    if (isElem) {
      if (state.profile !== 'middle') state.lineMode = 'curve';
    } else {
      state.lineMode = 'orthogonal';
      App.render.set25DMode(false);
    }

    const visPill = document.getElementById('visual-style-pill');
    const diagLbl = document.getElementById('btn-diag-label');
    const diagTitle = document.getElementById('diag-drawer-title');
    if (visPill) visPill.classList.toggle('hidden', !isElem);
    if (diagLbl) diagLbl.textContent = isElem ? '小醫生' : '離線診斷';
    if (diagTitle) diagTitle.textContent = isElem ? '🩺 電路小醫生' : '🩺 離線電路規則診斷';

    renderCompMenu();
    if (App.ui.renderTemplateMenu) App.ui.renderTemplateMenu();
    if (!silent) {
      state.profile = isElem ? (state.profile === 'middle' ? 'middle' : 'elementary') : 'advanced';
      if (App.ui.renderTemplateMenu) App.ui.renderTemplateMenu();
      if (state.settingsOpen && App.ui.renderSettingsDrawer) App.ui.renderSettingsDrawer();
      App.render.renderAll();
      App.engine.showToast(isElem ? '🌱 已切換至「國小探索模式」' : '📐 已切換至「大學電路模式」');
    }
  }

  function syncVisualStyleButtons() {
    const bReal = document.getElementById('btn-vis-real');
    const bSym = document.getElementById('btn-vis-sym');
    if (bReal) bReal.className = `mode-pill-btn ${state.visualStyle === 'realistic' ? 'active-vis' : ''}`;
    if (bSym) bSym.className = `mode-pill-btn ${state.visualStyle === 'symbol' ? 'active-vis' : ''}`;
  }

  function setVisualStyle(style) {
    state.visualStyle = style === 'symbol' ? 'symbol' : 'realistic';
    syncVisualStyleButtons();
    renderCompMenu();
    App.render.renderAll();
    App.engine.showToast(state.visualStyle === 'realistic' ? '🧸 已切換為實物造型' : '📐 已切換為標準電路符號');
  }



  function inspectWire(edgeId) {
    state.inspectedEdgeId = edgeId || null;
    renderWireMeterCard();
    App.render.renderAll();
  }

  function renderWireMeterCard() {
    const card = document.getElementById('wire-meter-card');
    if (!card) return;
    if (!state.isSimulating || !state.inspectedEdgeId || state.predictMask) {
      card.classList.add('hidden');
      const badge = document.getElementById('desk-badge');
      if (badge && state.view3d) badge.classList.remove('hidden');
      return;
    }

    const edge = state.edges.find(e => e.id === state.inspectedEdgeId);
    if (!edge) {
      state.inspectedEdgeId = null;
      card.classList.add('hidden');
      return;
    }

    card.classList.remove('hidden');
    applyWireMeterTransform();
    const badge = document.getElementById('desk-badge');
    if (badge) badge.classList.add('hidden');

    const isDetached = state.detachedEdgeIds.has(edge.id) || state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to);
    const metrics = (!isDetached && state.simResult && state.simResult.wireMetrics)
      ? state.simResult.wireMetrics.get(edge.id)
      : null;

    const nFrom = state.nodes.find(n => n.id === edge.from);
    const nTo = state.nodes.find(n => n.id === edge.to);
    const lFrom = nFrom && App.data.COMPONENT_DEF[nFrom.type] ? App.data.COMPONENT_DEF[nFrom.type].label : '元件';
    const lTo = nTo && App.data.COMPONENT_DEF[nTo.type] ? App.data.COMPONENT_DEF[nTo.type].label : '元件';

    const curEl = document.getElementById('wm-current');
    const maEl = document.getElementById('wm-current-ma');
    const barEl = document.getElementById('wm-bar');
    const voltEl = document.getElementById('wm-voltage');
    const flowEl = document.getElementById('wm-flow');

    if (isDetached) {
      curEl.textContent = '0.00 A';
      maEl.textContent = '0 mA（已剪斷）';
      barEl.style.width = '0%';
      voltEl.textContent = '0.00 V';
      flowEl.textContent = '✂️ 這條電線目前處於快拆斷開狀態，沒有電流通過。';
      return;
    }

    const current = metrics ? metrics.current : (state.simResult && state.simResult.activeEdges.has(edge.id) ? 0.15 : 0);
    const voltage = metrics ? metrics.voltage : 0;
    const isShort = metrics ? metrics.isShort : false;
    const dir = metrics ? metrics.dir : 'forward';

    curEl.textContent = (current > 0 && current < 0.01) ? `${current.toFixed(3)} A` : `${current.toFixed(2)} A`;
    curEl.style.color = isShort ? '#f87171' : (current >= 0.001 ? '#fef08a' : '#94a3b8');
    const maVal = current * 1000;
    maEl.textContent = (maVal > 0 && maVal < 10) ? `${maVal.toFixed(1)} mA` : `${Math.round(maVal)} mA`;
    barEl.style.width = current >= 0.001 ? `${Math.max(4, Math.min(100, Math.round((current / 0.35) * 100)))}%` : '0%';
    barEl.style.background = isShort ? '#ef4444' : 'linear-gradient(90deg, #38bdf8, #f59e0b)';
    voltEl.textContent = `${voltage.toFixed(2)} V`;

    if (isShort) {
      flowEl.textContent = '🚨 危險大電流！這條電線發生短路，電量直接抄捷徑衝過去，會讓電池發燙！';
    } else if (current < 0.001) {
      flowEl.textContent = `⏸️ 沒有電流通過（斷路）。連接：${lFrom} ── ${lTo}（可點下方用 X 光檢查裡面銅線！）`;
    } else {
      const arrow = dir === 'forward' ? `${lFrom} ➔ ${lTo}` : `${lTo} ➔ ${lFrom}`;
      const isWeak = metrics && metrics.weakTrickle;
      const pace = isWeak ? '極微弱電流（推不動燈泡發亮）' : current >= 0.22 ? '水流超快（強電流）' : current >= 0.11 ? '水流穩定（正常電流）' : '水流較慢（弱電流）';
      flowEl.textContent = `⚡ 流動方向：${arrow}（${pace}）`;
    }
  }


  // V4.7.2 電線量測卡：可拖曳移動＋右下角等比例縮放（支援滑鼠與 iPad 觸控）
  const wmUiState = {
    scale: 1,
    left: null,
    top: null
  };

  function clampWireMeterPosition() {
    const card = document.getElementById('wire-meter-card');
    if (!card || card.classList.contains('hidden')) return;
    const rect = card.getBoundingClientRect();
    const pad = 8;
    const curLeft = wmUiState.left !== null ? wmUiState.left : rect.left;
    const curTop = wmUiState.top !== null ? wmUiState.top : rect.top;
    const maxL = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxT = Math.max(60, window.innerHeight - rect.height - pad);
    const clampedL = Math.max(pad, Math.min(maxL, curLeft));
    const clampedT = Math.max(60, Math.min(maxT, curTop));
    if (wmUiState.left !== null || curLeft !== clampedL || curTop !== clampedT) {
      wmUiState.left = clampedL;
      wmUiState.top = clampedT;
      card.style.left = `${clampedL}px`;
      card.style.top = `${clampedT}px`;
    }
  }

  function applyWireMeterTransform() {
    const card = document.getElementById('wire-meter-card');
    if (!card) return;
    card.style.setProperty('--wm-scale', wmUiState.scale.toFixed(3));
    if (wmUiState.left !== null) card.style.left = `${wmUiState.left}px`;
    if (wmUiState.top !== null) card.style.top = `${wmUiState.top}px`;
    clampWireMeterPosition();
  }

  function resetWireMeterLayout() {
    const card = document.getElementById('wire-meter-card');
    wmUiState.scale = 1;
    wmUiState.left = 16;
    wmUiState.top = 72;
    if (card) {
      card.style.setProperty('--wm-scale', '1');
      card.style.left = '16px';
      card.style.top = '72px';
    }
    App.engine.showToast('↺ 已還原量測卡預設大小與位置');
  }

  function initWireMeterInteractive() {
    const card = document.getElementById('wire-meter-card');
    const dragHandle = document.getElementById('wm-drag-handle');
    const resizeHandle = document.getElementById('wm-resize-handle');
    const resetBtn = document.getElementById('btn-reset-wm');
    if (!card || !dragHandle || !resizeHandle) return;

    // 阻斷事件穿透到背後的 2D/3D 畫布
    ['pointerdown', 'mousedown', 'touchstart', 'wheel', 'click'].forEach(evt => {
      card.addEventListener(evt, (e) => e.stopPropagation(), { passive: evt === 'touchstart' || evt === 'wheel' });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resetWireMeterLayout();
      });
    }

    // 1. 標題列拖曳移動
    let dragCtx = null;
    dragHandle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = card.getBoundingClientRect();
      dragCtx = {
        pid: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origL: rect.left,
        origT: rect.top
      };
      card.classList.add('wm-dragging');
      if (dragHandle.setPointerCapture) dragHandle.setPointerCapture(e.pointerId);
    });

    dragHandle.addEventListener('pointermove', (e) => {
      if (!dragCtx || e.pointerId !== dragCtx.pid) return;
      e.preventDefault();
      const dx = e.clientX - dragCtx.startX;
      const dy = e.clientY - dragCtx.startY;
      wmUiState.left = dragCtx.origL + dx;
      wmUiState.top = dragCtx.origT + dy;
      card.style.left = `${wmUiState.left}px`;
      card.style.top = `${wmUiState.top}px`;
      clampWireMeterPosition();
    });

    const endDrag = (e) => {
      if (!dragCtx || e.pointerId !== dragCtx.pid) return;
      card.classList.remove('wm-dragging');
      if (dragHandle.releasePointerCapture) {
        try { dragHandle.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      dragCtx = null;
    };
    dragHandle.addEventListener('pointerup', endDrag);
    dragHandle.addEventListener('pointercancel', endDrag);

    // 2. 右下角 L 形角標等比例縮放（0.85x ~ 2.2x，字體與按鈕同步銳利放大）
    let resizeCtx = null;
    resizeHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = card.getBoundingClientRect();
      wmUiState.left = rect.left;
      wmUiState.top = rect.top;
      card.style.left = `${rect.left}px`;
      card.style.top = `${rect.top}px`;
      resizeCtx = {
        pid: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startWidth: rect.width,
        startHeight: rect.height,
        startScale: wmUiState.scale
      };
      card.classList.add('wm-resizing');
      if (resizeHandle.setPointerCapture) resizeHandle.setPointerCapture(e.pointerId);
    });

    resizeHandle.addEventListener('pointermove', (e) => {
      if (!resizeCtx || e.pointerId !== resizeCtx.pid) return;
      e.preventDefault();
      const dx = e.clientX - resizeCtx.startX;
      const dy = e.clientY - resizeCtx.startY;
      // 同時參考水平與垂直拉動量，斜角拉放大縮小最跟手
      const ratioW = (resizeCtx.startWidth + dx) / Math.max(120, resizeCtx.startWidth);
      const ratioH = (resizeCtx.startHeight + dy) / Math.max(100, resizeCtx.startHeight);
      const deltaFactor = (Math.abs(dx) >= Math.abs(dy)) ? ratioW : ratioH;
      const maxScaleByViewport = Math.min(2.2, (window.innerWidth - 24) / 290);
      wmUiState.scale = Math.max(0.85, Math.min(maxScaleByViewport, resizeCtx.startScale * deltaFactor));
      applyWireMeterTransform();
    });

    const endResize = (e) => {
      if (!resizeCtx || e.pointerId !== resizeCtx.pid) return;
      card.classList.remove('wm-resizing');
      if (resizeHandle.releasePointerCapture) {
        try { resizeHandle.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      resizeCtx = null;
    };
    resizeHandle.addEventListener('pointerup', endResize);
    resizeHandle.addEventListener('pointercancel', endResize);

    window.addEventListener('resize', clampWireMeterPosition);
  }

  function initApp() {
    App.initDom();
    initWireMeterInteractive();
    if (App.render.init3D) App.render.init3D();
    App.ui.bindCanvasInteractions();
    bindToolbarEvents();
    if (App.ui.initSettingsAndStorage) App.ui.initSettingsAndStorage();
    else setGradeMode('elementary', true);
    App.render.renderAll();
  }

  Object.assign(App.ui, {
    updateToolbarUI,
    renderCompMenu,
    addComponent,
    duplicateSelected,
    rotateSelected,
    deleteSelected,
    closeAllMenus,
    setGradeMode,
    setVisualStyle,
    syncVisualStyleButtons,
    inspectWire,
    renderWireMeterCard,
    updateSimTimeUI,
    toggleSelectedFault,
    initApp
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})(window.CircuitApp);
