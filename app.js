(() => {
  'use strict';

  const MAX_UNDO_STEPS = 25;
  const STORAGE_KEY = 'casein_wax_swatchbook_v1';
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
    grainData: null,
    swatches: [],
    compareIds: []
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

  const swatchLabelInput = document.getElementById('swatch-label');
  const saveSwatchBtn = document.getElementById('save-swatch-btn');
  const swatchTray = document.getElementById('swatch-tray');
  const swatchCount = document.getElementById('swatch-count');
  const compareBar = document.getElementById('compare-bar');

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
      // Ignore if canvas is unavailable
    }
  }

  function updateUndoButton() {
    if (undoBtn) {
      undoBtn.disabled = state.undoStack.length === 0;
    }
  }

  function undo() {
    if (state.undoStack.length === 0) return;
    const prev = state.undoStack.pop();
    ctx.putImageData(prev, 0, 0);
    updateUndoButton();
  }

  function clearCanvas() {
    pushUndoState();
    renderPaperBase();
  }

  function getCanvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function sampleGrain(x, y) {
    if (!state.grainData) return 0.5;
    const ix = Math.max(0, Math.min(canvas.width - 1, Math.floor(x)));
    const iy = Math.max(0, Math.min(canvas.height - 1, Math.floor(y)));
    return state.grainData[(iy * canvas.width + ix) * 4] / 255;
  }

  function dabCasein(x, y) {
    const { r, g, b } = hexToRgb(state.color);
    const radius = state.size * 0.65;
    const grad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    const alpha = state.opacity * 0.28;
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
    grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, ${alpha * 0.78})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function dabWax(x, y) {
    const { r, g, b } = hexToRgb(state.color);
    const radius = Math.max(2, state.size * 0.45);
    const count = Math.max(6, Math.round(radius * 2.2));

    ctx.save();
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      const grain = sampleGrain(px, py);
      const threshold = 0.25 + (1 - state.tooth) * 0.35;
      if (grain > threshold || Math.random() < 0.22) {
        ctx.globalAlpha = state.opacity * (0.35 + grain * 0.55);
        const speck = 1 + Math.random() * 1.4;
        ctx.fillRect(px, py, speck, speck);
      }
    }
    ctx.restore();
  }

  function drawSegment(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const step = state.medium === 'casein' ? Math.max(2, state.size * 0.22) : Math.max(1.5, state.size * 0.16);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      if (state.medium === 'casein') {
        dabCasein(x, y);
      } else {
        dabWax(x, y);
      }
    }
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

  function loadSwatches() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state.swatches = raw ? JSON.parse(raw) : [];
    } catch (_) {
      state.swatches = [];
    }
  }

  function persistSwatches() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.swatches));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function saveCurrentSwatch() {
    const rawLabel = swatchLabelInput ? swatchLabelInput.value.trim() : '';
    const mediumName = state.medium === 'casein' ? 'Casein' : 'Wax';
    const label = rawLabel || `${mediumName} ${state.color.toUpperCase()}`;

    const swatch = {
      id: `sw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      medium: state.medium,
      color: state.color,
      dataUrl: canvas.toDataURL('image/png'),
      createdAt: new Date().toISOString()
    };

    state.swatches.unshift(swatch);
    persistSwatches();
    if (swatchLabelInput) swatchLabelInput.value = '';
    renderSwatchTray();
  }

  function loadSwatchToCanvas(swatch) {
    const img = new Image();
    img.onload = () => {
      pushUndoState();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = swatch.dataUrl;
  }

  function toggleCompare(id) {
    const idx = state.compareIds.indexOf(id);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 2) {
        state.compareIds.shift();
      }
      state.compareIds.push(id);
    }
    renderSwatchTray();
    renderCompareBar();
  }

  function deleteSwatch(id) {
    state.swatches = state.swatches.filter((s) => s.id !== id);
    state.compareIds = state.compareIds.filter((cid) => cid !== id);
    persistSwatches();
    renderSwatchTray();
    renderCompareBar();
  }

  function renderCompareBar() {
    if (!compareBar) return;
    const selected = state.compareIds
      .map((id) => state.swatches.find((s) => s.id === id))
      .filter(Boolean);

    if (selected.length === 0) {
      compareBar.hidden = true;
      compareBar.innerHTML = '';
      return;
    }

    compareBar.hidden = false;
    compareBar.innerHTML = '';
    selected.forEach((sw) => {
      const item = document.createElement('div');
      item.className = 'compare-item';
      const img = document.createElement('img');
      img.src = sw.dataUrl;
      img.alt = sw.label;
      const caption = document.createElement('span');
      caption.textContent = `${sw.label} (${sw.medium})`;
      item.appendChild(img);
      item.appendChild(caption);
      compareBar.appendChild(item);
    });
  }

  function renderSwatchTray() {
    if (swatchCount) {
      swatchCount.textContent = String(state.swatches.length);
    }
    if (!swatchTray) return;

    swatchTray.innerHTML = '';
    if (state.swatches.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'tray-empty';
      empty.textContent = 'No saved swatches yet. Test a wash or pencil stroke and save a card.';
      swatchTray.appendChild(empty);
      return;
    }

    state.swatches.forEach((sw) => {
      const card = document.createElement('article');
      card.className = 'swatch-card';
      if (state.compareIds.includes(sw.id)) { 
        card.classList.add('is-comparing');
      }

      const thumb = document.createElement('img');
      thumb.src = sw.dataUrl;
      thumb.alt = sw.label;
      thumb.className = 'swatch-thumb';
      thumb.addEventListener('click', () => loadSwatchToCanvas(sw));

      const meta = document.createElement('div');
      meta.className = 'swatch-meta';

      const title = document.createElement('strong');
      title.textContent = sw.label;

      const sub = document.createElement('span');
      sub.textContent = `${sw.medium === 'casein' ? 'Casein' : 'Wax'} · ${sw.color}`; 

      const actions = document.createElement('div');
      actions.className = 'swatch-actions';

      const cmpBtn = document.createElement('button');
      cmpBtn.type = 'button';
      cmpBtn.textContent = state.compareIds.includes(sw.id) ? 'Comparing' : 'Compare';
      cmpBtn.addEventListener('click', () => toggleCompare(sw.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = 'Remove';
      delBtn.addEventListener('click', () => deleteSwatch(sw.id));

      actions.appendChild(cmpBtn);
      actions.appendChild(delBtn);
      meta.appendChild(title);
      meta.appendChild(sub);
      meta.appendChild(actions);
      card.appendChild(thumb);
      card.appendChild(meta);
      swatchTray.appendChild(card);
    });
  }

  function bindEvents() {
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
        state.opacity = Number(e.target.value);
        if (opacityValue) opacityValue.textContent = `${Math.round(state.opacity * 100)}%`;
      });
    }

    if (toothInput) {
      toothInput.addEventListener('input', (e) => {
        state.tooth = Number(e.target.value);
        if (toothValue) toothValue.textContent = `${Math.round(state.tooth * 100)}%`;
      });
    }

    if (undoBtn) undoBtn.addEventListener('click', undo);
    if (clearBtn) clearBtn.addEventListener('click', clearCanvas);
    if (saveSwatchBtn) saveSwatchBtn.addEventListener('click', saveCurrentSwatch);

    canvas.addEventListener('pointerdown', (e) => {
      pushUndoState();
      state.isDrawing = true;
      const pt = getCanvasPoint(e);
      state.lastPoint = pt;
      drawSegment(pt, pt);
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!state.isDrawing || !state.lastPoint) return;
      const pt = getCanvasPoint(e);
      drawSegment(state.lastPoint, pt);
      state.lastPoint = pt;
    });

    const endStroke = () => {
      state.isDrawing = false;
      state.lastPoint = null;
    };

    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      }
    });
  }

  function init() {
    createPaperGrain(canvas.width, canvas.height);
    renderPaperBase();
    loadSwatches();
    renderSwatchTray();
    renderCompareBar();
    updateUndoButton();
    bindEvents();
  }

  init();
})();
