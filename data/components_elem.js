/* ============================================================
   data/components_elem.js — 🌱 國小探索實物元件庫（支援實物圖 ⇄ 電路符號）
   ============================================================ */
(function (App) {
  'use strict';

  function isSymbol() {
    return App.state.visualStyle === 'symbol';
  }

  function getMat(matId) {
    const list = App.data.MATERIALS || [];
    return list.find(m => m.id === matId) || list[0] || { id: 'iron_ruler', name: '鐵尺', conductor: true, resistance: 0.2, color: '#94a3b8' };
  }

  const COMPONENTS_ELEM = {
    battery_aa: {
      label: '乾電池 (1.5V)',
      width: 96,
      height: 52,
      anchors: [
        { x: -48, y: 0, pinName: '正極 (+)' },
        { x: 48, y: 0, pinName: '負極 (-)' }
      ],
      render: (st) => {
        const overheat = st && st.overheat;
        if (isSymbol()) {
          return `
            <g stroke="${overheat ? '#ef4444' : 'currentColor'}" stroke-width="2.2" fill="none">
              ${overheat ? '<rect x="-34" y="-22" width="68" height="44" rx="8" fill="#ef4444" class="overheat-glow" stroke="none" />' : ''}
              <line x1="-48" y1="0" x2="-10" y2="0" />
              <line x1="-10" y1="-18" x2="-10" y2="18" stroke-width="2.5" />
              <line x1="10" y1="-11" x2="10" y2="11" stroke-width="5" />
              <line x1="10" y1="0" x2="48" y2="0" />
              <text x="-24" y="-12" text-anchor="middle" font-size="14" stroke="none" fill="#dc2626" font-weight="bold">+</text>
              <text x="24" y="-12" text-anchor="middle" font-size="15" stroke="none" fill="#2563eb" font-weight="bold">−</text>
            </g>`;
        }
        return `
          <g>
            ${overheat ? '<rect x="-46" y="-26" width="92" height="52" rx="12" fill="#ef4444" class="overheat-glow" />' : ''}
            <!-- 兩端引線 -->
            <line x1="-48" y1="0" x2="-39" y2="0" stroke="#64748b" stroke-width="3" />
            <line x1="36" y1="0" x2="48" y2="0" stroke="#64748b" stroke-width="3" />
            <!-- 正極金屬凸頭 -->
            <rect x="-40" y="-8" width="7" height="16" rx="2" fill="#cbd5e1" stroke="#475569" stroke-width="1.5" />
            <!-- 電池主體（經典藍綠＋金頂） -->
            <rect x="-33" y="-19" width="69" height="38" rx="6" fill="#0f766e" stroke="${overheat ? '#ef4444' : '#134e4a'}" stroke-width="2" />
            <rect x="-33" y="-19" width="22" height="38" rx="5" fill="#f59e0b" stroke="none" />
            <!-- 圓柱高光 -->
            <rect x="-31" y="-14" width="65" height="6" rx="3" fill="#ffffff" opacity="0.28" />
            <!-- 正負極標示 -->
            <text x="-22" y="6" text-anchor="middle" font-size="17" font-weight="900" fill="#7c2d12">+</text>
            <text x="24" y="6" text-anchor="middle" font-size="19" font-weight="900" fill="#e2e8f0">−</text>
            <text x="4" y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#fef08a">1.5V</text>
          </g>`;
      }
    },

    bulb_tungsten: {
      label: '鎢絲小燈泡',
      width: 72,
      height: 84,
      // 0 = 側邊螺紋狀金屬體, 1 = 底部灰色連接點
      anchors: [
        { x: -26, y: 12, pinName: '側邊螺紋' },
        { x: 0, y: 38, pinName: '底部灰點' }
      ],
      render: (st) => {
        const lvl = (st && st.level) || 0;      // 0:滅, 1:微暗, 2:正常, 3:超亮
        const burned = st && st.burned;
        if (isSymbol()) {
          const glowR = lvl === 3 ? 34 : lvl === 2 ? 26 : lvl === 1 ? 18 : 0;
          return `
            <g stroke="currentColor" stroke-width="2.2" fill="none">
              ${glowR ? `<circle cx="0" cy="-4" r="${glowR}" fill="url(#bulb-glow-grad)" stroke="none" />` : ''}
              <circle cx="0" cy="-4" r="18" fill="${lvl > 0 ? '#fef9c3' : '#ffffff'}" stroke="${burned ? '#dc2626' : 'currentColor'}" />
              <line x1="-12" y1="-16" x2="12" y2="8" stroke="${burned ? '#dc2626' : 'currentColor'}" />
              <line x1="12" y1="-16" x2="-12" y2="8" stroke="${burned ? '#dc2626' : 'currentColor'}" />
              <line x1="-26" y1="12" x2="-13" y2="9" />
              <line x1="0" y1="14" x2="0" y2="38" />
            </g>`;
        }
        const glowR = burned ? 0 : (lvl === 3 ? 52 : lvl === 2 ? 38 : lvl === 1 ? 24 : 0);
        const glassFill = burned ? '#cbd5e1' : (lvl === 3 ? '#fef08a' : lvl === 2 ? '#fef9c3' : lvl === 1 ? '#fefce8' : '#f8fafc');
        const filamentCol = burned ? '#dc2626' : (lvl === 3 ? '#ffffff' : lvl === 2 ? '#f59e0b' : lvl === 1 ? '#d97706' : '#64748b');
        return `
          <g>
            ${glowR ? `<circle cx="0" cy="-14" r="${glowR}" fill="url(#bulb-glow-grad)" />` : ''}
            <!-- 玻璃泡殼 -->
            <circle cx="0" cy="-14" r="22" fill="${glassFill}" stroke="${lvl > 0 ? '#eab308' : '#64748b'}" stroke-width="2" />
            <!-- 玻璃反光 -->
            <path d="M -12 -24 Q -6 -30 2 -28" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85" />
            <!-- 內部支架與鎢絲 -->
            <line x1="-6" y1="6" x2="-7" y2="-14" stroke="#64748b" stroke-width="1.6" />
            <line x1="6" y1="6" x2="7" y2="-14" stroke="#64748b" stroke-width="1.6" />
            ${burned
              ? '<path d="M -7 -14 L -2 -19 M 2 -19 L 7 -14" stroke="#dc2626" stroke-width="2.2" fill="none" />'
              : `<path d="M -7 -14 Q -4 -22 0 -14 Q 4 -22 7 -14" stroke="${filamentCol}" stroke-width="${lvl >= 2 ? 3 : 2}" fill="none" />`
            }
            <!-- 側邊螺紋金屬體 -->
            <rect x="-13" y="4" width="26" height="20" rx="3" fill="#cbd5e1" stroke="#475569" stroke-width="1.8" />
            <line x1="-13" y1="9" x2="13" y2="9" stroke="#64748b" stroke-width="1.5" />
            <line x1="-13" y1="14" x2="13" y2="14" stroke="#64748b" stroke-width="1.5" />
            <line x1="-13" y1="19" x2="13" y2="19" stroke="#64748b" stroke-width="1.5" />
            <!-- 側邊接腳標示線 -->
            <line x1="-26" y1="12" x2="-13" y2="12" stroke="#475569" stroke-width="2.5" />
            <circle cx="-13" cy="12" r="2.8" fill="#f59e0b" />
            <!-- 絕緣黑環 + 底部灰色連接點 -->
            <polygon points="-9,24 9,24 6,31 -6,31" fill="#1e293b" />
            <circle cx="0" cy="34" r="4.5" fill="#94a3b8" stroke="#334155" stroke-width="1.5" />
            <line x1="0" y1="34" x2="0" y2="38" stroke="#475569" stroke-width="2.5" />
          </g>`;
      }
    },

    motor_fan: {
      label: '小馬達風扇',
      width: 80,
      height: 72,
      anchors: [
        { x: -40, y: 12, pinName: '左接點' },
        { x: 40, y: 12, pinName: '右接點' }
      ],
      render: (st, nodeId) => {
        const running = st && st.running;
        const rev = st && st.direction === -1;
        if (isSymbol()) {
          return `
            <g stroke="${running ? '#0284c7' : 'currentColor'}" stroke-width="2.2" fill="none">
              <circle cx="0" cy="0" r="20" fill="${running ? '#e0f2fe' : '#ffffff'}" />
              <text x="0" y="6" text-anchor="middle" font-size="16" font-weight="800" stroke="none" fill="${running ? '#0369a1' : 'currentColor'}">M</text>
              <line x1="-40" y1="12" x2="-17" y2="12" />
              <line x1="17" y1="12" x2="40" y2="12" />
            </g>`;
        }
        return `
          <g>
            <!-- 馬達底座與接腳 -->
            <line x1="-40" y1="12" x2="-22" y2="12" stroke="#dc2626" stroke-width="2.8" />
            <line x1="22" y1="12" x2="40" y2="12" stroke="#2563eb" stroke-width="2.8" />
            <rect x="-22" y="-4" width="44" height="30" rx="7" fill="#cbd5e1" stroke="#475569" stroke-width="2" />
            <rect x="-16" y="2" width="32" height="18" rx="4" fill="#94a3b8" opacity="0.45" />
            <!-- 旋轉風扇葉片 -->
            <g id="motor-blade-${nodeId}" transform="translate(0, -10)">
              <circle cx="0" cy="0" r="22" fill="${running ? '#bae6fd' : 'transparent'}" opacity="0.28" />
              <ellipse cx="0" cy="-12" rx="5.5" ry="11" fill="${rev ? '#f43f5e' : '#0ea5e9'}" stroke="#0369a1" stroke-width="1.3" />
              <ellipse cx="10.5" cy="6" rx="5.5" ry="11" transform="rotate(120 10.5 6)" fill="${rev ? '#f43f5e' : '#0ea5e9'}" stroke="#0369a1" stroke-width="1.3" />
              <ellipse cx="-10.5" cy="6" rx="5.5" ry="11" transform="rotate(240 -10.5 6)" fill="${rev ? '#f43f5e' : '#0ea5e9'}" stroke="#0369a1" stroke-width="1.3" />
              <circle cx="0" cy="0" r="5" fill="#f8fafc" stroke="#334155" stroke-width="1.6" />
            </g>
          </g>`;
      }
    },

    led_elem: {
      label: 'LED 燈泡',
      width: 68,
      height: 76,
      anchors: [
        { x: -12, y: 34, pinName: '長腳 (+)' },
        { x: 12, y: 26, pinName: '短腳 (-)' }
      ],
      render: (st) => {
        const lit = st && st.lit;
        const blocking = st && st.blocking;
        if (isSymbol()) {
          return `
            <g stroke="currentColor" stroke-width="2">
              ${lit ? '<circle cx="0" cy="-4" r="24" fill="#ef4444" opacity="0.26" stroke="none" />' : ''}
              <polygon points="-12,-14 -12,6 10,-4" fill="${lit ? '#ff2222' : '#ef4444'}" stroke="#b91c1c" />
              <line x1="10" y1="-14" x2="10" y2="6" stroke="#b91c1c" />
              <line x1="-12" y1="34" x2="-12" y2="-4" />
              <line x1="12" y1="26" x2="12" y2="-4" />
            </g>`;
        }
        return `
          <g>
            ${lit ? '<circle cx="0" cy="-12" r="30" fill="#ef4444" opacity="0.32" /><circle cx="0" cy="-12" r="18" fill="#fca5a5" opacity="0.55" />' : ''}
            <!-- 長腳(+) 與 短腳(-) -->
            <line x1="-12" y1="4" x2="-12" y2="34" stroke="#64748b" stroke-width="3" />
            <line x1="12" y1="4" x2="12" y2="26" stroke="#64748b" stroke-width="3" />
            <text x="-21" y="32" font-size="11" font-weight="900" fill="#dc2626">+</text>
            <text x="18" y="26" font-size="12" font-weight="900" fill="#2563eb">−</text>
            <!-- 圓頂塑膠頭 -->
            <path d="M -15 4 L -15 -14 A 15 15 0 0 1 15 -14 L 15 4 Z" fill="${lit ? '#ff2a2a' : (blocking ? '#94a3b8' : '#ef4444')}" stroke="#991b1b" stroke-width="1.8" />
            <rect x="-18" y="2" width="36" height="5" rx="2" fill="#dc2626" />
            <path d="M -8 -18 Q -4 -23 2 -21" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.75" />
          </g>`;
      }
    },

    switch_knife: {
      label: '簡易開關',
      width: 76,
      height: 52,
      anchors: [
        { x: -36, y: 6, pinName: '左端子' },
        { x: 36, y: 6, pinName: '右端子' }
      ],
      render: (st) => {
        const closed = st && st.closed;
        if (isSymbol()) {
          return `
            <g stroke="currentColor" stroke-width="2.2" fill="none">
              <line x1="-36" y1="6" x2="-16" y2="6" />
              <line x1="16" y1="6" x2="36" y2="6" />
              <line x1="-16" y1="6" x2="${closed ? 16 : 12}" y2="${closed ? 6 : -14}" stroke="${closed ? '#10b981' : 'currentColor'}" stroke-width="3" />
              <circle cx="-16" cy="6" r="3.5" fill="#ffffff" />
              <circle cx="16" cy="6" r="3.5" fill="#ffffff" />
            </g>`;
        }
        return `
          <g>
            <!-- 絕緣底座 -->
            <rect x="-32" y="2" width="64" height="16" rx="5" fill="#e2e8f0" stroke="#64748b" stroke-width="1.8" />
            <!-- 兩端銅接點 -->
            <circle cx="-22" cy="6" r="5" fill="#f59e0b" stroke="#92400e" stroke-width="1.5" />
            <circle cx="22" cy="6" r="5" fill="#f59e0b" stroke="#92400e" stroke-width="1.5" />
            <line x1="-36" y1="6" x2="-27" y2="6" stroke="#475569" stroke-width="2.8" />
            <line x1="27" y1="6" x2="36" y2="6" stroke="#475569" stroke-width="2.8" />
            <!-- 金屬閘刀＋絕緣握把 -->
            <g transform="translate(-22, 6) rotate(${closed ? 0 : -34})">
              <line x1="0" y1="0" x2="44" y2="0" stroke="${closed ? '#10b981' : '#64748b'}" stroke-width="4.5" stroke-linecap="round" />
              <rect x="34" y="-6" width="14" height="12" rx="4" fill="#ef4444" stroke="#991b1b" stroke-width="1.5" />
            </g>
          </g>`;
      }
    },

    material_probe: {
      label: '導電測試物',
      width: 96,
      height: 54,
      anchors: [
        { x: -46, y: 0, pinName: '左夾點' },
        { x: 46, y: 0, pinName: '右夾點' }
      ],
      render: (st, nodeId) => {
        const node = App.state.nodes.find(n => n.id === nodeId);
        const mat = getMat((st && st.materialId) || (node && node.materialId) || 'iron_ruler');
        return `
          <g>
            <!-- 左右鱷魚夾頭 -->
            <line x1="-46" y1="0" x2="-30" y2="0" stroke="#ef4444" stroke-width="3.5" />
            <line x1="30" y1="0" x2="46" y2="0" stroke="#334155" stroke-width="3.5" />
            <!-- 測試物品本體 -->
            <rect x="-32" y="-14" width="64" height="28" rx="7" fill="${mat.color}" stroke="${mat.conductor ? '#059669' : '#64748b'}" stroke-width="2.2" />
            <text x="0" y="4" text-anchor="middle" font-size="11.5" font-weight="800" fill="${mat.id === 'pencil_lead' ? '#ffffff' : '#0f172a'}">${mat.name}</text>
            <text x="0" y="-19" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b">點一下換材質</text>
          </g>`;
      }
    }
  };

  const CATEGORIES_ELEM = [
    { id: 'elem_power', title: '🔋 電源與接點', keys: ['battery_aa', 'node'] },
    { id: 'elem_load',  title: '💡 燈泡與馬達', keys: ['bulb_tungsten', 'motor_fan', 'led_elem'] },
    { id: 'elem_ctrl',  title: '🔘 開關與導電物', keys: ['switch_knife', 'material_probe'] }
  ];

  Object.entries(COMPONENTS_ELEM).forEach(([k, v]) => {
    App.data.registerComponent(k, v);
  });

  const CATEGORIES_MID = [
    { id: 'mid_power', title: '🔋 電源與接地', keys: ['battery_aa', 'dc', 'ground', 'node'] },
    { id: 'mid_load',  title: '💡 負載與元件', keys: ['bulb_tungsten', 'resistor', 'motor_fan', 'led_elem', 'diode', 'capacitor'] },
    { id: 'mid_ctrl',  title: '🔘 開關與測試', keys: ['switch_knife', 'switch', 'multi_switch', 'material_probe'] }
  ];

  App.data.COMPONENTS_ELEM = COMPONENTS_ELEM;
  App.data.CATEGORIES_ELEM = CATEGORIES_ELEM;
  App.data.CATEGORIES_MID = CATEGORIES_MID;
  App.data.getMaterialById = getMat;
  // 預設啟動為國小模式元件庫
  App.data.CATEGORIES = CATEGORIES_ELEM;
})(window.CircuitApp);
