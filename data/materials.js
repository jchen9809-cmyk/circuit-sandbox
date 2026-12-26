/* ============================================================
   data/materials.js — V4.0 預留：萬用導電測試物材質庫
   (日後想新增或修改課堂測試物品，只需編輯此清單)
   ============================================================ */
(function (App) {
  'use strict';

  App.data.MATERIALS = [
    { id: 'iron_ruler',  name: '鐵尺',   conductor: true,  resistance: 0.2,  color: '#94a3b8' },
    { id: 'paperclip',   name: '迴紋針', conductor: true,  resistance: 0.2,  color: '#cbd5e1' },
    { id: 'foil',        name: '鋁箔紙', conductor: true,  resistance: 0.1,  color: '#e2e8f0' },
    { id: 'copper_coin', name: '銅幣',   conductor: true,  resistance: 0.1,  color: '#d97706' },
    { id: 'pencil_lead', name: '鉛筆芯', conductor: true,  resistance: 15.0, color: '#334155' },
    { id: 'plastic',     name: '塑膠尺', conductor: false, resistance: 1e9,  color: '#38bdf8' },
    { id: 'chopstick',   name: '竹筷',   conductor: false, resistance: 1e9,  color: '#fde68a' },
    { id: 'eraser',      name: '橡皮擦', conductor: false, resistance: 1e9,  color: '#f8fafc' },
    { id: 'tap_water',   name: '自來水', conductor: true,  resistance: 18.0, color: '#bae6fd' }
  ];
})(window.CircuitApp);
