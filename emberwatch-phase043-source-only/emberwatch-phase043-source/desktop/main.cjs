// Electron shell for the future Windows build. Not used by the web preview; see README.md.
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const saveFile = (slot) => {
  if (!/^[a-z0-9_-]+$/i.test(slot)) throw new Error("Invalid save slot");
  return path.join(app.getPath("userData"), "saves", `${slot}.json`);
};

ipcMain.handle("save:read", async (_e, slot) => fs.readFile(saveFile(slot), "utf8").catch(() => null));
ipcMain.handle("save:write", async (_e, slot, contents) => {
  const file = saveFile(slot);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(`${file}.tmp`, contents, "utf8");
  await fs.rename(`${file}.tmp`, file); // atomic: a crash never corrupts a save
});

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    autoHideMenuBar: true,
    backgroundColor: "#3f74b8",
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
});

app.on("window-all-closed", () => app.quit());
