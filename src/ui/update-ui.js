const $ = (id) => document.getElementById(id);

// Keep the typed idea, so restarting for an update loses nothing.
$('prompt').value = localStorage.getItem('prompt') ?? '';
$('prompt').addEventListener('input', () => localStorage.setItem('prompt', $('prompt').value));

window.hvm.onUpdate((text) => { $('update-status').textContent = text; });
$('check').addEventListener('click', () => window.hvm.checkUpdates());
const { version, notes } = await window.hvm.updateInfo();
$('version').textContent = `Version ${version}`;
$('notes').textContent = notes;
