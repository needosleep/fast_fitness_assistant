import { spawn } from 'node:child_process';

const serverProc = spawn(process.execPath, ['server/index.mjs'], {
  stdio: 'inherit',
  env: process.env,
});

const viteBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const viteProc = spawn(viteBin, ['vite'], {
  stdio: 'inherit',
  env: process.env,
});

function shutdown(signal) {
  serverProc.kill(signal);
  viteProc.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

serverProc.on('exit', (code) => {
  if (code && code !== 0) {
    viteProc.kill('SIGTERM');
    process.exit(code);
  }
});

viteProc.on('exit', (code) => {
  serverProc.kill('SIGTERM');
  process.exit(code ?? 0);
});
