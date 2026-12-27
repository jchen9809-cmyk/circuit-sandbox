/* ============================================================
   data/templates.js — 內建教學範本庫 (日後新增課程範本只改這裡)
   ============================================================ */
(function (App) {
  'use strict';

  const state = App.state;

  // V4.7.5 統一範本載入收尾：清除殘留快拆／量測／X光／計時狀態，支援 3D 模擬中無縫切換範本！
  function finalizeTemplateLoad(toastMsg) {
    state.inspectedEdgeId = null;
    state.detachedNodeIds.clear();
    state.detachedEdgeIds.clear();
    state.predictMask = false;
    state.simTimeRate = 0;
    state.simElapsedMin = 0;
    state._dcAccumMs = 0;
    state._dcCapAccumMs = 0;
    if (App.render.closeXray) App.render.closeXray();
    if (App.engine.resetCapStates) App.engine.resetCapStates();
    if (App.runtime.edgePhases) App.runtime.edgePhases.clear();
    if (App.runtime.motorKinematics) App.runtime.motorKinematics.clear();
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
      if (App.engine.initBatteryChargeStates) App.engine.initBatteryChargeStates();
      if (state.view3d && App.render.centerCameraOnCircuit) App.render.centerCameraOnCircuit();
    }
    fitView();
    App.ui.closeAllMenus();
    if (App.ui.renderWireMeterCard) App.ui.renderWireMeterCard();
    App.render.renderAll();
    if (toastMsg) App.engine.showToast(toastMsg);
  }

// ============================================================
function loadHairDryerTemplate() {
  App.ui.setGradeMode('advanced', true);
  const nodes = [
    { id: 'ac1', type: 'ac', x: 100, y: 400, rotation: 90 },
    { id: 'nd_L1', type: 'node', x: 100, y: 260, rotation: 0 },
    { id: 'nd_L2', type: 'node', x: 220, y: 260, rotation: 0 },
    { id: 'nd_N1', type: 'node', x: 100, y: 540, rotation: 0 },
    { id: 'nd_N2', type: 'node', x: 220, y: 540, rotation: 0 },
    { id: 'c_x2', type: 'capacitor', x: 220, y: 400, rotation: 90 },
    { id: 'msw1', type: 'xc_2310', x: 340, y: 260, rotation: 0 },
    { id: 'th1', type: 'thermostat', x: 460, y: 260, rotation: 0 },
    { id: 'ht_main', type: 'heater', x: 560, y: 260, rotation: 0 },
    { id: 'nd_tap', type: 'node', x: 620, y: 260, rotation: 0 },
    { id: 'ht_drop', type: 'heater', x: 680, y: 260, rotation: 0 },
    { id: 'nd_N3', type: 'node', x: 820, y: 260, rotation: 0 },
    { id: 'nd_N4', type: 'node', x: 820, y: 540, rotation: 0 },
    { id: 'nd_N5', type: 'node', x: 500, y: 540, rotation: 0 },
    { id: 'd1', type: 'diode', x: 620, y: 360, rotation: 90 },
    { id: 'm1', type: 'motor', x: 720, y: 440, rotation: 0 },
    { id: 'nd_mL', type: 'node', x: 620, y: 440, rotation: 0 },
    { id: 'nd_mR', type: 'node', x: 820, y: 440, rotation: 0 },
    { id: 'd2', type: 'diode', x: 720, y: 360, rotation: 180 },
    { id: 'c1', type: 'capacitor', x: 720, y: 520, rotation: 0 },
    { id: 'c2', type: 'capacitor', x: 660, y: 600, rotation: 90 },
    { id: 'c3', type: 'capacitor', x: 780, y: 600, rotation: 90 },
    { id: 'gnd1', type: 'ground', x: 720, y: 680, rotation: 0 }
  ];
  const edges = [
    { id: 'e1', from: 'ac1', fromAnchor: 0, to: 'nd_L1', toAnchor: 0 },
    { id: 'e2', from: 'ac1', fromAnchor: 1, to: 'nd_N1', toAnchor: 0 },
    { id: 'e3', from: 'nd_L1', fromAnchor: 0, to: 'nd_L2', toAnchor: 0 },
    { id: 'e4', from: 'nd_N1', fromAnchor: 0, to: 'nd_N2', toAnchor: 0 },
    { id: 'ex1', from: 'c_x2', fromAnchor: 0, to: 'nd_L2', toAnchor: 0 },
    { id: 'ex2', from: 'c_x2', fromAnchor: 1, to: 'nd_N2', toAnchor: 0 },
    { id: 'e5', from: 'nd_L2', fromAnchor: 0, to: 'msw1', toAnchor: 4 },
    { id: 'e6', from: 'msw1', fromAnchor: 7, to: 'th1', toAnchor: 0 },
    { id: 'e7', from: 'th1', fromAnchor: 1, to: 'ht_main', toAnchor: 0 },
    { id: 'e8', from: 'ht_main', fromAnchor: 1, to: 'nd_tap', toAnchor: 0 },
    { id: 'e9', from: 'nd_tap', fromAnchor: 0, to: 'ht_drop', toAnchor: 0 },
    { id: 'e10', from: 'ht_drop', fromAnchor: 1, to: 'nd_N3', toAnchor: 0 },
    { id: 'e11', from: 'nd_N3', fromAnchor: 0, to: 'nd_N4', toAnchor: 0 },
    { id: 'e12', from: 'nd_N4', fromAnchor: 0, to: 'nd_N5', toAnchor: 0 },
    { id: 'e12b', from: 'nd_N5', fromAnchor: 0, to: 'nd_N2', toAnchor: 0 },
    { id: 'e13', from: 'nd_tap', fromAnchor: 0, to: 'd1', toAnchor: 0 },
    { id: 'e14', from: 'd1', fromAnchor: 1, to: 'nd_mL', toAnchor: 0 },
    { id: 'e15', from: 'nd_mL', fromAnchor: 0, to: 'm1', toAnchor: 0 },
    { id: 'e16', from: 'm1', fromAnchor: 1, to: 'nd_mR', toAnchor: 0 },
    { id: 'e17', from: 'nd_mR', fromAnchor: 0, to: 'nd_N4', toAnchor: 0 },
    { id: 'e18', from: 'd2', fromAnchor: 1, to: 'nd_mL', toAnchor: 0 },
    { id: 'e19', from: 'd2', fromAnchor: 0, to: 'nd_mR', toAnchor: 0 },
    { id: 'e20', from: 'c1', fromAnchor: 0, to: 'nd_mL', toAnchor: 0 },
    { id: 'e21', from: 'c1', fromAnchor: 1, to: 'nd_mR', toAnchor: 0 },
    { id: 'e22', from: 'c2', fromAnchor: 0, to: 'nd_mL', toAnchor: 0 },
    { id: 'e23', from: 'c2', fromAnchor: 1, to: 'gnd1', toAnchor: 0 },
    { id: 'e24', from: 'c3', fromAnchor: 0, to: 'nd_mR', toAnchor: 0 },
    { id: 'e25', from: 'c3', fromAnchor: 1, to: 'gnd1', toAnchor: 0 }
  ];
  state.simStates = { msw1: { gear: 2 }, th1: { closed: true } };
  App.engine.resetHistory(nodes, edges);
  finalizeTemplateLoad('🌟 已載入吹風機教學範本！(全接腳已鎖定)');
}

function load7815Template() {
  App.ui.setGradeMode('advanced', true);
  const nodes = [
    { id: 'ac_in', type: 'ac', x: 80, y: 300, rotation: 90 },
    { id: 'tr1', type: 'transformer', x: 200, y: 300, rotation: 0 },
    { id: 'br1', type: 'bridge_rectifier', x: 360, y: 300, rotation: 0 },
    { id: 'nd_vpos1', type: 'node', x: 480, y: 200, rotation: 0 },
    { id: 'c_big', type: 'electrolytic_cap', x: 480, y: 300, rotation: 90 },
    { id: 'u7815', type: 'reg_7815', x: 600, y: 200, rotation: 0 },
    { id: 'nd_vout1', type: 'node', x: 720, y: 200, rotation: 0 },
    { id: 'c_small', type: 'electrolytic_cap', x: 720, y: 300, rotation: 90 },
    { id: 'nd_vout2', type: 'node', x: 820, y: 200, rotation: 0 },
    { id: 'd_prot', type: 'diode', x: 820, y: 300, rotation: 270 },
    { id: 'nd_vout3', type: 'node', x: 920, y: 200, rotation: 0 },
    { id: 'r_bleed', type: 'resistor', x: 920, y: 260, rotation: 90 },
    { id: 'led_pwr', type: 'led', x: 920, y: 340, rotation: 90 },
    { id: 'nd_gnd1', type: 'node', x: 360, y: 420, rotation: 0 },
    { id: 'nd_gnd2', type: 'node', x: 480, y: 420, rotation: 0 },
    { id: 'nd_gnd3', type: 'node', x: 600, y: 420, rotation: 0 },
    { id: 'nd_gnd4', type: 'node', x: 720, y: 420, rotation: 0 },
    { id: 'nd_gnd5', type: 'node', x: 820, y: 420, rotation: 0 },
    { id: 'nd_gnd6', type: 'node', x: 920, y: 420, rotation: 0 },
    { id: 'gnd_sys', type: 'ground', x: 600, y: 480, rotation: 0 }
  ];
  const edges = [
    { id: 'p1', from: 'ac_in', fromAnchor: 0, to: 'tr1', toAnchor: 0 },
    { id: 'p2', from: 'ac_in', fromAnchor: 1, to: 'tr1', toAnchor: 1 },
    { id: 'p3', from: 'tr1', fromAnchor: 2, to: 'br1', toAnchor: 0 },
    { id: 'p4', from: 'tr1', fromAnchor: 3, to: 'br1', toAnchor: 1, waypoints: [{ x: 280, y: 360 }, { x: 420, y: 360 }] },
    { id: 'p5', from: 'br1', fromAnchor: 2, to: 'nd_vpos1', toAnchor: 0 },
    { id: 'p6', from: 'nd_vpos1', fromAnchor: 0, to: 'c_big', toAnchor: 0 },
    { id: 'p7', from: 'nd_vpos1', fromAnchor: 0, to: 'u7815', toAnchor: 0 },
    { id: 'p8', from: 'u7815', fromAnchor: 2, to: 'nd_vout1', toAnchor: 0 },
    { id: 'p9', from: 'nd_vout1', fromAnchor: 0, to: 'c_small', toAnchor: 0 },
    { id: 'p10', from: 'nd_vout1', fromAnchor: 0, to: 'nd_vout2', toAnchor: 0 },
    { id: 'p11', from: 'nd_vout2', fromAnchor: 0, to: 'd_prot', toAnchor: 1 },
    { id: 'p12', from: 'nd_vout2', fromAnchor: 0, to: 'nd_vout3', toAnchor: 0 },
    { id: 'p13', from: 'nd_vout3', fromAnchor: 0, to: 'r_bleed', toAnchor: 0 },
    { id: 'p14', from: 'r_bleed', fromAnchor: 1, to: 'led_pwr', toAnchor: 0 },
    { id: 'p15', from: 'br1', fromAnchor: 3, to: 'nd_gnd1', toAnchor: 0 },
    { id: 'p16', from: 'nd_gnd1', fromAnchor: 0, to: 'nd_gnd2', toAnchor: 0 },
    { id: 'p17', from: 'c_big', fromAnchor: 1, to: 'nd_gnd2', toAnchor: 0 },
    { id: 'p18', from: 'nd_gnd2', fromAnchor: 0, to: 'nd_gnd3', toAnchor: 0 },
    { id: 'p19', from: 'u7815', fromAnchor: 1, to: 'nd_gnd3', toAnchor: 0 },
    { id: 'p20', from: 'nd_gnd3', fromAnchor: 0, to: 'gnd_sys', toAnchor: 0 },
    { id: 'p21', from: 'nd_gnd3', fromAnchor: 0, to: 'nd_gnd4', toAnchor: 0 },
    { id: 'p22', from: 'c_small', fromAnchor: 1, to: 'nd_gnd4', toAnchor: 0 },
    { id: 'p23', from: 'nd_gnd4', fromAnchor: 0, to: 'nd_gnd5', toAnchor: 0 },
    { id: 'p24', from: 'd_prot', fromAnchor: 0, to: 'nd_gnd5', toAnchor: 0 },
    { id: 'p25', from: 'nd_gnd5', fromAnchor: 0, to: 'nd_gnd6', toAnchor: 0 },
    { id: 'p26', from: 'led_pwr', fromAnchor: 1, to: 'nd_gnd6', toAnchor: 0 }
  ];
  state.simStates = {};
  App.engine.resetHistory(nodes, edges);
  finalizeTemplateLoad('⚡ 已載入 +15V 直流電源供應器範本 (7815)');
}

function loadDualTemplate() {
  App.ui.setGradeMode('advanced', true);
  const nodes = [
    { id: 'ac_in', type: 'ac', x: 80, y: 340, rotation: 90 },
    { id: 'tr1', type: 'transformer', x: 200, y: 340, rotation: 0 },
    { id: 'br1', type: 'bridge_rectifier', x: 360, y: 340, rotation: 0 },
    { id: 'nd_ct0', type: 'node', x: 280, y: 340, rotation: 0 },
    { id: 'nd_ct1', type: 'node', x: 500, y: 340, rotation: 0 },
    { id: 'nd_ct2', type: 'node', x: 640, y: 340, rotation: 0 },
    { id: 'nd_ct3', type: 'node', x: 780, y: 340, rotation: 0 },
    { id: 'nd_ct4', type: 'node', x: 920, y: 340, rotation: 0 },
    { id: 'gnd_ct', type: 'ground', x: 640, y: 400, rotation: 0 },
    { id: 'nd_p1', type: 'node', x: 500, y: 180, rotation: 0 },
    { id: 'c_p1', type: 'electrolytic_cap', x: 500, y: 260, rotation: 90 },
    { id: 'u7815', type: 'reg_7815', x: 640, y: 180, rotation: 0 },
    { id: 'nd_p2', type: 'node', x: 780, y: 180, rotation: 0 },
    { id: 'c_p2', type: 'electrolytic_cap', x: 780, y: 260, rotation: 90 },
    { id: 'nd_p3', type: 'node', x: 920, y: 180, rotation: 0 },
    { id: 'r_p', type: 'resistor', x: 920, y: 230, rotation: 90 },
    { id: 'led_p', type: 'led', x: 920, y: 290, rotation: 90 },
    { id: 'nd_n1', type: 'node', x: 500, y: 500, rotation: 0 },
    { id: 'c_n1', type: 'electrolytic_cap', x: 500, y: 420, rotation: 90 },
    { id: 'u7915', type: 'reg_7915', x: 640, y: 500, rotation: 0 },
    { id: 'nd_n2', type: 'node', x: 780, y: 500, rotation: 0 },
    { id: 'c_n2', type: 'electrolytic_cap', x: 780, y: 420, rotation: 90 },
    { id: 'nd_n3', type: 'node', x: 920, y: 500, rotation: 0 },
    { id: 'r_n', type: 'resistor', x: 920, y: 450, rotation: 90 },
    { id: 'led_n', type: 'led', x: 920, y: 390, rotation: 90 }
  ];
  const edges = [
    { id: 'd1', from: 'ac_in', fromAnchor: 0, to: 'tr1', toAnchor: 0 },
    { id: 'd2', from: 'ac_in', fromAnchor: 1, to: 'tr1', toAnchor: 1 },
    { id: 'd3', from: 'tr1', fromAnchor: 2, to: 'br1', toAnchor: 0 },
    { id: 'd4', from: 'tr1', fromAnchor: 4, to: 'br1', toAnchor: 1 },
    { id: 'd5', from: 'tr1', fromAnchor: 3, to: 'nd_ct0', toAnchor: 0 },
    { id: 'd6', from: 'nd_ct0', fromAnchor: 0, to: 'nd_ct1', toAnchor: 0, waypoints: [{ x: 280, y: 340 }, { x: 420, y: 340 }] },
    { id: 'd7', from: 'nd_ct1', fromAnchor: 0, to: 'nd_ct2', toAnchor: 0 },
    { id: 'd8', from: 'nd_ct2', fromAnchor: 0, to: 'nd_ct3', toAnchor: 0 },
    { id: 'd9', from: 'nd_ct3', fromAnchor: 0, to: 'nd_ct4', toAnchor: 0 },
    { id: 'd10', from: 'nd_ct2', fromAnchor: 0, to: 'gnd_ct', toAnchor: 0 },
    { id: 'd11', from: 'br1', fromAnchor: 2, to: 'nd_p1', toAnchor: 0 },
    { id: 'd12', from: 'nd_p1', fromAnchor: 0, to: 'c_p1', toAnchor: 0 },
    { id: 'd13', from: 'c_p1', fromAnchor: 1, to: 'nd_ct1', toAnchor: 0 },
    { id: 'd14', from: 'nd_p1', fromAnchor: 0, to: 'u7815', toAnchor: 0 },
    { id: 'd15', from: 'u7815', fromAnchor: 1, to: 'nd_ct2', toAnchor: 0 },
    { id: 'd16', from: 'u7815', fromAnchor: 2, to: 'nd_p2', toAnchor: 0 },
    { id: 'd17', from: 'nd_p2', fromAnchor: 0, to: 'c_p2', toAnchor: 0 },
    { id: 'd18', from: 'c_p2', fromAnchor: 1, to: 'nd_ct3', toAnchor: 0 },
    { id: 'd19', from: 'nd_p2', fromAnchor: 0, to: 'nd_p3', toAnchor: 0 },
    { id: 'd20', from: 'nd_p3', fromAnchor: 0, to: 'r_p', toAnchor: 0 },
    { id: 'd21', from: 'r_p', fromAnchor: 1, to: 'led_p', toAnchor: 0 },
    { id: 'd22', from: 'led_p', fromAnchor: 1, to: 'nd_ct4', toAnchor: 0 },
    { id: 'd23', from: 'br1', fromAnchor: 3, to: 'nd_n1', toAnchor: 0 },
    { id: 'd24', from: 'nd_ct1', fromAnchor: 0, to: 'c_n1', toAnchor: 0 },
    { id: 'd25', from: 'c_n1', fromAnchor: 1, to: 'nd_n1', toAnchor: 0 },
    { id: 'd26', from: 'nd_n1', fromAnchor: 0, to: 'u7915', toAnchor: 0 },
    { id: 'd27', from: 'u7915', fromAnchor: 1, to: 'nd_ct2', toAnchor: 0 },
    { id: 'd28', from: 'u7915', fromAnchor: 2, to: 'nd_n2', toAnchor: 0 },
    { id: 'd29', from: 'nd_ct3', fromAnchor: 0, to: 'c_n2', toAnchor: 0 },
    { id: 'd30', from: 'c_n2', fromAnchor: 1, to: 'nd_n2', toAnchor: 0 },
    { id: 'd31', from: 'nd_n2', fromAnchor: 0, to: 'nd_n3', toAnchor: 0 },
    { id: 'd32', from: 'nd_ct4', fromAnchor: 0, to: 'led_n', toAnchor: 0 },
    { id: 'd33', from: 'led_n', fromAnchor: 1, to: 'r_n', toAnchor: 0 },
    { id: 'd34', from: 'r_n', fromAnchor: 1, to: 'nd_n3', toAnchor: 0 }
  ];
  state.simStates = {};
  App.engine.resetHistory(nodes, edges);
  finalizeTemplateLoad('🔋 已載入 ±15V 雙電源供應器範本 (7815/7915)');
}

function fitView() {
  if (!state.nodes.length) { state.zoom = 1; state.pan = { x: 0, y: 0 }; return; }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  state.nodes.forEach(n => {
    minX = Math.min(minX, n.x - 60); maxX = Math.max(maxX, n.x + 60);
    minY = Math.min(minY, n.y - 60); maxY = Math.max(maxY, n.y + 60);
  });
  const w = window.innerWidth, h = window.innerHeight - 130;
  const scale = Math.min(1.05, Math.max(0.45, Math.min((w - 80) / (maxX - minX), (h - 80) / (maxY - minY))));
  state.zoom = scale;
  state.pan.x = w / 2 - ((minX + maxX) / 2) * scale;
  state.pan.y = 70 + h / 2 - ((minY + maxY) / 2) * scale;
}


  function loadElemBasicTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'b1', type: 'battery_aa', x: 320, y: 420, rotation: 0 },
      { id: 'l1', type: 'bulb_tungsten', x: 320, y: 240, rotation: 0 },
      { id: 'sw1', type: 'switch_knife', x: 500, y: 340, rotation: 90 }
    ];
    const edges = [
      { id: 'eb1', from: 'b1', fromAnchor: 0, to: 'l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'eb2', from: 'l1', fromAnchor: 1, to: 'sw1', toAnchor: 0, lineMode: 'curve' },
      { id: 'eb3', from: 'sw1', fromAnchor: 1, to: 'b1', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = { sw1: { closed: true } };
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('💡 已載入基本通路範本（試著按「⚡ 啟動模擬」！）');
  }

  function loadElemCondTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'b1', type: 'battery_aa', x: 260, y: 420, rotation: 0 },
      { id: 'l1', type: 'bulb_tungsten', x: 260, y: 240, rotation: 0 },
      { id: 'mp1', type: 'material_probe', x: 480, y: 330, rotation: 0, materialId: 'plastic' }
    ];
    const edges = [
      { id: 'ec1', from: 'b1', fromAnchor: 0, to: 'l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ec2', from: 'l1', fromAnchor: 1, to: 'mp1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ec3', from: 'mp1', fromAnchor: 1, to: 'b1', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = { mp1: { materialId: 'plastic' } };
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('🧪 已載入導電測試範本！模擬時點一下測試物就能換材質');
  }

  function loadElemBulbSeriesTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'b1', type: 'battery_aa', x: 380, y: 440, rotation: 0 },
      { id: 'l1', type: 'bulb_tungsten', x: 280, y: 240, rotation: 0 },
      { id: 'l2', type: 'bulb_tungsten', x: 480, y: 240, rotation: 0 }
    ];
    const edges = [
      { id: 'es1', from: 'b1', fromAnchor: 0, to: 'l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'es2', from: 'l1', fromAnchor: 1, to: 'l2', toAnchor: 0, lineMode: 'curve' },
      { id: 'es3', from: 'l2', fromAnchor: 1, to: 'b1', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = {};
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('🔗 已載入燈泡串聯範本（兩顆燈泡會變暗，拆一顆全熄滅）');
  }

  function loadElemBulbParallelTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'b1', type: 'battery_aa', x: 380, y: 460, rotation: 0 },
      { id: 'nL', type: 'node', x: 220, y: 340, rotation: 0 },
      { id: 'nR', type: 'node', x: 540, y: 340, rotation: 0 },
      { id: 'l1', type: 'bulb_tungsten', x: 380, y: 200, rotation: 0 },
      { id: 'l2', type: 'bulb_tungsten', x: 380, y: 320, rotation: 0 }
    ];
    const edges = [
      { id: 'ep1', from: 'b1', fromAnchor: 0, to: 'nL', toAnchor: 0, lineMode: 'curve' },
      { id: 'ep2', from: 'nL', fromAnchor: 0, to: 'l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ep3', from: 'nL', fromAnchor: 0, to: 'l2', toAnchor: 0, lineMode: 'curve' },
      { id: 'ep4', from: 'l1', fromAnchor: 1, to: 'nR', toAnchor: 0, lineMode: 'curve' },
      { id: 'ep5', from: 'l2', fromAnchor: 1, to: 'nR', toAnchor: 0, lineMode: 'curve' },
      { id: 'ep6', from: 'nR', fromAnchor: 0, to: 'b1', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = {};
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('🌿 已載入燈泡並聯範本（按 🌈 通路透視＋✂️ 快拆超有感！）');
  }

  function loadElemBattSeriesTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'b1', type: 'battery_aa', x: 280, y: 440, rotation: 0 },
      { id: 'b2', type: 'battery_aa', x: 440, y: 440, rotation: 0 },
      { id: 'l1', type: 'bulb_tungsten', x: 280, y: 240, rotation: 0 },
      { id: 'm1', type: 'motor_fan', x: 460, y: 250, rotation: 0 }
    ];
    const edges = [
      { id: 'ebs1', from: 'b1', fromAnchor: 1, to: 'b2', toAnchor: 0, lineMode: 'curve' },
      { id: 'ebs2', from: 'b1', fromAnchor: 0, to: 'l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ebs3', from: 'l1', fromAnchor: 1, to: 'b2', toAnchor: 1, lineMode: 'curve' },
      { id: 'ebs4', from: 'b1', fromAnchor: 0, to: 'm1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ebs5', from: 'm1', fromAnchor: 1, to: 'b2', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = {};
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('🔋 已載入電池串聯範本（燈泡超亮＋風扇高速運轉！）');
  }


  function loadElemCompareTemplate() {
    App.ui.setGradeMode('elementary', true);
    const nodes = [
      { id: 'cs_b1', type: 'battery_aa', x: 200, y: 440, rotation: 0 },
      { id: 'cs_l1', type: 'bulb_tungsten', x: 120, y: 240, rotation: 0 },
      { id: 'cs_l2', type: 'bulb_tungsten', x: 280, y: 240, rotation: 0 },
      { id: 'cp_b1', type: 'battery_aa', x: 640, y: 440, rotation: 0 },
      { id: 'cp_nL', type: 'node', x: 500, y: 320, rotation: 0 },
      { id: 'cp_nR', type: 'node', x: 780, y: 320, rotation: 0 },
      { id: 'cp_l1', type: 'bulb_tungsten', x: 640, y: 180, rotation: 0 },
      { id: 'cp_l2', type: 'bulb_tungsten', x: 640, y: 300, rotation: 0 }
    ];
    const edges = [
      { id: 'ecs1', from: 'cs_b1', fromAnchor: 0, to: 'cs_l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecs2', from: 'cs_l1', fromAnchor: 1, to: 'cs_l2', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecs3', from: 'cs_l2', fromAnchor: 1, to: 'cs_b1', toAnchor: 1, lineMode: 'curve' },
      { id: 'ecp1', from: 'cp_b1', fromAnchor: 0, to: 'cp_nL', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecp2', from: 'cp_nL', fromAnchor: 0, to: 'cp_l1', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecp3', from: 'cp_nL', fromAnchor: 0, to: 'cp_l2', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecp4', from: 'cp_l1', fromAnchor: 1, to: 'cp_nR', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecp5', from: 'cp_l2', fromAnchor: 1, to: 'cp_nR', toAnchor: 0, lineMode: 'curve' },
      { id: 'ecp6', from: 'cp_nR', fromAnchor: 0, to: 'cp_b1', toAnchor: 1, lineMode: 'curve' }
    ];
    state.simStates = {};
    App.engine.resetHistory(nodes, edges);
    finalizeTemplateLoad('⚖️ 已載入「串聯 vs 並聯」雙電路並排對比組！啟動模擬後試試快轉＋點電線');
  }

  function loadCustomTemplate(tpl) {
    if (!tpl || !Array.isArray(tpl.nodes) || !Array.isArray(tpl.edges)) return;
    if (state.isSimulating) App.render.toggleSimulation();
    if (tpl.gradeMode) {
      App.ui.setGradeMode(tpl.gradeMode === 'advanced' ? 'advanced' : 'elementary', true);
    }
    if (tpl.visualStyle) {
      state.visualStyle = tpl.visualStyle === 'symbol' ? 'symbol' : 'realistic';
      if (App.ui.syncVisualStyleButtons) App.ui.syncVisualStyleButtons();
    }
    state.simStates = tpl.simStates ? JSON.parse(JSON.stringify(tpl.simStates)) : {};
    App.engine.resetHistory(tpl.nodes, tpl.edges);
    finalizeTemplateLoad(`📌 已載入範本：${tpl.label || '自訂電路'}`);
  }

  Object.assign(App.data, {
    loadElemBasicTemplate,
    loadElemCondTemplate,
    loadElemBulbSeriesTemplate,
    loadElemBulbParallelTemplate,
    loadElemBattSeriesTemplate,
    loadElemCompareTemplate,
    loadCustomTemplate,
    loadHairDryerTemplate,
    load7815Template,
    loadDualTemplate,
    fitView,
    TEMPLATES: [
      { id: 'elem_basic',         grade: 'elementary', label: '基本通路（1電池1燈泡）', load: loadElemBasicTemplate },
      { id: 'elem_cond',          grade: 'elementary', label: '萬用導電大測試', load: loadElemCondTemplate },
      { id: 'elem_bulb_series',   grade: 'elementary', label: '燈泡串聯（亮度變暗）', load: loadElemBulbSeriesTemplate },
      { id: 'elem_bulb_parallel', grade: 'elementary', label: '燈泡並聯（兩顆一樣亮）', load: loadElemBulbParallelTemplate },
      { id: 'elem_batt_series',   grade: 'elementary', label: '電池串聯（超亮＋馬達）', load: loadElemBattSeriesTemplate },
      { id: 'elem_compare',       grade: 'elementary', label: '串聯 vs 並聯（雙電路對比）', load: loadElemCompareTemplate },
      { id: 'hairdryer', grade: 'advanced', label: '吹風機教學範本', load: loadHairDryerTemplate },
      { id: '7815',      grade: 'advanced', label: '+15V 直流電源 (7815)', load: load7815Template },
      { id: 'dual',      grade: 'advanced', label: '±15V 雙電源 (7815/7915)', load: loadDualTemplate }
    ]
  });
})(window.CircuitApp);
