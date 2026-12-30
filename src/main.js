const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const TTS = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($env:HVM_VOICE) { $s.SelectVoice($env:HVM_VOICE) }
$s.Rate = [int]$env:HVM_RATE
$s.SetOutputToWaveFile($env:HVM_OUT)
$s.Speak([Console]::In.ReadToEnd())
$s.Dispose()`;

const VOICES = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo.Name }
$s.Dispose()`;

const powershell = (script) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];

async function voices() {
  const { stdout } = await promisify(execFile)('powershell.exe', powershell(VOICES), { windowsHide: true });
  return stdout.split(/\r?\n/).filter(Boolean);
}

async function speak(text, voice = '', rate = 0) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hvm-'));
  const out = path.join(dir, 'voice.wav');
  try {
    await new Promise((resolve, reject) => {
      const ps = spawn('powershell.exe', powershell(TTS), { env: { ...process.env, HVM_OUT: out, HVM_VOICE: String(voice), HVM_RATE: String(Math.max(-5, Math.min(5, Math.trunc(Number(rate)) || 0))) }, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
      ps.on('error', reject);
      ps.on('close', (code) => (code === 0 ? resolve() : reject(new Error('Windows could not create the narration.'))));
      ps.stdin.end(text, 'utf8');
    });
    return await fs.readFile(out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

app.whenReady().then(async () => {
  const smoke = process.argv.includes('--smoke');
  const win = new BrowserWindow({
    width: 1360, height: 820, minWidth: 1100, minHeight: 700, show: !smoke, autoHideMenuBar: true,
    backgroundColor: '#08356f', titleBarStyle: 'hidden', titleBarOverlay: { color: '#0b4a94', symbolColor: '#ffffff', height: 36 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
    try { return { value: await fn(...args) }; } catch (error) { return { error: error.message }; }
  });
  handle('speak', speak);
  handle('voices', voices);
  handle('free-space', async () => {
    const disk = await fs.statfs(app.getPath('videos'));
    return disk.bavail * disk.bsize;
  });
  handle('open-studio', () => shell.openExternal('https://github.com/hydrogen-studio'));
  handle('save', async (ext, video, thumb, subtitles) => {
    if (!['mp4', 'webm'].includes(ext)) throw new Error('Unknown video type.');
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: `video.${ext}`, filters: [{ name: 'Video', extensions: [ext] }] });
    if (!filePath) return null;
    await fs.writeFile(filePath, video);
    const base = filePath.replace(/\.\w+$/, '');
    await fs.writeFile(base + '.png', thumb);
    if (subtitles) await fs.writeFile(base + '.srt', String(subtitles), 'utf8');
    return filePath;
  });
  await win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (smoke) {
    try {
      const ready = await win.webContents.executeJavaScript('document.body.dataset.ready');
      if (ready !== 'yes') throw new Error('Screen script did not load.');
      const [voice] = await voices();
      if (!voice) throw new Error('No Windows voice found.');
      if ((await speak('Hello.', voice, 2)).length < 1000) throw new Error('Voice file is empty.');
      app.exit(0);
    } catch (error) { console.error(error.message); app.exit(1); }
  }
});
app.on('window-all-closed', () => app.quit());
