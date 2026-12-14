"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("asciiDesktop", {
  saveText(payload) {
    return ipcRenderer.invoke("dialog:save-text", payload);
  }
});
