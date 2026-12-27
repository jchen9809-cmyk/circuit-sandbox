/* ============================================================
   render/xray_modal.js — V4.4 國小 6 大核心元件即時連動 X 光立體透視視窗
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;
  const SUPPORTED_XRAY_TYPES = new Set([
    'bulb_tungsten', 'battery_aa', 'switch_knife', 'material_probe', 'led_elem', 'motor_fan'
  ]);

  let xrayCanvas = null;
  let xctx = null;

  function isXraySupported(type) {
    return SUPPORTED_XRAY_TYPES.has(type);
  }

  function ensureCanvas() {
    if (!xrayCanvas) {
      xrayCanvas = document.getElementById('xray-canvas');
      if (xrayCanvas) xctx = xrayCanvas.getContext('2d');
    }
    if (!xrayCanvas || !xctx) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = 540, H = 310;
    if (xrayCanvas.width !== W * dpr || xrayCanvas.height !== H * dpr) {
      xrayCanvas.width = W * dpr;
      xrayCanvas.height = H * dpr;
    }
    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  function getNodeLiveInfo(node) {
    const loads = state.simResult && state.simResult.activeLoads;
    const st = (loads && loads.get(node.id)) || {};
    const simSt = state.simStates[node.id] || {};
    const isDetached = state.detachedNodeIds.has(node.id);
    // 檢查連接此元件的電線是否有電流
    let hasCurrent = false;
    let maxCurr = 0;
    if (!isDetached && state.simResult && state.simResult.wireMetrics) {
      state.edges.forEach(ed => {
        if (ed.from === node.id || ed.to === node.id) {
          const m = state.simResult.wireMetrics.get(ed.id);
          if (m && m.current >= 0.001) {
            hasCurrent = true;
            maxCurr = Math.max(maxCurr, m.current);
          }
        }
      });
    }
    return { st, simSt, isDetached, hasCurrent, maxCurr };
  }

  function openXray(nodeId) {
    const node = state.nodes.find(n => n.id === nodeId);
    if (!node || !isXraySupported(node.type)) {
      App.engine.showToast('🔬 X 光透視支援國小 6 大元件（燈泡、電池、開關、測試夾、LED、馬達）與電線');
      return;
    }
    state.xrayNodeId = nodeId;
    state.xrayEdgeId = null;
    const modal = document.getElementById('xray-modal');
    if (modal) modal.classList.remove('hidden');
    rebuildXrayControls(node, null);
    renderXrayFrame();
  }

  function openWireXray(edgeId) {
    const edge = state.edges.find(e => e.id === edgeId);
    if (!edge) return;
    state.xrayNodeId = null;
    state.xrayEdgeId = edgeId;
    const modal = document.getElementById('xray-modal');
    if (modal) modal.classList.remove('hidden');
    rebuildXrayControls(null, edge);
    renderXrayFrame();
  }

  function closeXray() {
    state.xrayNodeId = null;
    state.xrayEdgeId = null;
    const modal = document.getElementById('xray-modal');
    if (modal) modal.classList.add('hidden');
  }

  function rebuildXrayControls(node, edge) {
    const titleEl = document.getElementById('xray-title');
    if (node) {
      const def = App.data.COMPONENT_DEF[node.type];
      if (titleEl && def) titleEl.textContent = `🔬 X 光內部透視：${def.label}`;
    } else if (edge) {
      const eIdx = state.edges.findIndex(e => e.id === edge.id);
      if (titleEl) titleEl.textContent = `🔬 X 光內部透視：電線 #${eIdx + 1}`;
    }

    // 快速切換畫布上其他可透視元件與電線
    const tabsEl = document.getElementById('xray-node-tabs');
    if (tabsEl) {
      const candidates = state.nodes.filter(n => isXraySupported(n.type));
      const nodeTabs = candidates.map((n, idx) => {
        const d = App.data.COMPONENT_DEF[n.type];
        const active = (node && n.id === node.id) ? 'active' : '';
        return `<button class="xray-tab ${active}" data-nid="${n.id}">${d.label} #${idx + 1}</button>`;
      }).join('');
      const wireTabs = state.edges.map((ed, idx) => {
        const active = (edge && ed.id === edge.id) ? 'active' : '';
        return `<button class="xray-tab ${active}" data-eid="${ed.id}">〰️ 電線 #${idx + 1}</button>`;
      }).join('');
      tabsEl.innerHTML = nodeTabs + wireTabs;
      tabsEl.querySelectorAll('.xray-tab').forEach(btn => {
        if (btn.dataset.nid) btn.addEventListener('click', () => openXray(btn.dataset.nid));
        else if (btn.dataset.eid) btn.addEventListener('click', () => openWireXray(btn.dataset.eid));
      });
    }

    // 專屬互動區（開關切換／9種導電材質快選）
    const ctrlEl = document.getElementById('xray-interactive-bar');
    if (!ctrlEl) return;
    if (!node) {
      ctrlEl.classList.add('hidden');
      ctrlEl.innerHTML = '';
      return;
    }
    if (node.type === 'switch_knife') {
      const closed = Boolean(state.simStates[node.id]?.closed);
      ctrlEl.classList.remove('hidden');
      ctrlEl.innerHTML = `
        <button id="xray-btn-toggle-sw" class="xray-act-btn ${closed ? 'on' : ''}">
          ${closed ? '🔘 目前：已壓下（通路 ON）— 點此拉開' : '🔘 目前：已拉開（斷路 OFF）— 點此壓下'}
        </button>`;
      const b = document.getElementById('xray-btn-toggle-sw');
      if (b) b.addEventListener('click', () => {
        const cur = state.simStates[node.id] || {};
        cur.closed = !cur.closed;
        state.simStates[node.id] = cur;
        App.render.renderAll();
        rebuildXrayControls(node);
        renderXrayFrame();
      });
    } else if (node.type === 'material_probe') {
      const curMatId = (state.simStates[node.id]?.materialId) || node.materialId || 'iron_ruler';
      ctrlEl.classList.remove('hidden');
      ctrlEl.innerHTML = `<div class="xray-mat-grid">${
        (App.data.MATERIALS || []).map(m =>
          `<button class="xray-mat-pill ${m.id === curMatId ? 'active' : ''} ${m.conductor ? 'cond' : 'ins'}" data-mid="${m.id}">${m.name}</button>`
        ).join('')
      }</div>`;
      ctrlEl.querySelectorAll('.xray-mat-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          const mid = btn.dataset.mid;
          const cur = state.simStates[node.id] || {};
          cur.materialId = mid;
          node.materialId = mid;
          state.simStates[node.id] = cur;
          App.render.renderAll();
          rebuildXrayControls(node);
          renderXrayFrame();
        });
      });
    } else {
      ctrlEl.classList.add('hidden');
      ctrlEl.innerHTML = '';
    }
  }

  // 共用繪圖小工具：沿路徑移動的發光電流粒子
  function drawFlowParticles(ctx, pts, t, count, color = '#fde047', radius = 4.5) {
    if (pts.length < 2) return;
    let totalLen = 0;
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segs.push({ a: pts[i], b: pts[i + 1], len: d, acc: totalLen });
      totalLen += d;
    }
    if (totalLen < 1) return;
    for (let k = 0; k < count; k++) {
      let dist = (((t * 9) + (k / count) * totalLen) % totalLen + totalLen) % totalLen;
      let seg = segs[0];
      for (const s of segs) {
        if (dist >= s.acc && dist <= s.acc + s.len) { seg = s; break; }
      }
      const f = seg.len > 0 ? (dist - seg.acc) / seg.len : 0;
      const x = seg.a[0] + (seg.b[0] - seg.a[0]) * f;
      const y = seg.a[1] + (seg.b[1] - seg.a[1]) * f;
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x - 1, y - 1, radius * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawCallout(ctx, x1, y1, x2, y2, text, align = 'left', col = '#7dd3fc') {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.fill();
    ctx.font = '700 12px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, align === 'left' ? x2 + 6 : x2 - 6, y2);
    ctx.restore();
  }

  function drawBlueprintBg(ctx, W, H) {
    const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.65);
    grad.addColorStop(0, '#0f2744');
    grad.addColorStop(1, '#061121');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  // -------------------- 1. 傳統鎢絲小燈泡 X 光 --------------------
  function drawXrayBulb(ctx, node, info, t) {
    const { st, isDetached } = info;
    const isBurned = Boolean(st.burned || node.fault === 'burned');
    const isHiddenBurned = Boolean(node.fault === 'burned');
    const lvl = (isDetached || isBurned) ? 0 : (st.level || 0);
    const cx = 270;

    // 發光光暈
    if (lvl > 0) {
      const gr = lvl === 3 ? 115 : lvl === 2 ? 88 : 60;
      const g = ctx.createRadialGradient(cx, 118, 8, cx, 118, gr);
      g.addColorStop(0, lvl === 3 ? 'rgba(255,255,235,0.85)' : 'rgba(254,240,138,0.68)');
      g.addColorStop(0.5, 'rgba(250,204,21,0.22)');
      g.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, 118, gr, 0, Math.PI * 2); ctx.fill();
    }

    // 透明玻璃球外殼 (X光輪廓)
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, 112, 68, Math.PI * 0.76, Math.PI * 2.24);
    ctx.lineTo(cx + 34, 185);
    ctx.lineTo(cx - 34, 185);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // 內部玻璃圓柱支撐管
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.fillRect(cx - 10, 146, 20, 42);

    // 側邊銀色螺紋金屬殼
    ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 34, 185, 68, 56);
    ctx.strokeRect(cx - 34, 185, 68, 56);
    for (let y = 196; y <= 232; y += 12) {
      ctx.beginPath(); ctx.moveTo(cx - 36, y); ctx.lineTo(cx + 36, y + 4); ctx.stroke();
    }

    // 黑色絕緣玻璃珠（關鍵！隔開側邊螺紋與底部灰點）
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(cx - 30, 241); ctx.lineTo(cx + 30, 241);
    ctx.lineTo(cx + 16, 260); ctx.lineTo(cx - 16, 260);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // 底部灰色金屬連接點
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(cx, 266, 13, 0, Math.PI);
    ctx.fill(); ctx.stroke();

    // 內部隱形導線路線：側邊螺紋 ➔ 左導線 ➔ 螺旋鎢絲 ➔ 右導線 ➔ 底部灰點
    const pathPts = [
      [cx - 86, 212], [cx - 34, 212], [cx - 26, 212], [cx - 20, 122],
      [cx - 12, 108], [cx - 6, 120], [cx, 106], [cx + 6, 120], [cx + 12, 108],
      [cx + 20, 122], [cx + 10, 218], [cx, 268], [cx + 86, 268]
    ];
    ctx.save();
    ctx.strokeStyle = lvl > 0 ? '#facc15' : '#64748b';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    pathPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
    ctx.restore();

    // 鎢絲高亮度重繪（或燒斷裂口）
    ctx.save();
    ctx.strokeStyle = isBurned ? '#ef4444' : (lvl === 3 ? '#ffffff' : lvl === 2 ? '#fef08a' : lvl === 1 ? '#fbbf24' : '#94a3b8');
    ctx.lineWidth = isBurned ? 3.2 : (lvl >= 2 ? 4.2 : 2.8);
    if (lvl > 0) { ctx.shadowColor = '#facc15'; ctx.shadowBlur = lvl * 7; }
    ctx.beginPath();
    if (!isBurned) {
      for (let i = 3; i <= 9; i++) {
        if (i === 3) ctx.moveTo(pathPts[i][0], pathPts[i][1]);
        else ctx.lineTo(pathPts[i][0], pathPts[i][1]);
      }
    } else {
      ctx.moveTo(cx - 20, 122); ctx.lineTo(cx - 8, 112);
      ctx.moveTo(cx + 20, 122); ctx.lineTo(cx + 9, 114);
    }
    ctx.stroke();
    if (isBurned) {
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(cx, 113, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    if (lvl > 0) {
      drawFlowParticles(ctx, pathPts, t * (lvl === 3 ? 1.5 : lvl === 2 ? 1.0 : 0.6), 9, '#fef08a', 4.5);
    }

    // 科學標註線
    drawCallout(ctx, cx + 12, 110, cx + 82, 74, isBurned ? '🔍 鎢絲斷裂缺口！' : '螺旋鎢絲（發光發熱）', 'left', isBurned ? '#f87171' : '#7dd3fc');
    drawCallout(ctx, cx - 35, 212, cx - 86, 198, '① 側邊螺紋金屬體', 'right');
    drawCallout(ctx, cx + 22, 250, cx + 82, 224, '黑色絕緣玻璃（防短路）', 'left', '#fca5a5');
    drawCallout(ctx, cx + 8, 268, cx + 82, 276, '② 底部灰色連接點', 'left');

    return isBurned
      ? (isHiddenBurned
          ? { badge: '🔍 發現故障：鎢絲斷裂', col: '#dc2626', text: '外觀看起來完全沒壞，但用 X 光照進玻璃球就發現：中間的鎢絲已經斷成兩截，電流過不去！' }
          : { badge: '💥 鎢絲已燒斷', col: '#dc2626', text: '電壓太強讓中間細細的鎢絲燒斷了，電流沒辦法連過去！' })
      : lvl === 3
        ? { badge: '✨ 超亮通路', col: '#f59e0b', text: '強大電流從「側邊螺紋」流進鎢絲再由「底部灰點」流出，鎢絲劇烈發光！' }
        : lvl === 2
          ? { badge: '💡 正常亮通路', col: '#10b981', text: '電流從側邊螺紋進去 ➔ 經過鎢絲發光 ➔ 穿過絕緣層中央從底部灰點流出！' }
          : lvl === 1
            ? { badge: '🕯️ 微暗通路', col: '#d97706', text: '電流順利通過燈泡內部，但分到的電壓較小，所以鎢絲只發出微弱亮光。' }
            : { badge: '⏸️ 未通電', col: '#64748b', text: '目前沒有電流經過！記得兩條電線要分別接到「側邊螺紋」和「底部灰點」喔。' };
  }

  // -------------------- 2. 1.5V 乾電池 X 光（含動態化學電量液位、殘餘電壓與內阻） --------------------
  function drawXrayBattery(ctx, node, info, t) {
    const { st, hasCurrent, isDetached } = info;
    const fallbackCurve = App.engine.getBatteryCurve
      ? App.engine.getBatteryCurve(node.fault === 'dead' ? 0.05 : 1, node.type === 'dc' ? 3.0 : 1.5)
      : { soc: 1, emf: 1.5, rInt: 0.45 };
    const soc = (typeof st.soc === 'number') ? st.soc : fallbackCurve.soc;
    const emf = (typeof st.emf === 'number') ? st.emf : fallbackCurve.emf;
    const rInt = (typeof st.rInt === 'number') ? st.rInt : fallbackCurve.rInt;
    const termV = (typeof st.terminalV === 'number') ? st.terminalV : emf;
    const pct = Math.round(soc * 100);
    const isLow = soc <= 0.12;
    const isMid = soc > 0.12 && soc <= 0.35;
    const active = !isDetached && (hasCurrent || st.overheat);

    // 電池外殼剖面
    ctx.fillStyle = st.overheat ? 'rgba(220,38,38,0.28)' : isLow ? 'rgba(120,53,15,0.28)' : 'rgba(15,118,110,0.32)';
    ctx.strokeStyle = st.overheat ? '#f87171' : isLow ? '#f59e0b' : '#2dd4bf';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(120, 88, 300, 126, 12); ctx.fill(); ctx.stroke();

    // 正極凸起銅帽（左）
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.roundRect(96, 126, 24, 50, 5); ctx.fill();
    // 負極平底鋅板（右）
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(416, 94, 8, 114);

    // 內部化學腔室底色
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(132, 100, 276, 102);

    // 動態化學能儲量條（5% 殘壓區保留暗橘反應層，0% 完全耗盡時歸零！）
    const chemW = soc <= 0.002 ? 0 : Math.max(12, Math.round(276 * Math.max(0.04, soc)));
    const chemCol = st.overheat
      ? 'rgba(239, 68, 68, 0.45)'
      : isLow
        ? 'rgba(245, 158, 11, 0.34)'
        : isMid
          ? 'rgba(250, 204, 21, 0.32)'
          : 'rgba(20, 184, 166, 0.38)';
    ctx.fillStyle = chemCol;
    ctx.fillRect(132, 100, chemW, 102);

    // 耗盡區域的灰色結晶堆積紋（代表內阻上升）
    if (soc < 0.85) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.25)';
      ctx.fillRect(132 + chemW, 100, 276 - chemW, 102);
    }

    // 中央碳棒（正極收集棒）
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(120, 138, 250, 26);
    ctx.strokeRect(120, 138, 250, 26);

    // 碳棒內顯示即時電位與電量文字
    ctx.fillStyle = isLow ? '#fde68a' : '#f8fafc';
    ctx.font = '800 11.5px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`殘餘電量 ${pct}% ｜ 開路 ${emf.toFixed(2)}V`, 245, 155);

    // 正負極字樣
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('＋', 108, 158);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('－', 438, 158);

    // 化學反應推力箭頭與電流粒子
    if (active) {
      const spd = st.overheat ? 2.4 : isLow ? 0.32 : isMid ? 0.72 : 1.1;
      const pCol = st.overheat ? '#f87171' : isLow ? '#fbbf24' : '#fde047';
      const pRad = isLow ? 3.2 : 4.5;
      drawFlowParticles(ctx, [[415, 118], [260, 118], [130, 151], [70, 151]], t * spd, isLow ? 3 : 6, pCol, pRad);
      drawFlowParticles(ctx, [[415, 184], [260, 184], [130, 151], [70, 151]], t * spd, isLow ? 3 : 6, pCol, pRad);
      if (st.overheat) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.5);
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.4 + pulse * 0.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(114, 82, 312, 138, 16); ctx.stroke();
      }
    }

    // 左右分流標註線（零重疊）
    drawCallout(ctx, 108, 124, 24, 42, '正極凸起銅帽 (＋)', 'left', '#fde047');
    drawCallout(ctx, 270, 138, 516, 42, `開路 ${emf.toFixed(2)}V｜端電壓 ${termV.toFixed(2)}V`, 'right', isLow ? '#fbbf24' : '#7dd3fc');
    drawCallout(ctx, 200, 194, 24, 268, `化學物質（內部阻力 ${rInt.toFixed(1)}Ω）`, 'left', isLow ? '#fca5a5' : '#7dd3fc');
    drawCallout(ctx, 418, 198, 516, 268, '外層鋅殼 ➔ 負極平底 (－)', 'right');

    if (st.overheat) {
      return { badge: '🔥 短路危險！', col: '#dc2626', text: '正負極沒經過燈泡直接連通，電池內部劇烈反應會快速發燙並瞬間耗盡電量！' };
    }
    if (soc <= 0.002 || emf < 0.02) {
      return {
        badge: '🪫 電量完全耗盡 (0.00V)',
        col: '#475569',
        text: `電池內部的化學反應已完全結束，開路電壓歸零（0.00V）、內阻飆升至 ${Math.round(rInt)}Ω，不再輸出任何電流。按「🔋 換新電池」即可重新實驗！`
      };
    }
    if (isLow) {
      return {
        badge: `🪫 電力不足 (${emf.toFixed(2)}V)`,
        col: '#d97706',
        text: `電池裡現在還有 ${emf.toFixed(2)}V 的殘餘電壓（尚未完全歸零！），但內阻升高到 ${rInt.toFixed(1)}Ω、端電壓剩 ${termV.toFixed(2)}V 推不動燈泡；若繼續通電快轉，最終會完全耗盡降到 0.00V。`
      };
    }
    if (isMid && active) {
      return {
        badge: `🔋 電量下降 (${pct}%)`,
        col: '#d97706',
        text: `電池電量已經用掉大半，開路電壓降到 ${emf.toFixed(2)}V、內阻升高到 ${rInt.toFixed(1)}Ω，燈泡會逐漸變暗！`
      };
    }
    return active
      ? { badge: `🔋 穩定供電 (${emf.toFixed(2)}V)`, col: '#10b981', text: '電池像「抽水馬達」，透過內部化學反應持續把電流從正極推向電路！' }
      : { badge: `⏸️ 待機中 (${emf.toFixed(2)}V)`, col: '#64748b', text: `電池開路電壓為 ${emf.toFixed(2)}V（電量 ${pct}%），目前未接成迴路，化學能量正安靜保存著。` };
  }

  // -------------------- 3. 閘刀開關 X 光 --------------------
  function drawXraySwitch(ctx, info, t) {
    const { simSt, hasCurrent, isDetached } = info;
    const closed = Boolean(simSt.closed);
    const active = closed && hasCurrent && !isDetached;

    // 絕緣底座
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(105, 195, 330, 36, 8); ctx.fill(); ctx.stroke();

    // 左右銅接點座
    ctx.fillStyle = '#d97706';
    ctx.fillRect(148, 162, 26, 33);
    ctx.fillRect(366, 162, 26, 33);

    // 左右進線
    ctx.strokeStyle = active ? '#facc15' : '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(55, 178); ctx.lineTo(155, 178); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(385, 178); ctx.lineTo(485, 178); ctx.stroke();

    // 可動銅閘刀臂
    const pivotX = 161, pivotY = 172;
    const endX = closed ? 378 : 322;
    const endY = closed ? 172 : 82;
    ctx.save();
    ctx.strokeStyle = closed ? '#34d399' : '#fbbf24';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pivotX, pivotY); ctx.lineTo(endX, endY); ctx.stroke();
    // 紅色絕緣手把
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(endX + (closed ? 18 : 14), endY - (closed ? 0 : 8), 13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (active) {
      drawFlowParticles(ctx, [[55, 178], [161, 172], [378, 172], [485, 178]], t * 1.1, 8, '#fde047', 4.5);
    } else if (!closed) {
      ctx.fillStyle = '#fca5a5';
      ctx.font = '700 13px -apple-system, "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⛔ 空氣間隙（絕緣體擋住電流）', 378, 138);
    }

    drawCallout(ctx, 250, closed ? 168 : 132, 210, 62, '銅製金屬橋（良導體）', 'left');
    drawCallout(ctx, 270, 216, 270, 266, '絕緣塑膠底座（不導電，保護雙手）', 'left');

    return active
      ? { badge: '🔘 通路 ON', col: '#10b981', text: '金屬閘刀壓下接通兩側銅座，電流順利過橋！' }
      : closed
        ? { badge: '🔘 已壓下（無電流）', col: '#64748b', text: '開關本身已接通，但整條電路其他地方可能還沒接成迴路。' }
        : { badge: '🔘 斷路 OFF', col: '#f59e0b', text: '閘刀拉開後中間隔著空氣，空氣是不良導體，所以電流過不去！' };
  }

  // -------------------- 4. 萬用導電測試夾 X 光（實物＋微觀自由電子） --------------------
  function drawXrayMaterial(ctx, node, info, t) {
    const { simSt, hasCurrent, isDetached } = info;
    const matId = simSt.materialId || node.materialId || 'iron_ruler';
    const mat = App.data.getMaterialById(matId);
    const isWeak = mat.id === 'pencil_lead' || mat.id === 'tap_water';
    const flowing = mat.conductor && hasCurrent && !isDetached;

    // 左半：實體夾持示意
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(22, 42, 210, 210, 14); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🔍 測試物：${mat.name}`, 127, 66);

    // 紅黑鱷魚夾
    ctx.fillStyle = '#ef4444'; ctx.fillRect(36, 134, 28, 22);
    ctx.fillStyle = '#475569'; ctx.fillRect(190, 134, 28, 22);
    // 測試物色塊
    ctx.fillStyle = mat.color;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(68, 122, 118, 46, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = (mat.id === 'pencil_lead') ? '#f8fafc' : '#0f172a';
    ctx.font = '800 15px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.fillText(mat.name, 127, 150);

    ctx.fillStyle = mat.conductor ? '#34d399' : '#f87171';
    ctx.font = '700 13px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.fillText(isWeak ? '🟡 弱導體（電阻較大）' : mat.conductor ? '🟢 良導體（容易通電）' : '🔴 絕緣體（不容易通電）', 127, 218);

    // 右半：微觀放大鏡（自由電子動畫！）
    ctx.save();
    ctx.fillStyle = 'rgba(6, 24, 48, 0.88)';
    ctx.strokeStyle = mat.conductor ? '#38bdf8' : '#f87171';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(252, 42, 266, 210, 14); ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 12px -apple-system, "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🔬 微觀原子與電子放大鏡', 385, 66);

    // 繪製原子格點
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const ax = 288 + col * 48;
        const ay = 104 + row * 48;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ax, ay, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 10px sans-serif';
        ctx.fillText('+', ax, ay + 3.5);

        // 若為絕緣體：電子被緊緊綁在原子旁邊繞圈，無法遠離！
        if (!mat.conductor) {
          const ang = t * 0.2 + row * 2 + col;
          const ex = ax + Math.cos(ang) * 15;
          const ey = ay + Math.sin(ang) * 15;
          ctx.fillStyle = '#f87171';
          ctx.beginPath(); ctx.arc(ex, ey, 3.8, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    if (mat.conductor) {
      // 自由電子通道
      const speed = flowing ? (isWeak ? 0.55 : 1.45) : 0.15;
      const rowsY = isWeak ? [152] : [104, 152, 200];
      rowsY.forEach((ry, idx) => {
        drawFlowParticles(ctx, [[264, ry], [506, ry]], t * speed + idx * 1.7, isWeak ? 4 : 6, flowing ? '#fde047' : '#38bdf8', 4.5);
      });
      ctx.fillStyle = flowing ? '#fde047' : '#7dd3fc';
      ctx.font = '700 11.5px -apple-system, "Microsoft JhengHei", sans-serif';
      ctx.fillText(
        isWeak ? '通道較窄，電子慢慢擠過去（燈泡微暗）' : flowing ? '大量自由電子像高速公路一樣暢通流動！' : '擁有許多自由電子，只要通電就能立刻流動！',
        385, 236
      );
    } else {
      ctx.fillStyle = '#fca5a5';
      ctx.font = '700 11.5px -apple-system, "Microsoft JhengHei", sans-serif';
      ctx.fillText('電子被原子緊緊鎖住，沒有自由電子可通過！', 385, 236);
    }

    return isWeak
      ? { badge: `🟡 ${mat.name}（弱導體）`, col: '#d97706', text: mat.id === 'tap_water' ? '自來水含有礦物質與離子，是可以導電的弱導體（燈泡微亮），所以手濕濕的千萬不能碰插座喔！' : '鉛筆芯是石墨做的，可以導電但阻力比金屬大，所以小燈泡只會微微發亮！' }
      : mat.conductor
        ? { badge: `🟢 ${mat.name}（良導體）`, col: '#10b981', text: `${mat.name}裡面有很多可以自由移動的電子，能讓電流順暢通過！` }
        : { badge: `🔴 ${mat.name}（不良導體）`, col: '#dc2626', text: `${mat.name}的電子被原子緊緊抓住不能亂跑，所以電流無法通過喔！` };
  }

  // -------------------- 5. LED 發光二極體 X 光 --------------------
  function drawXrayLed(ctx, info, t) {
    const { st, isDetached } = info;
    const lit = !isDetached && Boolean(st.lit);
    const blocking = !isDetached && Boolean(st.blocking);
    const cx = 270;

    if (lit) {
      const g = ctx.createRadialGradient(cx, 128, 10, cx, 128, 108);
      g.addColorStop(0, 'rgba(255,130,130,0.88)');
      g.addColorStop(0.5, 'rgba(239,68,68,0.28)');
      g.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, 128, 108, 0, Math.PI * 2); ctx.fill();
    }

    // 透明圓頂外殼
    ctx.fillStyle = lit ? 'rgba(239,68,68,0.22)' : 'rgba(248,113,113,0.10)';
    ctx.strokeStyle = lit ? '#fca5a5' : '#94a3b8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, 118, 56, Math.PI, 0);
    ctx.lineTo(cx + 56, 198);
    ctx.lineTo(cx - 56, 198);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // 長腳(左 +) 與短腳(右 -)
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx - 24, 152); ctx.lineTo(cx - 24, 282); ctx.stroke(); // 長腳 +
    ctx.beginPath(); ctx.moveTo(cx + 24, 152); ctx.lineTo(cx + 24, 256); ctx.stroke(); // 短腳 -

    // 內部晶片與單向閘門
    ctx.fillStyle = lit ? '#fef08a' : '#64748b';
    ctx.fillRect(cx - 10, 128, 20, 14);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 24, 152); ctx.lineTo(cx - 8, 134); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 24, 152); ctx.lineTo(cx + 8, 134); ctx.stroke();

    // 單向箭頭標誌
    ctx.fillStyle = lit ? '#34d399' : blocking ? '#f87171' : '#7dd3fc';
    ctx.font = '800 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lit ? '➔ 單向閘門開啟！' : blocking ? '⛔ 單向閘門鎖死！' : '➔ 單行道晶片', cx, 98);

    if (lit) {
      drawFlowParticles(ctx, [[cx - 24, 280], [cx - 24, 152], [cx, 134], [cx + 24, 152], [cx + 24, 256]], t * 1.1, 8, '#fef08a', 4.5);
    }

    drawCallout(ctx, cx - 24, 266, cx - 100, 266, '長腳＝正極 (＋)', 'right', '#fde047');
    drawCallout(ctx, cx + 24, 246, cx + 100, 246, '短腳＝負極 (－)', 'left', '#cbd5e1');
    drawCallout(ctx, cx + 12, 134, cx + 100, 128, '發光晶片（只許單向通行）', 'left');

    return lit
      ? { badge: '🔴 LED 順向發光', col: '#ef4444', text: '電流從長腳(+)進入、短腳(-)流出，順向打開單向閘門並發出亮光！' }
      : blocking
        ? { badge: '⛔ LED 接反了！', col: '#dc2626', text: 'LED 像「單行道」，電池正負極接反時會被單向閘門擋住，試著把 LED 旋轉 180°！' }
        : { badge: '⏸️ 未通電', col: '#64748b', text: '記得讓電池正極(+)連到 LED 的長腳，負極(-)連到短腳喔！' };
  }

  // -------------------- 6. 小馬達風扇 X 光 --------------------
  function drawXrayMotor(ctx, node, info, t) {
    const { st, isDetached } = info;
    const kin = App.runtime.motorKinematics && App.runtime.motorKinematics.get(node.id);
    const running = !isDetached && Boolean(st.running);
    const coasting = !running && kin && Math.abs(kin.omega) > 0.04;
    const dir = st.direction || (kin && kin.omega < 0 ? -1 : 1);
    const spd = kin ? Math.abs(kin.omega) : (st.speed || 1);
    const cx = 270, cy = 152;

    // 永久磁鐵 N 極（左紅）與 S 極（右藍）
    ctx.save();
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(cx, cy, 88, Math.PI * 0.68, Math.PI * 1.32); ctx.stroke();
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(cx, cy, 88, -Math.PI * 0.32, Math.PI * 0.32); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffffff'; ctx.font = '800 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('N', cx - 88, cy + 6);
    ctx.fillText('S', cx + 88, cy + 6);

    // 旋轉中的內部銅線圈轉子
    const ang = kin ? kin.angleRad : 0.4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-12, -56, 24, 42, 6); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 旋轉方向弧形箭頭
    if (running) {
      ctx.strokeStyle = dir === -1 ? '#fb7185' : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, 66, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    drawCallout(ctx, cx - 92, cy - 42, 92, 62, '永久磁鐵（N / S 極）', 'right', '#fca5a5');
    drawCallout(ctx, cx + 22, cy - 34, cx + 115, 62, '通電銅線圈（產生磁力相推）', 'left', '#fde047');

    return running
      ? { badge: dir === -1 ? '↺ 逆時針反轉中' : '↻ 順時針正轉中', col: dir === -1 ? '#e11d48' : '#0284c7', text: `電流流進銅線圈產生磁力，和外圈磁鐵互相推拉而旋轉！（轉速約 ${spd.toFixed(1)}x）` }
      : coasting
        ? { badge: '🌀 慣性滑行減速中', col: '#475569', text: `沒有電力推力了，但線圈轉子靠著慣性正在平順減速停下（目前轉速 ${spd.toFixed(1)}x）！` }
        : { badge: '⏸️ 馬達靜止', col: '#64748b', text: '接通電源後，裡面的銅線圈就會變成電磁鐵，被旁邊的磁鐵推著轉動喔！' };
  }

  // -------------------- 7. 電線 X 光剖面（專治「外皮完好但內部銅線斷裂」！） --------------------
  function drawXrayWire(ctx, edge, t) {
    const isBroken = edge.fault === 'broken';
    const isDetached = state.detachedEdgeIds.has(edge.id) || state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to);
    const metrics = (!isDetached && state.simResult && state.simResult.wireMetrics)
      ? state.simResult.wireMetrics.get(edge.id)
      : null;
    const activeInfo = (!isDetached && state.simResult && state.simResult.activeEdges)
      ? state.simResult.activeEdges.get(edge.id)
      : null;

    const nFrom = state.nodes.find(n => n.id === edge.from);
    const nTo = state.nodes.find(n => n.id === edge.to);
    const lFrom = nFrom && App.data.COMPONENT_DEF[nFrom.type] ? App.data.COMPONENT_DEF[nFrom.type].label : '左端';
    const lTo = nTo && App.data.COMPONENT_DEF[nTo.type] ? App.data.COMPONENT_DEF[nTo.type].label : '右端';

    const cy = 155;

    // 兩端裸露銅端子
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(28, cy); ctx.lineTo(76, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(464, cy); ctx.lineTo(512, cy); ctx.stroke();

    // 外層塑膠絕緣皮（無論裡面有沒有斷，外觀外皮一律完整無缺！）
    ctx.save();
    ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(72, cy - 42, 396, 84, 14); ctx.fill(); ctx.stroke();
    // 上下塑膠管壁厚度
    ctx.fillStyle = 'rgba(234, 88, 12, 0.38)';
    ctx.fillRect(74, cy - 40, 392, 16);
    ctx.fillRect(74, cy + 24, 392, 16);
    ctx.restore();

    // 內部透明腔室（X光穿透後看到裡面的銅線）
    ctx.fillStyle = 'rgba(6, 17, 33, 0.82)';
    ctx.fillRect(74, cy - 24, 392, 48);

    // 繪製內部多股紅銅線
    const strands = [-9, -3, 3, 9];
    ctx.save();
    ctx.strokeStyle = isBroken ? '#d97706' : (activeInfo ? '#fbbf24' : '#b45309');
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    if (!isBroken) {
      strands.forEach(dy => {
        ctx.beginPath();
        ctx.moveTo(74, cy + dy);
        ctx.lineTo(466, cy + dy);
        ctx.stroke();
      });
    } else {
      // 中央明顯斷成兩截＋不規則毛邊銅絲
      strands.forEach((dy, idx) => {
        const leftBreak = 242 + (idx % 2 === 0 ? 7 : -3);
        const rightBreak = 298 + (idx % 2 === 0 ? -5 : 4);
        ctx.beginPath(); ctx.moveTo(74, cy + dy); ctx.lineTo(leftBreak, cy + dy + (idx - 1.5) * 2.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(466, cy + dy); ctx.lineTo(rightBreak, cy + dy - (idx - 1.5) * 2.2); ctx.stroke();
      });
      // 紅色斷裂警戒圈
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(270, cy, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fca5a5';
      ctx.font = '800 12px -apple-system, "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ 斷開！', 270, cy + 4);
    }
    ctx.restore();

    // 若導通且有電流，沿著銅線畫出流動電流粒子
    if (!isBroken && activeInfo) {
      const spd = activeInfo.weakTrickle ? 0.35 : Math.min(2.0, Math.max(0.55, (activeInfo.current || 0.14) / 0.14));
      const pts = activeInfo.dir === 'reverse' ? [[506, cy], [34, cy]] : [[34, cy], [506, cy]];
      const pCol = activeInfo.isShort ? '#f87171' : '#fde047';
      drawFlowParticles(ctx, pts, t * spd, activeInfo.weakTrickle ? 4 : 9, pCol, activeInfo.weakTrickle ? 3.2 : 4.6);
    }

    // 左右分流標註（零重疊）
    drawCallout(ctx, 148, cy - 34, 24, 44, '塑膠絕緣外皮（外觀完好）', 'left', '#fdba74');
    drawCallout(
      ctx,
      270, isBroken ? cy - 26 : cy - 8,
      516, 44,
      isBroken ? '🔍 內部銅芯斷裂！（空氣隔開）' : '內部多股紅銅線（良導體）',
      'right',
      isBroken ? '#f87171' : '#fde047'
    );
    drawCallout(ctx, 52, cy + 8, 24, 268, `左端：${lFrom}`, 'left', '#7dd3fc');
    drawCallout(ctx, 488, cy + 8, 516, 268, `右端：${lTo}`, 'right', '#7dd3fc');

    if (isDetached) {
      return { badge: '✂️ 電線已快拆', col: '#64748b', text: '這條電線目前處於「快拆剪斷」狀態，關閉快拆或再點一次即可接回！' };
    }
    if (isBroken) {
      return { badge: '🔍 發現故障：內部銅線斷裂', col: '#dc2626', text: '外面的塑膠皮看起來完全沒壞，但用 X 光照進裡面就發現：裡面的銅線已經斷成兩截，電流過不去！' };
    }
    const curVal = metrics ? metrics.current : 0;
    const voltVal = metrics ? metrics.voltage : 0;
    if (activeInfo) {
      const curStr = curVal < 0.01 ? `${(curVal * 1000).toFixed(1)} mA` : `${curVal.toFixed(2)} A (${Math.round(curVal * 1000)} mA)`;
      return activeInfo.weakTrickle
        ? { badge: `〰️ 極微弱電流 (${curStr})`, col: '#d97706', text: `銅線完好無缺，有極微弱電流通過（約 ${curStr}、電位 ${voltVal.toFixed(2)}V），但電力太弱不足以點亮燈泡。` }
        : { badge: `⚡ 銅線暢通 (${curVal.toFixed(2)} A)`, col: '#10b981', text: `內部銅線連續完整，正穩定傳送 ${curStr} 電流（相對負極電位 ${voltVal.toFixed(2)}V）！` };
    }
    return { badge: `⏸️ 銅線完整（無電流）`, col: '#64748b', text: `這條電線裡面的銅線沒有斷喔（目前電位 ${voltVal.toFixed(2)}V），沒亮的原因可能在別處！` };
  }

  function renderXrayFrame() {
    if (!state.xrayNodeId && !state.xrayEdgeId) return;
    if (!ensureCanvas()) return;

    const W = 540, H = 310;
    const t = state.animTick || 0;
    drawBlueprintBg(xctx, W, H);

    let summary = null;
    if (state.xrayEdgeId) {
      const edge = state.edges.find(e => e.id === state.xrayEdgeId);
      if (!edge) { closeXray(); return; }
      summary = drawXrayWire(xctx, edge, t);
    } else if (state.xrayNodeId) {
      const node = state.nodes.find(n => n.id === state.xrayNodeId);
      if (!node) { closeXray(); return; }
      const info = getNodeLiveInfo(node);
      if (node.type === 'bulb_tungsten') summary = drawXrayBulb(xctx, node, info, t);
      else if (node.type === 'battery_aa') summary = drawXrayBattery(xctx, node, info, t);
      else if (node.type === 'switch_knife') summary = drawXraySwitch(xctx, info, t);
      else if (node.type === 'material_probe') summary = drawXrayMaterial(xctx, node, info, t);
      else if (node.type === 'led_elem') summary = drawXrayLed(xctx, info, t);
      else if (node.type === 'motor_fan') summary = drawXrayMotor(xctx, node, info, t);
    }

    if (summary) {
      const badgeEl = document.getElementById('xray-status-badge');
      const descEl = document.getElementById('xray-desc');
      if (badgeEl) {
        badgeEl.textContent = summary.badge;
        badgeEl.style.background = summary.col;
      }
      if (descEl) descEl.textContent = summary.text;
    }
  }

  Object.assign(App.render, {
    openXray,
    openWireXray,
    closeXray,
    renderXrayFrame,
    isXraySupported
  });
})(window.CircuitApp);
