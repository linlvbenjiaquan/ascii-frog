"use strict";

const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  protocol,
  session,
  shell
} = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const WEB_ROOT = path.join(__dirname, "renderer");
const APP_ROOT = path.join(__dirname);
const ORIGIN = "app://ascii-frog";
const isSmokeTest = process.env.ASCII_FROG_TEST === "1";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 920,
    minHeight: 640,
    show: false,
    backgroundColor: "#070b09",
    title: "ASCII Frog",
    icon: path.join(WEB_ROOT, "assets", "app-icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(APP_ROOT, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (!isSmokeTest) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) {
      event.preventDefault();
      if (/^https:\/\//i.test(url)) {
        shell.openExternal(url);
      }
    }
  });

  mainWindow.loadURL(`${ORIGIN}/index.html`);
}

function safeDefaultName(value) {
  const fallback = "ascii-art";
  const clean = String(value || fallback)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/[. ]+$/g, "")
    .slice(0, 120);
  return clean || fallback;
}

ipcMain.handle("dialog:save-text", async (event, payload) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const data = payload && typeof payload.content === "string" ? payload.content : "";
  if (!owner || !data || data.length > 40 * 1024 * 1024) {
    return { canceled: true, error: "invalid-export" };
  }

  const format = payload.format === "txt" ? "txt" : "html";
  const extension = format === "txt" ? "txt" : "html";
  const defaultName = `${safeDefaultName(payload.defaultName)}.${extension}`;
  const testSaveDirectory = process.env.ASCII_FROG_TEST_SAVE_DIR;
  let finalPath = "";

  if (testSaveDirectory) {
    await fs.mkdir(testSaveDirectory, { recursive: true });
    finalPath = path.join(testSaveDirectory, defaultName);
  } else {
    const result = await dialog.showSaveDialog(owner, {
      title: format === "txt" ? "导出纯 ASCII 文本" : "导出彩色 HTML",
      defaultPath: path.join(app.getPath("documents"), defaultName),
      filters: [
        {
          name: format === "txt" ? "ASCII text" : "Offline HTML",
          extensions: [extension]
        }
      ],
      properties: ["showOverwriteConfirmation", "createDirectory"]
    });

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    finalPath = path.extname(result.filePath)
      ? result.filePath
      : `${result.filePath}.${extension}`;
  }

  await fs.writeFile(finalPath, data, "utf8");
  return { canceled: false, filePath: finalPath };
});

app.on("second-instance", () => {
  if (!mainWindow) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
});

app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const requestUrl = new URL(request.url);
    const relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, "");
    const filePath = path.normalize(path.join(WEB_ROOT, relativePath));
    if (!filePath.startsWith(`${WEB_ROOT}${path.sep}`)) {
      return new Response("Forbidden", { status: 403 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  Menu.setApplicationMenu(null);
  createWindow();
});

app.on("window-all-closed", () => {
  app.quit();
});
