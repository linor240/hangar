const fs = require('fs');
const { execFileSync, execFile } = require('child_process');

function exists(p) {
  try { fs.accessSync(p); return true; } catch { return false; }
}

function readText(p) {
  return fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
}

function readReg(key, value) {
  try {
    const out = execFileSync('reg', ['query', key, '/v', value], { encoding: 'utf8', windowsHide: true });
    const m = new RegExp(`${value}\\s+REG_\\w+\\s+(.*)`).exec(out);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

function powershell(script) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout) => resolve(err ? '' : stdout));
  });
}

module.exports = { exists, readText, readReg, powershell };
