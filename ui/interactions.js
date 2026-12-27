/* ============================================================
   ui/interactions.js — 多指縮放平移、拖曳、框選與接腳連線事件
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  function bindCanvasInteractions() {
    let pinch2DCooldownUntil = 0;
    let wireDragStart = null; // 僅在連線模式使用：{ pid, clientX, clientY, dragged }

    // V4.7.4 全域防止 iPadOS / iOS WebKit 原生雙指網頁縮放與雙擊爆框
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(evtName => {
      document.addEventListener(evtName, (ev) => { ev.preventDefault(); }, { passive: false });
    });
    document.addEventListener('dblclick', (ev) => {
      if (!ev.target.closest('input, textarea, select')) {
        ev.preventDefault();
      }
    }, { passive: false });
    if (window.visualViewport) {
      const syncViewport = () => {
        if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
        if (state.view3d && App.render.resize3DCanvas) {
          App.render.resize3DCanvas();
          if (App.render.render3DFrame) App.render.render3DFrame();
        }
      };
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }

    function hasDuplicateEdge(n1, a1, n2, a2) {
      return state.edges.some(ed =>
        (ed.from === n1 && ed.fromAnchor === a1 && ed.to === n2 && ed.toAnchor === a2) ||
        (ed.from === n2 && ed.fromAnchor === a2 && ed.to === n1 && ed.toAnchor === a1)
      );
    }

    // ============================================================
    App.dom.svgEl.addEventListener('pointerdown', (e) => {
      App.ui.closeAllMenus();
      App.dom.svgEl.setPointerCapture(e.pointerId);
      App.runtime.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (App.runtime.pointers.size === 2) {
        App.runtime.isPanning = false; App.runtime.draggingNodes = null; App.runtime.boxSelectRect = null; wireDragStart = null;
        const [p1, p2] = [...App.runtime.pointers.values()];
        App.runtime.pinchStart = {
          dist: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
          midX: (p1.x + p2.x) / 2, midY: (p1.y + p2.y) / 2,
          zoom: state.zoom, panX: state.pan.x, panY: state.pan.y
        };
        return;
      }
      if (App.runtime.pointers.size > 2) return;
      if (performance.now() < pinch2DCooldownUntil) return;

      const anchorEl = e.target.closest('.anchor-hit');
      if (anchorEl && !state.isSimulating && state.mode === 'connect') {
        const nodeId = anchorEl.dataset.nodeId;
        const anchorIndex = Number(anchorEl.dataset.anchorIdx);
        if (!state.connectingFrom) {
          state.connectingFrom = { nodeId, anchorIndex };
          state.waypoints = [];
          state.livePos = App.engine.clientToWorld(e.clientX, e.clientY, false);
          wireDragStart = { pid: e.pointerId, clientX: e.clientX, clientY: e.clientY, dragged: false };
        } else if (state.connectingFrom.nodeId === nodeId && state.connectingFrom.anchorIndex === anchorIndex) {
          state.connectingFrom = null; state.waypoints = []; state.livePos = null; wireDragStart = null;
        } else {
          if (hasDuplicateEdge(state.connectingFrom.nodeId, state.connectingFrom.anchorIndex, nodeId, anchorIndex)) {
            App.engine.showToast('⚠️ 這兩個接點之間已經連過電線囉！', true);
          } else {
            state.edges.push({
              id: `edge_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
              from: state.connectingFrom.nodeId,
              fromAnchor: state.connectingFrom.anchorIndex,
              to: nodeId,
              toAnchor: anchorIndex,
              waypoints: [...state.waypoints],
              lineMode: state.lineMode
            });
            App.engine.pushHistory();
          }
          state.connectingFrom = null; state.waypoints = []; state.livePos = null; wireDragStart = null;
        }
        App.render.renderAll();
        return;
      }

      const nodeEl = e.target.closest('.node-group');
      if (nodeEl) {
        const nodeId = nodeEl.dataset.nodeId;
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;

        if (state.isSimulating) { App.render.handleSimNodeTap(node); return; }
        if (state.mode === 'delete') {
          state.nodes = state.nodes.filter(n => n.id !== nodeId);
          state.edges = state.edges.filter(ed => ed.from !== nodeId && ed.to !== nodeId);
          state.selectedIds.delete(nodeId);
          App.engine.pushHistory(); App.render.renderAll(); return;
        }
        if (state.mode === 'select') {
          state.selectedEdgeId = null;
          if (!state.selectedIds.has(nodeId)) state.selectedIds = new Set([nodeId]);
          const startMouse = App.engine.clientToWorld(e.clientX, e.clientY);
          const origMap = new Map();
          state.nodes.forEach(n => { if (state.selectedIds.has(n.id)) origMap.set(n.id, { x: n.x, y: n.y }); });
          App.runtime.draggingNodes = { startMouse, origMap, moved: false };
          App.render.renderAll(); return;
        }
      }

      const edgeEl = e.target.closest('.edge-group');
      if (edgeEl && state.isSimulating) {
        const eid = edgeEl.dataset.edgeId;
        if (state.xrayMode && (!state.flags || state.flags.showXray !== false) && App.render.openWireXray) {
          App.render.openWireXray(eid);
        } else if (state.detachMode) {
          if (state.detachedEdgeIds.has(eid)) {
            state.detachedEdgeIds.delete(eid);
            App.engine.showToast('🔌 已接回電線');
          } else {
            state.detachedEdgeIds.add(eid);
            App.engine.showToast('✂️ 已暫時剪斷電線');
          }
          App.render.renderAll();
        } else if (!state.flags || state.flags.showWireMeter !== false) {
          App.ui.inspectWire(eid);
        }
        return;
      }
      if (edgeEl && !state.isSimulating && state.mode === 'delete') {
        const eid = edgeEl.dataset.edgeId;
        state.edges = state.edges.filter(ed => ed.id !== eid);
        if (state.selectedEdgeId === eid) state.selectedEdgeId = null;
        App.engine.pushHistory(); App.render.renderAll(); return;
      }
      if (edgeEl && !state.isSimulating && state.mode === 'select') {
        state.selectedIds.clear();
        state.selectedEdgeId = edgeEl.dataset.edgeId;
        App.render.renderAll();
        return;
      }

      if (!state.isSimulating && state.mode === 'connect') {
        const rawPt = App.engine.clientToWorld(e.clientX, e.clientY, false);
        if (state.connectingFrom) {
          const snap = App.engine.findNearestAnchor(rawPt, 36, state.connectingFrom);
          if (snap) {
            if (hasDuplicateEdge(state.connectingFrom.nodeId, state.connectingFrom.anchorIndex, snap.nodeId, snap.anchorIndex)) {
              App.engine.showToast('⚠️ 這兩個接點之間已經連過電線囉！', true);
            } else {
              state.edges.push({
                id: `edge_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                from: state.connectingFrom.nodeId,
                fromAnchor: state.connectingFrom.anchorIndex,
                to: snap.nodeId,
                toAnchor: snap.anchorIndex,
                waypoints: [...state.waypoints],
                lineMode: state.lineMode
              });
              App.engine.pushHistory();
            }
            state.connectingFrom = null; state.waypoints = []; state.livePos = null; wireDragStart = null;
            App.render.renderAll(); return;
          }
          state.waypoints.push(App.engine.clientToWorld(e.clientX, e.clientY));
          App.render.renderAll(); return;
        } else {
          // 連線模式剛起手時，即使手指略偏離藍點（36px 內）也能磁吸起線並支援按住拖曳直連
          const startSnap = App.engine.findNearestAnchor(rawPt, 36, null);
          if (startSnap) {
            state.connectingFrom = { nodeId: startSnap.nodeId, anchorIndex: startSnap.anchorIndex };
            state.waypoints = [];
            state.livePos = rawPt;
            wireDragStart = { pid: e.pointerId, clientX: e.clientX, clientY: e.clientY, dragged: false };
            App.render.renderAll(); return;
          }
        }
      }

      if (!state.isSimulating && state.mode === 'boxSelect') {
        const pt = App.engine.clientToWorld(e.clientX, e.clientY, false);
        App.runtime.boxSelectRect = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
        App.render.renderAll(); return;
      }

      if (!state.isSimulating) { state.selectedIds.clear(); state.selectedEdgeId = null; }
      App.runtime.isPanning = true;
      App.runtime.panOrigin = { x: e.clientX - state.pan.x, y: e.clientY - state.pan.y };
      App.dom.svgEl.classList.add('grabbing');
      App.render.renderAll();
    });

    App.dom.svgEl.addEventListener('pointermove', (e) => {
      if (App.runtime.pointers.has(e.pointerId)) App.runtime.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (App.runtime.pointers.size === 2 && App.runtime.pinchStart) {
        const [p1, p2] = [...App.runtime.pointers.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        const midX = (p1.x + p2.x) / 2, midY = (p1.y + p2.y) / 2;
        const rect = App.dom.svgEl.getBoundingClientRect();
        const newZoom = Math.max(0.25, Math.min(4, App.runtime.pinchStart.zoom * (dist / App.runtime.pinchStart.dist)));
        const mx = midX - rect.left, my = midY - rect.top;
        const startMx = App.runtime.pinchStart.midX - rect.left, startMy = App.runtime.pinchStart.midY - rect.top;
        state.zoom = newZoom;
        state.pan.x = mx - (startMx - App.runtime.pinchStart.panX) * (newZoom / App.runtime.pinchStart.zoom);
        state.pan.y = my - (startMy - App.runtime.pinchStart.panY) * (newZoom / App.runtime.pinchStart.zoom);
        App.render.updateViewportTransform();
        return;
      }

      if (!state.isSimulating && state.mode === 'connect' && state.connectingFrom) {
        if (wireDragStart && e.pointerId === wireDragStart.pid && !wireDragStart.dragged) {
          if (Math.hypot(e.clientX - wireDragStart.clientX, e.clientY - wireDragStart.clientY) > 14) {
            wireDragStart.dragged = true;
          }
        }
        state.livePos = App.engine.clientToWorld(e.clientX, e.clientY, false);
        App.render.renderAll();
        if (wireDragStart && e.pointerId === wireDragStart.pid) return;
      }
      if (App.runtime.isPanning) {
        state.pan.x = e.clientX - App.runtime.panOrigin.x;
        state.pan.y = e.clientY - App.runtime.panOrigin.y;
        App.render.updateViewportTransform();
        return;
      }
      if (App.runtime.boxSelectRect) {
        const pt = App.engine.clientToWorld(e.clientX, e.clientY, false);
        App.runtime.boxSelectRect.x2 = pt.x; App.runtime.boxSelectRect.y2 = pt.y;
        App.render.renderAll();
        return;
      }
      if (App.runtime.draggingNodes) {
        const cur = App.engine.clientToWorld(e.clientX, e.clientY);
        const dx = cur.x - App.runtime.draggingNodes.startMouse.x;
        const dy = cur.y - App.runtime.draggingNodes.startMouse.y;
        if (dx !== 0 || dy !== 0) {
          App.runtime.draggingNodes.moved = true;
          state.nodes.forEach(n => {
            const orig = App.runtime.draggingNodes.origMap.get(n.id);
            if (orig) { n.x = orig.x + dx; n.y = orig.y + dy; }
          });
          App.render.renderAll();
        }
      }
    });

    function endPointer(e) {
      const wasPinching = Boolean(App.runtime.pinchStart);
      App.runtime.pointers.delete(e.pointerId);
      if (App.runtime.pointers.size < 2) {
        if (wasPinching) {
          pinch2DCooldownUntil = performance.now() + 240;
          App.runtime.isPanning = false;
          App.runtime.draggingNodes = null;
          App.dom.svgEl.classList.remove('grabbing');
        }
        App.runtime.pinchStart = null;
      }

      if (App.runtime.boxSelectRect) {
        const minX = Math.min(App.runtime.boxSelectRect.x1, App.runtime.boxSelectRect.x2), maxX = Math.max(App.runtime.boxSelectRect.x1, App.runtime.boxSelectRect.x2);
        const minY = Math.min(App.runtime.boxSelectRect.y1, App.runtime.boxSelectRect.y2), maxY = Math.max(App.runtime.boxSelectRect.y1, App.runtime.boxSelectRect.y2);
        state.selectedEdgeId = null;
        state.selectedIds = new Set(
          state.nodes.filter(n => n.x >= minX - 10 && n.x <= maxX + 10 && n.y >= minY - 10 && n.y <= maxY + 10).map(n => n.id)
        );
        App.runtime.boxSelectRect = null;
        state.mode = 'select';
        App.render.renderAll();
      }
      if (App.runtime.draggingNodes) {
        if (App.runtime.draggingNodes.moved) App.engine.pushHistory();
        App.runtime.draggingNodes = null;
      }
      if (wireDragStart && e.pointerId === wireDragStart.pid) {
        const wasDragged = wireDragStart.dragged;
        wireDragStart = null;
        if (wasDragged && !state.isSimulating && state.mode === 'connect' && state.connectingFrom) {
          const rawPt = App.engine.clientToWorld(e.clientX, e.clientY, false);
          const snap = App.engine.findNearestAnchor(rawPt, 36, state.connectingFrom);
          if (snap) {
            if (hasDuplicateEdge(state.connectingFrom.nodeId, state.connectingFrom.anchorIndex, snap.nodeId, snap.anchorIndex)) {
              App.engine.showToast('⚠️ 這兩個接點之間已經連過電線囉！', true);
            } else {
              state.edges.push({
                id: `edge_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                from: state.connectingFrom.nodeId,
                fromAnchor: state.connectingFrom.anchorIndex,
                to: snap.nodeId,
                toAnchor: snap.anchorIndex,
                waypoints: [...state.waypoints],
                lineMode: state.lineMode
              });
              App.engine.pushHistory();
            }
            state.connectingFrom = null; state.waypoints = []; state.livePos = null;
            App.render.renderAll();
          }
        }
      }
      if (App.runtime.isPanning) {
        App.runtime.isPanning = false;
        App.dom.svgEl.classList.remove('grabbing');
      }
    }

    App.dom.svgEl.addEventListener('pointerup', endPointer);
    App.dom.svgEl.addEventListener('pointercancel', endPointer);

    App.dom.svgEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const newZoom = Math.max(0.25, Math.min(4, state.zoom * factor));
      const rect = App.dom.svgEl.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      state.pan.x = mx - (mx - state.pan.x) * (newZoom / state.zoom);
      state.pan.y = my - (my - state.pan.y) * (newZoom / state.zoom);
      state.zoom = newZoom;
      App.render.updateViewportTransform();
    }, { passive: false });
  }

  App.ui.bindCanvasInteractions = bindCanvasInteractions;
})(window.CircuitApp);
