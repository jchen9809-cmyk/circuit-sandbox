/* ============================================================
   render/view_25d.js — V4.0 2.5D 立體實驗桌視角與光影控制
   ============================================================ */
(function (App) {
  'use strict';

  function applyTiltTransform() {
    const svg = App.dom.svgEl;
    if (!svg) return;
    if (App.state.view25d && App.state.tiltAngle > 0) {
      const deg = App.state.tiltAngle;
      const scale = 1 - (deg / 50) * 0.08;
      svg.style.transform = `rotateX(${deg}deg) scale(${scale.toFixed(3)})`;
    } else {
      svg.style.transform = '';
    }
  }

  function set25DMode(enabled) {
    App.state.view25d = Boolean(enabled);
    document.body.classList.toggle('mode-25d', App.state.view25d);
    if (App.dom.svgEl) {
      App.dom.svgEl.classList.toggle('view-25d', App.state.view25d);
    }
    const badge = document.getElementById('desk-badge');
    if (badge) badge.classList.toggle('hidden', !App.state.view25d);

    const dot = document.getElementById('dot-grid-circle');
    if (dot) dot.setAttribute('fill', App.state.view25d ? '#334155' : '#cbd5e1');

    applyTiltTransform();
  }

  function setTiltAngle(deg) {
    App.state.tiltAngle = Math.max(0, Math.min(50, Number(deg) || 0));
    const valEl = document.getElementById('tilt-val');
    if (valEl) valEl.textContent = `${App.state.tiltAngle}°`;
    const slider = document.getElementById('slider-tilt');
    if (slider) slider.value = String(App.state.tiltAngle);
    applyTiltTransform();
  }

  Object.assign(App.render, {
    set25DMode,
    setTiltAngle,
    applyTiltTransform
  });
})(window.CircuitApp);
