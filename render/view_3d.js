/* ============================================================
   render/view_3d.js — V4.2 真 3D 互動實驗桌引擎（修正右手坐標系高俯角相機＋透明發光燈泡＋點電線量測）
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  const cam = {
    yaw: -0.32,      // 水平旋轉角（-0.32 rad 讓串聯燈泡錯開不互擋）
    pitch: 0.90,     // 仰角（0.18=低側視 ~ 0.90=清爽52°高俯視 ~ 1.52=正上方俯視）
    dist: 640,       // 相機距離
    fov: 760,        // 透視焦距
    cx: 380,         // 視角中心 X
    cy: 340,         // 視角中心 Y
    autoSpin: false
  };

  let canvas = null;
  let ctx = null;
  let hitNodes = [];
  let hitEdges = [];
  let dragState = null;
  const touchPts = new Map();
  let pinchDist0 = null;
  let pinchCamDist0 = null;

  function init3D() {
    canvas = document.getElementById('canvas-3d');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    bind3DEvents();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function centerCameraOnCircuit() {
    if (!state.nodes.length) {
      cam.cx = 380; cam.cy = 340; cam.dist = 620; cam.baseDist = 620;
      syncZoomBadge3D();
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    state.nodes.forEach(n => {
      minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
    });
    cam.cx = (minX + maxX) / 2;
    cam.cy = (minY + maxY) / 2;
    const span = Math.max(maxX - minX + 200, maxY - minY + 200, 320);
    cam.dist = Math.max(460, Math.min(1150, span * 1.42));
    cam.baseDist = cam.dist;
    syncZoomBadge3D();
  }

  function syncZoomBadge3D() {
    if (!state.view3d) return;
    const btn = document.getElementById('btn-zoom-reset');
    if (!btn) return;
    const baseD = cam.baseDist || 620;
    const pct = Math.round((baseD / Math.max(120, cam.dist)) * 100);
    btn.textContent = `${pct}%`;
  }

  function zoom3D(factor) {
    if (!state.view3d) return;
    // factor > 1 代表放大（拉近相機，cam.dist 變小）
    cam.dist = Math.max(220, Math.min(1600, cam.dist / factor));
    syncZoomBadge3D();
    render3DFrame();
  }

  function reset3DZoom() {
    if (!state.view3d) return;
    centerCameraOnCircuit();
    render3DFrame();
  }

  function setCameraPreset(preset) {
    if (preset === 'iso') { cam.yaw = -0.32; cam.pitch = 0.90; }
    else if (preset === 'side') { cam.yaw = -0.25; cam.pitch = 0.34; }
    else if (preset === 'top') { cam.yaw = 0; cam.pitch = 1.50; }
    centerCameraOnCircuit();
    if (state.view3d) render3DFrame();
  }

  function set3DMode(enabled) {
    state.view3d = Boolean(enabled);
    if (!canvas) init3D();
    document.body.classList.toggle('mode-3d', state.view3d);
    if (canvas) canvas.classList.toggle('hidden', !state.view3d);
    if (App.dom.svgEl) App.dom.svgEl.classList.toggle('hidden', state.view3d);

    const badge = document.getElementById('desk-badge');
    if (badge) {
      badge.textContent = '🧊 真 3D 實驗桌（左鍵拖曳旋轉・右鍵平移・點電線看數據）';
      badge.classList.toggle('hidden', !state.view3d || Boolean(state.inspectedEdgeId));
    }

    if (state.view3d) {
      resizeCanvas();
      cam.yaw = -0.32;
      cam.pitch = 0.90;
      centerCameraOnCircuit();
      render3DFrame();
    }
  }

  // ====================================================================
  // 正確的右手 3D 軌道相機投影：
  // - 2D 畫布的 +Y 往下代表「越靠近觀察者（前方）」，因此先反轉為 Y = -(wy - cam.cy)
  // - +Z 代表「垂直實驗桌往上長高」
  // - 相機在上方俯視實驗桌，畫面中心放在視窗高度 46% 處（完美避開底部控制列）
  // ====================================================================
  function project(wx, wy, wz) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const X = wx - cam.cx;
    const Y = -(wy - cam.cy); // +Y = 畫面遠處(桌面上方), -Y = 靠近觀察者(桌面下方)
    const Z = wz - 16;

    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const rx = X * cy - Y * sy;
    const ry = X * sy + Y * cy; // ry > 0 越遠, ry < 0 越近

    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const camZ = cam.dist + ry * cp - Z * sp; // 距相機深度（越大越遠）
    const camY = ry * sp + Z * cp;            // 螢幕向上高度（越大越靠畫面上方）

    const safeZ = Math.max(90, camZ);
    const scale = cam.fov / safeZ;
    return {
      sx: w / 2 + rx * scale,
      sy: h * 0.46 - camY * scale,
      depth: safeZ,
      scale
    };
  }

  function localToWorld(node, lx, ly, lz) {
    const rad = ((node.rotation || 0) * Math.PI) / 180;
    const c = Math.cos(rad), s = Math.sin(rad);
    return {
      x: node.x + lx * c - ly * s,
      y: node.y + lx * s + ly * c,
      z: lz
    };
  }

  function drawPoly3D(pts3d, fill, stroke, lineWidth = 1) {
    const pts2d = pts3d.map(p => project(p.x, p.y, p.z));
    ctx.beginPath();
    pts2d.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function drawBoxLocal(node, cx, cy, z0, z1, w, d, colors) {
    const hw = w / 2, hd = d / 2;
    const corners = [
      localToWorld(node, cx - hw, cy - hd, z0),
      localToWorld(node, cx + hw, cy - hd, z0),
      localToWorld(node, cx + hw, cy + hd, z0),
      localToWorld(node, cx - hw, cy + hd, z0),
      localToWorld(node, cx - hw, cy - hd, z1),
      localToWorld(node, cx + hw, cy - hd, z1),
      localToWorld(node, cx + hw, cy + hd, z1),
      localToWorld(node, cx - hw, cy + hd, z1)
    ];
    const faces = [
      { idx: [0, 1, 5, 4], col: colors.side1 || colors.side },
      { idx: [1, 2, 6, 5], col: colors.side2 || colors.side },
      { idx: [2, 3, 7, 6], col: colors.side1 || colors.side },
      { idx: [3, 0, 4, 7], col: colors.side2 || colors.side },
      { idx: [4, 5, 6, 7], col: colors.top }
    ];
    faces.forEach(f => {
      const pts = f.idx.map(i => corners[i]);
      f.depth = pts.reduce((s, p) => s + project(p.x, p.y, p.z).depth, 0) / 4;
      f.pts = pts;
    });
    faces.sort((a, b) => b.depth - a.depth);
    faces.forEach(f => drawPoly3D(f.pts, f.col, colors.stroke || 'rgba(15,23,42,0.3)', 1));
  }

  function drawCylinderZ(node, cx, cy, z0, z1, r, colSide, colTop, stroke) {
    const segs = 16;
    const bot = [], top = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      bot.push(localToWorld(node, cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0));
      top.push(localToWorld(node, cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1));
    }
    const quads = [];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const pts = [bot[i], bot[j], top[j], top[i]];
      const depth = pts.reduce((s, p) => s + project(p.x, p.y, p.z).depth, 0) / 4;
      quads.push({ pts, depth });
    }
    quads.sort((a, b) => b.depth - a.depth);
    quads.forEach(q => drawPoly3D(q.pts, colSide, stroke || 'rgba(15,23,42,0.16)', 0.7));
    drawPoly3D(top, colTop, stroke || 'rgba(15,23,42,0.32)', 1);
  }

  function drawCylinderX(node, x0, x1, cy, cz, r, colSide, colCap0, colCap1) {
    const segs = 16;
    const ring0 = [], ring1 = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      ring0.push(localToWorld(node, x0, cy + Math.cos(a) * r, cz + Math.sin(a) * r));
      ring1.push(localToWorld(node, x1, cy + Math.cos(a) * r, cz + Math.sin(a) * r));
    }
    const faces = [];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const pts = [ring0[i], ring1[i], ring1[j], ring0[j]];
      const depth = pts.reduce((s, p) => s + project(p.x, p.y, p.z).depth, 0) / 4;
      faces.push({ pts, depth, col: colSide, stroke: 'rgba(0,0,0,0.08)' });
    }
    const d0 = ring0.reduce((s, p) => s + project(p.x, p.y, p.z).depth, 0) / segs;
    const d1 = ring1.reduce((s, p) => s + project(p.x, p.y, p.z).depth, 0) / segs;
    faces.push({ pts: ring0, depth: d0, col: colCap0, stroke: 'rgba(15,23,42,0.35)' });
    faces.push({ pts: ring1, depth: d1, col: colCap1, stroke: 'rgba(15,23,42,0.35)' });
    faces.sort((a, b) => b.depth - a.depth);
    faces.forEach(f => drawPoly3D(f.pts, f.col, f.stroke, 0.8));
  }

  function drawSphere3D(wx, wy, wz, radius, colCenter, colEdge, alpha = 1) {
    const p = project(wx, wy, wz);
    const sr = Math.max(2, radius * p.scale);
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(p.sx - sr * 0.3, p.sy - sr * 0.3, sr * 0.1, p.sx, p.sy, sr);
    grad.addColorStop(0, colCenter);
    grad.addColorStop(1, colEdge);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return p;
  }

  function drawBadge3D(wx, wy, wz, text, bgColor, textColor = '#ffffff') {
    const p = project(wx, wy, wz);
    ctx.save();
    ctx.font = 'bold 11.5px -apple-system, "Microsoft JhengHei", sans-serif';
    const tw = ctx.measureText(text).width + 14;
    const th = 21;
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(p.sx - tw / 2, p.sy - th / 2, tw, th, 10.5);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, p.sx, p.sy + 0.5);
    ctx.restore();
  }

  function drawLabTable() {
    const halfW = 460, halfH = 320, thick = 18;
    const c = [
      { x: cam.cx - halfW, y: cam.cy - halfH, z: 0 },
      { x: cam.cx + halfW, y: cam.cy - halfH, z: 0 },
      { x: cam.cx + halfW, y: cam.cy + halfH, z: 0 },
      { x: cam.cx - halfW, y: cam.cy + halfH, z: 0 },
      { x: cam.cx - halfW, y: cam.cy - halfH, z: -thick },
      { x: cam.cx + halfW, y: cam.cy - halfH, z: -thick },
      { x: cam.cx + halfW, y: cam.cy + halfH, z: -thick },
      { x: cam.cx - halfW, y: cam.cy + halfH, z: -thick }
    ];
    const sides = [
      { pts: [c[0], c[1], c[5], c[4]], col: '#1e293b' },
      { pts: [c[1], c[2], c[6], c[5]], col: '#0f172a' },
      { pts: [c[2], c[3], c[7], c[6]], col: '#1e293b' },
      { pts: [c[3], c[0], c[4], c[7]], col: '#0f172a' }
    ];
    sides.forEach(s => { s.depth = s.pts.reduce((acc, p) => acc + project(p.x, p.y, p.z).depth, 0) / 4; });
    sides.sort((a, b) => b.depth - a.depth);
    sides.forEach(s => drawPoly3D(s.pts, s.col, '#334155', 1.2));

    drawPoly3D([c[0], c[1], c[2], c[3]], '#17253b', '#38bdf8', 1.5);

    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = 1;
    const step = 60;
    for (let x = -halfW + step; x < halfW; x += step) {
      const a = project(cam.cx + x, cam.cy - halfH, 0.3);
      const b = project(cam.cx + x, cam.cy + halfH, 0.3);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    for (let y = -halfH + step; y < halfH; y += step) {
      const a = project(cam.cx - halfW, cam.cy + y, 0.3);
      const b = project(cam.cx + halfW, cam.cy + y, 0.3);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    }
    ctx.restore();
  }

  function getAnchorZ(node, anchorIdx) {
    switch (node.type) {
      case 'battery_aa': return 18;
      case 'dc': return 16;
      case 'ac': return 14;
      case 'material_probe': return 14;
      case 'xc_2310': return 22;
      case 'bulb_tungsten':
      case 'motor_fan':
      case 'switch_knife':
      case 'switch':
      case 'multi_switch':
      case 'switch_3way':
      case 'slide_switch':
      case 'heater':
      case 'diode':
      case 'resistor':
      case 'transformer':
      case 'alligator_red':
      case 'alligator_black':
        return 12;
      default:
        return 10;
    }
  }

  function drawComponent3D(node, simState, isDetached, maskActive) {
    ctx.save();
    if (isDetached) ctx.globalAlpha = 0.28;

    const sp = project(node.x, node.y, 0.5);
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sp.sx, sp.sy + 2, 32 * sp.scale, 16 * sp.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const st = (!maskActive && !isDetached && simState) ? simState : {};
    const g = {
      ctx, project, localToWorld, drawPoly3D, drawBoxLocal,
      drawCylinderZ, drawCylinderX, drawSphere3D, drawBadge3D
    };

    const fn = App.render.MODELS_3D && App.render.MODELS_3D[node.type];
    if (fn) {
      fn(g, node, st);
    } else {
      const def = App.data.COMPONENT_DEF[node.type];
      drawBoxLocal(node, 0, 0, 0, 18, Math.min(80, def.width), Math.min(60, def.height), { top: '#e2e8f0', side1: '#94a3b8', side2: '#64748b' });
      drawBadge3D(node.x, node.y, 34, def.label, 'rgba(30,41,59,0.85)');
    }

    if (isDetached) drawBadge3D(node.x, node.y, 58, '✂️ 已拔除', '#64748b');
    ctx.restore();

    const hitCenter = project(node.x, node.y, 18);
    hitNodes.push({ node, sx: hitCenter.sx, sy: hitCenter.sy, r: Math.max(22, 32 * hitCenter.scale), depth: hitCenter.depth });
  }

  function drawWiresAndBalls3D(nodeMap, maskActive) {
    hitEdges = [];
    const halfCycle = state.lastHalfCycle;

    state.edges.forEach(edge => {
      const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
      if (!res) return;
      const n1 = nodeMap[edge.from], n2 = nodeMap[edge.to];
      const z1 = getAnchorZ(n1, res.fIdx);
      const z2 = getAnchorZ(n2, res.tIdx);

      const isDetached = state.detachedEdgeIds.has(edge.id) || state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to);
      const isShort = !maskActive && !isDetached && (state.diagReport.shortEdges.has(edge.id) || (state.simResult && state.simResult.shortEdges && state.simResult.shortEdges.has(edge.id)));
      const activeInfo = (!maskActive && !isDetached && state.isSimulating && state.simResult) ? state.simResult.activeEdges.get(edge.id) : null;
      const isInspected = state.inspectedEdgeId === edge.id;

      const steps = 18;
      const pts3d = [];
      const dist2d = Math.hypot(res.p2.x - res.p1.x, res.p2.y - res.p1.y);
      const archH = Math.min(40, Math.max(14, dist2d * 0.14));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = res.p1.x + (res.p2.x - res.p1.x) * t;
        const y = res.p1.y + (res.p2.y - res.p1.y) * t;
        const baseZ = z1 + (z2 - z1) * t;
        const z = baseZ + Math.sin(t * Math.PI) * archH;
        pts3d.push({ x, y, z });
      }

      if (!isDetached) {
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.38)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        pts3d.forEach((p, i) => {
          const sp = project(p.x, p.y, 0.6);
          if (i === 0) ctx.moveTo(sp.sx, sp.sy); else ctx.lineTo(sp.sx, sp.sy);
        });
        ctx.stroke();
        ctx.restore();
      }

      let col = '#64748b';
      let lw = 4.2;
      if (isDetached) { col = '#64748b'; lw = 2.5; }
      else if (isShort) { col = '#ef4444'; lw = 6.5; }
      else if (activeInfo) {
        col = (state.rainbowPaths && activeInfo.branchColor)
          ? activeInfo.branchColor
          : ((activeInfo.isDC || halfCycle === 1) ? '#f59e0b' : '#06b6d4');
        lw = 5;
      }

      const pts2d = pts3d.map(p => project(p.x, p.y, p.z));
      hitEdges.push({ edge, pts2d });

      // 若為目前點選量測的電線，外層加亮青光圈
      if (isInspected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = lw + 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts2d.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.stroke();
        ctx.restore();
      }

      // 判斷是否為「🌈 通路透視」下的多迴圈共用幹線（雙色／多色並肩共軌呈現）
      const streamCols = (!isShort && !isDetached && activeInfo && state.rainbowPaths
        && Array.isArray(activeInfo.branchColors) && activeInfo.branchColors.length >= 2)
        ? activeInfo.branchColors
        : null;

      ctx.save();
      if (isDetached) { ctx.globalAlpha = 0.28; ctx.setLineDash([6, 6]); }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (streamCols) {
        const k = streamCols.length;
        const strandW = k === 2 ? 3.6 : 2.9;
        const spread = k === 2 ? 2.2 : 2.0;
        for (let s = 0; s < k; s++) {
          const off = (s - (k - 1) / 2) * spread * 2;
          ctx.strokeStyle = streamCols[s];
          ctx.lineWidth = strandW;
          ctx.beginPath();
          for (let i = 0; i < pts2d.length; i++) {
            const prev = pts2d[Math.max(0, i - 1)];
            const next = pts2d[Math.min(pts2d.length - 1, i + 1)];
            const dx = next.sx - prev.sx;
            const dy = next.sy - prev.sy;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const px = pts2d[i].sx + nx * off;
            const py = pts2d[i].sy + ny * off;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts2d.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.stroke();
      }
      ctx.restore();

      // 兩端金屬壓接端子套環（讓導線 100% 實體咬合在鎖線柱上，零懸空感）
      if (!isDetached) {
        drawSphere3D(res.p1.x, res.p1.y, z1, 3.3, '#fef3c7', '#b45309', 0.95);
        drawSphere3D(res.p2.x, res.p2.y, z2, 3.3, '#fef3c7', '#b45309', 0.95);
      }

      if (activeInfo && !maskActive && !isDetached) {
        const baseCount = Math.max(2, Math.floor(dist2d / 52));
        const ballCount = streamCols ? Math.max(4, baseCount * 2) : baseCount;
        const rawPhase = (App.runtime.edgePhases && App.runtime.edgePhases.get(edge.id)) || 0;
        const phase = (((rawPhase / Math.max(60, dist2d)) % 1) + 1) % 1;
        const defaultBallCol = isShort ? '#dc2626' : (activeInfo.capFlow === 'charging' ? '#0ea5e9' : col);
        for (let b = 0; b < ballCount; b++) {
          const t = (b / ballCount + phase) % 1;
          const idxF = t * steps;
          const i0 = Math.min(steps - 1, Math.floor(idxF));
          const frac = idxF - i0;
          const a = pts3d[i0], c = pts3d[i0 + 1];
          const bx = a.x + (c.x - a.x) * frac;
          const by = a.y + (c.y - a.y) * frac;
          const bz = a.z + (c.z - a.z) * frac;
          const bCol = streamCols ? streamCols[b % streamCols.length] : defaultBallCol;
          const rBall = isShort ? 7.2 : (activeInfo.weakTrickle ? 3.8 : 5.5);
          const aBall = activeInfo.weakTrickle ? 0.65 : 0.95;
          drawSphere3D(bx, by, bz, rBall, '#ffffff', bCol, aBall);
        }
      }
    });
  }

  function render3DFrame() {
    if (!state.view3d || !ctx || !canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (cam.autoSpin && !dragState) {
      cam.yaw += 0.0055;
    }

    const bg = ctx.createRadialGradient(w / 2, h * 0.42, 40, w / 2, h / 2, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawLabTable();

    const maskActive = state.isSimulating && state.predictMask;
    const nodeMap = {};
    state.nodes.forEach(n => { nodeMap[n.id] = n; });

    hitNodes = [];
    const sortedNodes = state.nodes.map(n => ({
      node: n,
      depth: project(n.x, n.y, 16).depth
    })).sort((a, b) => b.depth - a.depth);

    sortedNodes.forEach(({ node }) => {
      const isDetached = state.detachedNodeIds.has(node.id);
      const loadInfo = (state.isSimulating && !maskActive && !isDetached && state.simResult)
        ? (state.simResult.activeLoads.get(node.id) || {})
        : {};
      const simState = Object.assign({}, state.simStates[node.id] || {}, loadInfo);
      drawComponent3D(node, simState, isDetached, maskActive);
    });

    drawWiresAndBalls3D(nodeMap, maskActive);
  }

  function bind3DEvents() {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPts.size === 2) {
        dragState = null;
        const [p1, p2] = [...touchPts.values()];
        pinchDist0 = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        pinchCamDist0 = cam.dist;
        return;
      }
      const isPan = e.button === 2 || e.shiftKey;
      dragState = {
        isPan,
        x0: e.clientX, y0: e.clientY,
        yaw0: cam.yaw, pitch0: cam.pitch,
        cx0: cam.cx, cy0: cam.cy,
        moved: false
      };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPts.size === 2 && pinchDist0) {
        const [p1, p2] = [...touchPts.values()];
        const d = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        cam.dist = Math.max(220, Math.min(1600, pinchCamDist0 * (pinchDist0 / d)));
        syncZoomBadge3D();
        render3DFrame();
        return;
      }
      if (!dragState) return;
      const dx = e.clientX - dragState.x0;
      const dy = e.clientY - dragState.y0;
      if (Math.hypot(dx, dy) > 5) dragState.moved = true;
      if (dragState.moved) {
        if (dragState.isPan) {
          const factor = cam.dist / cam.fov;
          const worldDx = dx * factor;
          const worldDy = dy * factor / Math.max(0.35, Math.sin(cam.pitch));
          const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
          cam.cx = dragState.cx0 - (worldDx * c + worldDy * s);
          cam.cy = dragState.cy0 - (-worldDx * s + worldDy * c);
        } else {
          cam.yaw = dragState.yaw0 + dx * 0.0085;
          cam.pitch = Math.max(0.18, Math.min(1.52, dragState.pitch0 + dy * 0.0075));
        }
        render3DFrame();
      }
    });

    const handleUp = (e) => {
      touchPts.delete(e.pointerId);
      if (touchPts.size < 2) pinchDist0 = null;
      if (dragState && !dragState.moved) {
        handle3DClick(e.clientX, e.clientY);
      }
      dragState = null;
    };
    canvas.addEventListener('pointerup', handleUp);
    canvas.addEventListener('pointercancel', handleUp);

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      cam.dist = Math.max(220, Math.min(1600, cam.dist * (e.deltaY > 0 ? 1.09 : 0.91)));
      syncZoomBadge3D();
      render3DFrame();
    }, { passive: false });
  }

  function handle3DClick(cx, cy) {
    // 1. 先檢查是否點到 3D 電線（若不在元件正中心，優先讓老師/學生點電線量測！）
    let bestEdge = null, bestDist = 15;
    for (const he of hitEdges) {
      for (const p of he.pts2d) {
        const d = Math.hypot(cx - p.sx, cy - p.sy);
        if (d < bestDist) { bestDist = d; bestEdge = he.edge; }
      }
    }

    // 2. 檢查是否點到 3D 元件
    const sortedHits = [...hitNodes].sort((a, b) => a.depth - b.depth);
    for (const h of sortedHits) {
      if (Math.hypot(cx - h.sx, cy - h.sy) <= h.r) {
        App.render.handleSimNodeTap(h.node);
        render3DFrame();
        return;
      }
    }

    // 3. 點到電線：X光模式開電線透視、快拆模式就剪斷、一般模擬模式開啟「⚡ 電線即時量測卡」
    if (bestEdge) {
      if (state.xrayMode && (!state.flags || state.flags.showXray !== false) && App.render.openWireXray) {
        App.render.openWireXray(bestEdge.id);
      } else if (state.detachMode) {
        const eid = bestEdge.id;
        if (state.detachedEdgeIds.has(eid)) {
          state.detachedEdgeIds.delete(eid);
          App.engine.showToast('🔌 已接回電線');
        } else {
          state.detachedEdgeIds.add(eid);
          App.engine.showToast('✂️ 已暫時剪斷電線');
        }
        App.render.renderAll();
      } else if (!state.flags || state.flags.showWireMeter !== false) {
        App.ui.inspectWire(bestEdge.id);
      }
      return;
    }

    // 點空白處關閉電線量測卡
    if (state.inspectedEdgeId) {
      App.ui.inspectWire(null);
    }
  }

  function toggleAutoSpin() {
    cam.autoSpin = !cam.autoSpin;
    return cam.autoSpin;
  }

  Object.assign(App.render, {
    init3D,
    set3DMode,
    setCameraPreset,
    toggleAutoSpin,
    render3DFrame,
    zoom3D,
    reset3DZoom,
    syncZoomBadge3D,
    _cam3d: cam,
    _project3d: project
  });
})(window.CircuitApp);
