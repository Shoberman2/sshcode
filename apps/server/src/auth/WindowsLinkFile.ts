// @effect-diagnostics nodeBuiltinImport:off -- Windows PowerShell exposes NTFS access rules absent from Node's chmod.
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Use the fixed system executable, pass the path as data and never pass credential contents.
// Create with a protected ACL before any private bytes are written.
const program = String.raw`
$ErrorActionPreference = 'Stop'
$p = $env:SSHCODE_LINK_FILE
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
if ($env:SSHCODE_LINK_CREATE -eq '1') {
  $acl = [System.Security.AccessControl.FileSecurity]::new()
  $acl.SetOwner($sid)
  $acl.SetAccessRuleProtection($true, $false)
  $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'Allow'))
  $stream = [System.IO.FileStream]::new($p, [IO.FileMode]::CreateNew,
    [System.Security.AccessControl.FileSystemRights]::FullControl, [IO.FileShare]::None,
    4096, [IO.FileOptions]::None, $acl)
  $stream.Dispose()
}
if ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected link' }
$acl = [IO.File]::GetAccessControl($p)
$rules = $acl.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier])
if (!$acl.AreAccessRulesProtected -or $acl.GetOwner($sid.GetType()).Value -ne $sid.Value -or
    $rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $sid.Value -or
    $rules[0].AccessControlType -ne 'Allow') { throw 'Expected owner-only file' }
`;

export async function windowsLinkFile(path: string, mode: "create" | "verify") {
  const root = process.env.SystemRoot;
  if (!root) throw new Error("Missing Windows system directory");
  await run(join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoProfile", "-NonInteractive", "-Command", program], {
      env: { SystemRoot: root, SSHCODE_LINK_FILE: path, SSHCODE_LINK_CREATE: mode === "create" ? "1" : "0" },
      windowsHide: true,
      timeout: 10000,
    });
}
