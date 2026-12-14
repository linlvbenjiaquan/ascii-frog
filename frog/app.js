(() => {
  "use strict";

  const mapData = window.FROG_ASCII;
  const canvas = document.querySelector("#ascii-canvas");
  const context = canvas.getContext("2d", { alpha: true });

  if (!mapData || !context) {
    return;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const typeGlyphs = {
    1: [".", ",", ":", ";", "+", "*"],
    2: [".", ":", "+", "=", "*", "#", "%", "@"],
    3: [".", ":", "+", "=", "*", "#", "%"],
    4: [":", "+", "*", "#", "%", "@", "&"],
    5: ["*", "#", "%"],
    6: [".", ":", ";", "+"]
  };
  const typeColors = {
    1: [[118, 111, 73], [236, 214, 127]],
    2: [[149, 108, 22], [255, 229, 94]],
    3: [[181, 139, 72], [255, 225, 154]],
    4: [[52, 45, 19], [153, 122, 50]],
    5: [[91, 171, 104], [226, 255, 181]],
    6: [[2, 4, 3], [24, 28, 18]]
  };
  const ambientGlyphs = [..."01{}[]<>/\\|+=~:;"];
  const cells = [];
  const particles = [];
  const ripples = [];
  const pointer = {
    x: 0,
    y: 0,
    active: false,
    lastMoved: 0
  };

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let cellWidth = 0;
  let cellHeight = 0;
  let fontSize = 0;
  let mapLeft = 0;
  let mapTop = 0;
  let startedAt = performance.now();
  let previousFrame = startedAt;
  let animationFrame = 0;
  let pageVisible = true;

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function easeOutCubic(value) {
    return 1 - Math.pow(1 - value, 3);
  }

  function hash2D(x, y, seed = 0) {
    let value = Math.imul(x + 1013 + seed, 374761393);
    value = Math.imul(value ^ (y + 971), 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  }

  function parseMap() {
    cells.length = 0;

    mapData.map.forEach((row, rowIndex) => {
      for (let column = 0; column < mapData.cols; column++) {
        const type = row[column * 3];
        const coverageCode = row[column * 3 + 1];
        const toneCode = row[column * 3 + 2];
        if (!typeGlyphs[type] || coverageCode === "0") {
          continue;
        }

        const coverage = parseInt(coverageCode, 16) / 15;
        const sourceTone = parseInt(toneCode, 16) / 15;
        const centerX = (column + 0.5) / mapData.cols - 0.5;
        const centerY = (rowIndex + 0.5) / mapData.rows - 0.5;
        const radialDistance = Math.hypot(centerX * 1.15, centerY);

        cells.push({
          row: rowIndex,
          column,
          type,
          coverage,
          brightness: type === "5" ? 0.92 : 0.18 + sourceTone * 0.82,
          delay: radialDistance * 0.22 + hash2D(column, rowIndex, 17) * 0.2,
          seed: hash2D(column, rowIndex, 43),
          driftX: (hash2D(column, rowIndex, 91) - 0.5) * 54,
          driftY: (hash2D(column, rowIndex, 137) - 0.5) * 82
        });
      }
    });
  }

  function createParticles() {
    const count = reducedMotion ? 90 : 260;
    particles.length = 0;

    for (let index = 0; index < count; index++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.002 + Math.random() * 0.007,
        drift: -0.0018 + Math.random() * 0.0036,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.035 + Math.random() * 0.11,
        size: 0.65 + Math.random() * 0.65,
        glyph: ambientGlyphs[Math.floor(Math.random() * ambientGlyphs.length)]
      });
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 1.8);

    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const horizontalSpace = width < 640 ? 0.94 : 0.68;
    const verticalSpace = width < 640 ? 0.83 : 0.9;
    const fitFontByWidth = width * horizontalSpace / (mapData.cols * 0.62);
    const fitFontByHeight = height * verticalSpace / mapData.rows;
    fontSize = Math.max(4.2, Math.min(15.5, Math.min(fitFontByWidth, fitFontByHeight)));
    cellHeight = fontSize;
    cellWidth = fontSize * 0.62;
    mapLeft = (width - mapData.cols * cellWidth) / 2;
    mapTop = (height - mapData.rows * cellHeight) / 2;

    context.font = `600 ${fontSize.toFixed(2)}px "Cascadia Mono", "Consolas", "SFMono-Regular", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
  }

  function colorFor(type, brightness, boost) {
    const colors = typeColors[type] || typeColors[1];
    const start = colors[0];
    const end = colors[1];
    const amount = clamp(brightness + boost, 0, 1);
    const red = Math.round(start[0] + (end[0] - start[0]) * amount);
    const green = Math.round(start[1] + (end[1] - start[1]) * amount);
    const blue = Math.round(start[2] + (end[2] - start[2]) * amount);
    return [red, green, blue];
  }

  function drawBackdrop(now, elapsed) {
    context.clearRect(0, 0, width, height);

    const background = context.createRadialGradient(
      width * 0.5,
      height * 0.43,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    background.addColorStop(0, "#111912");
    background.addColorStop(0.31, "#080d09");
    background.addColorStop(0.7, "#030605");
    background.addColorStop(1, "#010202");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);

    context.save();
    context.font = '500 11px "Cascadia Mono", "Consolas", monospace';
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (const particle of particles) {
      const motion = reducedMotion ? 0 : now * particle.speed;
      const x = ((particle.x + now * particle.drift * 0.00008) % 1 + 1) % 1;
      const y = ((particle.y + motion) % 1 + 1) % 1;
      const shimmer = 0.65 + Math.sin(now * 0.0012 + particle.phase) * 0.35;

      context.fillStyle = `rgba(117, 147, 123, ${particle.alpha * shimmer})`;
      context.fillText(
        particle.glyph,
        x * width,
        y * height,
        particle.size * 12
      );
    }

    context.restore();

    const pulse = reducedMotion ? 0 : Math.sin(elapsed * 0.00082) * 0.018;
    const glow = context.createRadialGradient(
      width * 0.5,
      height * 0.48,
      0,
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * (0.36 + pulse)
    );
    glow.addColorStop(0, "rgba(226, 188, 55, 0.062)");
    glow.addColorStop(0.48, "rgba(156, 145, 48, 0.02)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  }

  function rippleOffset(x, y, elapsed) {
    let offsetX = 0;
    let offsetY = 0;
    let energy = 0;

    for (const ripple of ripples) {
      const age = elapsed - ripple.startedAt;
      if (age < 0 || age > 1050) {
        continue;
      }

      const distance = Math.hypot(x - ripple.x, y - ripple.y);
      const radius = age * 0.52;
      const ring = Math.exp(-Math.pow((distance - radius) / 54, 2));
      const wave = Math.sin(distance * 0.1 - age * 0.018) * ring * (1 - age / 1050);
      const angle = Math.atan2(y - ripple.y, x - ripple.x);

      offsetX += Math.cos(angle) * wave * 9;
      offsetY += Math.sin(angle) * wave * 7;
      energy += ring * (1 - age / 1050) * 0.35;
    }

    return { offsetX, offsetY, energy };
  }

  function drawFrog(now, elapsed) {
    const revealSeconds = reducedMotion ? 0.12 : 0.78;
    const frameBucket = Math.floor(now / 155);
    const pointerFade = clamp(1 - (now - pointer.lastMoved) / 1800, 0, 1);
    const pointerStrength = pointer.active ? pointerFade : 0;
    const breathe = reducedMotion ? 0 : Math.sin(elapsed * 0.00092) * 0.38;

    context.save();
    context.font = `600 ${fontSize.toFixed(2)}px "Cascadia Mono", "Consolas", "SFMono-Regular", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (const cell of cells) {
      const revealProgress = clamp((elapsed / 1000 - cell.delay) / revealSeconds, 0, 1);
      if (revealProgress <= 0) {
        continue;
      }

      const baseX = mapLeft + (cell.column + 0.5) * cellWidth;
      const baseY = mapTop + (cell.row + 0.5) * cellHeight;
      const settled = 0.24 + easeOutCubic(revealProgress) * 0.76;
      const idleWave = reducedMotion
        ? 0
        : Math.sin(elapsed * 0.00115 + cell.column * 0.12 + cell.row * 0.08) * 0.26;
      const breathShift = breathe * (0.34 + cell.row / mapData.rows * 0.66);

      let x = baseX + (1 - settled) * cell.driftX;
      let y = baseY + (1 - settled) * cell.driftY + idleWave + breathShift;
      let waveEnergy = 0;

      if (pointerStrength > 0.01) {
        const dx = baseX - pointer.x;
        const dy = baseY - pointer.y;
        const distance = Math.hypot(dx, dy);
        const influence = Math.exp(-distance / 146) * pointerStrength;

        if (influence > 0.008) {
          const angle = Math.atan2(dy, dx);
          const displacement = Math.sin(distance * 0.115 - elapsed * 0.008) * 5.2 * influence;
          x += Math.cos(angle) * displacement;
          y += Math.sin(angle) * displacement;
          waveEnergy += influence * 0.42;
        }
      }

      const ripple = rippleOffset(baseX, baseY, elapsed);
      x += ripple.offsetX * settled;
      y += ripple.offsetY * settled;
      waveEnergy += ripple.energy;

      const glyphs = typeGlyphs[cell.type];
      const glyphIndex = (
        Math.floor(cell.seed * glyphs.length) +
        (hash2D(cell.column, cell.row, frameBucket) > 0.91 ? frameBucket : 0)
      ) % glyphs.length;
      const [red, green, blue] = colorFor(cell.type, cell.brightness, waveEnergy);
      const baseAlpha = 0.38 + cell.coverage * 0.6 + (cell.type === "5" ? 0.12 : 0);
      const alpha = clamp(baseAlpha * settled + waveEnergy * 0.35, 0, 1);

      context.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
      context.fillText(glyphs[glyphIndex], x, y, cellWidth * 1.08);
    }

    context.restore();
  }

  function render(now) {
    const elapsed = now - startedAt;
    const delta = Math.min(64, now - previousFrame);
    previousFrame = now;

    if (pageVisible) {
      for (const particle of particles) {
        if (!reducedMotion) {
          particle.phase += delta * 0.00018;
        }
      }

      while (ripples.length && elapsed - ripples[0].startedAt > 1050) {
        ripples.shift();
      }

      drawBackdrop(now, elapsed);
      drawFrog(now, elapsed);
    }

    animationFrame = requestAnimationFrame(render);
  }

  function setPointer(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = event.pointerType !== "mouse" || event.buttons > 0 || width < 640;
    pointer.lastMoved = performance.now();
  }

  canvas.addEventListener("pointermove", (event) => {
    setPointer(event);
  }, { passive: true });

  canvas.addEventListener("pointerdown", (event) => {
    setPointer(event);
    ripples.push({
      x: event.clientX,
      y: event.clientY,
      startedAt: performance.now() - startedAt
    });

    if (ripples.length > 3) {
      ripples.shift();
    }
  }, { passive: true });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  document.addEventListener("visibilitychange", () => {
    pageVisible = !document.hidden;
    if (pageVisible) {
      previousFrame = performance.now();
    }
  });

  window.addEventListener("resize", () => {
    resize();
  }, { passive: true });

  parseMap();
  createParticles();
  resize();
  startedAt = performance.now();
  previousFrame = startedAt;
  animationFrame = requestAnimationFrame(render);

  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(animationFrame);
  }, { once: true });
})();
