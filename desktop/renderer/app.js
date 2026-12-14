(() => {
  "use strict";

  const core = window.AsciiCore;
  const canvas = document.querySelector("#preview-canvas");
  const previewShell = document.querySelector("#preview-shell");
  const context = canvas.getContext("2d", { alpha: true });
  const fileInput = document.querySelector("#file-input");
  const sourceThumbnail = document.querySelector("#source-thumbnail");
  const fileName = document.querySelector("#file-name");
  const imageMeta = document.querySelector("#image-meta");
  const gridSize = document.querySelector("#grid-size");
  const previewStatus = document.querySelector("#preview-status");
  const emptyState = document.querySelector("#empty-state");
  const dragOverlay = document.querySelector("#drag-overlay");
  const toast = document.querySelector("#toast");
  const columnsInput = document.querySelector("#columns");
  const brightnessInput = document.querySelector("#brightness");
  const contrastInput = document.querySelector("#contrast");
  const charsetInput = document.querySelector("#charset");
  const colorToggle = document.querySelector("#color-toggle");
  const backgroundToggle = document.querySelector("#background-toggle");
  const columnsValue = document.querySelector("#columns-value");
  const brightnessValue = document.querySelector("#brightness-value");
  const contrastValue = document.querySelector("#contrast-value");
  const exportHtmlButton = document.querySelector("#export-html");
  const exportTxtButton = document.querySelector("#export-txt");
  const sampleButton = document.querySelector("#sample-button");
  const pickButton = document.querySelector("#pick-button");
  const resetButton = document.querySelector("#reset-button");
  const sampleCanvas = document.createElement("canvas");
  const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const defaults = Object.freeze({
    columns: 112,
    brightness: 0,
    contrast: 0,
    charset: "detail",
    color: true,
    removeBackground: true
  });

  const state = {
    image: null,
    imageName: "",
    imageUrl: "",
    objectUrl: "",
    sampleData: null,
    grid: null,
    pointerActive: false,
    pointerX: 0,
    pointerY: 0,
    pointerMovedAt: 0,
    ripples: [],
    renderLoop: 0,
    toastTimer: 0,
    resizeObserver: null
  };

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function debounce(callback, delay) {
    let timer = 0;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => callback(...args), delay);
    };
  }

  function readControls() {
    return {
      columns: Number(columnsInput.value),
      brightness: Number(brightnessInput.value),
      contrast: Number(contrastInput.value),
      charset: charsetInput.value,
      color: colorToggle.checked,
      removeBackground: backgroundToggle.checked
    };
  }

  function updateControlLabels() {
    columnsValue.value = `${columnsInput.value} 列`;
    columnsValue.textContent = `${columnsInput.value} 列`;
    const brightness = Number(brightnessInput.value);
    const contrast = Number(contrastInput.value);
    brightnessValue.value = brightness > 0 ? `+${brightness}` : String(brightness);
    brightnessValue.textContent = brightnessValue.value;
    contrastValue.value = contrast > 0 ? `+${contrast}` : String(contrast);
    contrastValue.textContent = contrastValue.value;
  }

  function setBusy(busy, label = "正在生成字符网格") {
    previewStatus.textContent = busy ? label : "就绪 · 全部在本地处理";
    exportHtmlButton.disabled = busy || !state.grid;
    exportTxtButton.disabled = busy || !state.grid;
  }

  function showToast(message, isError = false) {
    clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("visible");
    state.toastTimer = setTimeout(() => {
      toast.classList.remove("visible");
    }, isError ? 4200 : 2800);
  }

  function loadImage(url, name, objectUrl = "") {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (state.objectUrl && state.objectUrl !== objectUrl) {
          URL.revokeObjectURL(state.objectUrl);
        }
        state.objectUrl = objectUrl;
        state.image = image;
        state.imageName = name;
        state.imageUrl = url;
        state.sampleData = null;
        state.grid = null;
        sourceThumbnail.src = url;
        sourceThumbnail.alt = name;
        fileName.textContent = name;
        fileName.title = name;
        imageMeta.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
        emptyState.hidden = true;
        gridSize.textContent = "—";
        rebuildGrid({ resample: true });
        resolve(image);
      };
      image.onerror = () => {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        reject(new Error("无法读取这张图片"));
      };
      image.src = url;
    });
  }

  async function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast("请选择 JPG、PNG 或 WEBP 图片", true);
      return;
    }
    if (file.size > 35 * 1024 * 1024) {
      showToast("图片超过 35 MB，请先压缩后再试", true);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const image = await loadImage(objectUrl, file.name, objectUrl);
      if (image.naturalWidth * image.naturalHeight > 80_000_000) {
        showToast("图片分辨率过高，已经拒绝载入", true);
        return;
      }
      showToast(`已载入 ${file.name}`);
    } catch (error) {
      showToast(error.message || "图片载入失败", true);
    }
  }

  function sampleImage(columns) {
    if (!state.image) {
      return null;
    }

    const imageAspect = state.image.naturalWidth / state.image.naturalHeight;
    let actualColumns = clamp(Math.round(columns), 30, 220);
    let rows = Math.max(12, Math.round(actualColumns * 0.62 / imageAspect));
    if (rows > 240) {
      rows = 240;
      actualColumns = Math.max(24, Math.round(rows * imageAspect / 0.62));
    }

    sampleCanvas.width = actualColumns;
    sampleCanvas.height = rows;
    sampleContext.imageSmoothingEnabled = true;
    sampleContext.imageSmoothingQuality = "high";
    sampleContext.clearRect(0, 0, actualColumns, rows);
    sampleContext.drawImage(state.image, 0, 0, actualColumns, rows);
    state.sampleData = sampleContext.getImageData(0, 0, actualColumns, rows);
    return state.sampleData;
  }

  function rebuildGrid({ resample = false } = {}) {
    if (!state.image) {
      return;
    }

    const controls = readControls();
    setBusy(true);
    const imageData = resample || !state.sampleData
      ? sampleImage(controls.columns)
      : state.sampleData;

    if (!imageData) {
      setBusy(false);
      return;
    }

    state.grid = core.processImageData(imageData, controls);
    gridSize.textContent = `${state.grid.cols} × ${state.grid.rows}`;
    setBusy(false);
    renderPreview(performance.now());
  }

  function colorWithAlpha(color, alpha) {
    if (!color) {
      return "transparent";
    }
    return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`;
  }

  function resizeCanvas() {
    const bounds = previewShell.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { width: bounds.width, height: bounds.height, ratio };
  }

  function rippleEnergy(x, y, now) {
    let offsetX = 0;
    let offsetY = 0;
    let light = 0;

    for (const ripple of state.ripples) {
      const age = now - ripple.startedAt;
      if (age < 0 || age > 980) {
        continue;
      }
      const dx = x - ripple.x;
      const dy = y - ripple.y;
      const distance = Math.hypot(dx, dy);
      const ringRadius = age * 0.46;
      const ring = Math.exp(-Math.pow((distance - ringRadius) / 42, 2));
      const fade = 1 - age / 980;
      const wave = Math.sin(distance * 0.12 - age * 0.02) * ring * fade * 6;
      const angle = Math.atan2(dy, dx);
      offsetX += Math.cos(angle) * wave;
      offsetY += Math.sin(angle) * wave;
      light += ring * fade * 0.35;
    }

    return { offsetX, offsetY, light };
  }

  function renderPreview(now = performance.now()) {
    if (!state.grid) {
      return;
    }

    const { width, height, ratio } = resizeCanvas();
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const horizontalFill = width < 760 ? 0.94 : 0.88;
    const verticalFill = 0.87;
    const fontSizeByWidth = width * horizontalFill / (state.grid.cols * 0.62);
    const fontSizeByHeight = height * verticalFill / state.grid.rows;
    const fontSize = clamp(Math.min(fontSizeByWidth, fontSizeByHeight), 2.8, 18);
    const cellWidth = fontSize * 0.62;
    const cellHeight = fontSize * 0.96;
    const artWidth = state.grid.cols * cellWidth;
    const artHeight = state.grid.rows * cellHeight;
    const originX = (width - artWidth) / 2;
    const originY = (height - artHeight) / 2;
    const pointerFade = clamp(1 - (now - state.pointerMovedAt) / 760, 0, 1);

    context.save();
    context.font = `600 ${fontSize.toFixed(2)}px "Cascadia Mono", Consolas, monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (let row = 0; row < state.grid.rows; row++) {
      for (let column = 0; column < state.grid.cols; column++) {
        const cell = state.grid.cells[row * state.grid.cols + column];
        if (!cell || cell.empty || !cell.color) {
          continue;
        }

        const baseX = originX + (column + 0.5) * cellWidth;
        const baseY = originY + (row + 0.5) * cellHeight;
        const ripple = rippleEnergy(baseX, baseY, now);
        let x = baseX + ripple.offsetX;
        let y = baseY + ripple.offsetY;
        let boost = ripple.light;

        if (state.pointerActive && pointerFade > 0) {
          const dx = baseX - state.pointerX;
          const dy = baseY - state.pointerY;
          const distance = Math.hypot(dx, dy);
          const influence = Math.exp(-distance / 118) * pointerFade;
          if (influence > 0.01) {
            const angle = Math.atan2(dy, dx);
            const displacement = Math.sin(distance * 0.12 - now * 0.009) * 3.4 * influence;
            x += Math.cos(angle) * displacement;
            y += Math.sin(angle) * displacement;
            boost += influence * 0.3;
          }
        }

        const alpha = clamp(0.57 + cell.tone * 0.38 + boost * 0.25, 0.44, 1);
        context.fillStyle = colorWithAlpha(cell.rgb, alpha);
        context.fillText(cell.char, x, y, cellWidth * 1.06);
      }
    }

    context.restore();

    state.ripples = state.ripples.filter((ripple) => now - ripple.startedAt < 980);
    const shouldContinue = (
      !reducedMotion &&
      ((state.pointerActive && pointerFade > 0) || state.ripples.length > 0)
    );

    if (shouldContinue) {
      state.renderLoop = requestAnimationFrame(renderPreview);
    } else {
      state.renderLoop = 0;
    }
  }

  function requestPreviewFrame() {
    if (!state.renderLoop) {
      state.renderLoop = requestAnimationFrame(renderPreview);
    }
  }

  function setPointer(event) {
    const bounds = previewShell.getBoundingClientRect();
    state.pointerX = event.clientX - bounds.left;
    state.pointerY = event.clientY - bounds.top;
    state.pointerActive = true;
    state.pointerMovedAt = performance.now();
    requestPreviewFrame();
  }

  function resetControls() {
    columnsInput.value = String(defaults.columns);
    brightnessInput.value = String(defaults.brightness);
    contrastInput.value = String(defaults.contrast);
    charsetInput.value = defaults.charset;
    colorToggle.checked = defaults.color;
    backgroundToggle.checked = defaults.removeBackground;
    updateControlLabels();
    rebuildGrid({ resample: true });
  }

  function exportBaseName() {
    return (state.imageName || "ascii-art")
      .replace(/\.[^.]+$/, "")
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}._-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "ascii-art";
  }

  function browserDownload(content, extension) {
    const blob = new Blob([content], { type: extension === "html" ? "text/html;charset=utf-8" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${exportBaseName()}-ascii.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function exportArtwork(format) {
    if (!state.grid) {
      showToast("请先载入一张图片", true);
      return;
    }

    const isHtml = format === "html";
    const content = isHtml ? core.makeHtml(state.grid) : core.makeText(state.grid);
    const payload = {
      format,
      content,
      defaultName: `${exportBaseName()}-ascii`
    };

    try {
      if (!window.asciiDesktop) {
        browserDownload(content, format);
        showToast(`已生成 ${format.toUpperCase()} 文件`);
        return;
      }

      const result = await window.asciiDesktop.saveText(payload);
      if (result && result.canceled) {
        return;
      }
      if (result && result.filePath) {
        const finalName = result.filePath.split(/[\\/]/).pop();
        showToast(`已保存 ${finalName}`);
      }
    } catch (error) {
      showToast(`导出失败：${error.message || "未知错误"}`, true);
    }
  }

  const updateFromReusableSample = debounce(() => {
    rebuildGrid();
  }, 45);

  const updateFromResample = debounce(() => {
    rebuildGrid({ resample: true });
  }, 55);

  columnsInput.addEventListener("input", () => {
    updateControlLabels();
    updateFromResample();
  });
  brightnessInput.addEventListener("input", () => {
    updateControlLabels();
    updateFromReusableSample();
  });
  contrastInput.addEventListener("input", () => {
    updateControlLabels();
    updateFromReusableSample();
  });
  charsetInput.addEventListener("change", updateFromReusableSample);
  colorToggle.addEventListener("change", updateFromReusableSample);
  backgroundToggle.addEventListener("change", updateFromReusableSample);
  resetButton.addEventListener("click", resetControls);

  pickButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const [file] = fileInput.files;
    fileInput.value = "";
    if (file) {
      loadFile(file);
    }
  });

  sampleButton.addEventListener("click", async () => {
    try {
      await loadImage("./assets/frog-reference.png", "frog-reference.png");
      showToast("已恢复奶蛙示例");
    } catch (error) {
      showToast("奶蛙示例载入失败", true);
    }
  });

  exportHtmlButton.addEventListener("click", () => exportArtwork("html"));
  exportTxtButton.addEventListener("click", () => exportArtwork("txt"));

  previewShell.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") {
      setPointer(event);
    }
  }, { passive: true });

  previewShell.addEventListener("pointerdown", (event) => {
    setPointer(event);
    state.ripples.push({
      x: state.pointerX,
      y: state.pointerY,
      startedAt: performance.now()
    });
    if (state.ripples.length > 4) {
      state.ripples.shift();
    }
    requestPreviewFrame();
  }, { passive: true });

  previewShell.addEventListener("pointerleave", () => {
    state.pointerActive = false;
    requestPreviewFrame();
  });

  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    if (dragDepth > 0) {
      dragOverlay.classList.add("visible");
    }
  });
  window.addEventListener("dragover", (event) => {
    event.preventDefault();
  });
  window.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dragOverlay.classList.remove("visible");
    }
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dragOverlay.classList.remove("visible");
    const [file] = event.dataTransfer.files;
    if (file) {
      loadFile(file);
    }
  });

  state.resizeObserver = new ResizeObserver(() => {
    requestPreviewFrame();
  });
  state.resizeObserver.observe(previewShell);

  updateControlLabels();
  setBusy(true, "正在载入奶蛙示例");
  loadImage("./assets/frog-reference.png", "frog-reference.png").catch(() => {
    emptyState.hidden = false;
    setBusy(false);
    showToast("示例载入失败，请手动选择图片", true);
  });
})();
