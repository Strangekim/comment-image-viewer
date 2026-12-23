import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
  files: 'out/test/**/*.test.js',
  workspaceFolder: './test',
  launchArgs: ['--disable-extensions'],
  useInstallation: process.env.VSCODE_EXECUTABLE_PATH
    ? { fromPath: process.env.VSCODE_EXECUTABLE_PATH }
    : undefined,
  mocha: { timeout: 15000 }
});
