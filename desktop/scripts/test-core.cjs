"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const core = require(path.resolve(__dirname, "..", "renderer", "ascii-core.js"));

const width = 8;
const height = 6;
const data = new Uint8ClampedArray(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4;
    data[index] = x * 28;
    data[index + 1] = y * 36;
    data[index + 2] = 40;
    data[index + 3] = 255;
  }
}

const grid = core.processImageData(
  { width, height, data },
  {
    charset: "detail",
    brightness: 0,
    contrast: 0,
    color: true,
    removeBackground: false
  }
);

assert.equal(grid.cols, width);
assert.equal(grid.rows, height);
assert.equal(grid.cells.length, width * height);

const text = core.makeText(grid);
const html = core.makeHtml(grid);

for (const character of grid.cells.map((cell) => cell.char).join("")) {
  assert.ok(character.charCodeAt(0) >= 32);
  assert.ok(character.charCodeAt(0) <= 127);
}

assert.match(text, /\r\n$/);
assert.match(html, /^<!doctype html>/);
assert.match(html, /<span style="color:#/);
assert.ok(html.includes("<i>"));
assert.ok((html.match(/<i>/g) || []).length >= text.replace(/\s/g, "").length);
assert.ok(!html.includes("</div>\n<div>"));
assert.ok(!html.includes("<script"));
assert.ok(html.includes("ASCII Art"));

console.log("ascii-core test passed");
