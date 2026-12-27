/* ============================================================
   engine/state.js — 統一命名空間、全域狀態、幾何工具與歷史紀錄
   ============================================================ */
(function (global) {
  'use strict';

  const App = (global.CircuitApp = {
    version: '4.7.6',
    data: {},
    engine: {},
    render: {},
    ui: {},
    dom: {},
    runtime: {
      pointers: new Map(),
      pinchStart: null,
      isPanning: false,
      panOrigin: { x: 0, y: 0 },
      boxSelectRect: null,
      draggingNodes: null,
      rafId: null,
      edgePhases: new Map(),
      motorKinematics: new Map()
    }
  });

const state = {
  nodes: [],
  edges: [],
  history: [{ nodes: [], edges: [] }],
  historyIndex: 0,
  mode: 'select',
  lineMode: 'curve',
  selectedIds: new Set(),
  connectingFrom: null,
  waypoints: [],
  livePos: null,
  pan: { x: 0, y: 0 },
  zoom: 1,
  openCategory: 'power',
  // 模擬狀態
  isSimulating: false,
  simStates: {},
  acPhaseMode: 'auto',
  simPaused: false,
  simSpeed: 'normal',
  showEmiLayer: true,
  animTick: 0,
  lastHalfCycle: 1,
  simResult: null,
  // 第三階段：離線診斷狀態
  diagOpen: false,
  diagReport: { items: [], shortEdges: new Set(), errorCount: 0, warnCount: 0, infoCount: 0 }
};

const pointers = new Map();
let pinchStart = null;
let isPanning = false;
let panOrigin = { x: 0, y: 0 };
let boxSelectRect = null;
let draggingNodes = null;
let rafId = null;

const svgEl = document.getElementById('canvas-svg');
const gridPattern = document.getElementById('dot-grid');
const viewportEl = document.getElementById('viewport');
const layerEdges = document.getElementById('layer-edges');
const layerBalls = document.getElementById('layer-balls');
const layerPreview = document.getElementById('layer-preview');
const layerSelection = document.getElementById('layer-selection');
const layerNodes = document.getElementById('layer-nodes');
const layerLocate = document.getElementById('layer-locate');

  // V4.0 核心狀態欄位
  state.gradeMode = 'elementary';  // 'elementary' | 'advanced'
  state.visualStyle = 'realistic'; // 'realistic' | 'symbol'
  state.view25d = false;
  state.view3d = false;
  state.tiltAngle = 36;
  state.xrayNodeId = null;
  state.xrayMode = false;
  state.detachMode = false;
  state.detachedNodeIds = new Set();
  state.detachedEdgeIds = new Set();
  state.predictMask = false;
  state.rainbowPaths = false;
  state.inspectedEdgeId = null;
  state.hideEmptyGuide = false;
  // V4.6.0 隱藏故障屬性與通電時間／放電快轉
  state.selectedEdgeId = null;
  state.xrayEdgeId = null;
  state.simElapsedMin = 0;
  state.simTimeRate = 0; // 0=靜止, 10=10分/秒, 60=60分/秒

  // V4.7.0 系統配置檔 (Profiles)、功能開關 (Feature Flags)、可動式範本與學生純淨版組態
  App.isStudentEdition = function () { return false; };
  state.profile = 'elementary'; // 'elementary' | 'middle' | 'advanced'
  state.flags = {
    show3D: true,
    showXray: true,
    showDetach: true,
    showPredict: true,
    showRainbow: true,
    showTimeControls: true,
    showWireMeter: true,
    showFaultEditor: true
  };
  state.settingsOpen = false;
  state.settingsTab = 'profile';
  state.classroomLock = false;
  state.customTemplates = [];

  App.state = state;

  App.initDom = function initDom() {
    App.dom.svgEl = document.getElementById('canvas-svg');
    App.dom.gridPattern = document.getElementById('dot-grid');
    App.dom.viewportEl = document.getElementById('viewport');
    App.dom.layerWireShadows = document.getElementById('layer-wire-shadows');
    App.dom.layerEdges = document.getElementById('layer-edges');
    App.dom.layerBalls = document.getElementById('layer-balls');
    App.dom.layerPreview = document.getElementById('layer-preview');
    App.dom.layerSelection = document.getElementById('layer-selection');
    App.dom.layerNodes = document.getElementById('layer-nodes');
    App.dom.layerLocate = document.getElementById('layer-locate');
  };

// ============================================================
let toastTimer = null;
function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = isError ? 'show error' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2600);
}

function clientToWorld(cx, cy, snap = true) {
  const rect = App.dom.svgEl.getBoundingClientRect();
  const wx = (cx - rect.left - state.pan.x) / state.zoom;
  const wy = (cy - rect.top - state.pan.y) / state.zoom;
  return snap ? { x: Math.round(wx / 20) * 20, y: Math.round(wy / 20) * 20 } : { x: wx, y: wy };
}

function getAbsAnchors(node) {
  const def = App.data.COMPONENT_DEF[node.type];
  if (!def || !def.anchors) return [{ x: node.x, y: node.y }];
  const rad = ((node.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return def.anchors.map(a => ({
    x: node.x + a.x * cos - a.y * sin,
    y: node.y + a.x * sin + a.y * cos
  }));
}

function resolveEdgeAnchors(edge, nodeMap) {
  const n1 = nodeMap[edge.from];
  const n2 = nodeMap[edge.to];
  if (!n1 || !n2) return null;
  const a1 = getAbsAnchors(n1);
  const a2 = getAbsAnchors(n2);

  let fIdx = (typeof edge.fromAnchor === 'number' && a1[edge.fromAnchor]) ? edge.fromAnchor : null;
  let tIdx = (typeof edge.toAnchor === 'number' && a2[edge.toAnchor]) ? edge.toAnchor : null;

  if (fIdx === null || tIdx === null) {
    let best = Infinity, bf = 0, bt = 0;
    a1.forEach((p1, i) => {
      if (fIdx !== null && fIdx !== i) return;
      a2.forEach((p2, j) => {
        if (tIdx !== null && tIdx !== j) return;
        const d = (p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2;
        if (d < best) { best = d; bf = i; bt = j; }
      });
    });
    if (fIdx === null) fIdx = bf;
    if (tIdx === null) tIdx = bt;
  }
  return { fIdx, tIdx, p1: a1[fIdx], p2: a2[tIdx] };
}

// 匯入舊版 JSON 時，自動將缺少 fromAnchor / toAnchor 的導線鎖定至最近接腳
function migrateLegacyEdges(nodes, edges) {
  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = n; });
  return edges.map(e => {
    const res = resolveEdgeAnchors(e, nodeMap);
    if (!res) return e;
    return Object.assign({}, e, { fromAnchor: res.fIdx, toAnchor: res.tIdx });
  });
}

function buildPathD(points, modeType, lift25d = 0) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  if (modeType === 'curve') {
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i], p2 = points[i + 1];
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const sag = Math.min(34, dist * 0.14) - lift25d;
      const cy = my + sag;
      d += ` Q ${mx.toFixed(1)} ${cy.toFixed(1)} ${p2.x} ${p2.y}`;
    }
  } else if (modeType === 'direct') {
    for (let i = 1; i < points.length; i++) d += ` L ${points[i].x} ${points[i].y}`;
  } else {
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i], p2 = points[i + 1];
      const dx = Math.abs(p2.x - p1.x), dy = Math.abs(p2.y - p1.y);
      if (dx > dy) {
        const mx = (p1.x + p2.x) / 2;
        d += ` L ${mx} ${p1.y} L ${mx} ${p2.y} L ${p2.x} ${p2.y}`;
      } else {
        const my = (p1.y + p2.y) / 2;
        d += ` L ${p1.x} ${my} L ${p2.x} ${my} L ${p2.x} ${p2.y}`;
      }
    }
  }
  return d;
}

function findNearestAnchor(worldPt, maxDist = 36, excludeTarget = null) {
  let best = null;
  let bestD = maxDist;
  const exIsObj = Boolean(excludeTarget && typeof excludeTarget === 'object');
  for (const n of state.nodes) {
    if (!exIsObj && excludeTarget && n.id === excludeTarget) continue;
    const anchors = getAbsAnchors(n);
    anchors.forEach((a, idx) => {
      if (exIsObj && n.id === excludeTarget.nodeId && idx === excludeTarget.anchorIndex) return;
      const d = Math.hypot(a.x - worldPt.x, a.y - worldPt.y);
      if (d < bestD) {
        bestD = d;
        best = { nodeId: n.id, anchorIndex: idx, x: a.x, y: a.y };
      }
    });
  }
  return best;
}

function pushHistory() {
  const snap = {
    nodes: JSON.parse(JSON.stringify(state.nodes)),
    edges: JSON.parse(JSON.stringify(state.edges))
  };
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(snap);
  if (state.history.length > 50) state.history.shift();
  state.historyIndex = state.history.length - 1;
}

function resetHistory(newNodes, newEdges) {
  const lockedEdges = migrateLegacyEdges(newNodes, newEdges);
  state.nodes = JSON.parse(JSON.stringify(newNodes));
  state.edges = JSON.parse(JSON.stringify(lockedEdges));
  state.history = [{ nodes: JSON.parse(JSON.stringify(state.nodes)), edges: JSON.parse(JSON.stringify(state.edges)) }];
  state.historyIndex = 0;
  state.selectedIds.clear();
  state.selectedEdgeId = null;
  state.connectingFrom = null;
  state.waypoints = [];
  state.livePos = null;
}

function undo() {
  if (state.historyIndex <= 0) return;
  state.historyIndex--;
  const snap = state.history[state.historyIndex];
  state.nodes = JSON.parse(JSON.stringify(snap.nodes));
  state.edges = JSON.parse(JSON.stringify(snap.edges));
  state.selectedIds.clear();
  state.selectedEdgeId = null;
  App.render.renderAll();
  showToast('↩️ 已復原');
}

function redo() {
  if (state.historyIndex >= state.history.length - 1) return;
  state.historyIndex++;
  const snap = state.history[state.historyIndex];
  state.nodes = JSON.parse(JSON.stringify(snap.nodes));
  state.edges = JSON.parse(JSON.stringify(snap.edges));
  state.selectedIds.clear();
  state.selectedEdgeId = null;
  App.render.renderAll();
  showToast('↪️ 已重做');
}

  Object.assign(App.engine, {
    showToast,
    clientToWorld,
    getAbsAnchors,
    resolveEdgeAnchors,
    migrateLegacyEdges,
    buildPathD,
    findNearestAnchor,
    pushHistory,
    resetHistory,
    undo,
    redo
  });
})(window);
