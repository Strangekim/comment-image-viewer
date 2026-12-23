import { defineConfig } from '@vscode/test-cli';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

let executable = process.env.VSCODE_EXECUTABLE_PATH;
if (!executable && process.platform === 'darwin') {
  const bin = dirname(await downloadAndUnzipVSCode());
  const plist = join(bin, '..', 'Info.plist');
  const name = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleExecutable', plist], { encoding: 'utf8' });
  executable = join(bin, name.trim());
}

export default defineConfig({
  files: 'out/test/**/*.test.js',
  workspaceFolder: './test',
  launchArgs: ['--disable-extensions'],
  useInstallation: executable ? { fromPath: executable } : undefined,
  mocha: { timeout: 15000 }
});
