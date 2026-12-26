const { contextBridge, ipcRenderer } = require("electron");

// Matches the SaveBackend interface in src/game/platform/storage.ts
contextBridge.exposeInMainWorld("desktop", {
  saves: {
    read: (slot) => ipcRenderer.invoke("save:read", slot),
    write: (slot, contents) => ipcRenderer.invoke("save:write", slot, contents),
  },
});
