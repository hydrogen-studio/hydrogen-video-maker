const { app, ipcMain, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs/promises');
const path = require('node:path');

let win, manual = false, asked = false;

const tell = (text) => win && !win.isDestroyed() && win.webContents.send('update-status', text);
// The Make button is disabled while a video is being made or saved.
const busy = () => win.webContents.executeJavaScript("document.getElementById('make').disabled");
const fail = () => { if (manual) tell('Could not check for updates. Check your internet connection and try again.'); manual = false; };

function check(byUser) {
  if (!app.isPackaged) { if (byUser) tell('Updates work in the installed app only.'); return; }
  manual = manual || byUser;
  if (byUser) tell('Checking for updates...');
  autoUpdater.checkForUpdates()?.catch(fail);
}

async function offer(info) {
  if (asked || !win || win.isDestroyed()) return;
  if (await busy()) { setTimeout(() => offer(info), 15000); return; }
  if (asked) return;
  asked = true;
  const { response } = await dialog.showMessageBox(win, {
    type: 'info', buttons: ['Restart now', 'Later'], defaultId: 1, cancelId: 1,
    message: `Version ${info.version} is ready.`,
    detail: 'If you choose Later, it installs when you close the app.'
  });
  if (response === 0 && !(await busy())) autoUpdater.quitAndInstall();
}

ipcMain.handle('update-info', async () => ({
  version: app.getVersion(),
  notes: await fs.readFile(path.join(app.getAppPath(), 'CHANGELOG.md'), 'utf8')
}));
ipcMain.handle('update-check', () => check(true));

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on('update-available', (info) => tell(`Downloading version ${info.version}...`));
autoUpdater.on('download-progress', (p) => tell(`Downloading update: ${Math.round(p.percent)}%`));
autoUpdater.on('update-not-available', () => { if (manual) tell('You have the latest version.'); manual = false; });
autoUpdater.on('update-downloaded', (info) => { manual = false; tell(`Version ${info.version} is ready to install.`); offer(info); });
autoUpdater.on('error', fail);

app.on('browser-window-created', (_event, created) => {
  win = created;
  win.webContents.once('did-finish-load', () => check(false));
});
setInterval(() => check(false), 60 * 60 * 1000);
