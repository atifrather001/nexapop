// The installer file name in a Nexapop release, as set by "artifactName" in package.json.
// Change both together, or Check for Updates won't find the file (tests/updates.test.ts checks this).
export function installerName(version: string, platform: string): string | null {
  return platform === "win32" ? `Nexapop-Setup-${version}.exe` : null; // Windows only
}
