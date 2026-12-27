/* ============================================================
   render/svg_canvas.js — SVG 向量畫布渲染（2D / 2.5D 雙視覺、真實亮度、快拆、預測遮罩）
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  function useElementarySolver() {
    return App.engine.shouldUseDCSolver ? App.engine.shouldUseDCSolver() : true;
  }

  function updateViewportTransform() {
    App.dom.viewportEl.setAttribute('transform', `translate(${state.pan.x}, ${state.pan.y}) scale(${state.zoom})`);
    App.dom.gridPattern.setAttribute('patternTransform', `translate(${state.pan.x}, ${state.pan.y}) scale(${state.zoom})`);
    if (state.view3d && App.render.syncZoomBadge3D) App.render.syncZoomBadge3D();
    else document.getElementById('btn-zoom-reset').textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function renderAll() {
    updateViewportTransform();

    // 離線診斷
    state.diagReport = App.engine.runOfflineDiagnostics();
    App.ui.renderDiagDrawer();

    const halfCycle = App.engine.getCurrentHalfCycle();
    state.lastHalfCycle = halfCycle;

    if (state.isSimulating) {
      state.simResult = useElementarySolver()
        ? App.engine.solveDC()
        : App.engine.solveCircuit(halfCycle);
    } else {
      state.simResult = null;
    }

    const maskActive = state.isSimulating && state.predictMask;
    const nodeMap = {};
    state.nodes.forEach(n => { nodeMap[n.id] = n; });

    // 1. 渲染導線層（含 2.5D 懸空陰影與快拆虛線）
    let shadowsHtml = '';
    let edgesHtml = '';
    const connectedPinColor = new Map();
    const is25d = state.view25d;

    state.edges.forEach(edge => {
      const res = App.engine.resolveEdgeAnchors(edge, nodeMap);
      if (!res) return;
      const pts = [res.p1, ...(edge.waypoints || []), res.p2];
      const lift = is25d ? 14 : 0;
      const d = App.engine.buildPathD(pts, edge.lineMode || 'orthogonal', lift);
      const dShadow = is25d ? App.engine.buildPathD(pts, edge.lineMode || 'orthogonal', -10) : '';

      const isDetached = state.detachedEdgeIds.has(edge.id) || state.detachedNodeIds.has(edge.from) || state.detachedNodeIds.has(edge.to);
      const isShort = !maskActive && !isDetached && (state.diagReport.shortEdges.has(edge.id) || (state.simResult && state.simResult.shortEdges && state.simResult.shortEdges.has(edge.id)));
      const activeInfo = (!maskActive && !isDetached && state.isSimulating) ? state.simResult.activeEdges.get(edge.id) : null;
      const isEmi = (!maskActive && !isDetached && state.isSimulating && state.showEmiLayer && state.simResult.emiEdges.has(edge.id));

      let stroke = is25d ? '#94a3b8' : '#334155';
      let width = 3.2;
      let dash = '';
      let cls = '';
      let opacity = 1;

      if (isDetached) {
        stroke = '#94a3b8'; width = 2.5; dash = 'stroke-dasharray="5 5"'; opacity = 0.35;
      } else if (isShort) {
        stroke = '#ef4444'; width = 5.5; cls = 'short-wire-anim';
      } else if (!state.isSimulating && state.mode === 'delete') {
        stroke = '#ef4444';
      } else if (activeInfo) {
        if (state.rainbowPaths && activeInfo.branchColor) {
          stroke = activeInfo.branchColor;
          width = 5;
        } else {
          stroke = (activeInfo.isDC || halfCycle === 1) ? '#f59e0b' : '#06b6d4';
          width = 4.2;
        }
      } else if (isEmi) {
        stroke = '#a855f7'; width = 2.2; dash = 'stroke-dasharray="5 5"';
      } else if (state.isSimulating) {
        stroke = is25d ? '#475569' : '#cbd5e1'; width = 2.8;
      }

      if (is25d && !isDetached) {
        shadowsHtml += `<path d="${dShadow}" stroke="#020617" stroke-width="${width + 2}" opacity="0.42" fill="none" stroke-linecap="round" pointer-events="none" />`;
      }

      if (!isDetached) {
        const jointCol = isShort ? '#dc2626' : (activeInfo ? stroke : '#1e293b');
        connectedPinColor.set(`${edge.from}:${res.fIdx}`, jointCol);
        connectedPinColor.set(`${edge.to}:${res.tIdx}`, jointCol);
      }

      const isInspected = state.isSimulating && state.inspectedEdgeId === edge.id;
      const isEditSelEdge = !state.isSimulating && state.selectedEdgeId === edge.id;
      const canShowTeacherFault = Boolean(state.flags && state.flags.showFaultEditor);
      const isTeacherBrokenEdge = !state.isSimulating && canShowTeacherFault && edge.fault === 'broken';
      const wireCursor = (!state.isSimulating && (state.mode === 'delete' || state.mode === 'select')) || state.isSimulating ? 'pointer' : 'default';
      const midPt = pts.length >= 2 ? {
        x: (pts[0].x + pts[pts.length - 1].x) / 2,
        y: (pts[0].y + pts[pts.length - 1].y) / 2 + ((edge.lineMode || 'orthogonal') === 'curve' ? 14 : 0)
      } : null;
      const multiCols = (!isShort && !isDetached && activeInfo && state.rainbowPaths
        && Array.isArray(activeInfo.branchColors) && activeInfo.branchColors.length >= 2)
        ? activeInfo.branchColors
        : null;
      const overlayPathsHtml = multiCols
        ? multiCols.slice(1).map((mc, mIdx) => {
            const seg = 12;
            const gap = seg * (multiCols.length - 1);
            const offset = seg * (mIdx + 1);
            return `<path d="${d}" stroke="${mc}" stroke-width="${width}" stroke-dasharray="${seg} ${gap}" stroke-dashoffset="${offset}" stroke-linecap="butt" fill="none" pointer-events="none" />`;
          }).join('')
        : '';

      edgesHtml += `
        <g class="edge-group" data-edge-id="${edge.id}" opacity="${opacity}">
          <path d="${d}" stroke="transparent" stroke-width="20" fill="none" style="cursor:${wireCursor}" />
          ${isInspected ? `<path d="${d}" stroke="#38bdf8" stroke-width="${width + 7}" opacity="0.7" stroke-linecap="round" fill="none" pointer-events="none" />` : ''}
          ${isEditSelEdge ? `<path d="${d}" stroke="#3b82f6" stroke-width="${width + 6}" opacity="0.45" stroke-linecap="round" fill="none" pointer-events="none" />` : ''}
          <path id="edge-path-${edge.id}" class="${cls}" d="${d}" stroke="${isTeacherBrokenEdge ? '#7c3aed' : stroke}" stroke-width="${width}" ${isTeacherBrokenEdge ? 'stroke-dasharray="7 4"' : dash} stroke-linecap="round" fill="none" pointer-events="none" />
          ${overlayPathsHtml}
          ${(isTeacherBrokenEdge && midPt) ? `<g transform="translate(${midPt.x.toFixed(1)}, ${midPt.y.toFixed(1)})" pointer-events="none"><rect x="-28" y="-9" width="56" height="17" rx="8" fill="#7c3aed" /><text x="0" y="2.5" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">🕵️ 內斷</text></g>` : ''}
        </g>`;
    });
    if (App.dom.layerWireShadows) App.dom.layerWireShadows.innerHTML = shadowsHtml;
    App.dom.layerEdges.innerHTML = edgesHtml;

    // 2. 預覽連線（含磁吸目標亮圈）
    if (!state.isSimulating && state.mode === 'connect' && state.connectingFrom && state.livePos) {
      const sn = nodeMap[state.connectingFrom.nodeId];
      if (sn) {
        const anchors = App.engine.getAbsAnchors(sn);
        const p1 = anchors[state.connectingFrom.anchorIndex] || { x: sn.x, y: sn.y };
        const snapTarget = App.engine.findNearestAnchor(state.livePos, 36, state.connectingFrom);
        const endPt = snapTarget ? { x: snapTarget.x, y: snapTarget.y } : state.livePos;
        const d = App.engine.buildPathD([p1, ...state.waypoints, endPt], state.lineMode);
        App.dom.layerPreview.innerHTML = `
          <path d="${d}" stroke="#f59e0b" stroke-width="3.2" stroke-dasharray="6 6" stroke-linecap="round" fill="none" pointer-events="none" />
          ${snapTarget ? `<circle cx="${snapTarget.x}" cy="${snapTarget.y}" r="11" fill="none" stroke="#10b981" stroke-width="3" pointer-events="none" />` : ''}`;
      }
    } else {
      App.dom.layerPreview.innerHTML = '';
    }

    // 3. 框選矩陣
    if (App.runtime.boxSelectRect) {
      const x = Math.min(App.runtime.boxSelectRect.x1, App.runtime.boxSelectRect.x2);
      const y = Math.min(App.runtime.boxSelectRect.y1, App.runtime.boxSelectRect.y2);
      const w = Math.abs(App.runtime.boxSelectRect.x2 - App.runtime.boxSelectRect.x1);
      const h = Math.abs(App.runtime.boxSelectRect.y2 - App.runtime.boxSelectRect.y1);
      App.dom.layerSelection.innerHTML = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#3b82f6" fill-opacity="0.12" stroke="#3b82f6" stroke-width="2" stroke-dasharray="4 4" pointer-events="none" />`;
    } else {
      App.dom.layerSelection.innerHTML = '';
    }

    // 4. 元件層
    let nodesHtml = '';
    state.nodes.forEach(node => {
      const def = App.data.COMPONENT_DEF[node.type];
      if (!def) return;
      const isSel = !state.isSimulating && state.selectedIds.has(node.id);
      const isDetached = state.detachedNodeIds.has(node.id);
      const isVertical = node.rotation === 90 || node.rotation === 270;
      const labelY = ((isVertical ? def.width : def.height) / 2) + 25;

      const loadInfo = (state.isSimulating && !maskActive && !isDetached) ? (state.simResult.activeLoads.get(node.id) || {}) : {};
      const rawSimState = state.isSimulating ? Object.assign({}, state.simStates[node.id] || {}, loadInfo) : (node.materialId ? { materialId: node.materialId } : null);
      // 隱藏燒斷在模擬外觀上不破梗（僅 X 光透視才看得到斷裂鎢絲）
      const simState = (rawSimState && rawSimState.hiddenBurned)
        ? Object.assign({}, rawSimState, { burned: false })
        : rawSimState;
      const isInteractive = state.isSimulating && (
        state.detachMode ||
        ['switch', 'switch_knife', 'material_probe', 'multi_switch', 'switch_3way', 'slide_switch', 'xc_2310', 'thermostat'].includes(node.type)
      );
      const isEmiNode = !maskActive && state.isSimulating && state.showEmiLayer && state.simResult.emiNodes.has(node.id);

      let jointsHtml = '';
      if (node.type !== 'node' && def.anchors) {
        def.anchors.forEach((a, i) => {
          const jCol = connectedPinColor.get(`${node.id}:${i}`);
          if (jCol) {
            jointsHtml += `<circle cx="${a.x}" cy="${a.y}" r="3.6" fill="${jCol}" stroke="#ffffff" stroke-width="1.2" pointer-events="none" />`;
          }
        });
      }

      let anchorsHtml = '';
      if (!state.isSimulating && state.mode === 'connect' && def.anchors) {
        def.anchors.forEach((a, i) => {
          const isStart = state.connectingFrom && state.connectingFrom.nodeId === node.id && state.connectingFrom.anchorIndex === i;
          anchorsHtml += `
            <g class="anchor-hit" style="cursor:crosshair" data-node-id="${node.id}" data-anchor-idx="${i}">
              <circle cx="${a.x}" cy="${a.y}" r="22" fill="transparent" />
              <circle cx="${a.x}" cy="${a.y}" r="${isStart ? 8.5 : 6.2}" fill="${isStart ? '#f59e0b' : '#3b82f6'}" stroke="white" stroke-width="1.8" pointer-events="none" />
            </g>`;
        });
      }

      let badgesHtml = '';
      if (!state.isSimulating && node.fault && state.flags && state.flags.showFaultEditor) {
        const fTxt = node.fault === 'dead' ? '🕵️ 電力不足' : node.fault === 'burned' ? '🕵️ 隱藏燒斷' : '🕵️ 故障';
        badgesHtml += `<g transform="translate(0, -40)" pointer-events="none"><rect x="-34" y="-10" width="68" height="17" rx="8" fill="#7c3aed" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">${fTxt}</text></g>`;
      }
      if (isDetached && state.isSimulating) {
        badgesHtml += `<g transform="translate(0, -34)" pointer-events="none"><rect x="-28" y="-10" width="56" height="17" rx="8" fill="#64748b" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">✂️ 已拔除</text></g>`;
      }
      if (!maskActive && !isDetached && state.isSimulating) {
        if (node.type === 'bulb_tungsten') {
          if (simState.burned) {
            badgesHtml += `<g transform="translate(0, -44)" pointer-events="none"><rect x="-30" y="-10" width="60" height="17" rx="8" fill="#dc2626" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">💥 燒斷了</text></g>`;
          } else if (simState.level === 3) {
            badgesHtml += `<g transform="translate(0, -44)" pointer-events="none"><rect x="-24" y="-10" width="48" height="17" rx="8" fill="#f59e0b" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">✨ 超亮</text></g>`;
          } else if (simState.level === 2) {
            badgesHtml += `<g transform="translate(0, -44)" pointer-events="none"><rect x="-26" y="-10" width="52" height="17" rx="8" fill="#10b981" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">💡 正常亮</text></g>`;
          } else if (simState.level === 1) {
            badgesHtml += `<g transform="translate(0, -44)" pointer-events="none"><rect x="-24" y="-10" width="48" height="17" rx="8" fill="#d97706" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">🕯️ 微暗</text></g>`;
          }
        }
        if (node.type === 'battery_aa' || node.type === 'dc') {
          if (simState.overheat) {
            badgesHtml += `<g transform="translate(0, -34)" pointer-events="none"><rect x="-32" y="-10" width="64" height="17" rx="8" fill="#dc2626" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">🔥 短路發燙</text></g>`;
          } else if (state.simElapsedMin > 0 && typeof simState.emf === 'number' && !simState.hiddenDead) {
            const isExhausted = (simState.soc ?? 1) <= 0.002 || simState.emf < 0.02;
            const bCol = isExhausted ? '#475569' : ((simState.soc ?? 1) <= 0.12 ? '#b45309' : '#0f766e');
            const bTxt = isExhausted ? '🪫 0.00V 耗盡' : `🔋 ${simState.emf.toFixed(2)}V`;
            badgesHtml += `<g transform="translate(0, -34)" pointer-events="none"><rect x="-38" y="-10" width="76" height="17" rx="8" fill="${bCol}" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">${bTxt}</text></g>`;
          }
        }
        if (node.type === 'motor_fan' && simState.running) {
          const txt = simState.direction === -1 ? '↺ 反轉中' : '↻ 正轉中';
          badgesHtml += `<g transform="translate(0, -40)" pointer-events="none"><rect x="-26" y="-10" width="52" height="17" rx="8" fill="${simState.direction === -1 ? '#e11d48' : '#0284c7'}" /><text x="0" y="2" text-anchor="middle" font-size="9.5" fill="white" font-weight="bold">${txt}</text></g>`;
        }
        if (node.type === 'xc_2310') {
          const g = simState.gear ?? 2;
          const bg = g === 0 ? '#64748b' : g === 1 ? '#f59e0b' : '#ef4444';
          const txt = g === 0 ? '0: 關閉' : g === 1 ? '1: 溫風(半波)' : '2: 熱風(全波)';
          badgesHtml += `<g transform="translate(0, -48)" pointer-events="none"><rect x="-38" y="-11" width="76" height="18" rx="9" fill="${bg}" /><text x="0" y="2" text-anchor="middle" font-size="10" fill="white" font-weight="bold">${txt}</text></g>`;
        }
        if ((node.type === 'diode' || node.type === 'led_elem') && simState.blocking) {
          badgesHtml += `<g transform="translate(0, -34)" pointer-events="none"><rect x="-22" y="-9" width="44" height="15" rx="7" fill="#ef4444" /><text x="0" y="2" text-anchor="middle" font-size="9" fill="white" font-weight="bold">逆向阻擋</text></g>`;
        }
        if (node.type === 'thermostat' && simState.closed === false) {
          badgesHtml += `<g transform="translate(0, -24)" pointer-events="none"><rect x="-24" y="-9" width="48" height="15" rx="7" fill="#dc2626" /><text x="0" y="2" text-anchor="middle" font-size="9" fill="white" font-weight="bold">過熱跳脫</text></g>`;
        }
        if (isEmiNode) {
          badgesHtml += `<g transform="translate(0, ${labelY - 2})" pointer-events="none"><rect x="-28" y="-9" width="56" height="14" rx="7" fill="#f3e8ff" stroke="#c084fc" stroke-width="1" /><text x="0" y="1" text-anchor="middle" font-size="8.5" fill="#7e22ce" font-weight="bold">${node.type === 'ground' ? '參考地' : 'EMI濾波'}</text></g>`;
        }
      }

      const shadowAttr = is25d ? 'filter="url(#desk-25d-shadow)"' : (isSel ? 'filter="url(#node-shadow)"' : '');
      const strokeCol = is25d ? '#e2e8f0' : '#1e293b';

      nodesHtml += `
        <g class="node-group" data-node-id="${node.id}" transform="translate(${node.x}, ${node.y})" opacity="${isDetached ? 0.32 : 1}">
          <g transform="rotate(${node.rotation || 0})" style="cursor:pointer;color:${strokeCol};">
            ${isSel ? `<rect x="${-(def.width / 2 + 10)}" y="${-(def.height / 2 + 10)}" width="${def.width + 20}" height="${def.height + 20}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-dasharray="4 4" rx="8" />` : ''}
            ${isInteractive ? `<rect x="${-(def.width / 2 + 6)}" y="${-(def.height / 2 + 6)}" width="${def.width + 12}" height="${def.height + 12}" fill="none" stroke="${state.detachMode ? '#ef4444' : '#f59e0b'}" stroke-width="1.6" stroke-dasharray="3 3" rx="8" opacity="0.8" />` : ''}
            <rect x="${-(def.width / 2 - 4)}" y="${-(def.height / 2 - 4)}" width="${def.width - 8}" height="${def.height - 8}" fill="transparent" rx="8" />
            <g ${shadowAttr}>${def.render(simState, node.id)}</g>
            ${jointsHtml}
            ${anchorsHtml}
          </g>
          ${(!state.isSimulating && node.type !== 'node' && isSel) ? `<text x="0" y="${labelY}" text-anchor="middle" font-size="11.5" fill="${is25d ? '#e2e8f0' : '#475569'}" font-weight="bold" pointer-events="none">${def.label}</text>` : ''}
          ${badgesHtml}
        </g>`;
    });
    App.dom.layerNodes.innerHTML = nodesHtml;

    if (!state.isSimulating || maskActive) App.dom.layerBalls.innerHTML = '';
    else renderBallsFrame();

    if (state.view3d && App.render.render3DFrame) App.render.render3DFrame();
    if (App.ui.renderWireMeterCard) App.ui.renderWireMeterCard();
    App.ui.updateToolbarUI();
  }

  function advanceEdgePhases(dtTick) {
    if (!state.simResult || !state.simResult.activeEdges) return;
    const phases = App.runtime.edgePhases || (App.runtime.edgePhases = new Map());
    state.edges.forEach(edge => {
      const activeInfo = state.simResult.activeEdges.get(edge.id);
      if (!activeInfo) return;
      const speedScale = activeInfo.weakTrickle
        ? 0.24
        : (activeInfo.current ? Math.min(2.0, Math.max(0.45, activeInfo.current / 0.16)) : 1);
      const dirSign = activeInfo.dir === 'reverse' ? -1 : 1;
      const prev = phases.get(edge.id) || 0;
      phases.set(edge.id, prev + dtTick * 1.35 * speedScale * dirSign);
    });
  }


  // V4.7.0 馬達角位移相位積分器 + 物理旋轉慣性阻尼（徹底根治降速回跳卡頓）
  function advanceMotorKinematics(dtTick) {
    const kinMap = App.runtime.motorKinematics || (App.runtime.motorKinematics = new Map());
    const maskActive = state.isSimulating && state.predictMask;
    state.nodes.forEach(node => {
      if (node.type !== 'motor_fan' && node.type !== 'motor') return;
      let kin = kinMap.get(node.id);
      if (!kin) {
        kin = { angleDeg: 22, angleRad: 0.384, omega: 0 };
        kinMap.set(node.id, kin);
      }
      const isDetached = state.detachedNodeIds && state.detachedNodeIds.has(node.id);
      const info = (!maskActive && !isDetached && state.simResult && state.simResult.activeLoads)
        ? state.simResult.activeLoads.get(node.id)
        : null;
      const targetOmega = (info && info.running) ? (info.speed || 1) * (info.direction || 1) : 0;

      const accelerating = Math.abs(targetOmega) > Math.abs(kin.omega) && (targetOmega * kin.omega >= 0);
      const rate = accelerating ? 0.16 : 0.055;
      const alpha = Math.min(1, dtTick * rate);
      kin.omega += (targetOmega - kin.omega) * alpha;
      if (targetOmega === 0 && Math.abs(kin.omega) < 0.015) kin.omega = 0;

      kin.angleDeg = ((kin.angleDeg + dtTick * 9.0 * kin.omega) % 360 + 360) % 360;
      kin.angleRad = (kin.angleDeg * Math.PI) / 180;
    });
  }

  function renderBallsFrame() {
    if (!state.isSimulating || !state.simResult || state.predictMask) return;
    const halfCycle = state.lastHalfCycle;
    const spacing = 46;
    const phases = App.runtime.edgePhases || (App.runtime.edgePhases = new Map());

    let ballsHtml = '';
    state.edges.forEach(edge => {
      const activeInfo = state.simResult.activeEdges.get(edge.id);
      const pathEl = document.getElementById(`edge-path-${edge.id}`);
      const isShort = (activeInfo && activeInfo.isShort) || state.diagReport.shortEdges.has(edge.id);

      // 輕量同步 2D 導線高亮色（不重繪整個 DOM，保持 60fps 絲滑）
      if (pathEl) {
        if (isShort) {
          pathEl.setAttribute('stroke', '#dc2626');
        } else if (activeInfo) {
          const capCol = activeInfo.capFlow === 'charging' ? '#0ea5e9' : (activeInfo.capFlow === 'discharging' ? '#f59e0b' : null);
          const wireCol = capCol || (state.rainbowPaths && activeInfo.branchColor ? activeInfo.branchColor : ((activeInfo.isDC || halfCycle === 1) ? '#f59e0b' : '#06b6d4'));
          pathEl.setAttribute('stroke', wireCol);
        } else {
          pathEl.setAttribute('stroke', '#94a3b8');
        }
      }

      if (!activeInfo || !pathEl || typeof pathEl.getTotalLength !== 'function') return;
      const totalLen = pathEl.getTotalLength();
      if (totalLen < 6) return;

      // 使用逐幀積分的連續相位（方向反轉或流速加減絕不跳格！）
      const rawPhase = phases.get(edge.id) || 0;
      const offset = ((rawPhase % spacing) + spacing) % spacing;

      const isCapChg = activeInfo.capFlow === 'charging';
      const isPos = activeInfo.isDC || halfCycle === 1;
      const multiCols = (!isShort && !isCapChg && state.rainbowPaths
        && Array.isArray(activeInfo.branchColors) && activeInfo.branchColors.length >= 2)
        ? activeInfo.branchColors
        : null;
      const effSpacing = multiCols ? 30 : spacing;
      const effOffset = ((rawPhase % effSpacing) + effSpacing) % effSpacing;
      const halo = isShort ? '#fecaca' : (isCapChg ? '#bae6fd' : (isPos ? '#fef08a' : '#a5f3fc'));
      const baseCore = isShort ? '#dc2626' : (isCapChg ? '#0284c7' : (state.rainbowPaths && activeInfo.branchColor ? activeInfo.branchColor : (isPos ? '#f59e0b' : '#06b6d4')));

      let bIdx = 0;
      for (let dist = effOffset; dist < totalLen; dist += effSpacing, bIdx++) {
        const pt = pathEl.getPointAtLength(dist);
        const core = multiCols ? multiCols[bIdx % multiCols.length] : baseCore;
        const bHalo = multiCols ? core : halo;
        const bHaloR = activeInfo.weakTrickle ? 5.2 : 7.5;
        const bCoreR = activeInfo.weakTrickle ? 3.2 : 4.8;
        const bOp = activeInfo.weakTrickle ? 0.58 : 1;
        ballsHtml += `
          <g transform="translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})" opacity="${bOp}" pointer-events="none">
            <circle r="${bHaloR}" fill="${bHalo}" opacity="${multiCols ? '0.32' : '0.6'}" />
            <circle r="${bCoreR}" fill="${core}" />
            <circle cx="-1.2" cy="-1.2" r="${activeInfo.weakTrickle ? 1.1 : 1.6}" fill="#ffffff" opacity="0.92" />
          </g>`;
      }
    });
    App.dom.layerBalls.innerHTML = ballsHtml;

    const kinMap = App.runtime.motorKinematics || new Map();
    state.nodes.forEach(node => {
      if (node.type !== 'motor_fan' && node.type !== 'motor') return;
      const kin = kinMap.get(node.id);
      if (!kin) return;
      const blade = document.getElementById(`motor-blade-${node.id}`);
      if (!blade) return;
      const angle = kin.angleDeg || 0;
      if (node.type === 'motor_fan') {
        blade.setAttribute('transform', `translate(0, -10) rotate(${angle.toFixed(1)})`);
      } else {
        blade.setAttribute('transform', `rotate(${angle.toFixed(1)})`);
      }
    });
  }

  function startSimLoop() {
    let lastTime = performance.now();
    const tick = (now) => {
      if (!state.isSimulating) return;
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      if (!state.simPaused) {
        const mul = state.simSpeed === 'slow' ? 0.018 : 0.042;
        const dtTick = dt * mul;
        state.animTick += dtTick;
        if (!useElementarySolver()) {
          state._advStep = ((state._advStep || 0) + 1) % 4;
          if (state._advStep === 0) {
            state.simResult = App.engine.solveCircuit();
            const stEl = document.getElementById('sim-status-text');
            if (stEl && state.simResult.statusText) stEl.textContent = state.simResult.statusText;
            if (state.inspectedEdgeId && App.ui.renderWireMeterCard) App.ui.renderWireMeterCard();
          }
        } else {
          const hasDcCap = state.nodes.some(n => (n.type === 'capacitor' || n.type === 'electrolytic_cap') && !state.detachedNodeIds.has(n.id));
          if (hasDcCap && App.engine.advanceDCCapacitors) {
            state._dcCapAccumMs = (state._dcCapAccumMs || 0) + dt;
            if (state._dcCapAccumMs >= 80) {
              const dtSec = state._dcCapAccumMs / 1000;
              state._dcCapAccumMs = 0;
              state.simResult = App.engine.advanceDCCapacitors(dtSec);
              const stEl = document.getElementById('sim-status-text');
              if (stEl && state.simResult.statusText) stEl.textContent = state.simResult.statusText;
              if (state.inspectedEdgeId && App.ui.renderWireMeterCard) App.ui.renderWireMeterCard();
            }
          }
          if (state.simTimeRate > 0 && App.engine.advanceBatteryDischarge) {
          state._dcAccumMs = (state._dcAccumMs || 0) + dt;
          if (state._dcAccumMs >= 100) {
            const dtMin = (state._dcAccumMs / 1000) * state.simTimeRate;
            state._dcAccumMs = 0;
            const prevLevels = state.simResult && state.simResult.activeLoads
              ? [...state.simResult.activeLoads.entries()].map(([k, v]) => `${k}:${v.level || 0}:${v.running ? 1 : 0}:${v.lit ? 1 : 0}:${typeof v.emf === 'number' ? v.emf.toFixed(1) : ''}:${v.soc <= 0.002 ? 'E' : ''}`).join(',')
              : '';
            state.simResult = App.engine.advanceBatteryDischarge(dtMin);
            const nextLevels = state.simResult && state.simResult.activeLoads
              ? [...state.simResult.activeLoads.entries()].map(([k, v]) => `${k}:${v.level || 0}:${v.running ? 1 : 0}:${v.lit ? 1 : 0}:${typeof v.emf === 'number' ? v.emf.toFixed(1) : ''}:${v.soc <= 0.002 ? 'E' : ''}`).join(',')
              : '';
            if (prevLevels !== nextLevels && !state.view3d) {
              renderAll();
            } else {
              const stEl = document.getElementById('sim-status-text');
              if (stEl && state.simResult.statusText) stEl.textContent = state.simResult.statusText;
              if (state.inspectedEdgeId && App.ui.renderWireMeterCard) App.ui.renderWireMeterCard();
              if (App.ui.updateSimTimeUI) App.ui.updateSimTimeUI();
            }
          }
          }
        }
        advanceEdgePhases(dtTick);
        advanceMotorKinematics(dtTick);
        if (state.view3d) App.render.render3DFrame();
        else renderBallsFrame();
      }
      if ((state.xrayNodeId || state.xrayEdgeId) && App.render.renderXrayFrame) App.render.renderXrayFrame();
      App.runtime.rafId = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(App.runtime.rafId);
    App.runtime.rafId = requestAnimationFrame(tick);
  }

  function toggleSimulation() {
    App.ui.closeAllMenus();
    state.isSimulating = !state.isSimulating;
    if (state.isSimulating) {
      state.nodes.forEach(n => {
        if (!state.simStates[n.id]) {
          if (n.type === 'xc_2310') state.simStates[n.id] = { gear: 2 };
          else if (n.type === 'thermostat') state.simStates[n.id] = { closed: true };
          else if (n.type === 'switch' || n.type === 'switch_knife') state.simStates[n.id] = { closed: true };
          else if (n.type === 'material_probe') state.simStates[n.id] = { materialId: n.materialId || 'iron_ruler' };
          else if (['multi_switch', 'switch_3way', 'slide_switch'].includes(n.type)) state.simStates[n.id] = { pos: 0 };
        }
      });
      state.selectedIds.clear();
      state.selectedEdgeId = null;
      state.connectingFrom = null;
      state.simTimeRate = 0;
      state._dcAccumMs = 0;
      if (App.engine.initBatteryChargeStates) App.engine.initBatteryChargeStates();
      state.waypoints = [];
      state.livePos = null;
      if (App.engine.resetCapStates) App.engine.resetCapStates();
      if (App.runtime.edgePhases) App.runtime.edgePhases.clear();
      if (App.runtime.motorKinematics) App.runtime.motorKinematics.clear();
      state.simPaused = false;
      const pauseBtn = document.getElementById('btn-sim-pause');
      if (pauseBtn) pauseBtn.textContent = '⏸️ 暫停';
      if (App.render.setAutoSpin) App.render.setAutoSpin(false);
      state.xrayMode = false;
      if (App.render.closeXray) App.render.closeXray();
      state.detachMode = false;
      state.detachedNodeIds.clear();
      state.detachedEdgeIds.clear();
      if (state.gradeMode === 'elementary' && (!state.flags || state.flags.show3D !== false)) {
        App.render.set3DMode(true);
      }
      renderAll();
      startSimLoop();
      App.engine.showToast(state.gradeMode === 'elementary' ? '🧊 已啟動真 3D 實驗桌！拖曳畫面可 360° 旋轉' : '⚡ 已啟動物理分層模擬！');
    } else {
      cancelAnimationFrame(App.runtime.rafId);
      state.predictMask = false;
      state.inspectedEdgeId = null;
      state.simTimeRate = 0;
      state.simElapsedMin = 0;
      state.xrayMode = false;
      if (App.render.closeXray) App.render.closeXray();
      state.detachMode = false;
      state.detachedNodeIds.clear();
      state.detachedEdgeIds.clear();
      if (App.runtime.motorKinematics) App.runtime.motorKinematics.clear();
      if (App.render.setAutoSpin) App.render.setAutoSpin(false);
      const pauseBtn2 = document.getElementById('btn-sim-pause');
      if (pauseBtn2) pauseBtn2.textContent = '⏸️ 暫停';
      App.render.set3DMode(false);
      App.render.set25DMode(false);
      renderAll();
      App.engine.showToast('✏️ 已返回 2D 電路編輯模式');
    }
  }

  function handleSimNodeTap(node) {
    if (state.xrayMode && App.render.isXraySupported && App.render.isXraySupported(node.type)) {
      App.render.openXray(node.id);
      return;
    }
    if (state.detachMode) {
      if (state.detachedNodeIds.has(node.id)) {
        state.detachedNodeIds.delete(node.id);
        App.engine.showToast(`🔌 已裝回「${App.data.COMPONENT_DEF[node.type].label}」`);
      } else {
        state.detachedNodeIds.add(node.id);
        App.engine.showToast(`✂️ 已暫時拔除「${App.data.COMPONENT_DEF[node.type].label}」`);
      }
      renderAll();
      return;
    }

    const cur = state.simStates[node.id] || {};
    if (node.type === 'switch' || node.type === 'switch_knife') {
      cur.closed = !cur.closed;
      App.engine.showToast(cur.closed ? '🔌 開關已壓下（通路 ON）' : '🔌 開關已拉開（斷路 OFF）');
    } else if (node.type === 'material_probe') {
      const mats = App.data.MATERIALS || [];
      const curIdx = mats.findIndex(m => m.id === (cur.materialId || node.materialId || 'iron_ruler'));
      const nextMat = mats[(curIdx + 1) % mats.length];
      cur.materialId = nextMat.id;
      node.materialId = nextMat.id;
      App.engine.showToast(`🧪 切換測試物：${nextMat.name}（${nextMat.conductor ? '良導體' : '不良導體'}）`);
    } else if (node.type === 'thermostat') {
      cur.closed = (cur.closed === false);
      App.engine.showToast(cur.closed ? '🌡️ 溫控器：復歸閉合 (NC)' : '🚨 溫控器：過熱跳脫 (OPEN)', !cur.closed);
    } else if (node.type === 'xc_2310') {
      cur.gear = ((cur.gear ?? 2) + 1) % 3;
      const labels = ['0檔：關閉 (OFF)', '1檔：溫風 (半波整流)', '2檔：熱風 (全波全功率)'];
      App.engine.showToast(`🎛️ XC-2310 切換至 ${labels[cur.gear]}`);
    } else if (node.type === 'multi_switch') {
      cur.pos = ((cur.pos ?? 0) + 1) % 2;
    } else if (node.type === 'switch_3way') {
      cur.pos = ((cur.pos ?? 0) + 1) % 3;
    } else if (node.type === 'slide_switch') {
      cur.pos = ((cur.pos ?? 0) + 1) % 4;
    } else if ((!state.flags || state.flags.showXray !== false) && App.render.isXraySupported && App.render.isXraySupported(node.type)) {
      App.render.openXray(node.id);
      return;
    } else {
      return;
    }
    state.simStates[node.id] = cur;
    renderAll();
  }

  Object.assign(App.render, {
    updateViewportTransform,
    renderAll,
    renderBallsFrame,
    startSimLoop,
    toggleSimulation,
    handleSimNodeTap
  });
})(window.CircuitApp);
