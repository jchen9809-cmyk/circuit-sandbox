/* ============================================================
   ui/diag_drawer.js — 右側離線診斷抽屜面板與 🎯 定位圈 (V4.7.1 去劇透盲測版)
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  function renderDiagDrawer() {
    // V4.7.1 去劇透協定：抽屜未開啟時，頂部按鈕與畫面完全不呈現任何打勾、紅點或數字徽章
    if (!state.diagOpen) return;

    const rep = state.diagReport || { items: [], errorCount: 0, warnCount: 0, infoCount: 0 };
    const errEl = document.getElementById('diag-cnt-err');
    const warnEl = document.getElementById('diag-cnt-warn');
    const infoEl = document.getElementById('diag-cnt-info');
    if (errEl) errEl.textContent = rep.errorCount;
    if (warnEl) warnEl.textContent = rep.warnCount;
    if (infoEl) infoEl.textContent = rep.infoCount;

    const listEl = document.getElementById('diag-list');
    if (!listEl) return;
    listEl.innerHTML = rep.items.map((item, idx) => `
      <button class="diag-item ${item.severity}" data-diag-idx="${idx}">
        <div class="diag-item-title">
          <span>${item.title}</span>
          ${item.nodeId ? '<span class="diag-locate-tag">🎯 定位</span>' : ''}
        </div>
        <div class="diag-item-desc">${item.desc}</div>
      </button>
    `).join('');

    listEl.querySelectorAll('.diag-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = rep.items[Number(btn.dataset.diagIdx)];
        if (item && item.nodeId) locateNodeOnCanvas(item.nodeId);
      });
    });
  }

  function locateNodeOnCanvas(nodeId) {
    const node = state.nodes.find(n => n.id === nodeId);
    if (!node) return;
    if (state.view3d && App.render.focusNode3D) {
      App.render.focusNode3D(nodeId);
      return;
    }
    const w = window.innerWidth - (state.diagOpen ? 350 : 0);
    const h = window.innerHeight;
    state.zoom = Math.max(state.zoom, 1);
    state.pan.x = w / 2 - node.x * state.zoom;
    state.pan.y = h / 2 - node.y * state.zoom;
    App.render.updateViewportTransform();

    App.dom.layerLocate.innerHTML = `<circle cx="${node.x}" cy="${node.y}" r="20" fill="none" stroke="#4f46e5" class="locate-ring" />`;
    setTimeout(() => { App.dom.layerLocate.innerHTML = ''; }, 1850);
  }

  function toggleDiagDrawer(force) {
    state.diagOpen = (typeof force === 'boolean') ? force : !state.diagOpen;
    if (state.diagOpen && state.settingsOpen && App.ui.toggleSettingsDrawer) {
      App.ui.toggleSettingsDrawer(false);
    }
    const drawer = document.getElementById('diag-drawer');
    const btn = document.getElementById('btn-toggle-diag');
    if (drawer) drawer.classList.toggle('open', state.diagOpen);
    if (btn) btn.classList.toggle('active', state.diagOpen);
    // 唯有使用者主動點開抽屜時，才即時運算並顯示診斷清單
    if (state.diagOpen) {
      if (App.engine.runOfflineDiagnostics) {
        state.diagReport = App.engine.runOfflineDiagnostics();
      }
      renderDiagDrawer();
    }
  }

  Object.assign(App.ui, {
    renderDiagDrawer,
    locateNodeOnCanvas,
    toggleDiagDrawer
  });
})(window.CircuitApp);
