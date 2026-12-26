/* ============================================================
   data/components_adv.js — 進階電學 23 種 SVG 元件定義 (完整保留原 V3)
   ============================================================ */
(function (App) {
  'use strict';

// ============================================================
const COMPONENT_DEF = {
  ac: {
    label: 'AC電源', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <circle cx="0" cy="0" r="16" fill="white" />
        <path d="M -8 0 Q -4 -8 0 0 Q 4 8 8 0" />
        <line x1="-30" y1="0" x2="-16" y2="0" />
        <line x1="16" y1="0" x2="30" y2="0" />
        <text x="-20" y="-8" text-anchor="middle" font-size="13" stroke="none" fill="currentColor" font-weight="bold">L</text>
        <text x="20" y="-8" text-anchor="middle" font-size="13" stroke="none" fill="currentColor" font-weight="bold">N</text>
      </g>`
  },
  dc: {
    label: 'DC電源', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <line x1="-30" y1="0" x2="-8" y2="0" />
        <line x1="-8" y1="-16" x2="-8" y2="16" />
        <line x1="8" y1="0" x2="30" y2="0" />
        <line x1="8" y1="-10" x2="8" y2="10" stroke-width="4" />
        <text x="-20" y="-12" text-anchor="middle" font-size="14" stroke="none" fill="#dc2626" font-weight="bold">+</text>
        <text x="20" y="-12" text-anchor="middle" font-size="14" stroke="none" fill="#2563eb" font-weight="bold">-</text>
      </g>`
  },
  ground: {
    label: '接地 (GND)', width: 60, height: 60,
    anchors: [{ x: 0, y: -30 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <line x1="0" y1="-30" x2="0" y2="0" />
        <line x1="-15" y1="0" x2="15" y2="0" />
        <line x1="-10" y1="6" x2="10" y2="6" />
        <line x1="-4" y1="12" x2="4" y2="12" />
      </g>`
  },
  node: {
    label: '接點', width: 20, height: 20,
    anchors: [{ x: 0, y: 0 }],
    render: () => `<circle cx="0" cy="0" r="5" fill="currentColor" />`
  },
  switch: {
    label: '單切開關', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: (st) => {
      const closed = st && st.closed;
      return `
        <g stroke="currentColor" stroke-width="2" fill="none">
          <line x1="-30" y1="0" x2="-15" y2="0" />
          <line x1="-15" y1="0" x2="${closed ? 15 : 10}" y2="${closed ? 0 : -13}" stroke="${closed ? '#059669' : 'currentColor'}" stroke-width="${closed ? 2.8 : 2}" />
          <line x1="15" y1="0" x2="30" y2="0" />
          <circle cx="-15" cy="0" r="3" fill="white" />
          <circle cx="15" cy="0" r="3" fill="white" />
        </g>`;
    }
  },
  multi_switch: {
    label: '多段開關', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: -15 }, { x: 30, y: 15 }],
    render: (st) => {
      const targetY = (st && st.pos === 1) ? 15 : -15;
      return `
        <g stroke="currentColor" stroke-width="2" fill="none">
          <line x1="-30" y1="0" x2="-15" y2="0" />
          <line x1="15" y1="-15" x2="30" y2="-15" />
          <line x1="15" y1="15" x2="30" y2="15" />
          <line x1="-15" y1="0" x2="15" y2="${targetY}" stroke="#059669" stroke-width="2.5" />
          <circle cx="-15" cy="0" r="3" fill="white" />
          <circle cx="15" cy="-15" r="3" fill="white" />
          <circle cx="15" cy="15" r="3" fill="white" />
        </g>`;
    }
  },
  switch_3way: {
    label: '三段開關', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: -20 }, { x: 30, y: 0 }, { x: 30, y: 20 }],
    render: (st) => {
      const pos = (st && st.pos) ? st.pos : 0;
      const targetY = [-20, 0, 20][pos] ?? -20;
      return `
        <g stroke="currentColor" stroke-width="2" fill="none">
          <line x1="-30" y1="0" x2="-15" y2="0" />
          <line x1="15" y1="-20" x2="30" y2="-20" />
          <line x1="15" y1="0" x2="30" y2="0" />
          <line x1="15" y1="20" x2="30" y2="20" />
          <line x1="-15" y1="0" x2="15" y2="${targetY}" stroke="#059669" stroke-width="2.5" />
          <circle cx="-15" cy="0" r="3" fill="white" />
          <circle cx="15" cy="-20" r="3" fill="white" />
          <circle cx="15" cy="0" r="3" fill="white" />
          <circle cx="15" cy="20" r="3" fill="white" />
        </g>`;
    }
  },
  slide_switch: {
    label: '四段滑動', width: 60, height: 80,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: -30 }, { x: 30, y: -10 }, { x: 30, y: 10 }, { x: 30, y: 30 }],
    render: (st) => {
      const pos = (st && st.pos) ? st.pos : 0;
      const targetY = [-30, -10, 10, 30][pos] ?? -30;
      return `
        <g stroke="currentColor" stroke-width="2" fill="none">
          <rect x="-18" y="-38" width="38" height="76" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="2 2" rx="4" />
          <line x1="-30" y1="0" x2="-15" y2="0" />
          <line x1="15" y1="-30" x2="30" y2="-30" />
          <line x1="15" y1="-10" x2="30" y2="-10" />
          <line x1="15" y1="10" x2="30" y2="10" />
          <line x1="15" y1="30" x2="30" y2="30" />
          <line x1="-15" y1="0" x2="15" y2="${targetY}" stroke="#059669" stroke-width="2.5" />
          <circle cx="-15" cy="0" r="3" fill="white" />
          <circle cx="15" cy="-30" r="3" fill="white" />
          <circle cx="15" cy="-10" r="3" fill="white" />
          <circle cx="15" cy="10" r="3" fill="white" />
          <circle cx="15" cy="30" r="3" fill="white" />
        </g>`;
    }
  },
  xc_2310: {
    label: 'XC-2310 (雙排)', width: 120, height: 80,
    anchors: [
      { x: -45, y: -25 }, { x: -15, y: -25 }, { x: 15, y: -25 }, { x: 45, y: -25 },
      { x: -45, y: 25 }, { x: -15, y: 25 }, { x: 15, y: 25 }, { x: 45, y: 25 }
    ],
    render: (st) => {
      const gear = (st && st.gear !== undefined) ? st.gear : 2;
      const sliderX = gear === 0 ? -45 : gear === 1 ? -15 : 15;
      const sliderColor = gear === 0 ? '#64748b' : gear === 1 ? '#f59e0b' : '#ef4444';
      return `
        <g stroke="currentColor" stroke-width="2" fill="none">
          <rect x="-60" y="-35" width="120" height="70" fill="white" stroke="${st ? sliderColor : '#94a3b8'}" stroke-width="1.5" stroke-dasharray="3 3" rx="6" />
          <line x1="-45" y1="-25" x2="-45" y2="-10" /><line x1="-15" y1="-25" x2="-15" y2="-10" />
          <line x1="15" y1="-25" x2="15" y2="-10" /><line x1="45" y1="-25" x2="45" y2="-10" />
          <line x1="-45" y1="25" x2="-45" y2="10" /><line x1="-15" y1="25" x2="-15" y2="10" />
          <line x1="15" y1="25" x2="15" y2="10" /><line x1="45" y1="25" x2="45" y2="10" />
          <circle cx="-45" cy="-10" r="2.2" fill="white" /><circle cx="-15" cy="-10" r="2.2" fill="white" />
          <circle cx="15" cy="-10" r="2.2" fill="white" /><circle cx="45" cy="-10" r="2.2" fill="white" />
          <circle cx="-45" cy="10" r="2.2" fill="white" /><circle cx="-15" cy="10" r="2.2" fill="white" />
          <circle cx="15" cy="10" r="2.2" fill="white" /><circle cx="45" cy="10" r="2.2" fill="white" />
          <rect x="${sliderX}" y="-12" width="30" height="4.5" fill="${sliderColor}" stroke="${sliderColor}" rx="1.5" />
          <rect x="${sliderX}" y="7.5" width="30" height="4.5" fill="${sliderColor}" stroke="${sliderColor}" rx="1.5" />
        </g>`;
    }
  },
  thermostat: {
    label: '溫控器', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: (st) => {
      const closed = !st || st.closed !== false;
      return `
        <g stroke="${closed ? 'currentColor' : '#dc2626'}" stroke-width="2" fill="none">
          <rect x="-12" y="-8" width="24" height="16" fill="${closed ? 'white' : '#fee2e2'}" />
          <line x1="-30" y1="0" x2="-12" y2="0" />
          <line x1="12" y1="0" x2="30" y2="0" />
          ${!closed ? '<line x1="-10" y1="-10" x2="10" y2="10" stroke="#dc2626" stroke-width="2.5" />' : ''}
          <text x="0" y="4" text-anchor="middle" font-size="10" stroke="none" fill="${closed ? 'currentColor' : '#dc2626'}" font-weight="bold">t°</text>
        </g>`;
    }
  },
  heater: {
    label: '發熱絲', width: 100, height: 60,
    anchors: [{ x: -50, y: 0 }, { x: 50, y: 0 }],
    render: (st) => {
      const lvl = (st && st.powerLevel) ? st.powerLevel : 0;
      const col = lvl === 2 ? '#ef4444' : lvl === 1 ? '#f97316' : 'currentColor';
      return `
        <g stroke="${col}" stroke-width="${lvl > 0 ? 3 : 2}" fill="none">
          ${lvl > 0 ? `<rect x="-42" y="-15" width="84" height="30" rx="8" fill="${col}" opacity="${lvl === 2 ? 0.25 : 0.16}" stroke="none" />` : ''}
          <path d="M -50 0 L -40 0 L -35 -10 L -25 10 L -15 -10 L -5 10 L 5 -10 L 15 10 L 25 -10 L 35 10 L 40 0 L 50 0" />
        </g>`;
    }
  },
  diode: {
    label: '二極體', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: (st) => {
      const cond = st && st.conducting;
      const blk = st && st.blocking;
      const col = cond ? '#10b981' : blk ? '#ef4444' : 'currentColor';
      return `
        <g stroke="${col}" stroke-width="${cond || blk ? 2.5 : 2}">
          ${cond ? '<circle cx="0" cy="0" r="18" fill="#10b981" opacity="0.16" stroke="none" />' : ''}
          <polygon points="-10,-12 -10,12 12,0" fill="${col}" />
          <line x1="12" y1="-12" x2="12" y2="12" />
          <line x1="-30" y1="0" x2="-10" y2="0" />
          <line x1="12" y1="0" x2="30" y2="0" />
        </g>`;
    }
  },
  capacitor: {
    label: '電容', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <line x1="-5" y1="-15" x2="-5" y2="15" />
        <line x1="5" y1="-15" x2="5" y2="15" />
        <line x1="-30" y1="0" x2="-5" y2="0" />
        <line x1="5" y1="0" x2="30" y2="0" />
      </g>`
  },
  motor: {
    label: '馬達', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: (st, nodeId) => {
      const run = st && st.running;
      return `
        <g stroke="${run ? '#0284c7' : 'currentColor'}" stroke-width="2">
          ${run ? '<circle cx="0" cy="0" r="23" fill="#38bdf8" opacity="0.2" stroke="none" />' : ''}
          <circle cx="0" cy="0" r="18" fill="${run ? '#f0f9ff' : 'white'}" />
          <g id="motor-blade-${nodeId}" stroke="${run ? '#0284c7' : '#94a3b8'}" stroke-width="2" opacity="${run ? '0.55' : '0.22'}"><line x1="-13" y1="0" x2="13" y2="0" /><line x1="0" y1="-13" x2="0" y2="13" /></g>
          <text x="0" y="5" text-anchor="middle" font-size="14" font-weight="bold" stroke="none" fill="${run ? '#0369a1' : 'currentColor'}">M</text>
          <line x1="-30" y1="0" x2="-18" y2="0" />
          <line x1="18" y1="0" x2="30" y2="0" />
          <rect x="-22" y="-6" width="4" height="12" fill="currentColor" stroke="none" />
          <rect x="18" y="-6" width="4" height="12" fill="currentColor" stroke="none" />
        </g>`;
    }
  },
  transformer: {
    label: '變壓器 (18V-0-18V)', width: 80, height: 80,
    anchors: [{ x: -40, y: -20 }, { x: -40, y: 20 }, { x: 40, y: -25 }, { x: 40, y: 0 }, { x: 40, y: 25 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <line x1="-40" y1="-20" x2="-20" y2="-20" /><line x1="-40" y1="20" x2="-20" y2="20" />
        <path d="M -20 -20 C -8 -20 -8 -7 -20 -7 C -8 -7 -8 7 -20 7 C -8 7 -8 20 -20 20" />
        <line x1="-3" y1="-26" x2="-3" y2="26" /><line x1="3" y1="-26" x2="3" y2="26" />
        <path d="M 20 -25 C 8 -25 8 -12 20 -12 C 8 -12 8 0 20 0 C 8 0 8 12 20 12 C 8 12 8 25 20 25" />
        <line x1="20" y1="-25" x2="40" y2="-25" /><line x1="20" y1="0" x2="40" y2="0" /><line x1="20" y1="25" x2="40" y2="25" />
        <text x="-30" y="-26" font-size="9" stroke="none" fill="currentColor" text-anchor="middle">110V</text>
        <text x="32" y="-29" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">18V</text>
        <text x="32" y="-4" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">0V</text>
        <text x="32" y="35" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">18V</text>
      </g>`
  },
  bridge_rectifier: {
    label: '橋式整流器 (W10M)', width: 80, height: 80,
    anchors: [{ x: -40, y: 0 }, { x: 40, y: 0 }, { x: 0, y: -40 }, { x: 0, y: 40 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <polygon points="0,-28 28,0 0,28 -28,0" fill="white" />
        <line x1="-40" y1="0" x2="-28" y2="0" /><line x1="28" y1="0" x2="40" y2="0" />
        <line x1="0" y1="-40" x2="0" y2="-28" /><line x1="0" y1="28" x2="0" y2="40" />
        <text x="-18" y="4" font-size="12" stroke="none" fill="currentColor" text-anchor="middle" font-weight="bold">~</text>
        <text x="18" y="4" font-size="12" stroke="none" fill="currentColor" text-anchor="middle" font-weight="bold">~</text>
        <text x="0" y="-12" font-size="12" stroke="none" fill="#dc2626" text-anchor="middle" font-weight="bold">+</text>
        <text x="0" y="20" font-size="13" stroke="none" fill="#2563eb" text-anchor="middle" font-weight="bold">-</text>
      </g>`
  },
  reg_7815: {
    label: '7815 穩壓器 (+15V)', width: 80, height: 60,
    anchors: [{ x: -40, y: 0 }, { x: 0, y: 30 }, { x: 40, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <rect x="-26" y="-18" width="52" height="36" rx="4" fill="#fef3c7" />
        <line x1="-40" y1="0" x2="-26" y2="0" /><line x1="26" y1="0" x2="40" y2="0" /><line x1="0" y1="18" x2="0" y2="30" />
        <text x="0" y="-3" font-size="11" font-weight="bold" stroke="none" fill="#92400e" text-anchor="middle">7815</text>
        <text x="-18" y="10" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">IN</text>
        <text x="17" y="10" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">OUT</text>
        <text x="0" y="15" font-size="7" stroke="none" fill="currentColor" text-anchor="middle">GND</text>
      </g>`
  },
  reg_7915: {
    label: '7915 穩壓器 (-15V)', width: 80, height: 60,
    anchors: [{ x: -40, y: 0 }, { x: 0, y: -30 }, { x: 40, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <rect x="-26" y="-18" width="52" height="36" rx="4" fill="#dbeafe" />
        <line x1="-40" y1="0" x2="-26" y2="0" /><line x1="26" y1="0" x2="40" y2="0" /><line x1="0" y1="-18" x2="0" y2="-30" />
        <text x="0" y="4" font-size="11" font-weight="bold" stroke="none" fill="#1e40af" text-anchor="middle">7915</text>
        <text x="-18" y="13" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">IN</text>
        <text x="17" y="13" font-size="8" stroke="none" fill="currentColor" text-anchor="middle">OUT</text>
        <text x="0" y="-9" font-size="7" stroke="none" fill="currentColor" text-anchor="middle">GND</text>
      </g>`
  },
  electrolytic_cap: {
    label: '極性電解電容', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <line x1="-30" y1="0" x2="-5" y2="0" /><line x1="-5" y1="-15" x2="-5" y2="15" />
        <path d="M 6 -15 Q 1 0 6 15" /><line x1="4" y1="0" x2="30" y2="0" />
        <text x="-14" y="-10" font-size="12" font-weight="bold" stroke="none" fill="#dc2626" text-anchor="middle">+</text>
      </g>`
  },
  resistor: {
    label: '電阻 (20Ω)', width: 60, height: 40,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: () => `
      <g stroke="currentColor" stroke-width="2" fill="none">
        <path d="M -30 0 L -18 0 L -14 -8 L -8 8 L -2 -8 L 4 8 L 10 -8 L 14 8 L 18 0 L 30 0" />
      </g>`
  },
  led: {
    label: 'LED 指示燈', width: 60, height: 60,
    anchors: [{ x: -30, y: 0 }, { x: 30, y: 0 }],
    render: (st) => {
      const lit = st && st.lit;
      return `
        <g stroke="currentColor" stroke-width="2">
          ${lit ? '<circle cx="0" cy="0" r="22" fill="#ef4444" opacity="0.22" stroke="none" /><circle cx="0" cy="0" r="14" fill="#fca5a5" opacity="0.45" stroke="none" />' : ''}
          <polygon points="-10,-10 -10,10 10,0" fill="${lit ? '#ff2222' : '#ef4444'}" stroke="#b91c1c" />
          <line x1="10" y1="-10" x2="10" y2="10" stroke="#b91c1c" />
          <line x1="-30" y1="0" x2="-10" y2="0" /><line x1="10" y1="0" x2="30" y2="0" />
          <path d="M 2 -14 L 10 -22 M 9 -11 L 17 -19" stroke="${lit ? '#fbbf24' : '#f59e0b'}" stroke-width="${lit ? 2.5 : 1.5}" />
        </g>`;
    }
  },
  alligator_red: {
    label: '紅鱷魚夾', width: 60, height: 30,
    anchors: [{ x: -25, y: 0 }, { x: 25, y: 0 }],
    render: () => `
      <g>
        <path d="M -25 -3 L -10 -5 L -5 -5 L -5 5 L -10 5 L -25 3 L -18 0 Z" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5" stroke-linejoin="round" />
        <rect x="-8" y="-7" width="33" height="14" rx="3" fill="#ef4444" stroke="#b91c1c" stroke-width="1.5" />
        <line x1="2" y1="-7" x2="2" y2="7" stroke="#b91c1c" stroke-width="1.5" />
        <line x1="10" y1="-7" x2="10" y2="7" stroke="#b91c1c" stroke-width="1.5" />
        <line x1="18" y1="-7" x2="18" y2="7" stroke="#b91c1c" stroke-width="1.5" />
      </g>`
  },
  alligator_black: {
    label: '黑鱷魚夾', width: 60, height: 30,
    anchors: [{ x: -25, y: 0 }, { x: 25, y: 0 }],
    render: () => `
      <g>
        <path d="M -25 -3 L -10 -5 L -5 -5 L -5 5 L -10 5 L -25 3 L -18 0 Z" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5" stroke-linejoin="round" />
        <rect x="-8" y="-7" width="33" height="14" rx="3" fill="#334155" stroke="#0f172a" stroke-width="1.5" />
        <line x1="2" y1="-7" x2="2" y2="7" stroke="#0f172a" stroke-width="1.5" />
        <line x1="10" y1="-7" x2="10" y2="7" stroke="#0f172a" stroke-width="1.5" />
        <line x1="18" y1="-7" x2="18" y2="7" stroke="#0f172a" stroke-width="1.5" />
      </g>`
  }
};

const CATEGORIES = [
  { id: 'power', title: '⚡ 電源與接地', keys: ['ac', 'dc', 'ground', 'node'] },
  { id: 'switch', title: '🎚️ 開關元件', keys: ['switch', 'multi_switch', 'switch_3way', 'slide_switch', 'xc_2310'] },
  { id: 'load', title: '🔌 被動與負載', keys: ['heater', 'thermostat', 'diode', 'capacitor', 'motor'] },
  { id: 'dc_parts', title: '🔋 直流電源元件', keys: ['transformer', 'bridge_rectifier', 'reg_7815', 'reg_7915', 'electrolytic_cap', 'resistor', 'led'] },
  { id: 'test', title: '🗜️ 測試配件', keys: ['alligator_red', 'alligator_black'] }
];

  App.data.COMPONENT_DEF = COMPONENT_DEF;
  App.data.CATEGORIES_ADV = CATEGORIES;
  App.data.CATEGORIES = CATEGORIES;

  // 供未來模組（例如 components_elem.js）安全註冊新元件
  App.data.registerComponent = function registerComponent(key, def) {
    App.data.COMPONENT_DEF[key] = def;
  };
})(window.CircuitApp);
