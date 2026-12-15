// Starts the backend, the page server and the desktop shell. Usage: npm run desktop
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const servers = spawn(process.execPath, [path.join(__dirname, 'dev.cjs')], {
  cwd: root, stdio: 'inherit', env: { ...process.env, KAIRA_DESKTOP: '1' },
});
let shell = null;

function stop(code = 0) {
  servers.kill('SIGTERM');
  if (shell) shell.kill('SIGTERM');
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

function waitFor(url, done) {
  http.get(url, (res) => { res.resume(); done(); }).on('error', () => setTimeout(() => waitFor(url, done), 500));
}

waitFor('http://localhost:5173/', () => {
  shell = spawn(require('electron'), [path.join(root, 'frontend', 'desktop', 'main.cjs')], { cwd: root, stdio: 'inherit' });
  shell.on('exit', () => stop());
});
