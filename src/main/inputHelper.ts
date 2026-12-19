/* Nexapop - persistent PowerShell helper for synthesizing input (Windows only).
   Keeps one powershell.exe alive so each command costs milliseconds, not a process spawn. */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

const BOOTSTRAP = `
$ErrorActionPreference = 'Stop'
Add-Type -Namespace Nexapop -Name Native -MemberDefinition @'
[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
[DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
'@
# Low-level mouse hook: swallows Ctrl+Right-click system-wide and reports TRIGGER on stdout.
# Windows silently removes a low-level hook whose callback is ever too slow (LowLevelHooksTimeout),
# and can drop it after sleep / lock. So the callback only flips a flag (a separate thread does the
# stdout write), and the hook is re-installed every 10 seconds and on request ('rehook').
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;
namespace Nexapop {
  public static class Hook {
    delegate IntPtr LowLevelMouseProc(int nCode, IntPtr wParam, IntPtr lParam);
    delegate void TimerProc(IntPtr hwnd, uint msg, UIntPtr id, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int idHook, LowLevelMouseProc lpfn, IntPtr hMod, uint dwThreadId);
    [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr hhk);
    [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vKey);
    [DllImport("user32.dll")] static extern bool GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);
    [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG lpMsg);
    [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG lpMsg);
    [DllImport("user32.dll")] static extern bool PostThreadMessage(uint idThread, uint Msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] static extern UIntPtr SetTimer(IntPtr hWnd, UIntPtr nIDEvent, uint uElapse, IntPtr lpTimerFunc);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string name);
    [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
    const int WH_MOUSE_LL = 14, WM_RBUTTONDOWN = 0x0204, WM_RBUTTONUP = 0x0205, VK_CONTROL = 0x11;
    const uint WM_TIMER = 0x0113, WM_APP_REHOOK = 0x8001;
    static LowLevelMouseProc proc = Callback;
    static IntPtr hook = IntPtr.Zero;
    static bool armed = false;
    static int pending = 0;
    static uint hookThread = 0;
    static readonly AutoResetEvent signal = new AutoResetEvent(false);
    public static void Start() {
      var t = new Thread(Run); t.IsBackground = true; t.Start();
      var w = new Thread(Writer); w.IsBackground = true; w.Start();
    }
    public static void Rehook() { if (hookThread != 0) PostThreadMessage(hookThread, WM_APP_REHOOK, IntPtr.Zero, IntPtr.Zero); }
    static void Install() {
      IntPtr fresh = SetWindowsHookEx(WH_MOUSE_LL, proc, GetModuleHandle(null), 0);
      if (fresh == IntPtr.Zero) return; // keep the old one rather than none
      IntPtr old = hook; hook = fresh;
      if (old != IntPtr.Zero) UnhookWindowsHookEx(old);
    }
    static void Run() {
      hookThread = GetCurrentThreadId();
      Install();
      SetTimer(IntPtr.Zero, UIntPtr.Zero, 10000, IntPtr.Zero);
      MSG m;
      while (GetMessage(out m, IntPtr.Zero, 0, 0)) {
        if (m.hwnd == IntPtr.Zero && (m.message == WM_TIMER || m.message == WM_APP_REHOOK)) { Install(); continue; }
        TranslateMessage(ref m); DispatchMessage(ref m);
      }
    }
    static void Writer() {
      while (true) {
        signal.WaitOne();
        while (Interlocked.Exchange(ref pending, 0) > 0) {
          try { lock (Console.Out) { Console.Out.WriteLine("TRIGGER"); Console.Out.Flush(); } } catch { }
        }
      }
    }
    static IntPtr Callback(int nCode, IntPtr wParam, IntPtr lParam) {
      if (nCode >= 0) {
        int msg = (int)wParam;
        if (msg == WM_RBUTTONDOWN && (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0) { armed = true; return (IntPtr)1; }
        if (msg == WM_RBUTTONUP && armed) {
          armed = false;
          Interlocked.Exchange(ref pending, 1);
          signal.Set();
          return (IntPtr)1;
        }
        if (msg == WM_RBUTTONUP) armed = false;
      }
      return CallNextHookEx(hook, nCode, wParam, lParam);
    }
  }
}
'@
[Nexapop.Hook]::Start()

function Key([byte]$vk, [bool]$up) { [Nexapop.Native]::keybd_event($vk, 0, ($(if ($up) { 2 } else { 0 })), [UIntPtr]::Zero) }
function Press([byte]$vk) { Key $vk $false; Start-Sleep -Milliseconds 15; Key $vk $true }
function Copy-Sel { Key 0x11 $false; Start-Sleep -Milliseconds 20; Press 0x43; Start-Sleep -Milliseconds 20; Key 0x11 $true }
function DblClick { [Nexapop.Native]::mouse_event(2,0,0,0,[UIntPtr]::Zero); [Nexapop.Native]::mouse_event(4,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [Nexapop.Native]::mouse_event(2,0,0,0,[UIntPtr]::Zero); [Nexapop.Native]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
[Console]::Out.WriteLine('READY')
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  try {
    switch ($line.Trim()) {
      'esc'      { Press 0x1B }
      'ctrlup'   { Key 0x11 $true; Key 0x10 $true; Key 0x12 $true }
      'copy'     { Copy-Sel }
      'dblclick' { DblClick }
      'rehook'   { [Nexapop.Hook]::Rehook() }
      'ping'     { }
    }
    [System.Threading.Monitor]::Enter([Console]::Out); try { [Console]::Out.WriteLine('OK'); [Console]::Out.Flush() } finally { [System.Threading.Monitor]::Exit([Console]::Out) }
  } catch { [Console]::Out.WriteLine('ERR ' + $_.Exception.Message) }
}
`;

type Command = "esc" | "ctrlup" | "copy" | "dblclick" | "ping" | "rehook";
const COMMAND_TIMEOUT_MS = 3000;
const WATCHDOG_MS = 20000;

export class InputHelper {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private queue: Array<(line: string) => void> = [];
  private ready: Promise<void> | null = null;
  private stopped = false;
  private restartTimer: NodeJS.Timeout | null = null;
  private watchdog: NodeJS.Timeout | null = null;
  private failures = 0;
  /** Called when the user Ctrl+Right-clicks anywhere (the click itself is swallowed). */
  onTrigger: (() => void) | null = null;

  start(): Promise<void> {
    if (this.ready) return this.ready;
    this.stopped = false;
    this.ready = new Promise<void>((resolve, reject) => {
      if (process.platform !== "win32") return reject(new Error("InputHelper is Windows-only"));
      const encoded = Buffer.from(BOOTSTRAP, "utf16le").toString("base64");
      const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      this.proc = p;
      let buf = "";
      let readyFired = false;
      p.stdout.setEncoding("utf8");
      p.stdout.on("data", (chunk: string) => {
        buf += chunk;
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).replace(/\r$/, "");
          buf = buf.slice(i + 1);
          if (!readyFired && line === "READY") { readyFired = true; this.failures = 0; resolve(); continue; }
          if (line === "TRIGGER") { this.onTrigger?.(); continue; }
          const cb = this.queue.shift();
          cb?.(line);
        }
      });
      p.stderr.on("data", (d) => {
        const msg = String(d).trim();
        if (!msg || msg.startsWith("#< CLIXML") || msg.includes("<Objs")) return; // PowerShell stream noise
        console.error("[Nexapop] input helper:", msg);
      });
      p.stdin.on("error", () => { /* helper went away; the exit handler restarts it */ });
      p.on("exit", (code) => {
        console.warn("[Nexapop] input helper exited", code);
        if (this.proc === p) {
          this.proc = null;
          this.ready = null;
        }
        // fail anything still waiting so callers (and the popup's busy flag) never hang
        const waiting = this.queue.splice(0);
        for (const cb of waiting) cb("ERR helper exited");
        if (!readyFired) reject(new Error(`input helper exited with ${code}`));
        this.scheduleRestart();
      });
    });
    this.startWatchdog();
    return this.ready;
  }

  /** Bring the helper back automatically (Ctrl+Right-click must keep working without a relaunch). */
  private scheduleRestart(): void {
    if (this.stopped || this.restartTimer) return;
    this.failures++;
    const delay = Math.min(30000, 1000 * 2 ** Math.min(this.failures - 1, 5));
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (this.stopped || this.proc) return;
      this.start()
        .then(() => console.log("[Nexapop] Ctrl+Right-click hook restarted"))
        .catch((err) => console.error("[Nexapop] input helper restart failed:", err));
    }, delay);
  }

  /** Every 20s check the helper still answers; if it is stuck, kill it so it restarts. */
  private startWatchdog(): void {
    if (this.watchdog) return;
    this.watchdog = setInterval(() => {
      if (this.stopped || !this.proc) return;
      this.run("ping").catch(() => {
        console.warn("[Nexapop] input helper not responding; restarting it");
        this.proc?.kill();
      });
    }, WATCHDOG_MS);
    this.watchdog.unref?.();
  }

  /** Re-install the mouse hook now (after resume from sleep / unlocking the screen). */
  rehook(): void {
    if (this.proc) this.run("rehook").catch(() => { /* watchdog handles a dead helper */ });
  }

  async run(cmd: Command): Promise<void> {
    await this.start();
    const p = this.proc;
    if (!p) throw new Error("input helper not running");
    return new Promise<void>((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        // drop our slot so later replies stay matched, then let the watchdog/exit path recover
        const idx = this.queue.indexOf(cb);
        if (idx >= 0) this.queue.splice(idx, 1);
        reject(new Error(`input helper timed out on "${cmd}"`));
        p.kill();
      }, COMMAND_TIMEOUT_MS);
      const cb = (line: string) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        line.startsWith("OK") ? resolve() : reject(new Error(line));
      };
      this.queue.push(cb);
      p.stdin.write(cmd + "\n");
    });
  }

  stop(): void {
    this.stopped = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    if (this.watchdog) clearInterval(this.watchdog);
    this.restartTimer = null;
    this.watchdog = null;
    this.proc?.kill();
    this.proc = null;
    this.ready = null;
  }
}
