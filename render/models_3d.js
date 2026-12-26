/* ============================================================
   render/models_3d.js — V4.4 精修版 29 種元件 + 9 種導電測試物 3D 實體模型庫
   ============================================================ */
(function (App) {
  'use strict';

  function drawWireSeg(g, node, p1, p2, col, lw = 3) {
    const a = g.project(p1.x, p1.y, p1.z);
    const b = g.project(p2.x, p2.y, p2.z);
    g.ctx.save();
    g.ctx.strokeStyle = col;
    g.ctx.lineWidth = Math.max(1.5, lw * a.scale);
    g.ctx.lineCap = 'round';
    g.ctx.beginPath();
    g.ctx.moveTo(a.sx, a.sy);
    g.ctx.lineTo(b.sx, b.sy);
    g.ctx.stroke();
    g.ctx.restore();
  }

  function drawPolyPath3D(g, pts3d, col, lw = 3, closed = false) {
    if (!pts3d || pts3d.length < 2) return;
    const pts2d = pts3d.map(p => g.project(p.x, p.y, p.z));
    const avgScale = pts2d.reduce((s, p) => s + p.scale, 0) / pts2d.length;
    g.ctx.save();
    g.ctx.strokeStyle = col;
    g.ctx.lineWidth = Math.max(1.4, lw * avgScale);
    g.ctx.lineCap = 'round';
    g.ctx.lineJoin = 'round';
    g.ctx.beginPath();
    pts2d.forEach((p, i) => (i === 0 ? g.ctx.moveTo(p.sx, p.sy) : g.ctx.lineTo(p.sx, p.sy)));
    if (closed) g.ctx.closePath();
    g.ctx.stroke();
    g.ctx.restore();
  }

  // 共用：擬真金屬鎖線螺絲柱 (Zero-Gap Binding Post)，確保導線端點 100% 鎖在金屬端子上
  function drawBindingPost(g, node, lx, ly, zBase, zTop, colSide = '#d97706', colCap = '#fbbf24', r = 4.2) {
    g.drawCylinderZ(node, lx, ly, zBase, zTop, r, colSide, colCap, 'rgba(15,23,42,0.45)');
    const topCenter = g.localToWorld(node, lx, ly, zTop + 0.6);
    g.drawSphere3D(topCenter.x, topCenter.y, topCenter.z, r * 0.48, '#ffffff', colSide, 0.9);
  }

  function drawText3D(g, wx, wy, wz, text, color = '#0f172a', size = 10) {
    const p = g.project(wx, wy, wz);
    g.ctx.save();
    g.ctx.font = `800 ${Math.max(8, Math.round(size * p.scale))}px -apple-system, "Microsoft JhengHei", sans-serif`;
    g.ctx.fillStyle = color;
    g.ctx.textAlign = 'center';
    g.ctx.textBaseline = 'middle';
    g.ctx.fillText(text, p.sx, p.sy);
    g.ctx.restore();
  }

  // ------------------------------------------------------------
  // 9 種導電測試物專屬 3D 實物模型（夾在紅黑鱷魚夾之間）
  // ------------------------------------------------------------
  function drawMaterialObject3D(g, node, matId) {
    const ctx = g.ctx;
    switch (matId) {
      case 'iron_ruler': {
        // 不鏽鋼鐵尺：拉絲銀灰薄片＋斜切亮邊＋黑色公分刻度線＋尾端圓孔
        g.drawBoxLocal(node, 0, 0, 12, 15.5, 62, 18, {
          top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b', stroke: 'rgba(51,65,85,0.45)'
        });
        // 拉絲反光亮條
        const sheen = [
          g.localToWorld(node, -28, -5, 15.7),
          g.localToWorld(node, 24, -5, 15.7),
          g.localToWorld(node, 24, -1, 15.7),
          g.localToWorld(node, -28, -1, 15.7)
        ];
        g.drawPoly3D(sheen, 'rgba(248,250,252,0.55)', null);
        // 公分／毫米刻度
        for (let i = -24; i <= 20; i += 4) {
          const isMajor = (i % 8 === 0);
          drawWireSeg(g, node,
            g.localToWorld(node, i, 8.5, 15.8),
            g.localToWorld(node, i, isMajor ? 2.5 : 5.2, 15.8),
            '#1e293b', isMajor ? 1.8 : 1.1
          );
        }
        // 尾端掛孔
        const hole = g.localToWorld(node, 26, 0, 15.8);
        g.drawSphere3D(hole.x, hole.y, hole.z, 2.6, '#1e293b', '#0f172a');
        break;
      }

      case 'paperclip': {
        // 金屬迴紋針：雙層嵌套 3D 彎曲銀色鋼絲
        const pts = [
          g.localToWorld(node, -26, -5, 15),
          g.localToWorld(node, 22, -5, 15),
          g.localToWorld(node, 27, -2, 15.2),
          g.localToWorld(node, 27, 4, 15.2),
          g.localToWorld(node, 22, 7, 15.4),
          g.localToWorld(node, -20, 7, 15.4),
          g.localToWorld(node, -25, 4, 15.6),
          g.localToWorld(node, -25, -1, 15.6),
          g.localToWorld(node, -20, -2.5, 15.8),
          g.localToWorld(node, 15, -2.5, 15.8),
          g.localToWorld(node, 18, 0, 16),
          g.localToWorld(node, 15, 3, 16),
          g.localToWorld(node, -14, 3, 16)
        ];
        // 底層陰影線＋亮面鋼絲
        drawPolyPath3D(g, pts.map(p => ({ x: p.x, y: p.y, z: p.z - 1.2 })), '#475569', 4.6, false);
        drawPolyPath3D(g, pts, '#e2e8f0', 2.8, false);
        drawPolyPath3D(g, pts.map(p => ({ x: p.x, y: p.y, z: p.z + 0.6 })), '#ffffff', 1.1, false);
        break;
      }

      case 'foil': {
        // 鋁箔紙：多面反光皺褶銀箔片
        const cols = [-28, -14, 0, 14, 28];
        const rows = [-10, 0, 10];
        const zOff = [
          [13, 17, 14, 18, 14],
          [16, 13, 18, 14, 16],
          [14, 17, 13, 17, 13]
        ];
        const shades = ['#f8fafc', '#cbd5e1', '#e2e8f0', '#94a3b8'];
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            const p00 = g.localToWorld(node, cols[c], rows[r], zOff[r][c]);
            const p10 = g.localToWorld(node, cols[c + 1], rows[r], zOff[r][c + 1]);
            const p11 = g.localToWorld(node, cols[c + 1], rows[r + 1], zOff[r + 1][c + 1]);
            const p01 = g.localToWorld(node, cols[c], rows[r + 1], zOff[r + 1][c]);
            g.drawPoly3D([p00, p10, p11], shades[(r * 3 + c) % shades.length], 'rgba(100,116,139,0.45)', 0.8);
            g.drawPoly3D([p00, p11, p01], shades[(r * 3 + c + 2) % shades.length], 'rgba(100,116,139,0.45)', 0.8);
          }
        }
        break;
      }

      case 'copper_coin': {
        // 銅幣：厚實圓形古銅／紅銅硬幣＋立體凸緣＋內圈壓紋＋面額字樣
        g.drawCylinderZ(node, 0, 0, 11, 17.5, 16, '#9a3412', '#d97706', 'rgba(120,53,15,0.65)');
        // 凸起內環
        const ring = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          ring.push(g.localToWorld(node, Math.cos(a) * 12.2, Math.sin(a) * 12.2, 17.8));
        }
        g.drawPoly3D(ring, '#f59e0b', '#92400e', 1.4);
        const cTop = g.localToWorld(node, 0, 0, 18.2);
        drawText3D(g, cTop.x, cTop.y, cTop.z, '10', '#78350f', 11);
        // 連接銅幣兩側的延長金屬夾舌
        drawWireSeg(g, node, g.localToWorld(node, -28, 0, 14), g.localToWorld(node, -15, 0, 14), '#cbd5e1', 3);
        drawWireSeg(g, node, g.localToWorld(node, 15, 0, 14), g.localToWorld(node, 28, 0, 14), '#cbd5e1', 3);
        break;
      }

      case 'pencil_lead': {
        // 兩端削尖的黃色 2B 鉛筆（中間黃漆筆桿＋兩端原木圓錐＋外露黑亮石墨筆芯！）
        // 兩端外露石墨筆芯
        g.drawCylinderX(node, -30, -21, 0, 15, 2.3, '#1e293b', '#0f172a', '#334155');
        g.drawCylinderX(node, 21, 30, 0, 15, 2.3, '#1e293b', '#334155', '#0f172a');
        // 兩端削尖木頭錐段
        g.drawCylinderX(node, -22, -15, 0, 15, 4.4, '#f5d0a9', '#e6b88a', '#d4a373');
        g.drawCylinderX(node, 15, 22, 0, 15, 4.4, '#f5d0a9', '#d4a373', '#e6b88a');
        // 中央經典黃色六角筆身
        g.drawCylinderX(node, -16, 16, 0, 15, 6.2, '#eab308', '#ca8a04', '#ca8a04');
        // 筆身黑字條紋
        drawWireSeg(g, node, g.localToWorld(node, -10, 0, 21.3), g.localToWorld(node, 10, 0, 21.3), '#1e293b', 1.6);
        const pMid = g.localToWorld(node, 0, 0, 22);
        drawText3D(g, pMid.x, pMid.y, pMid.z, '2B', '#1e293b', 9);
        break;
      }

      case 'plastic': {
        // 半透明藍色塑膠尺：透明壓克力質感＋白色刻度線＋斜向反光條
        g.drawBoxLocal(node, 0, 0, 12, 15.5, 62, 18, {
          top: 'rgba(56, 189, 248, 0.58)',
          side1: 'rgba(14, 165, 233, 0.72)',
          side2: 'rgba(2, 132, 199, 0.78)',
          stroke: 'rgba(186, 230, 253, 0.9)'
        });
        // 白色斜向反光
        const gloss = [
          g.localToWorld(node, -14, -8, 15.8),
          g.localToWorld(node, -6, -8, 15.8),
          g.localToWorld(node, -12, 8, 15.8),
          g.localToWorld(node, -20, 8, 15.8)
        ];
        g.drawPoly3D(gloss, 'rgba(255,255,255,0.45)', null);
        // 白色刻度
        for (let i = -24; i <= 24; i += 4) {
          const isMajor = (i % 8 === 0);
          drawWireSeg(g, node,
            g.localToWorld(node, i, 8.5, 15.9),
            g.localToWorld(node, i, isMajor ? 2.5 : 5.2, 15.9),
            '#f8fafc', isMajor ? 1.7 : 1.0
          );
        }
        break;
      }

      case 'chopstick': {
        // 竹筷：溫潤原竹色漸細長桿＋竹節紋路＋細木紋
        g.drawCylinderX(node, -30, 0, 0, 15, 5.2, '#e8c488', '#d4a359', '#c9974c');
        g.drawCylinderX(node, 0, 30, 0, 15, 3.9, '#f0d29c', '#d4a359', '#c9974c');
        // 中央竹節深色環
        g.drawCylinderX(node, -2, 2, 0, 15, 5.4, '#b07d3b', '#92642a', '#92642a');
        // 表面竹紋
        drawWireSeg(g, node, g.localToWorld(node, -24, -2, 20), g.localToWorld(node, 22, -1.5, 18.8), 'rgba(146,100,42,0.55)', 1.2);
        break;
      }

      case 'eraser': {
        // 經典藍白黑紙套橡皮擦（MONO 風格）：外露白橡皮＋藍白黑三色紙套
        // 左側外露白色橡皮本體
        g.drawBoxLocal(node, -16, 0, 9, 23, 22, 18, {
          top: '#f8fafc', side1: '#e2e8f0', side2: '#cbd5e1', stroke: 'rgba(148,163,184,0.65)'
        });
        // 右側略為外露橡皮尾端
        g.drawBoxLocal(node, 22, 0, 9, 23, 8, 18, {
          top: '#f8fafc', side1: '#e2e8f0', side2: '#cbd5e1', stroke: 'rgba(148,163,184,0.65)'
        });
        // 紙套三色條紋：藍色段＋白色段＋黑色段（略厚於橡皮本體呈現包覆感）
        g.drawBoxLocal(node, -1, 0, 8.5, 23.8, 11, 19.2, {
          top: '#2563eb', side1: '#1d4ed8', side2: '#1e40af', stroke: 'rgba(15,23,42,0.25)'
        });
        g.drawBoxLocal(node, 8, 0, 8.5, 23.8, 8, 19.2, {
          top: '#ffffff', side1: '#f1f5f9', side2: '#e2e8f0', stroke: 'rgba(15,23,42,0.2)'
        });
        g.drawBoxLocal(node, 15, 0, 8.5, 23.8, 7, 19.2, {
          top: '#1e293b', side1: '#0f172a', side2: '#020617', stroke: 'rgba(15,23,42,0.35)'
        });
        break;
      }

      case 'tap_water': {
        // 透明燒杯裝自來水＋雙金屬電極探針浸入水中
        // 燒杯底部＋透明水柱
        g.drawCylinderZ(node, 0, 0, 8, 26, 17, 'rgba(56,189,248,0.42)', 'rgba(125,211,252,0.62)', 'rgba(14,165,233,0.45)');
        // 外層透明玻璃杯壁（高於水面）
        g.drawCylinderZ(node, 0, 0, 7, 34, 18.5, 'rgba(226,232,240,0.22)', 'rgba(241,245,249,0.28)', 'rgba(203,213,225,0.75)');
        // 玻璃杯刻度線
        [15, 22, 29].forEach(z => {
          drawWireSeg(g, node, g.localToWorld(node, -6, 18.5, z), g.localToWorld(node, 4, 18.5, z), 'rgba(248,250,252,0.75)', 1.2);
        });
        // 兩支浸入水中的銀色電極棒
        drawWireSeg(g, node, g.localToWorld(node, -28, 0, 16), g.localToWorld(node, -8, 0, 35), '#cbd5e1', 2.8);
        drawWireSeg(g, node, g.localToWorld(node, -8, 0, 35), g.localToWorld(node, -8, 0, 14), '#94a3b8', 3.2);
        drawWireSeg(g, node, g.localToWorld(node, 28, 0, 16), g.localToWorld(node, 8, 0, 35), '#cbd5e1', 2.8);
        drawWireSeg(g, node, g.localToWorld(node, 8, 0, 35), g.localToWorld(node, 8, 0, 14), '#94a3b8', 3.2);
        break;
      }

      default: {
        g.drawBoxLocal(node, 0, 0, 8, 22, 58, 18, { top: '#94a3b8', side1: '#64748b', side2: '#475569' });
      }
    }
  }

  const MODELS_3D = {
    // -------------------- 國小探索 6 大元件（全接點 0.0px 零間隙鎖合） --------------------
    battery_aa(g, node, st) {
      // anchors: (-48, 0) [+], (48, 0) [-], z = 18
      // 電池座絕緣底座與側壁
      g.drawBoxLocal(node, 0, 0, 0, 6, 94, 42, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBoxLocal(node, -43, 0, 6, 26, 4, 34, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      g.drawBoxLocal(node, 43, 0, 6, 26, 4, 34, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      // 正負極導電銅片直通至 ±48 鎖線柱
      drawWireSeg(g, node, g.localToWorld(node, -48, 0, 18), g.localToWorld(node, -41, 0, 20), '#f59e0b', 3.4);
      drawWireSeg(g, node, g.localToWorld(node, 48, 0, 18), g.localToWorld(node, 41, 0, 19), '#cbd5e1', 3.4);
      // 負極彈簧金屬絲
      drawWireSeg(g, node, g.localToWorld(node, 41, 0, 19), g.localToWorld(node, 34, 0, 19), '#cbd5e1', 4.5);
      // 藍綠＋金頂圓柱電池本體
      g.drawCylinderX(node, -14, 34, 0, 20, 14, st.overheat ? '#dc2626' : '#0f766e', '#115e59', '#94a3b8');
      g.drawCylinderX(node, -34, -14, 0, 20, 14, st.overheat ? '#ef4444' : '#f59e0b', '#d97706', '#b45309');
      // 電池正極凸起銅帽
      g.drawCylinderX(node, -41, -34, 0, 20, 6, '#e2e8f0', '#cbd5e1', '#94a3b8');
      // 精準鎖在 (-48, 0) 與 (48, 0) 的紅黑接線柱 (z=18)
      drawBindingPost(g, node, -48, 0, 0, 18, '#dc2626', '#f87171', 4.4);
      drawBindingPost(g, node, 48, 0, 0, 18, '#334155', '#94a3b8', 4.4);

      const pPlus = g.localToWorld(node, -24, 0, 35);
      const pMinus = g.localToWorld(node, 22, 0, 35);
      drawText3D(g, pPlus.x, pPlus.y, pPlus.z, '＋', '#fef08a', 12);
      drawText3D(g, pMinus.x, pMinus.y, pMinus.z, '－', '#e2e8f0', 12);
      const showLiveVolt = !st.overheat && App.state.simElapsedMin > 0 && typeof st.emf === 'number' && !st.hiddenDead;
      const isExhausted = showLiveVolt && (st.soc <= 0.002 || st.emf < 0.02);
      const battLbl = st.overheat
        ? '🔥 短路發燙'
        : isExhausted
          ? '🪫 0.00V (耗盡)'
          : showLiveVolt
            ? `🔋 ${st.emf.toFixed(2)}V (${Math.round((st.soc ?? 1) * 100)}%)`
            : '🔋 1.5V';
      const battBg = st.overheat
        ? '#dc2626'
        : isExhausted
          ? '#475569'
          : (showLiveVolt && (st.soc ?? 1) <= 0.12)
            ? '#b45309'
            : 'rgba(15,23,42,0.84)';
      g.drawBadge3D(node.x, node.y, 48, battLbl, battBg);
    },

    bulb_tungsten(g, node, st) {
      // anchors: 0=(-26, 12) [側邊螺紋], 1=(0, 38) [底部灰點], z = 12
      // V4.7.3 擬真 E10 螺口燈泡座（絕緣底座完整延伸至兩顆鎖線柱＋可見黃銅彈片與底部導片，零懸空！）
      const ctx = g.ctx;
      const visibleBurned = Boolean(st.burned && !st.hiddenBurned);
      const lvl = (st.burned) ? 0 : (st.level || 0);

      // 1. 擬真絕緣塑膠燈座底盤（圓形主座＋向左支臂包覆 (-26,12)＋向前支臂包覆 (0,38)）
      g.drawBoxLocal(node, -14, 12, 0, 6, 36, 18, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBoxLocal(node, 0, 21, 0, 6, 20, 44, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawCylinderZ(node, 0, 0, 0, 6.5, 20, '#1e293b', '#334155');
      // 底座鎖線螺絲孔座圓墊
      g.drawCylinderZ(node, -26, 12, 0, 6.5, 7.5, '#1e293b', '#334155');
      g.drawCylinderZ(node, 0, 38, 0, 6.5, 7.5, '#1e293b', '#334155');

      // 2. 底部金屬導片（清楚從燈泡正下方灰色接點穿出，直連至 (0, 38) 銀色鎖線柱）
      g.drawBoxLocal(node, 0, 19, 6.5, 8.8, 6.5, 38, { top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b' });
      drawBindingPost(g, node, 0, 38, 6.5, 12.5, '#64748b', '#e2e8f0', 4.6);

      // 3. 黑色絕緣玻璃座（位於螺紋與底部灰點之間）＋側邊銀色螺紋金屬體
      g.drawCylinderZ(node, 0, 0, 6.5, 9.5, 11, '#090d16', '#1e293b');
      g.drawCylinderZ(node, 0, 0, 9.5, 25, 12, '#cbd5e1', '#e2e8f0');
      [12.5, 16.5, 20.5].forEach(z => {
        const ring = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          ring.push(g.localToWorld(node, Math.cos(a) * 12.6, Math.sin(a) * 12.6, z));
        }
        g.drawPoly3D(ring, null, '#475569', 1.4);
      });

      // 4. 側邊黃銅接觸彈片（緊貼螺紋側壁一路折彎延伸至 (-26, 12) 黃銅鎖線柱，100% 實體貼合！）
      g.drawBoxLocal(node, -13.5, 5, 10, 21, 5, 10, { top: '#fbbf24', side1: '#d97706', side2: '#b45309' });
      g.drawBoxLocal(node, -19.5, 12, 6.5, 10.5, 15, 6.5, { top: '#f59e0b', side1: '#d97706', side2: '#92400e' });
      drawWireSeg(g, node, g.localToWorld(node, -12, 7, 16), g.localToWorld(node, -26, 12, 11.5), '#f59e0b', 4.2);
      drawBindingPost(g, node, -26, 12, 6.5, 12.5, '#b45309', '#fbbf24', 4.6);

      // 5. 發光光暈＋螺旋鎢絲＋透明玻璃球罩
      const bulbCenter = g.localToWorld(node, 0, 0, 43);
      if (lvl > 0) {
        const glowR = lvl === 3 ? 74 : lvl === 2 ? 54 : 36;
        const pGlow = g.project(bulbCenter.x, bulbCenter.y, bulbCenter.z);
        const gr = glowR * pGlow.scale;
        const grad = ctx.createRadialGradient(pGlow.sx, pGlow.sy, gr * 0.08, pGlow.sx, pGlow.sy, gr);
        grad.addColorStop(0, lvl === 3 ? 'rgba(255,255,230,0.95)' : lvl === 2 ? 'rgba(254,240,138,0.85)' : 'rgba(253,224,71,0.55)');
        grad.addColorStop(0.5, 'rgba(250,204,21,0.28)');
        grad.addColorStop(1, 'rgba(245,158,11,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(pGlow.sx, pGlow.sy, gr, 0, Math.PI * 2); ctx.fill();
      }

      const supL1 = g.localToWorld(node, -5.5, 0, 25);
      const supL2 = g.localToWorld(node, -6.5, 0, 41);
      const supR1 = g.localToWorld(node, 5.5, 0, 25);
      const supR2 = g.localToWorld(node, 6.5, 0, 41);
      drawWireSeg(g, node, supL1, supL2, '#94a3b8', 1.6);
      drawWireSeg(g, node, supR1, supR2, '#94a3b8', 1.6);

      const filCol = visibleBurned ? '#ef4444' : (lvl === 3 ? '#ffffff' : lvl === 2 ? '#fef08a' : lvl === 1 ? '#fbbf24' : '#64748b');
      if (!visibleBurned) {
        const coilPts = [
          supL2,
          g.localToWorld(node, -3.5, 0, 46),
          g.localToWorld(node, -1, 0, 42),
          g.localToWorld(node, 1.5, 0, 46),
          g.localToWorld(node, 4, 0, 42),
          supR2
        ];
        drawPolyPath3D(g, coilPts, filCol, lvl >= 2 ? 3.2 : 2.1, false);
      } else {
        drawWireSeg(g, node, supL2, g.localToWorld(node, -2, 0, 44), '#ef4444', 2);
        drawWireSeg(g, node, supR2, g.localToWorld(node, 3, 0, 43), '#ef4444', 2);
      }

      const glassCenter = visibleBurned ? 'rgba(148,163,184,0.58)' : (lvl === 3 ? 'rgba(255,255,240,0.72)' : lvl === 2 ? 'rgba(254,249,195,0.58)' : lvl === 1 ? 'rgba(253,230,138,0.40)' : 'rgba(241,245,249,0.26)');
      const glassEdge = visibleBurned ? 'rgba(71,85,105,0.65)' : (lvl >= 2 ? 'rgba(250,204,21,0.52)' : lvl === 1 ? 'rgba(245,158,11,0.40)' : 'rgba(148,163,184,0.42)');
      const pSph = g.drawSphere3D(bulbCenter.x, bulbCenter.y, bulbCenter.z, 20, glassCenter, glassEdge, 1);
      ctx.save();
      ctx.strokeStyle = lvl > 0 ? 'rgba(254,240,138,0.75)' : 'rgba(203,213,225,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(pSph.sx, pSph.sy, Math.max(2, 20 * pSph.scale), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      if (visibleBurned) g.drawBadge3D(bulbCenter.x, bulbCenter.y, 71, '💥 燒斷', '#dc2626');
      else if (lvl === 3) g.drawBadge3D(bulbCenter.x, bulbCenter.y, 71, '✨ 超亮', '#f59e0b');
      else if (lvl === 2) g.drawBadge3D(bulbCenter.x, bulbCenter.y, 71, '💡 正常亮', '#10b981');
      else if (lvl === 1) g.drawBadge3D(bulbCenter.x, bulbCenter.y, 71, '🕯️ 微暗', '#d97706');
    },

    motor_fan(g, node, st) {
      // anchors: (-40, 12), (40, 12), z = 12
      // 馬達底座＋左右延伸接線耳直達 ±40 鎖線柱
      g.drawBoxLocal(node, 0, 8, 0, 8, 86, 32, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      drawWireSeg(g, node, g.localToWorld(node, -40, 12, 11), g.localToWorld(node, -16, 10, 14), '#ef4444', 3.4);
      drawWireSeg(g, node, g.localToWorld(node, 40, 12, 11), g.localToWorld(node, 16, 10, 14), '#3b82f6', 3.4);
      drawBindingPost(g, node, -40, 12, 6, 12, '#dc2626', '#f87171', 4.2);
      drawBindingPost(g, node, 40, 12, 6, 12, '#2563eb', '#60a5fa', 4.2);

      g.drawCylinderZ(node, 0, 4, 8, 32, 17, '#94a3b8', '#cbd5e1');
      g.drawCylinderZ(node, 0, 4, 32, 39, 4.5, '#cbd5e1', '#f8fafc');
      const kin = App.runtime.motorKinematics && App.runtime.motorKinematics.get(node.id);
      const baseAngle = kin ? kin.angleRad : 0.4;
      const bladeCol = st.direction === -1 ? '#f43f5e' : '#0ea5e9';
      const bladeEdge = st.direction === -1 ? '#be123c' : '#0369a1';
      for (let b = 0; b < 3; b++) {
        const a = baseAngle + (b * Math.PI * 2) / 3;
        const p0 = g.localToWorld(node, 0, 4, 40);
        const p1 = g.localToWorld(node, Math.cos(a - 0.28) * 30, 4 + Math.sin(a - 0.28) * 30, 43);
        const p2 = g.localToWorld(node, Math.cos(a + 0.28) * 30, 4 + Math.sin(a + 0.28) * 30, 38);
        g.drawPoly3D([p0, p1, p2], bladeCol, bladeEdge, 1.1);
      }
      g.drawSphere3D(node.x, node.y + 4, 40, 6.2, '#f8fafc', '#64748b');
      if (st.running) {
        g.drawBadge3D(node.x, node.y, 64, st.direction === -1 ? '↺ 反轉中' : '↻ 正轉中', st.direction === -1 ? '#e11d48' : '#0284c7');
      } else if (kin && Math.abs(kin.omega) > 0.12) {
        g.drawBadge3D(node.x, node.y, 64, '🌀 滑行減速', '#64748b');
      }
    },

    switch_knife(g, node) {
      // anchors: (-36, 6), (36, 6), z = 12
      const closed = (App.state.simStates[node.id]?.closed);
      g.drawBoxLocal(node, 0, 5, 0, 9, 82, 30, { top: '#e2e8f0', side1: '#94a3b8', side2: '#64748b' });
      // 黃銅導片從閘刀座 (±24, 4) 直連至 ±36 鎖線柱
      g.drawBoxLocal(node, -30, 5, 9, 11.5, 14, 7, { top: '#f59e0b', side1: '#d97706', side2: '#b45309' });
      g.drawBoxLocal(node, 30, 5, 9, 11.5, 14, 7, { top: '#f59e0b', side1: '#d97706', side2: '#b45309' });
      drawBindingPost(g, node, -36, 6, 8, 13, '#b45309', '#fbbf24', 4.2);
      drawBindingPost(g, node, 36, 6, 8, 13, '#b45309', '#fbbf24', 4.2);

      g.drawBoxLocal(node, -24, 4, 9, 19, 10, 12, { top: '#fbbf24', side1: '#d97706', side2: '#b45309' });
      g.drawBoxLocal(node, 24, 4, 9, 19, 10, 12, { top: '#fbbf24', side1: '#d97706', side2: '#b45309' });
      const liftZ = closed ? 17 : 44;
      drawWireSeg(g, node, g.localToWorld(node, -24, 4, 17), g.localToWorld(node, 24, 4, liftZ), closed ? '#10b981' : '#f59e0b', 6);
      const handle = g.localToWorld(node, 30, 4, liftZ + 3);
      g.drawSphere3D(handle.x, handle.y, handle.z, 7.5, '#f87171', '#b91c1c');
      g.drawBadge3D(node.x, node.y, 56, closed ? '🔘 通路 ON' : '🔘 斷路 OFF', closed ? '#059669' : '#64748b');
    },

    material_probe(g, node) {
      // anchors: (-46, 0), (46, 0), z = 14
      const matId = (App.state.simStates[node.id]?.materialId) || node.materialId || 'iron_ruler';
      const mat = App.data.getMaterialById(matId);
      g.drawBoxLocal(node, 0, 0, 0, 6, 98, 32, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBoxLocal(node, -38, 0, 6, 17, 14, 11, { top: '#ef4444', side1: '#dc2626', side2: '#991b1b' });
      g.drawBoxLocal(node, -29, 0, 10, 16, 8, 6, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      g.drawBoxLocal(node, 38, 0, 6, 17, 14, 11, { top: '#475569', side1: '#334155', side2: '#0f172a' });
      g.drawBoxLocal(node, 29, 0, 10, 16, 8, 6, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      // 鱷魚夾尾端鎖線柱對齊 ±46
      drawBindingPost(g, node, -46, 0, 6, 14, '#dc2626', '#f87171', 4.0);
      drawBindingPost(g, node, 46, 0, 6, 14, '#334155', '#94a3b8', 4.0);
      drawMaterialObject3D(g, node, mat.id);
      g.drawBadge3D(node.x, node.y, 46, `🧪 ${mat.name}`, mat.conductor ? '#059669' : '#475569');
    },

    led_elem(g, node, st) {
      // anchors: (-12, 34) [長腳 +], (12, 26) [短腳 -], z = 10
      // 絕緣實驗座＋清楚可見的彎折金屬長腳(+)與短腳(-)直達鎖線端子
      g.drawBoxLocal(node, 0, 14, 0, 6, 40, 50, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      // 長腳 (+): 從 LED 左側 (-9, 0, z=20) 向下再折向前直抵 (-12, 34, z=10)
      drawPolyPath3D(g, [
        g.localToWorld(node, -9, 0, 20),
        g.localToWorld(node, -9, 0, 9),
        g.localToWorld(node, -12, 34, 9)
      ], '#e2e8f0', 3.0);
      // 短腳 (-): 從 LED 右側 (9, 0, z=20) 向下折向前直抵 (12, 26, z=10)
      drawPolyPath3D(g, [
        g.localToWorld(node, 9, 0, 20),
        g.localToWorld(node, 9, 0, 9),
        g.localToWorld(node, 12, 26, 9)
      ], '#94a3b8', 3.0);
      drawBindingPost(g, node, -12, 34, 6, 10.5, '#dc2626', '#f87171', 4.0);
      drawBindingPost(g, node, 12, 26, 6, 10.5, '#2563eb', '#60a5fa', 4.0);

      g.drawCylinderZ(node, 0, 0, 18, 22, 15, st.lit ? '#dc2626' : '#7f1d1d', st.lit ? '#ef4444' : '#991b1b');
      g.drawCylinderZ(node, 0, 0, 22, 37, 13, st.lit ? 'rgba(239,68,68,0.85)' : 'rgba(185,28,28,0.68)', st.lit ? '#f87171' : '#b91c1c');
      const topC = g.localToWorld(node, 0, 0, 37);
      if (st.lit) {
        const p = g.project(topC.x, topC.y, topC.z);
        const grad = g.ctx.createRadialGradient(p.sx, p.sy, 2, p.sx, p.sy, 42 * p.scale);
        grad.addColorStop(0, 'rgba(255,140,140,0.92)');
        grad.addColorStop(1, 'rgba(239,68,68,0)');
        g.ctx.fillStyle = grad;
        g.ctx.beginPath(); g.ctx.arc(p.sx, p.sy, 42 * p.scale, 0, Math.PI * 2); g.ctx.fill();
      }
      g.drawSphere3D(topC.x, topC.y, topC.z, 13, st.lit ? '#fecaca' : '#ef4444', st.lit ? '#ef4444' : '#7f1d1d');
      if (st.lit) g.drawBadge3D(topC.x, topC.y, 62, '🔴 LED 亮', '#ef4444');
      else if (st.blocking) g.drawBadge3D(topC.x, topC.y, 62, '⛔ 接反', '#64748b');
    },

    // -------------------- 進階電學 23 種精修 3D 模型（全端子零間隙鎖合） --------------------
    ac(g, node) {
      // anchors: (-30, 0), (30, 0), z = 14
      g.drawBoxLocal(node, 0, 0, 0, 32, 54, 46, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 14), g.localToWorld(node, -26, 0, 14), '#ef4444', 3.5);
      drawWireSeg(g, node, g.localToWorld(node, 30, 0, 14), g.localToWorld(node, 26, 0, 14), '#3b82f6', 3.5);
      drawBindingPost(g, node, -30, 0, 0, 14, '#dc2626', '#f87171', 4.2);
      drawBindingPost(g, node, 30, 0, 0, 14, '#2563eb', '#60a5fa', 4.2);
      g.drawCylinderZ(node, 0, 0, 32, 36, 13, '#f59e0b', '#fef08a');
      g.drawBadge3D(node.x, node.y, 54, '⚡ AC 110V', '#b45309');
    },

    dc(g, node, st) {
      // anchors: (-30, 0), (30, 0), z = 16
      g.drawBoxLocal(node, 0, 0, 0, 30, 54, 42, { top: st.overheat ? '#dc2626' : '#1e3a5f', side1: '#172554', side2: '#0f172a' });
      g.drawCylinderZ(node, -20, 0, 30, 36, 4.2, '#dc2626', '#f87171');
      g.drawCylinderZ(node, 20, 0, 30, 36, 4.2, '#1e293b', '#64748b');
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 16), g.localToWorld(node, -25, 0, 16), '#ef4444', 3.5);
      drawWireSeg(g, node, g.localToWorld(node, 30, 0, 16), g.localToWorld(node, 25, 0, 16), '#94a3b8', 3.5);
      drawBindingPost(g, node, -30, 0, 0, 16, '#dc2626', '#f87171', 4.2);
      drawBindingPost(g, node, 30, 0, 0, 16, '#334155', '#94a3b8', 4.2);
      g.drawBadge3D(node.x, node.y, 54, st.overheat ? '🔥 DC 短路' : '🔋 DC 電源', st.overheat ? '#dc2626' : '#1d4ed8');
    },

    ground(g, node) {
      // anchor: (0, -30), z = 10
      g.drawBoxLocal(node, 0, 0, 0, 4, 34, 14, { top: '#b45309', side1: '#92400e', side2: '#78350f' });
      g.drawBoxLocal(node, 0, 0, 4, 8, 22, 10, { top: '#d97706', side1: '#b45309', side2: '#92400e' });
      g.drawCylinderZ(node, 0, 0, 8, 22, 3.5, '#f59e0b', '#fef08a');
      // 接地銅條直連至 (0, -30, z=10) 鎖線柱
      drawWireSeg(g, node, g.localToWorld(node, 0, 0, 10), g.localToWorld(node, 0, -30, 10), '#f59e0b', 3.8);
      drawBindingPost(g, node, 0, -30, 0, 10, '#b45309', '#fde047', 4.0);
      g.drawBadge3D(node.x, node.y, 40, 'GND', '#475569');
    },

    node(g, node) {
      // anchor: (0, 0), z = 10
      g.drawCylinderZ(node, 0, 0, 0, 10, 5, '#ca8a04', '#fde047');
      g.drawSphere3D(node.x, node.y, 12, 5.5, '#fef9c3', '#ca8a04');
    },

    switch(g, node) {
      // anchors: (-30, 0), (30, 0), z = 12
      const closed = (App.state.simStates[node.id]?.closed);
      g.drawBoxLocal(node, 0, 0, 0, 10, 66, 24, { top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b' });
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, -18, 0, 14), '#f59e0b', 3.2);
      drawWireSeg(g, node, g.localToWorld(node, 30, 0, 12), g.localToWorld(node, 18, 0, 14), '#f59e0b', 3.2);
      drawBindingPost(g, node, -30, 0, 8, 12.5, '#b45309', '#fbbf24', 3.8);
      drawBindingPost(g, node, 30, 0, 8, 12.5, '#b45309', '#fbbf24', 3.8);
      g.drawCylinderZ(node, -18, 0, 10, 17, 4, '#d97706', '#fbbf24');
      g.drawCylinderZ(node, 18, 0, 10, 17, 4, '#d97706', '#fbbf24');
      drawWireSeg(g, node, g.localToWorld(node, -18, 0, 16), g.localToWorld(node, 18, 0, closed ? 16 : 36), closed ? '#10b981' : '#e2e8f0', 4.5);
    },

    multi_switch(g, node) {
      // anchors: (-30, 0), (30, -15), (30, 15), z = 12
      const pos = (App.state.simStates[node.id]?.pos) || 0;
      g.drawBoxLocal(node, 0, 0, 0, 11, 66, 44, { top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b' });
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, -20, 0, 14), '#f59e0b', 3.0);
      drawWireSeg(g, node, g.localToWorld(node, 30, -15, 12), g.localToWorld(node, 20, -15, 14), '#f59e0b', 3.0);
      drawWireSeg(g, node, g.localToWorld(node, 30, 15, 12), g.localToWorld(node, 20, 15, 14), '#f59e0b', 3.0);
      drawBindingPost(g, node, -30, 0, 8, 12.5, '#b45309', '#fbbf24', 3.6);
      drawBindingPost(g, node, 30, -15, 8, 12.5, '#b45309', '#fbbf24', 3.6);
      drawBindingPost(g, node, 30, 15, 8, 12.5, '#b45309', '#fbbf24', 3.6);
      g.drawCylinderZ(node, -20, 0, 11, 18, 4, '#d97706', '#fbbf24');
      g.drawCylinderZ(node, 20, -15, 11, 18, 4, '#d97706', '#fbbf24');
      g.drawCylinderZ(node, 20, 15, 11, 18, 4, '#d97706', '#fbbf24');
      drawWireSeg(g, node, g.localToWorld(node, -20, 0, 17), g.localToWorld(node, 20, pos === 1 ? 15 : -15, 17), '#10b981', 4.5);
    },

    switch_3way(g, node) {
      // anchors: (-30, 0), (30, -20), (30, 0), (30, 20), z = 12
      const pos = (App.state.simStates[node.id]?.pos) || 0;
      const ty = [-20, 0, 20][pos] || -20;
      g.drawBoxLocal(node, 0, 0, 0, 11, 66, 54, { top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b' });
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, -20, 0, 14), '#f59e0b', 3.0);
      drawBindingPost(g, node, -30, 0, 8, 12.5, '#b45309', '#fbbf24', 3.6);
      [-20, 0, 20].forEach(y => {
        drawWireSeg(g, node, g.localToWorld(node, 30, y, 12), g.localToWorld(node, 20, y, 14), '#f59e0b', 3.0);
        drawBindingPost(g, node, 30, y, 8, 12.5, '#b45309', '#fbbf24', 3.4);
        g.drawCylinderZ(node, 20, y, 11, 18, 3.6, '#d97706', '#fbbf24');
      });
      g.drawCylinderZ(node, -20, 0, 11, 18, 4, '#d97706', '#fbbf24');
      drawWireSeg(g, node, g.localToWorld(node, -20, 0, 17), g.localToWorld(node, 20, ty, 17), '#10b981', 4.5);
    },

    slide_switch(g, node) {
      // anchors: (-30, 0), (30, -30), (30, -10), (30, 10), (30, 30), z = 12
      const pos = (App.state.simStates[node.id]?.pos) || 0;
      const sy = [-24, -8, 8, 24][pos] || -24;
      g.drawBoxLocal(node, 0, 0, 0, 14, 46, 74, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, -22, 0, 12), '#cbd5e1', 3.2);
      drawBindingPost(g, node, -30, 0, 0, 12, '#64748b', '#e2e8f0', 3.5);
      [-30, -10, 10, 30].forEach(y => {
        drawWireSeg(g, node, g.localToWorld(node, 30, y, 12), g.localToWorld(node, 22, y, 12), '#cbd5e1', 3.0);
        drawBindingPost(g, node, 30, y, 0, 12, '#64748b', '#e2e8f0', 3.3);
      });
      g.drawBoxLocal(node, 0, sy, 14, 28, 18, 14, { top: '#ef4444', side1: '#b91c1c', side2: '#991b1b' });
    },

    xc_2310(g, node) {
      // anchors: (-45/-15/15/45, ±25), z = 22
      const gear = (App.state.simStates[node.id]?.gear ?? 2);
      const sx = gear === 0 ? -30 : gear === 1 ? 0 : 30;
      const col = gear === 0 ? '#64748b' : gear === 1 ? '#f59e0b' : '#ef4444';
      g.drawBoxLocal(node, 0, 0, 0, 18, 114, 64, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      [-45, -15, 15, 45].forEach(x => {
        drawBindingPost(g, node, x, -25, 18, 22.5, '#94a3b8', '#f8fafc', 3.4);
        drawBindingPost(g, node, x, 25, 18, 22.5, '#94a3b8', '#f8fafc', 3.4);
      });
      g.drawBoxLocal(node, sx, 0, 18, 34, 26, 26, { top: col, side1: '#1e293b', side2: '#0f172a' });
      g.drawBadge3D(node.x, node.y, 50, gear === 0 ? '0檔 OFF' : gear === 1 ? '1檔 溫風' : '2檔 熱風', col);
    },

    thermostat(g, node) {
      // anchors: (-30, 0), (30, 0), z = 10
      const closed = (App.state.simStates[node.id]?.closed !== false);
      g.drawBoxLocal(node, 0, 0, 0, 8, 62, 22, { top: '#cbd5e1', side1: '#94a3b8', side2: '#64748b' });
      drawBindingPost(g, node, -30, 0, 4, 10.5, '#64748b', '#e2e8f0', 3.6);
      drawBindingPost(g, node, 30, 0, 4, 10.5, '#64748b', '#e2e8f0', 3.6);
      g.drawCylinderZ(node, 0, 0, 8, 22, 13, closed ? '#94a3b8' : '#dc2626', closed ? '#e2e8f0' : '#fca5a5');
      g.drawBadge3D(node.x, node.y, 38, closed ? '🌡️ 溫控正常' : '🚨 過熱跳脫', closed ? '#059669' : '#dc2626');
    },

    heater(g, node, st) {
      // anchors: (-50, 0), (50, 0), z = 12
      const lvl = st.powerLevel || 0;
      g.drawBoxLocal(node, 0, 0, 0, 7, 104, 30, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      drawBindingPost(g, node, -50, 0, 6, 12.5, '#b45309', '#fbbf24', 4.0);
      drawBindingPost(g, node, 50, 0, 6, 12.5, '#b45309', '#fbbf24', 4.0);
      const col = lvl === 2 ? '#ef4444' : lvl === 1 ? '#f97316' : '#94a3b8';
      if (lvl > 0) {
        const c = g.project(node.x, node.y, 18);
        const grad = g.ctx.createRadialGradient(c.sx, c.sy, 4, c.sx, c.sy, (lvl === 2 ? 55 : 38) * c.scale);
        grad.addColorStop(0, lvl === 2 ? 'rgba(239,68,68,0.65)' : 'rgba(249,115,22,0.45)');
        grad.addColorStop(1, 'rgba(239,68,68,0)');
        g.ctx.fillStyle = grad;
        g.ctx.beginPath(); g.ctx.arc(c.sx, c.sy, (lvl === 2 ? 55 : 38) * c.scale, 0, Math.PI * 2); g.ctx.fill();
      }
      const pts = [g.localToWorld(node, -50, 0, 12)];
      for (let i = 0; i <= 8; i++) {
        const lx = -38 + i * 9.5;
        const ly = (i % 2 === 0 ? -9 : 9);
        pts.push(g.localToWorld(node, lx, ly, 16));
      }
      pts.push(g.localToWorld(node, 50, 0, 12));
      for (let i = 0; i < pts.length - 1; i++) {
        drawWireSeg(g, node, pts[i], pts[i + 1], col, lvl > 0 ? 4.2 : 2.8);
      }
    },

    diode(g, node, st) {
      // anchors: (-30, 0), (30, 0), z = 12
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, 30, 0, 12), '#cbd5e1', 3.2);
      drawBindingPost(g, node, -30, 0, 0, 12, '#64748b', '#e2e8f0', 3.2);
      drawBindingPost(g, node, 30, 0, 0, 12, '#64748b', '#e2e8f0', 3.2);
      const bodyCol = st.conducting ? '#059669' : st.blocking ? '#b91c1c' : '#1e293b';
      g.drawCylinderX(node, -16, 10, 0, 14, 9, bodyCol, '#0f172a', '#0f172a');
      g.drawCylinderX(node, 10, 16, 0, 14, 9.2, '#e2e8f0', '#cbd5e1', '#94a3b8');
      if (st.blocking) g.drawBadge3D(node.x, node.y, 34, '⛔ 逆向阻擋', '#dc2626');
    },

    capacitor(g, node, st) {
      // anchors: (-30, 0), (30, 0), z = 10
      drawPolyPath3D(g, [g.localToWorld(node, -30, 0, 10), g.localToWorld(node, -14, 0, 10), g.localToWorld(node, -8, 0, 16)], '#cbd5e1', 2.8);
      drawPolyPath3D(g, [g.localToWorld(node, 30, 0, 10), g.localToWorld(node, 14, 0, 10), g.localToWorld(node, 8, 0, 16)], '#cbd5e1', 2.8);
      drawBindingPost(g, node, -30, 0, 0, 10, '#64748b', '#e2e8f0', 3.2);
      drawBindingPost(g, node, 30, 0, 0, 10, '#64748b', '#e2e8f0', 3.2);
      drawWireSeg(g, node, g.localToWorld(node, -8, 0, 16), g.localToWorld(node, -8, 0, 22), '#d97706', 4.2);
      drawWireSeg(g, node, g.localToWorld(node, 8, 0, 16), g.localToWorld(node, 8, 0, 22), '#d97706', 4.2);
      const discFront = [], discBack = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const lx = Math.cos(a) * 15;
        const lz = 31 + Math.sin(a) * 15;
        discBack.push(g.localToWorld(node, lx, -4.5, lz));
        discFront.push(g.localToWorld(node, lx, 4.5, lz));
      }
      g.drawPoly3D(discBack, '#b45309', '#78350f', 1);
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16;
        g.drawPoly3D([discBack[i], discBack[j], discFront[j], discFront[i]], '#c2410c', 'rgba(120,53,15,0.2)', 0.6);
      }
      g.drawPoly3D(discFront, '#ea580c', '#9a3412', 1.2);
      const cMid = g.localToWorld(node, 0, 5.2, 31);
      drawText3D(g, cMid.x, cMid.y, cMid.z, '104', '#451a03', 10);
      if (st && st.capState === 'charging') g.drawBadge3D(node.x, node.y, 54, '⚡ 充電中', '#0284c7');
      else if (st && st.capState === 'discharging') g.drawBadge3D(node.x, node.y, 54, '🔋 放電中', '#d97706');
    },

    motor(g, node, st) {
      // anchors: (-30, 0), (30, 0), z = 10
      g.drawBoxLocal(node, 0, 0, 0, 8, 64, 34, { top: '#475569', side1: '#334155', side2: '#1e293b' });
      drawBindingPost(g, node, -30, 0, 6, 10.5, '#dc2626', '#f87171', 3.8);
      drawBindingPost(g, node, 30, 0, 6, 10.5, '#2563eb', '#60a5fa', 3.8);
      g.drawCylinderZ(node, 0, 0, 8, 34, 17, st.running ? '#0284c7' : '#64748b', st.running ? '#38bdf8' : '#94a3b8');
      const kin = App.runtime.motorKinematics && App.runtime.motorKinematics.get(node.id);
      const ang = kin ? kin.angleRad : 0;
      const p1 = g.localToWorld(node, Math.cos(ang) * 14, Math.sin(ang) * 14, 38);
      const p2 = g.localToWorld(node, -Math.cos(ang) * 14, -Math.sin(ang) * 14, 38);
      drawWireSeg(g, node, p1, p2, '#fef08a', 4);
      g.drawBadge3D(node.x, node.y, 52, st.running ? '🌀 馬達運轉' : '⚙️ 馬達', st.running ? '#0284c7' : '#475569');
    },

    transformer(g, node) {
      // anchors: (-40, -20), (-40, 20), (40, -25), (40, 0), (40, 25), z = 12
      g.drawBoxLocal(node, 0, 0, 0, 6, 84, 64, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBoxLocal(node, 0, 0, 6, 36, 34, 60, { top: '#64748b', side1: '#475569', side2: '#334155' });
      g.drawCylinderZ(node, -20, 0, 6, 32, 14, '#b45309', '#d97706');
      g.drawCylinderZ(node, 20, 0, 6, 32, 14, '#d97706', '#f59e0b');
      // 初級與次級 5 支精準鎖線腳
      [[-40, -20, -22, -10], [-40, 20, -22, 10]].forEach(([x1, y1, x2, y2]) => {
        drawWireSeg(g, node, g.localToWorld(node, x1, y1, 12), g.localToWorld(node, x2, y2, 14), '#f59e0b', 3.0);
        drawBindingPost(g, node, x1, y1, 6, 12.5, '#b45309', '#fbbf24', 3.6);
      });
      [[40, -25, 22, -12], [40, 0, 22, 0], [40, 25, 22, 12]].forEach(([x1, y1, x2, y2]) => {
        drawWireSeg(g, node, g.localToWorld(node, x1, y1, 12), g.localToWorld(node, x2, y2, 14), '#fbbf24', 3.0);
        drawBindingPost(g, node, x1, y1, 6, 12.5, '#d97706', '#fef08a', 3.6);
      });
      g.drawBadge3D(node.x, node.y, 52, '變壓器 18V-0-18V', '#78350f');
    },

    bridge_rectifier(g, node) {
      // anchors: (-40, 0), (40, 0), (0, -40), (0, 40), z = 10
      [[-40, 0, -18, 0, '#94a3b8'], [40, 0, 18, 0, '#94a3b8'], [0, -40, 0, -18, '#ef4444'], [0, 40, 0, 18, '#3b82f6']].forEach(([x1, y1, x2, y2, col]) => {
        drawWireSeg(g, node, g.localToWorld(node, x1, y1, 10), g.localToWorld(node, x2, y2, 10), '#cbd5e1', 3.2);
        drawBindingPost(g, node, x1, y1, 0, 10.5, col, '#f8fafc', 3.6);
      });
      g.drawCylinderZ(node, 0, 0, 6, 28, 22, '#1e293b', '#334155');
      g.drawBadge3D(node.x, node.y, 44, '橋式整流 W10M', '#334155');
    },

    reg_7815(g, node) {
      // anchors: (-40, 0) [IN], (0, 30) [GND], (40, 0) [OUT], z = 10
      drawPolyPath3D(g, [g.localToWorld(node, -12, 2, 12), g.localToWorld(node, -12, 2, 10), g.localToWorld(node, -40, 0, 10)], '#cbd5e1', 3.0);
      drawPolyPath3D(g, [g.localToWorld(node, 0, 2, 12), g.localToWorld(node, 0, 2, 10), g.localToWorld(node, 0, 30, 10)], '#cbd5e1', 3.0);
      drawPolyPath3D(g, [g.localToWorld(node, 12, 2, 12), g.localToWorld(node, 12, 2, 10), g.localToWorld(node, 40, 0, 10)], '#cbd5e1', 3.0);
      drawBindingPost(g, node, -40, 0, 0, 10.5, '#b45309', '#fbbf24', 3.4);
      drawBindingPost(g, node, 0, 30, 0, 10.5, '#475569', '#cbd5e1', 3.4);
      drawBindingPost(g, node, 40, 0, 0, 10.5, '#059669', '#34d399', 3.4);
      g.drawBoxLocal(node, 0, -8, 12, 42, 34, 5, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      g.drawBoxLocal(node, 0, 2, 10, 30, 34, 14, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBadge3D(node.x, node.y, 54, '7815 (+15V)', '#b45309');
    },

    reg_7915(g, node) {
      // anchors: (-40, 0) [IN], (0, -30) [GND], (40, 0) [OUT], z = 10
      drawPolyPath3D(g, [g.localToWorld(node, -12, 2, 12), g.localToWorld(node, -12, 2, 10), g.localToWorld(node, -40, 0, 10)], '#cbd5e1', 3.0);
      drawPolyPath3D(g, [g.localToWorld(node, 0, 2, 12), g.localToWorld(node, 0, 2, 10), g.localToWorld(node, 0, -30, 10)], '#cbd5e1', 3.0);
      drawPolyPath3D(g, [g.localToWorld(node, 12, 2, 12), g.localToWorld(node, 12, 2, 10), g.localToWorld(node, 40, 0, 10)], '#cbd5e1', 3.0);
      drawBindingPost(g, node, -40, 0, 0, 10.5, '#1d4ed8', '#60a5fa', 3.4);
      drawBindingPost(g, node, 0, -30, 0, 10.5, '#475569', '#cbd5e1', 3.4);
      drawBindingPost(g, node, 40, 0, 0, 10.5, '#0284c7', '#38bdf8', 3.4);
      g.drawBoxLocal(node, 0, -8, 12, 42, 34, 5, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      g.drawBoxLocal(node, 0, 2, 10, 30, 34, 14, { top: '#1e3a8a', side1: '#1e40af', side2: '#172554' });
      g.drawBadge3D(node.x, node.y, 54, '7915 (-15V)', '#1d4ed8');
    },

    electrolytic_cap(g, node, st) {
      // anchors: (-30, 0) [+], (30, 0) [-], z = 10
      drawPolyPath3D(g, [g.localToWorld(node, -30, 0, 10), g.localToWorld(node, -7, 0, 10), g.localToWorld(node, -7, 0, 12)], '#cbd5e1', 2.8);
      drawPolyPath3D(g, [g.localToWorld(node, 30, 0, 10), g.localToWorld(node, 7, 0, 10), g.localToWorld(node, 7, 0, 12)], '#94a3b8', 2.8);
      drawBindingPost(g, node, -30, 0, 0, 10, '#dc2626', '#f87171', 3.4);
      drawBindingPost(g, node, 30, 0, 0, 10, '#475569', '#cbd5e1', 3.4);
      g.drawCylinderZ(node, 0, 0, 7, 10, 13.5, '#1e293b', '#334155');
      g.drawCylinderZ(node, 0, 0, 10, 44, 14, '#1e3a8a', '#cbd5e1', 'rgba(15,23,42,0.3)');
      const stripe = [
        g.localToWorld(node, 11.5, -5.5, 11),
        g.localToWorld(node, 11.5, 5.5, 11),
        g.localToWorld(node, 11.5, 5.5, 43),
        g.localToWorld(node, 11.5, -5.5, 43)
      ];
      g.drawPoly3D(stripe, '#e2e8f0', '#94a3b8', 0.8);
      [18, 27, 36].forEach(z => {
        const pt = g.localToWorld(node, 13.5, 0, z);
        drawText3D(g, pt.x, pt.y, pt.z, '−', '#1e293b', 9);
      });
      drawWireSeg(g, node, g.localToWorld(node, -9, 0, 44.3), g.localToWorld(node, 9, 0, 44.3), '#64748b', 1.6);
      drawWireSeg(g, node, g.localToWorld(node, 0, -9, 44.3), g.localToWorld(node, 0, 9, 44.3), '#64748b', 1.6);
      if (st && st.capState === 'charging') g.drawBadge3D(node.x, node.y, 58, '⚡ 吸電充電', '#0284c7');
      else if (st && st.capState === 'discharging') g.drawBadge3D(node.x, node.y, 58, '🔋 放電濾波', '#d97706');
    },

    resistor(g, node) {
      // anchors: (-30, 0), (30, 0), z = 12
      drawWireSeg(g, node, g.localToWorld(node, -30, 0, 12), g.localToWorld(node, 30, 0, 12), '#cbd5e1', 3.0);
      drawBindingPost(g, node, -30, 0, 0, 12, '#64748b', '#e2e8f0', 3.2);
      drawBindingPost(g, node, 30, 0, 0, 12, '#64748b', '#e2e8f0', 3.2);
      g.drawCylinderX(node, -19, -12, 0, 12, 8.6, '#e7c9a9', '#d6b48e', '#d6b48e');
      g.drawCylinderX(node, -12, 12, 0, 12, 7.2, '#e7c9a9', '#d6b48e', '#d6b48e');
      g.drawCylinderX(node, 12, 19, 0, 12, 8.6, '#e7c9a9', '#d6b48e', '#d6b48e');
      g.drawCylinderX(node, -11, -8, 0, 12, 7.6, '#dc2626', '#dc2626', '#dc2626');
      g.drawCylinderX(node, -4.5, -1.5, 0, 12, 7.6, '#0f172a', '#0f172a', '#0f172a');
      g.drawCylinderX(node, 2, 5, 0, 12, 7.6, '#0f172a', '#0f172a', '#0f172a');
      g.drawCylinderX(node, 13, 15.5, 0, 12, 8.8, '#eab308', '#eab308', '#eab308');
    },

    led(g, node, st) {
      // 進階橫向 LED：anchors: (-30, 0) [+], (30, 0) [-], z = 10（獨立於國小直腳 led_elem）
      drawPolyPath3D(g, [g.localToWorld(node, -30, 0, 10), g.localToWorld(node, -9, 0, 10), g.localToWorld(node, -9, 0, 22)], '#cbd5e1', 3.0);
      drawPolyPath3D(g, [g.localToWorld(node, 30, 0, 10), g.localToWorld(node, 9, 0, 10), g.localToWorld(node, 9, 0, 22)], '#94a3b8', 3.0);
      drawBindingPost(g, node, -30, 0, 0, 10, '#dc2626', '#f87171', 3.4);
      drawBindingPost(g, node, 30, 0, 0, 10, '#2563eb', '#60a5fa', 3.4);
      g.drawCylinderZ(node, 0, 0, 18, 22, 15, st.lit ? '#dc2626' : '#7f1d1d', st.lit ? '#ef4444' : '#991b1b');
      g.drawCylinderZ(node, 0, 0, 22, 37, 13, st.lit ? 'rgba(239,68,68,0.85)' : 'rgba(185,28,28,0.68)', st.lit ? '#f87171' : '#b91c1c');
      const topC = g.localToWorld(node, 0, 0, 37);
      if (st.lit) {
        const p = g.project(topC.x, topC.y, topC.z);
        const grad = g.ctx.createRadialGradient(p.sx, p.sy, 2, p.sx, p.sy, 42 * p.scale);
        grad.addColorStop(0, 'rgba(255,140,140,0.92)');
        grad.addColorStop(1, 'rgba(239,68,68,0)');
        g.ctx.fillStyle = grad;
        g.ctx.beginPath(); g.ctx.arc(p.sx, p.sy, 42 * p.scale, 0, Math.PI * 2); g.ctx.fill();
      }
      g.drawSphere3D(topC.x, topC.y, topC.z, 13, st.lit ? '#fecaca' : '#ef4444', st.lit ? '#ef4444' : '#7f1d1d');
      if (st.lit) g.drawBadge3D(topC.x, topC.y, 62, '🔴 LED 亮', '#ef4444');
      else if (st.blocking) g.drawBadge3D(topC.x, topC.y, 62, '⛔ 接反', '#64748b');
    },

    alligator_red(g, node) {
      // anchors: (-25, 0), (25, 0), z = 12
      g.drawBoxLocal(node, 8, 0, 6, 18, 34, 14, { top: '#ef4444', side1: '#dc2626', side2: '#b91c1c' });
      g.drawBoxLocal(node, -16, 0, 8, 16, 18, 8, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      drawBindingPost(g, node, -25, 0, 6, 12, '#94a3b8', '#f8fafc', 3.0);
      drawBindingPost(g, node, 25, 0, 6, 12, '#dc2626', '#f87171', 3.2);
    },

    alligator_black(g, node) {
      // anchors: (-25, 0), (25, 0), z = 12
      g.drawBoxLocal(node, 8, 0, 6, 18, 34, 14, { top: '#334155', side1: '#1e293b', side2: '#0f172a' });
      g.drawBoxLocal(node, -16, 0, 8, 16, 18, 8, { top: '#e2e8f0', side1: '#cbd5e1', side2: '#94a3b8' });
      drawBindingPost(g, node, -25, 0, 6, 12, '#94a3b8', '#f8fafc', 3.0);
      drawBindingPost(g, node, 25, 0, 6, 12, '#334155', '#94a3b8', 3.2);
    }
  };

  App.render.MODELS_3D = MODELS_3D;
  App.render.drawMaterialObject3D = drawMaterialObject3D;
})(window.CircuitApp);
