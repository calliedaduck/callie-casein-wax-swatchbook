(() => {
  'use strict';

  const MAX_UNDO_STEPS = 25;
  const PAPER_BASE = '#fbf9f3';

  const state = {
    medium: 'casein',
    color: '#3b352f',
    size: 18,
    opacity: 0.72,
    tooth: 0.55,
    isDrawing: false,
    lastPoint: null,
    undoStack: [],
    grainTile: null,
    grainData: null
  };

  const canvas = document.getElementById('swatch-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const mediumButtons = Array.from(document.querySelectorAll('.medium-btn'));
  const mediumReadout = document.getElementById('active-medium-readout');
  const pigmentChips = Array.from(document.querySelectorAll('.pigment-chip'));
  const customColorInput = document.getElementById('custom-color');
  const sizeInput = document.getElementById('brush-size');
  const sizeValue = document.getElementById('brush-size-value');
  const opacityInput = document.getElementById('brush-opacity');
  const opacityValue = document.getElementById('brush-opacity-value');
  const toothInput = document.getElementById('paper-tooth');
  const toothValue = document.getElementById('paper-tooth-value');
  const undoBtn = document.getElementById('undo-btn');
  const clearBtn = document.getElementById('clear-btn');

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function createPaperGrain(width, height) {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const octx = offscreen.getContext('2d');
    const img = octx.createImageData(width, height);
    const data = img.data;

    // Deterministic-feeling subtle cold-press paper tooth
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const coarse = Math.sin(x * 0.27 + y * 0.19) * Math.cos(x * 0.13 - y * 0.31);
        const fine = (Math.random() - 0.5) * 2;
        const toothVal = Math.max(0, Math.min(255, Math.round(128 + coarse * 26 + fine * 34)));
        data[idx] = toothVal;
        data[idx + 1] = toothVal;
        data[idx + 2] = toothVal;
        data[idx + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    state.grainTile = offscreen;
    state.grainData = data;
  }

  function renderPaperBase() {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = PAPER_BASE;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (state.grainTile) {
      ctx.globalAlpha = 0.04 + state.tooth * 0.08;
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(state.grainTile, 0, 0);
    }
    ctx.restore();
  }

  function pushUndoState() {
    try {
      const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
      state.undoStack.push(snapshot);
      if (state.undoStack.length > MAX_UNDO_STEPS) {
        state.undoStack.shift();
      }
      updateUndoButton();
    } catch (_) {
      // Ignore if canvas is not ready
    }
  }

  function updateUndoButton() {
    if (!undoBtn) return;
    undoBtn.disabled = state.undoStack.length <= 1;
  }

  function undo() {
    if (state.undoStack.length <= 1) return;
    state.undoStack.pop();
    const previous = state.undoStack[state.undoStack.length - 1];
    if (previous) {
      ctx.putImageData(previous, 0, 0);
    }
    updateUndoButton();
  }

  function clearCanvas() {
    renderPaperBase();
    pushUndoState();
  }

  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const pressure = event.pressure && event.pressure > 0 ? event.pressure : 0.65;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
      pressure
    };
  }

  function sampleGrain(x, y) {
    if (!state.grainData) return 0.5;
    const ix = Math.max(0, Math.min(canvas.width - 1, Math.round(x)));
    const iy = Math.max(0, Math.min(canvas.height - 1, Math.round(y)));
    const idx = (iy * canvas.width + ix) * 4;
    return state.grainData[idx] / 255;
  }

  function drawCaseinDab(x, y, radius, rgb, alpha) {
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    // Matte, fast-drying casein: slightly denser pigment rim, soft flat interior
    grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.78})`);
    grad.addColorStop(0.72, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.9})`);
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dry-brush paper-tooth catch
    if (state.tooth > 0.15) {
      const specks = Math.max(2, Math.floor(radius * 0.45));
      ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.25})`;
      for (let i = 0; i < specks; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * radius * 0.85;
        const sx = x + Math.cos(angle) * dist;
        const sy = y + Math.sin(angle) * dist;
        if (sampleGrain(sx, sy) > 0.45 - state.tooth * 0.15) {
          ctx.fillRect(sx, sy, 1.5, 1.5);
        }
      }
    }
    ctx.restore();
  }

  function drawWaxDab(x, y, radius, rgb, alpha) {
    ctx.save();
    const density = Math.max(12, Math.floor(radius * radius * 0.55));
    const threshold = 0.62 - alpha * 0.42 - state.tooth * 0.12;

    for (let i = 0; i < density; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      const grain = sampleGrain(px, py);

      if (grain >= threshold) {
        const falloff = 1 - dist / (radius + 0.001);
        const dotAlpha = Math.min(1, alpha * (0.35 + grain * 0.65) * (0.45 + falloff * 0.55));
        ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${dotAlpha})`;
        const dotSize = 1 + Math.random() * 1.4;
        ctx.fillRect(px, py, dotSize, dotSize);
      }
    }
    ctx.restore();
  }

  function strokeSegment(from, to) {
    const rgb = hexToRgb(state.color);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const radius = Math.max(1, state.size * 0.5);
    const step = Math.max(1.5, radius * (state.medium === 'casein' ? 0.28 : 0.22));
    const steps = Math.max(1, Math.ceil(distance / step));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      const pressure = from.pressure + (to.pressure - from.pressure) * t;
      const effectiveAlpha = Math.min(1, state.opacity * (0.65 + pressure * 0.5));

      if (state.medium === 'casein') {
        drawCaseinDab(x, y, radius, rgb, effectiveAlpha * 0.42);
      } else {
        drawWaxDab(x, y, radius, rgb, effectiveAlpha * 0.78);
      }
    }
  }

  function handlePointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    state.isDrawing = true;
    const pt = getCanvasPoint(event);
    state.lastPoint = pt;
    strokeSegment(pt, pt);
  }

  function handlePointerMove(event) {
    if (!state.isDrawing || !state.lastPoint) return;
    event.preventDefault();
    const pt = getCanvasPoint(event);
    strokeSegment(state.lastPoint, pt);
    state.lastPoint = pt;
  }

  function handlePointerUp(event) {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    state.lastPoint = null;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    pushUndoState();
  }

  function setMedium(medium) {
    state.medium = medium;
    mediumButtons.forEach((btn) => {
      const active = btn.dataset.medium === medium;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (mediumReadout) {
      mediumReadout.textContent = medium === 'casein' ? 'Casein Wash' : 'Wax Pencil';
    }
  }

  function setColor(color) {
    state.color = color;
    pigmentChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.color.toLowerCase() === color.toLowerCase());
    });
    if (customColorInput) {
      customColorInput.value = color;
    }
  }

  function bindControls() {
    mediumButtons.forEach((btn) => {
      btn.addEventListener('click', () => setMedium(btn.dataset.medium));
    });

    pigmentChips.forEach((chip) => {
      chip.addEventListener('click', () => setColor(chip.dataset.color));
    });

    if (customColorInput) {
      customColorInput.addEventListener('input', (e) => setColor(e.target.value));
    }

    if (sizeInput) {
      sizeInput.addEventListener('input', (e) => {
        state.size = Number(e.target.value);
        if (sizeValue) sizeValue.textContent = `${state.size}px`;
      });
    }

    if (opacityInput) {
      opacityInput.addEventListener('input', (e) => {
        const pct = Number(e.target.value);
        state.opacity = pct / 100;
        if (opacityValue) opacityValue.textContent = `${pct}%`;
      });
    }

    if (toothInput) {
      toothInput.addEventListener('input', (e) => {
        const pct = Number(e.target.value);
        state.tooth = pct / 100;
        if (toothValue) toothValue.textContent = `${pct}%`;
      });
    }

    if (undoBtn) undoBtn.addEventListener('click', undo);
    if (clearBtn) clearBtn.addEventListener('click', clearCanvas);

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
  }

  function init() {
    createPaperGrain(canvas.width, canvas.height);
    renderPaperBase();
    pushUndoState();
    bindControls();
  }

  init();
})();
