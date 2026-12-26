/* ============================================================
   ui/settings_drawer.js — V4.7.1 側邊 4 分頁設定抽屜、可動式範本庫與學生純淨版匯出器
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;
  const STORAGE_KEY = 'circuit_sandbox_v47_workspace';

  const PROFILE_PRESETS = {
    elementary: {
      name: '🌱 國小探索',
      desc: '實物造型＋軟線＋真 3D 實驗桌＋課堂三神器，最適合四年級自然課。',
      gradeMode: 'elementary',
      visualStyle: 'realistic',
      lineMode: 'curve',
      flags: {
        show3D: true,
        showXray: true,
        showDetach: true,
        showPredict: true,
        showRainbow: true,
        showTimeControls: true,
        showWireMeter: true,
        showFaultEditor: true
      }
    },
    middle: {
      name: '🧪 國高中理化',
      desc: '整合基本電池燈泡與電阻／二極體／電容，預設標準電路符號與量測數據。',
      gradeMode: 'elementary',
      visualStyle: 'symbol',
      lineMode: 'orthogonal',
      flags: {
        show3D: true,
        showXray: true,
        showDetach: true,
        showPredict: true,
        showRainbow: true,
        showTimeControls: true,
        showWireMeter: true,
        showFaultEditor: true
      }
    },
    advanced: {
      name: '📐 大學電路繪圖',
      desc: '完整 23 種進階電子零件（變壓器、橋式整流、7815/7915）與直角走線。',
      gradeMode: 'advanced',
      visualStyle: 'symbol',
      lineMode: 'orthogonal',
      flags: {
        show3D: true,
        showXray: false,
        showDetach: true,
        showPredict: false,
        showRainbow: false,
        showTimeControls: false,
        showWireMeter: true,
        showFaultEditor: false
      }
    }
  };

  const FLAG_META = [
    { key: 'show3D',           label: '🧊 真 3D 實驗桌切換', desc: '允許切換 3D 軌道實驗桌與多角度攝影機' },
    { key: 'showXray',         label: '🔬 X 光內部透視',     desc: '點選國小 6 大元件或電線查看內部結構' },
    { key: 'showDetach',       label: '✂️ 快拆排查模式',     desc: '模擬中一鍵暫時拔除元件或剪斷電線' },
    { key: 'showPredict',      label: '🙈 預測遮罩模式',     desc: '先遮住通電結果讓全班猜測再揭曉' },
    { key: 'showRainbow',      label: '🌈 通路透視分色',     desc: '用不同顏色標出獨立並聯支路數' },
    { key: 'showTimeControls', label: '⏱️ 通電時間快轉',     desc: '快轉觀察電池電壓下降與燈泡由亮轉暗' },
    { key: 'showWireMeter',    label: '⚡ 電線即時量測卡',   desc: '點選電線顯示電流 (A/mA) 與電壓 (V)' },
    { key: 'showFaultEditor',  label: '🕵️ 老師隱藏故障開關', desc: '編輯模式可設定不破梗的隱藏故障題目' }
  ];

  function saveWorkspaceToStorage() {
    if (App.isStudentEdition && App.isStudentEdition()) return;
    try {
      const payload = {
        version: App.version,
        profile: state.profile,
        flags: state.flags,
        classroomLock: state.classroomLock,
        customTemplates: state.customTemplates
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadWorkspaceFromStorage() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function getStorageUsageKB() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY) || '';
      return (new Blob([raw]).size / 1024).toFixed(1);
    } catch (_) {
      return '0.0';
    }
  }

  function toggleSettingsDrawer(force) {
    if (App.isStudentEdition && App.isStudentEdition()) return;
    state.settingsOpen = (typeof force === 'boolean') ? force : !state.settingsOpen;
    if (state.settingsOpen && state.diagOpen && App.ui.toggleDiagDrawer) {
      App.ui.toggleDiagDrawer(false);
    }
    const drawer = document.getElementById('settings-drawer');
    const btn = document.getElementById('btn-toggle-settings');
    if (drawer) drawer.classList.toggle('open', state.settingsOpen);
    if (btn) btn.classList.toggle('active', state.settingsOpen);
    if (state.settingsOpen) renderSettingsDrawer();
  }

  function setSettingsTab(tabId) {
    state.settingsTab = tabId || 'profile';
    document.querySelectorAll('.settings-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.stab === state.settingsTab);
    });
    document.querySelectorAll('.settings-pane').forEach(p => {
      p.classList.toggle('hidden', p.dataset.spane !== state.settingsTab);
    });
    renderSettingsDrawer();
  }

  function applyProfile(profileKey, silent = false) {
    const preset = PROFILE_PRESETS[profileKey] || PROFILE_PRESETS.elementary;
    state.profile = profileKey in PROFILE_PRESETS ? profileKey : 'elementary';
    state.flags = Object.assign({}, preset.flags);
    if (App.isStudentEdition && App.isStudentEdition()) {
      state.flags.showFaultEditor = false;
    }
    state.visualStyle = preset.visualStyle;
    state.lineMode = preset.lineMode;

    if (App.ui.setGradeMode) {
      App.ui.setGradeMode(preset.gradeMode, true);
    }
    if (state.profile === 'middle' && App.data.CATEGORIES_MID) {
      App.data.CATEGORIES = App.data.CATEGORIES_MID;
      state.openCategory = App.data.CATEGORIES[0] ? App.data.CATEGORIES[0].id : null;
      if (App.ui.renderCompMenu) App.ui.renderCompMenu();
    }

    const bReal = document.getElementById('btn-vis-real');
    const bSym = document.getElementById('btn-vis-sym');
    if (bReal) bReal.className = `mode-pill-btn ${state.visualStyle === 'realistic' ? 'active-vis' : ''}`;
    if (bSym) bSym.className = `mode-pill-btn ${state.visualStyle === 'symbol' ? 'active-vis' : ''}`;

    saveWorkspaceToStorage();
    renderFileMenuTemplates();
    App.render.renderAll();
    renderSettingsDrawer();
    if (!silent) App.engine.showToast(`🎛️ 已套用配置檔：${preset.name}`);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

    const PROFILE_UI_META = {
    elementary: {
      icon: '🌱',
      label: '國小探索',
      btnClass: 'tpl-trigger-btn prof-elem',
      builtinTitle: '🌱 國小探索範本'
    },
    middle: {
      icon: '🧪',
      label: '國高中理化',
      btnClass: 'tpl-trigger-btn prof-middle',
      builtinTitle: '🧪 理化基礎實驗範本'
    },
    advanced: {
      icon: '📐',
      label: '大學電路',
      btnClass: 'tpl-trigger-btn prof-adv',
      builtinTitle: '📐 大學電路範本'
    }
  };

  const BUILTIN_STYLE_MAP = {
    elem_basic: { icon: '💡', cls: 'tpl-emerald' },
    elem_cond: { icon: '🧪', cls: 'tpl-emerald' },
    elem_bulb_series: { icon: '🔗', cls: 'tpl-amber' },
    elem_bulb_parallel: { icon: '🌿', cls: 'tpl-indigo' },
    elem_compare: { icon: '⚖️', cls: 'tpl-indigo' },
    elem_batt_series: { icon: '🔋', cls: 'tpl-amber' },
    hairdryer: { icon: '🌟', cls: '' },
    '7815': { icon: '⚡', cls: '' },
    dual: { icon: '🔋', cls: '' }
  };

  function renderFileMenuTemplates() {
    const cfg = App.buildConfig;
    const isStu = App.isStudentEdition && App.isStudentEdition();
    const prof = (state.profile in PROFILE_UI_META) ? state.profile : 'elementary';
    const meta = PROFILE_UI_META[prof];

    // 1. 動態更新頂部學段範本鍵外觀與標題
    const triggerBtn = document.getElementById('btn-menu-templates');
    const iconEl = document.getElementById('tpl-trigger-icon');
    const labelEl = document.getElementById('tpl-trigger-label');
    if (triggerBtn) triggerBtn.className = meta.btnClass;
    if (iconEl) iconEl.textContent = meta.icon;
    if (labelEl) labelEl.textContent = meta.label;

    // 同步「存入範本庫」預設分類為目前學段
    const saveCatEl = document.getElementById('tpl-save-cat');
    if (saveCatEl && !state.settingsOpen) saveCatEl.value = prof;

    // 2. 渲染目前學段專屬的下拉範本庫 (#menu-templates)
    const menuEl = document.getElementById('menu-templates');
    if (!menuEl) return;

    const allCustom = state.customTemplates || [];
    const customList = isStu
      ? allCustom
      : allCustom.filter(t => (t.category || 'elementary') === prof);

    const allBuiltins = App.data.TEMPLATES || [];
    let builtinList = [];
    if (isStu && cfg && Array.isArray(cfg.embeddedBuiltins)) {
      const allowed = new Set(cfg.embeddedBuiltins);
      builtinList = allBuiltins.filter(t => allowed.has(t.id));
    } else if (prof === 'advanced') {
      builtinList = allBuiltins.filter(t => t.grade === 'advanced');
    } else {
      builtinList = allBuiltins.filter(t => t.grade === 'elementary');
    }

    let html = '';

    if (customList.length > 0) {
      const customHeader = isStu ? '⭐ 老師精選題庫' : ('⭐ 我的' + meta.label + '自訂範本');
      html += `<div class="menu-label">${customHeader}</div>`;
      html += customList.map(t => `
        <button class="menu-item tpl-custom" data-custom-tpl-id="${escapeHtml(t.id)}" title="${escapeHtml(t.note || t.label)}">
          <span>📌</span><span>${escapeHtml(t.label)}</span>
        </button>
      `).join('');
      if (builtinList.length > 0) html += '<div class="menu-sep"></div>';
    }

    if (builtinList.length > 0) {
      html += `<div class="menu-label">${meta.builtinTitle}</div>`;
      html += builtinList.map(t => {
        const st = BUILTIN_STYLE_MAP[t.id] || { icon: '⚡', cls: '' };
        return `
          <button class="menu-item ${st.cls}" data-builtin-tpl-id="${escapeHtml(t.id)}">
            <span>${st.icon}</span><span>${escapeHtml(t.label)}</span>
          </button>`;
      }).join('');
    }

    if (customList.length === 0 && builtinList.length === 0) {
      html += '<div class="tpl-menu-empty">此學段目前沒有可用範本</div>';
    }

    if (!isStu) {
      html += `
        <div class="menu-sep"></div>
        <button id="btn-tpl-menu-manage" class="tpl-footer-btn">
          ➕ 將目前畫布存為範本 / 管理範本庫
        </button>`;
    }

    menuEl.innerHTML = html;

    menuEl.querySelectorAll('[data-custom-tpl-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = (state.customTemplates || []).find(x => x.id === btn.dataset.customTplId);
        if (found && App.data.loadCustomTemplate) App.data.loadCustomTemplate(found);
      });
    });

    menuEl.querySelectorAll('[data-builtin-tpl-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = (App.data.TEMPLATES || []).find(x => x.id === btn.dataset.builtinTplId);
        if (found && typeof found.load === 'function') found.load();
      });
    });

    const manageBtn = document.getElementById('btn-tpl-menu-manage');
    if (manageBtn) {
      manageBtn.addEventListener('click', () => {
        if (App.ui.closeAllMenus) App.ui.closeAllMenus();
        const catSel = document.getElementById('tpl-save-cat');
        if (catSel) catSel.value = prof;
        toggleSettingsDrawer(true);
        setSettingsTab('templates');
      });
    }
  }

  function saveCurrentCanvasAsTemplate() {
    if (!state.nodes.length) {
      App.engine.showToast('⚠️ 目前畫布是空的，先排好電路再存入範本庫喔！', true);
      return;
    }
    const titleEl = document.getElementById('tpl-save-title');
    const catEl = document.getElementById('tpl-save-cat');
    const noteEl = document.getElementById('tpl-save-note');
    const label = (titleEl && titleEl.value.trim()) || `自訂電路 #${state.customTemplates.length + 1}`;
    const category = (catEl && catEl.value) || state.profile || 'elementary';
    const note = (noteEl && noteEl.value.trim()) || '';

    const faultCount = state.nodes.filter(n => Boolean(n.fault)).length +
      state.edges.filter(e => e.fault === 'broken').length;

    const newTpl = {
      id: `ctpl_${Date.now()}`,
      label,
      category,
      note,
      gradeMode: state.gradeMode,
      visualStyle: state.visualStyle,
      faultCount,
      createdAt: new Date().toISOString().slice(0, 10),
      nodes: JSON.parse(JSON.stringify(state.nodes)),
      edges: JSON.parse(JSON.stringify(state.edges)),
      simStates: JSON.parse(JSON.stringify(state.simStates || {}))
    };

    state.customTemplates.unshift(newTpl);
    if (titleEl) titleEl.value = '';
    if (noteEl) noteEl.value = '';
    saveWorkspaceToStorage();
    renderFileMenuTemplates();
    renderSettingsDrawer();
    App.engine.showToast(`📌 已將「${label}」存入範本庫！`);
  }

  function exportTemplatePack() {
    const payload = {
      format: 'circuit_sandbox_pack',
      version: App.version,
      exportedAt: new Date().toISOString(),
      profile: state.profile,
      flags: state.flags,
      customTemplates: state.customTemplates
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const ds = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    a.href = url;
    a.download = `circuit_pack_${ds}.circuitpack.json`;
    a.click();
    URL.revokeObjectURL(url);
    App.engine.showToast(`📦 已匯出題庫包（共 ${state.customTemplates.length} 個自訂範本）`);
  }

  function handleImportTemplatePack(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        const incoming = Array.isArray(data.customTemplates)
          ? data.customTemplates
          : (Array.isArray(data.nodes) && Array.isArray(data.edges)
            ? [{
                id: `ctpl_${Date.now()}`,
                label: file.name.replace(/\.json$/i, ''),
                category: 'elementary',
                note: '由單張電路 JSON 匯入',
                gradeMode: App.engine.hasElementaryParts(data.nodes) ? 'elementary' : 'advanced',
                visualStyle: 'realistic',
                nodes: data.nodes,
                edges: data.edges,
                simStates: {}
              }]
            : null);
        if (!incoming) {
          App.engine.showToast('❌ 題庫包格式不正確', true);
          return;
        }
        const existingIds = new Set(state.customTemplates.map(t => t.id));
        let added = 0;
        incoming.forEach(t => {
          if (!t || !Array.isArray(t.nodes) || !Array.isArray(t.edges)) return;
          const copy = JSON.parse(JSON.stringify(t));
          if (existingIds.has(copy.id)) copy.id = `ctpl_${Date.now()}_${added}`;
          state.customTemplates.push(copy);
          existingIds.add(copy.id);
          added++;
        });
        saveWorkspaceToStorage();
        renderFileMenuTemplates();
        renderSettingsDrawer();
        App.engine.showToast(`📥 成功匯入 ${added} 個範本至本機範本庫！`);
      } catch (err) {
        App.engine.showToast(`❌ 匯入失敗：${err.message}`, true);
      }
    };
    reader.readAsText(file);
  }

  function buildCleanCircuitSvgString() {
    if (!state.nodes.length) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    state.nodes.forEach(n => {
      const def = App.data.COMPONENT_DEF[n.type] || { width: 60, height: 60 };
      const padX = Math.max(def.width, def.height) / 2 + 28;
      const padY = Math.max(def.width, def.height) / 2 + 32;
      minX = Math.min(minX, n.x - padX);
      maxX = Math.max(maxX, n.x + padX);
      minY = Math.min(minY, n.y - padY);
      maxY = Math.max(maxY, n.y + padY);
    });
    const w = Math.max(160, Math.ceil(maxX - minX));
    const h = Math.max(120, Math.ceil(maxY - minY));

    const defsEl = App.dom.svgEl ? App.dom.svgEl.querySelector('defs') : null;
    const edgesHtml = App.dom.layerEdges ? App.dom.layerEdges.innerHTML : '';
    const nodesHtml = App.dom.layerNodes ? App.dom.layerNodes.innerHTML : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w} ${h}" style="font-family:-apple-system,BlinkMacSystemFont,'Microsoft JhengHei',sans-serif;">
  ${defsEl ? defsEl.outerHTML : ''}
  <g>${edgesHtml}</g>
  <g>${nodesHtml}</g>
</svg>`;
  }

  function exportCanvasSVG() {
    const svgStr = buildCleanCircuitSvgString();
    if (!svgStr) return App.engine.showToast('⚠️ 畫布目前為空，無法匯出 SVG', true);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `電路圖_${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    App.engine.showToast('📐 已匯出高解析 SVG 向量圖！');
  }

  function exportCanvasPNG() {
    const svgStr = buildCleanCircuitSvgString();
    if (!svgStr) return App.engine.showToast('⚠️ 畫布目前為空，無法匯出 PNG', true);
    const mW = svgStr.match(/width="(\d+)"/);
    const mH = svgStr.match(/height="(\d+)"/);
    const w = mW ? Number(mW[1]) : 800;
    const h = mH ? Number(mH[1]) : 600;
    const scale = 2;
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w * scale;
      c.height = h * scale;
      const cctx = c.getContext('2d');
      cctx.scale(scale, scale);
      cctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pUrl;
        a.download = `電路圖_透明2x_${Date.now()}.png`;
        a.click();
        URL.revokeObjectURL(pUrl);
        App.engine.showToast('🖼️ 已匯出 2x 高解析透明背景 PNG！');
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      App.engine.showToast('❌ 透明 PNG 轉檔失敗，建議改用 SVG 匯出', true);
    };
    img.src = url;
  }

  function exportCleanStudentHTML() {
    const hasExternalAssets = Boolean(
      document.querySelector('script[src], link[rel="stylesheet"][href]')
    );
    if (hasExternalAssets) {
      App.engine.showToast('ℹ️ 請開啟 dist/circuit_v4_portable.html（單檔母版），即可於瀏覽器直接離線匯出學生純淨版 HTML！', true);
      return;
    }

    const tierEl = document.getElementById('exp-student-tier');
    const titleEl = document.getElementById('exp-student-title');
    const tier = (tierEl && tierEl.value) || 'elementary';
    const preset = PROFILE_PRESETS[tier] || PROFILE_PRESETS.elementary;
    const editionTitle = (titleEl && titleEl.value.trim()) || `互動電路實驗室（${preset.name.replace(/^[^\s]+\s/, '')}學生版）`;

    const checkedBuiltins = [];
    const checkedCustomIds = new Set();
    document.querySelectorAll('#export-tpl-checklist input[type="checkbox"]:checked').forEach(cb => {
      if (cb.dataset.expKind === 'builtin') checkedBuiltins.push(cb.value);
      else if (cb.dataset.expKind === 'custom') checkedCustomIds.add(cb.value);
    });

    const embeddedCustomTemplates = (state.customTemplates || [])
      .filter(t => checkedCustomIds.has(t.id))
      .map(t => JSON.parse(JSON.stringify(t)));

    const studentFlags = Object.assign({}, state.flags, { showFaultEditor: false });
    const buildConfig = {
      isStudentEdition: true,
      editionTitle,
      profile: tier,
      defaultGradeMode: preset.gradeMode,
      defaultVisualStyle: preset.visualStyle,
      defaultLineMode: preset.lineMode,
      allowBlankCanvas: true,
      allowTemplates: true,
      hideFaultEditor: true,
      hideSettingsDrawer: true,
      hideGradeSwitch: tier === 'elementary',
      flags: studentFlags,
      embeddedBuiltins: checkedBuiltins,
      embeddedCustomTemplates
    };

    const clone = document.documentElement.cloneNode(true);
    const body = clone.querySelector('body');
    if (body) body.classList.remove('mode-3d', 'mode-25d');

    const titleTag = clone.querySelector('title');
    if (titleTag) titleTag.textContent = editionTitle;

    const clearIds = [
      'layer-wire-shadows', 'layer-edges', 'layer-balls', 'layer-preview',
      'layer-selection', 'layer-nodes', 'layer-locate', 'menu-comp',
      'menu-templates', 'diag-list', 'xray-node-tabs',
      'custom-tpl-list', 'export-tpl-checklist', 'toast'
    ];
    clearIds.forEach(id => {
      const el = clone.querySelector(`#${id}`);
      if (el) el.innerHTML = '';
    });

    const hideIds = [
      'desk-badge', 'wire-meter-card', 'xray-modal', 'predict-banner',
      'confirm-modal', 'menu-file', 'menu-comp', 'menu-templates', 'connecting-badge',
      'selection-bar', 'sim-control-bar', 'canvas-3d', 'sim-banner-inline',
      'sel-material-picker', 'btn-toggle-fault', 'btn-toggle-settings',
      'settings-drawer'
    ];
    hideIds.forEach(id => {
      const el = clone.querySelector(`#${id}`);
      if (el) { el.classList.add('hidden'); el.classList.remove('open'); }
    });

    const showIds = ['canvas-svg', 'edit-tools-group'];
    showIds.forEach(id => {
      const el = clone.querySelector(`#${id}`);
      if (el) el.classList.remove('hidden');
    });

    const diagD = clone.querySelector('#diag-drawer');
    if (diagD) diagD.classList.remove('open');
    ['btn-toggle-diag', 'btn-toggle-settings'].forEach(id => {
      const b = clone.querySelector(`#${id}`);
      if (b) b.classList.remove('active');
    });
    ['diag-cnt-err', 'diag-cnt-warn', 'diag-cnt-info'].forEach(id => {
      const n = clone.querySelector(`#${id}`);
      if (n) n.textContent = '0';
    });
    const simBtn = clone.querySelector('#btn-toggle-sim');
    if (simBtn) simBtn.className = 'btn btn-amber';
    const simLbl = clone.querySelector('#btn-sim-label');
    if (simLbl) simLbl.textContent = '⚡ 啟動模擬';
    const toastEl = clone.querySelector('#toast');
    if (toastEl) toastEl.className = '';

    const cfgScript = clone.querySelector('#circuit-build-config');
    const safeJson = JSON.stringify(buildConfig).replace(/<\//g, '<\\/');
    if (cfgScript) {
      cfgScript.textContent = `\n  window.__CIRCUIT_BUILD_CONFIG__ = ${safeJson};\n  `;
    }

    const htmlOut = '<!DOCTYPE html>\n' + clone.outerHTML;
    const blob = new Blob([htmlOut], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const ds = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const tierSlug = tier === 'elementary' ? '國小學生版' : tier === 'middle' ? '國高中學生版' : '大學繪圖版';
    a.href = url;
    a.download = `互動電路_${tierSlug}_${ds}.html`;
    a.click();
    URL.revokeObjectURL(url);
    App.engine.showToast(`🚀 已匯出「${editionTitle}」（內含 ${checkedBuiltins.length + embeddedCustomTemplates.length} 個範本）！`);
  }

  function renderSettingsDrawer() {
    if (!state.settingsOpen) return;

    const profBox = document.getElementById('settings-profile-cards');
    if (profBox) {
      profBox.innerHTML = Object.entries(PROFILE_PRESETS).map(([k, p]) => `
        <button class="profile-card ${state.profile === k ? 'active' : ''}" data-prof="${k}">
          <div class="profile-card-title">${p.name}</div>
          <div class="profile-card-desc">${p.desc}</div>
        </button>
      `).join('');
      profBox.querySelectorAll('.profile-card').forEach(btn => {
        btn.addEventListener('click', () => applyProfile(btn.dataset.prof));
      });
    }

    const flagsBox = document.getElementById('settings-flags-list');
    if (flagsBox) {
      flagsBox.innerHTML = FLAG_META.map(f => {
        const checked = state.flags[f.key] !== false ? 'checked' : '';
        return `
          <label class="flag-row">
            <div class="flag-info">
              <div class="flag-title">${f.label}</div>
              <div class="flag-desc">${f.desc}</div>
            </div>
            <input type="checkbox" class="flag-toggle" data-flag-key="${f.key}" ${checked} />
          </label>`;
      }).join('');
      flagsBox.querySelectorAll('.flag-toggle').forEach(cb => {
        cb.addEventListener('change', () => {
          state.flags[cb.dataset.flagKey] = cb.checked;
          if (!state.flags.show3D && state.view3d) App.render.set3DMode(false);
          if (!state.flags.showWireMeter && state.inspectedEdgeId) App.ui.inspectWire(null);
          if (!state.flags.showXray && (state.xrayNodeId || state.xrayEdgeId)) App.render.closeXray();
          saveWorkspaceToStorage();
          App.render.renderAll();
        });
      });
    }

    const lockCb = document.getElementById('chk-classroom-lock');
    if (lockCb) lockCb.checked = Boolean(state.classroomLock);

    const listEl = document.getElementById('custom-tpl-list');
    if (listEl) {
      if (!state.customTemplates.length) {
        listEl.innerHTML = `<div class="empty-hint-box">還沒有自訂範本喔！把畫布排好後（例如串並聯對比或故障偵探題），點上方「📌 存入範本庫」就能永久收藏。</div>`;
      } else {
        const catNames = { elementary: '🌱 國小', middle: '🧪 理化', advanced: '📐 大學電路' };
        listEl.innerHTML = state.customTemplates.map((t, idx) => {
          const faultBadge = t.faultCount ? `<span class="tpl-tag fault">🕵️ ${t.faultCount} 故障</span>` : '';
          const dis = state.classroomLock ? 'disabled' : '';
          return `
            <div class="tpl-item-card">
              <div class="tpl-item-top">
                <div class="tpl-item-name">${escapeHtml(t.label)}</div>
                <div class="tpl-item-tags">
                  <span class="tpl-tag">${catNames[t.category] || '🌱 國小'}</span>
                  <span class="tpl-tag">${(t.nodes || []).length}件/${(t.edges || []).length}線</span>
                  ${faultBadge}
                </div>
              </div>
              ${t.note ? `<div class="tpl-item-note">${escapeHtml(t.note)}</div>` : ''}
              <div class="tpl-item-actions">
                <button class="mini-btn emerald" data-tpl-act="load" data-idx="${idx}">▶️ 載入</button>
                <button class="mini-btn" data-tpl-act="rename" data-idx="${idx}" ${dis}>✏️ 改名</button>
                <button class="mini-btn" data-tpl-act="up" data-idx="${idx}" ${dis || idx === 0 ? 'disabled' : ''}>⬆️</button>
                <button class="mini-btn" data-tpl-act="down" data-idx="${idx}" ${dis || idx === state.customTemplates.length - 1 ? 'disabled' : ''}>⬇️</button>
                <button class="mini-btn danger" data-tpl-act="del" data-idx="${idx}" ${dis}>🗑️</button>
              </div>
            </div>`;
        }).join('');

        listEl.querySelectorAll('[data-tpl-act]').forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.idx);
            const act = btn.dataset.tplAct;
            const item = state.customTemplates[idx];
            if (!item) return;
            if (act === 'load') {
              App.data.loadCustomTemplate(item);
              toggleSettingsDrawer(false);
            } else if (act === 'rename' && !state.classroomLock) {
              const nextName = window.prompt('請輸入新的範本名稱：', item.label);
              if (nextName && nextName.trim()) {
                item.label = nextName.trim();
                saveWorkspaceToStorage();
                renderFileMenuTemplates();
                renderSettingsDrawer();
                App.engine.showToast(`✏️ 已改名為「${item.label}」`);
              }
            } else if (act === 'up' && !state.classroomLock && idx > 0) {
              [state.customTemplates[idx - 1], state.customTemplates[idx]] = [state.customTemplates[idx], state.customTemplates[idx - 1]];
              saveWorkspaceToStorage();
              renderFileMenuTemplates();
              renderSettingsDrawer();
            } else if (act === 'down' && !state.classroomLock && idx < state.customTemplates.length - 1) {
              [state.customTemplates[idx + 1], state.customTemplates[idx]] = [state.customTemplates[idx], state.customTemplates[idx + 1]];
              saveWorkspaceToStorage();
              renderFileMenuTemplates();
              renderSettingsDrawer();
            } else if (act === 'del' && !state.classroomLock) {
              state.customTemplates.splice(idx, 1);
              saveWorkspaceToStorage();
              renderFileMenuTemplates();
              renderSettingsDrawer();
              App.engine.showToast(`🗑️ 已刪除範本「${item.label}」`);
            }
          });
        });
      }
    }

    const expList = document.getElementById('export-tpl-checklist');
    if (expList) {
      const tierEl = document.getElementById('exp-student-tier');
      const tier = (tierEl && tierEl.value) || 'elementary';
      const builtins = (App.data.TEMPLATES || []).filter(t => {
        if (tier === 'elementary') return t.grade === 'elementary';
        if (tier === 'advanced') return t.grade === 'advanced';
        return true;
      });
      const customs = state.customTemplates || [];

      expList.innerHTML = [
        ...customs.map(t => `
          <label class="exp-check-row custom">
            <input type="checkbox" data-exp-kind="custom" value="${escapeHtml(t.id)}" checked />
            <span>📌 ${escapeHtml(t.label)}${t.faultCount ? `（含 ${t.faultCount} 隱藏故障）` : ''}</span>
          </label>`),
        ...builtins.map(t => `
          <label class="exp-check-row">
            <input type="checkbox" data-exp-kind="builtin" value="${escapeHtml(t.id)}" checked />
            <span>${t.grade === 'elementary' ? '🌱' : '🔧'} ${escapeHtml(t.label)}</span>
          </label>`)
      ].join('');
    }

    const statEl = document.getElementById('settings-storage-stat');
    if (statEl) {
      statEl.textContent = `本機自訂範本：${state.customTemplates.length} 個 ｜ 佔用空間：約 ${getStorageUsageKB()} KB`;
    }
  }

  function bindSettingsEvents() {
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bind('btn-toggle-settings', () => { App.ui.closeAllMenus(); toggleSettingsDrawer(); });
    bind('btn-settings-close', () => toggleSettingsDrawer(false));

    document.querySelectorAll('.settings-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => setSettingsTab(btn.dataset.stab));
    });

    const lockCb = document.getElementById('chk-classroom-lock');
    if (lockCb) {
      lockCb.addEventListener('change', () => {
        state.classroomLock = lockCb.checked;
        saveWorkspaceToStorage();
        renderSettingsDrawer();
        App.engine.showToast(state.classroomLock ? '🔒 已開啟課堂鎖定（防止誤刪範本）' : '🔓 已解除課堂鎖定');
      });
    }

    bind('btn-save-custom-tpl', saveCurrentCanvasAsTemplate);
    bind('btn-export-pack', exportTemplatePack);
    bind('btn-import-pack', () => {
      const inp = document.getElementById('pack-input');
      if (inp) inp.click();
    });
    const packInput = document.getElementById('pack-input');
    if (packInput) {
      packInput.addEventListener('change', (e) => {
        const f = e.target.files[0];
        handleImportTemplatePack(f);
        e.target.value = '';
      });
    }

    bind('btn-export-svg', exportCanvasSVG);
    bind('btn-export-png', exportCanvasPNG);

    const tierEl = document.getElementById('exp-student-tier');
    if (tierEl) {
      tierEl.addEventListener('change', () => {
        const titleEl = document.getElementById('exp-student-title');
        const map = {
          elementary: '互動電路實驗室（國小探索學生版）',
          middle: '互動電路實驗室（國高中理化學生版）',
          advanced: '互動電路實驗室（大學電路繪圖版）'
        };
        if (titleEl) titleEl.value = map[tierEl.value] || map.elementary;
        renderSettingsDrawer();
      });
    }
    bind('btn-exp-select-all', () => {
      document.querySelectorAll('#export-tpl-checklist input[type="checkbox"]').forEach(cb => { cb.checked = true; });
    });
    bind('btn-exp-select-none', () => {
      document.querySelectorAll('#export-tpl-checklist input[type="checkbox"]').forEach(cb => { cb.checked = false; });
    });
    bind('btn-export-student-html', exportCleanStudentHTML);

    bind('btn-reset-settings', () => {
      applyProfile('elementary', true);
      App.engine.showToast('🔄 已重設介面設定（保留自訂範本）');
    });
  }

  function initSettingsAndStorage() {
    bindSettingsEvents();
    const cfg = App.buildConfig;
    if (cfg && cfg.isStudentEdition) {
      state.profile = cfg.profile || 'elementary';
      state.flags = Object.assign({}, state.flags, cfg.flags || {}, { showFaultEditor: false });
      state.customTemplates = Array.isArray(cfg.embeddedCustomTemplates) ? cfg.embeddedCustomTemplates : [];
      state.visualStyle = cfg.defaultVisualStyle || 'realistic';
      state.lineMode = cfg.defaultLineMode || 'curve';

      const setBtn = document.getElementById('btn-toggle-settings');
      if (setBtn) setBtn.classList.add('hidden');
      const stuBadge = document.getElementById('student-edition-badge');
      if (stuBadge) {
        stuBadge.textContent = cfg.profile === 'elementary' ? '🌱 學生探索版' : (cfg.profile === 'middle' ? '🧪 理化探索版' : '📐 繪圖版');
        stuBadge.classList.remove('hidden');
      }
      if (cfg.hideGradeSwitch) {
        const gradePill = document.getElementById('grade-mode-pill');
        if (gradePill) gradePill.classList.add('hidden');
      }

      if (App.ui.setGradeMode) App.ui.setGradeMode(cfg.defaultGradeMode || 'elementary', true);
      if (state.profile === 'middle' && App.data.CATEGORIES_MID) {
        App.data.CATEGORIES = App.data.CATEGORIES_MID;
        state.openCategory = App.data.CATEGORIES[0] ? App.data.CATEGORIES[0].id : null;
        if (App.ui.renderCompMenu) App.ui.renderCompMenu();
      }
      renderFileMenuTemplates();
      return;
    }

    const saved = loadWorkspaceFromStorage();
    if (saved) {
      if (saved.profile && saved.profile in PROFILE_PRESETS) state.profile = saved.profile;
      if (saved.flags) state.flags = Object.assign({}, state.flags, saved.flags);
      if (typeof saved.classroomLock === 'boolean') state.classroomLock = saved.classroomLock;
      if (Array.isArray(saved.customTemplates)) state.customTemplates = saved.customTemplates;
    }
    if (state.profile === 'advanced') {
      App.ui.setGradeMode('advanced', true);
    } else if (state.profile === 'middle') {
      App.ui.setGradeMode('elementary', true);
      state.visualStyle = 'symbol';
      state.lineMode = 'orthogonal';
      if (App.data.CATEGORIES_MID) {
        App.data.CATEGORIES = App.data.CATEGORIES_MID;
        state.openCategory = App.data.CATEGORIES[0] ? App.data.CATEGORIES[0].id : null;
        if (App.ui.renderCompMenu) App.ui.renderCompMenu();
      }
    } else {
      App.ui.setGradeMode('elementary', true);
    }
    if (App.ui.syncVisualStyleButtons) App.ui.syncVisualStyleButtons();
    renderFileMenuTemplates();
  }

  Object.assign(App.ui, {
    toggleSettingsDrawer,
    setSettingsTab,
    applyProfile,
    renderSettingsDrawer,
    renderFileMenuTemplates,
    renderTemplateMenu: renderFileMenuTemplates,
    saveCurrentCanvasAsTemplate,
    exportCleanStudentHTML,
    initSettingsAndStorage
  });
})(window.CircuitApp);
