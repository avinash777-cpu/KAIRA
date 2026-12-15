// Dev runner: starts the backend and frontend together with a single command.
// Usage: node backend/scripts/dev.cjs   (wired to "npm run dev" in package.json)
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '..', '..');
const BACKEND_PORT = 8787;
const FRONTEND_PORT = 5173;

let backend = null;
let frontend = null;
let shuttingDown = false;

function log(prefix, data) {
  const text = String(data);
  for (const line of text.split('\n').filter(Boolean)) {
    process.stdout.write(`[${prefix}] ${line}\n`);
  }
}

function spawnBackend() {
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  backend = spawn(cmd, ['tsx', 'backend/server.ts'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(BACKEND_PORT) },
  });
  backend.stdout.on('data', (d) => log('backend', d));
  backend.stderr.on('data', (d) => log('backend', d));
  backend.on('error', (err) => {
    if (shuttingDown) return;
    process.stdout.write(`[backend] spawn error: ${err.message}\n`);
  });
  backend.on('exit', (code, signal) => {
    if (shuttingDown) return;
    if (code !== null && code !== 0) {
      process.stdout.write(`[backend] exited with code ${code} (signal ${signal})\n`);
    }
    // Do not auto-restart; the user should restart npm run dev.
  });
  return backend;
}

function spawnFrontend() {
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  frontend = spawn(cmd, ['vite', 'frontend', '--port', String(FRONTEND_PORT), ...(process.env.KAIRA_DESKTOP ? ['--open', 'false', '--strictPort'] : [])], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  frontend.stdout.on('data', (d) => log('vite', d));
  frontend.stderr.on('data', (d) => log('vite', d));
  frontend.on('error', (err) => {
    if (shuttingDown) return;
    process.stdout.write(`[vite] spawn error: ${err.message}\n`);
  });
  frontend.on('exit', (code, signal) => {
    if (shuttingDown) return;
    if (code !== null && code !== 0) {
      process.stdout.write(`[vite] exited with code ${code} (signal ${signal})\n`);
    }
  });
  return frontend;
}

function stop() {
  shuttingDown = true;
  if (frontend) {
    try { frontend.kill('SIGTERM'); } catch { /* ignore */ }
  }
  if (backend) {
    try { backend.kill('SIGTERM'); } catch { /* ignore */ }
  }
}

process.on('SIGINT', () => {
  process.stdout.write('\n[dev] shutting down...\n');
  stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stop();
  process.exit(0);
});

// The speech model is not in Git, so a pull cannot move it: bring it across once.
const oldModels = path.join(root, 'public', 'models');
const newModels = path.join(root, 'frontend', 'public', 'models');
if (fs.existsSync(oldModels) && !fs.existsSync(newModels)) {
  fs.mkdirSync(path.dirname(newModels), { recursive: true });
  fs.renameSync(oldModels, newModels);
  try { fs.rmdirSync(path.join(root, 'public')); } catch { /* not empty: leave it */ }
  process.stdout.write('[dev] moved public/models to frontend/public/models\n');
}

// Start backend first, then frontend once the backend is up.
spawnBackend();
spawnFrontend();

process.stdout.write(`[dev] backend: http://127.0.0.1:${BACKEND_PORT}\n`);
process.stdout.write(`[dev] frontend: http://localhost:${FRONTEND_PORT}\n`);
