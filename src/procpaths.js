// Liste des exécutables en cours, compatible anti-triche.
//
// Get-Process (PowerShell 5.1) lit le chemin via MainModule, ce qui ouvre chaque processus
// avec un droit de LECTURE MÉMOIRE (PROCESS_VM_READ) — exactement ce que surveillent
// Vanguard, EAC ou BattlEye. Ici on fait comme le Gestionnaire des tâches :
//   1. la liste des PID vient du système, sans ouvrir aucun processus ;
//   2. chaque processus est ouvert avec PROCESS_QUERY_LIMITED_INFORMATION (0x1000) seulement,
//      le niveau minimal, qui ne permet ni de lire ni d'écrire la mémoire ;
//   3. QueryFullProcessImageName donne le chemin, puis le handle est refermé aussitôt.
const TYPE = `
using System;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class HangarProc {
  const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(IntPtr h, uint flags, StringBuilder name, ref uint size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static string Paths(string[] names) {
    var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    var filter = names == null || names.Length == 0 ? null : new HashSet<string>(names, StringComparer.OrdinalIgnoreCase);
    foreach (var p in Process.GetProcesses()) {
      try {
        if (p.Id <= 4) continue;
        if (filter != null && !filter.Contains(p.ProcessName)) continue;
        IntPtr h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, p.Id);
        if (h == IntPtr.Zero) continue;
        try {
          var sb = new StringBuilder(1024);
          uint size = (uint)sb.Capacity;
          if (QueryFullProcessImageNameW(h, 0, sb, ref size)) seen.Add(sb.ToString());
        } finally { CloseHandle(h); }
      } catch { } finally { p.Dispose(); }
    }
    return string.Join("|", seen);
  }
}`;

// Script PowerShell : charge le type une fois, puis exécute `body`
function script(body) {
  return `$ErrorActionPreference='SilentlyContinue'; Add-Type -TypeDefinition @'\n${TYPE}\n'@; ${body}`;
}

// -EncodedCommand évite tout souci de guillemets et de retours à la ligne
function args(body) {
  return ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script(body), 'utf16le').toString('base64')];
}

module.exports = { script, args };
