(function (root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.AsciiCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const CHARSETS = Object.freeze({
    detail: "@%#*+=-:. ",
    balanced: "@#&$%863!i1uazvno~;*^+-. ",
    minimal: "@#*+:. "
  });

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function averageColor(data, width, height, pointList) {
    let red = 0;
    let green = 0;
    let blue = 0;
    for (const [x, y] of pointList) {
      const index = (clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1)) * 4;
      red += data[index];
      green += data[index + 1];
      blue += data[index + 2];
    }
    const count = pointList.length || 1;
    return [red / count, green / count, blue / count];
  }

  function distance(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  function inspectBackground(data, width, height) {
    const corners = [
      averageColor(data, width, height, [[0, 0], [1, 0], [0, 1], [1, 1]]),
      averageColor(data, width, height, [[width - 1, 0], [width - 2, 0], [width - 1, 1], [width - 2, 1]]),
      averageColor(data, width, height, [[0, height - 1], [1, height - 1], [0, height - 2], [1, height - 2]]),
      averageColor(data, width, height, [[width - 1, height - 1], [width - 2, height - 1], [width - 1, height - 2], [width - 2, height - 2]])
    ];
    const mean = corners.reduce(
      (sum, color) => [sum[0] + color[0] / 4, sum[1] + color[1] / 4, sum[2] + color[2] / 4],
      [0, 0, 0]
    );
    const variation = Math.max(...corners.map((color) => distance(color, mean)));
    return {
      color: mean,
      uniform: variation < 34,
      variation
    };
  }

  function adjustTone(luminance, brightness, contrast) {
    const contrastFactor = 1 + clamp(contrast, -80, 80) / 80;
    return clamp((luminance - 0.5) * contrastFactor + 0.5 + brightness / 100, 0, 1);
  }

  function visibleColor(red, green, blue, tone, useColor) {
    if (!useColor) {
      return [224, 203, 103];
    }

    const sourceLuminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
    const lift = clamp((0.26 - sourceLuminance) / 0.26, 0, 1) * 0.32;
    const colorLift = (1 - tone) * 0.08;
    return [
      Math.round(red * (1 - lift) + 245 * lift),
      Math.round(green * (1 - lift) + 238 * lift),
      Math.round(blue * (1 - lift) + 205 * lift)
    ].map((value) => clamp(Math.round(value * (1 + colorLift)), 0, 255));
  }

  function toHex(color) {
    return `#${color.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }

  function processImageData(imageData, options = {}) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const charset = CHARSETS[options.charset] || CHARSETS.detail;
    const brightness = Number(options.brightness) || 0;
    const contrast = Number(options.contrast) || 0;
    const removeBackground = options.removeBackground !== false;
    const useColor = options.color !== false;
    const background = inspectBackground(data, width, height);
    const backgroundTolerance = clamp(Number(options.backgroundTolerance) || 54, 24, 96);
    const cells = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const sourceIndex = (y * width + x) * 4;
        const red = data[sourceIndex];
        const green = data[sourceIndex + 1];
        const blue = data[sourceIndex + 2];
        const alpha = data[sourceIndex + 3] / 255;
        const isBackground = (
          removeBackground &&
          background.uniform &&
          distance([red, green, blue], background.color) <= backgroundTolerance
        );

        if (alpha < 0.08 || isBackground) {
          cells.push({ char: " ", color: null, empty: true });
          continue;
        }

        const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
        const tone = adjustTone(luminance, brightness, contrast);
        const characterIndex = Math.min(
          charset.length - 1,
          Math.max(0, Math.round(tone * (charset.length - 1)))
        );
        const rgb = visibleColor(red, green, blue, tone, useColor);
        cells.push({
          char: charset[characterIndex],
          color: toHex(rgb),
          rgb,
          tone,
          empty: charset[characterIndex] === " "
        });
      }
    }

    return {
      cols: width,
      rows: height,
      cells,
      charset,
      background
    };
  }

  function textRows(grid) {
    const lines = [];
    for (let row = 0; row < grid.rows; row++) {
      let line = "";
      for (let column = 0; column < grid.cols; column++) {
        const cell = grid.cells[row * grid.cols + column];
        line += cell && !cell.empty ? cell.char : " ";
      }
      lines.push(line.replace(/\s+$/, ""));
    }
    while (lines.length && !lines[lines.length - 1]) {
      lines.pop();
    }
    return lines;
  }

  function makeText(grid, lineEnding = "\r\n") {
    return `${textRows(grid).join(lineEnding)}${lineEnding}`;
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function compactColor(hex) {
    const red = Math.round(parseInt(hex.slice(1, 3), 16) / 8) * 8;
    const green = Math.round(parseInt(hex.slice(3, 5), 16) / 8) * 8;
    const blue = Math.round(parseInt(hex.slice(5, 7), 16) / 8) * 8;
    return `#${[red, green, blue]
      .map((channel) => clamp(channel, 0, 255).toString(16).padStart(2, "0"))
      .join("")}`;
  }

  function htmlCells(text) {
    return Array.from(text)
      .map((character) => `<i>${escapeHtml(character)}</i>`)
      .join("");
  }

  function makeHtml(grid) {
    const rows = [];
    for (let row = 0; row < grid.rows; row++) {
      let line = "";
      let activeColor = null;
      let run = "";

      const flush = () => {
        if (!run) {
          return;
        }
        if (activeColor) {
          line += `<span style="color:${activeColor}">${htmlCells(run)}</span>`;
        } else {
          line += htmlCells(run);
        }
        run = "";
      };

      for (let column = 0; column < grid.cols; column++) {
        const cell = grid.cells[row * grid.cols + column];
        const character = cell && !cell.empty ? cell.char : " ";
        const color = cell && !cell.empty && cell.color ? compactColor(cell.color) : null;
        if (color !== activeColor) {
          flush();
          activeColor = color;
        }
        run += character;
      }
      flush();
      rows.push(`<div>${line.replace(/\s+$/, "")}</div>`);
    }

    while (rows.length && rows[rows.length - 1] === "<div></div>") {
      rows.pop();
    }

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="ASCII Frog">
<title>ASCII Art</title>
<style>
html,body{margin:0;min-height:100%;background:#050806;color:#e4cf63}
body{padding:28px;box-sizing:border-box}
.art{--cw:6.82px;--ch:11px;width:max-content;margin:0 auto;font:600 12px/11px "Cascadia Mono","Consolas","Courier New",monospace;text-shadow:0 0 7px currentColor;filter:saturate(.9)}
.art div{height:var(--ch);line-height:var(--ch);white-space:nowrap}
.art i{display:inline-block;width:var(--cw);height:var(--ch);overflow:hidden;font-style:normal;text-align:center;vertical-align:top}
@media print{body{background:#050806}.art{font-size:9px}}
</style>
</head>
<body>
<main class="art">
${rows.join("")}
</main>
</body>
</html>
`;
  }

  return {
    CHARSETS,
    processImageData,
    makeText,
    makeHtml,
    textRows
  };
});
