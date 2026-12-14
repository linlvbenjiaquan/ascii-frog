"use strict";

const path = require("node:path");
const packager = require("@electron/packager");

async function main() {
  const appDirectory = path.resolve(__dirname, "..");
  const output = path.resolve(appDirectory, "release");

  const paths = await packager({
    dir: appDirectory,
    name: "ASCII Frog",
    platform: "win32",
    arch: "x64",
    out: output,
    overwrite: true,
    asar: true,
    icon: path.join(appDirectory, "renderer", "assets", "app-icon.ico"),
    ignore: [
      /^\/release(?:$|\/)/,
      /^\/node_modules(?:$|\/)/
    ]
  });

  console.log(paths);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
