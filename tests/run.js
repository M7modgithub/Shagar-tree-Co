/* Shagar Tree Co. — test orchestrator.
   Starts a throwaway server (random port + temp data dir) for each suite, so
   tests never touch the real data/ folder and suites don't share state. */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const suites = args.length ? args : ['qa.js', 'admin.js', 'accounts.js'];

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/catalog', timeout: 1000 }, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() > deadline) reject(new Error('Server did not start within ' + timeoutMs + 'ms'));
      else setTimeout(tryOnce, 120);
    };
    tryOnce();
  });
}

async function runSuite(name) {
  if (!fs.existsSync(path.join(__dirname, name))) {
    console.error('Unknown suite: ' + name);
    return false;
  }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shagar-test-'));
  const port = await freePort();
  const logFile = path.join(os.tmpdir(), 'shagar-test-log-' + port + '.log');
  try { fs.writeFileSync(logFile, ''); } catch (err) { /* ignore */ }
  const server = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(port), SHAGAR_DATA_DIR: dataDir }),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  const tee = (d) => {
    log += d;
    try { fs.appendFileSync(logFile, d); } catch (err) { /* ignore */ }
  };
  server.stdout.on('data', tee);
  server.stderr.on('data', tee);

  console.log('\n=== ' + name + ' — server on http://127.0.0.1:' + port + ' (data: ' + dataDir + ') ===');
  try {
    try {
      await waitForServer(port, 15000);
    } catch (err) {
      console.error('Server failed to start. Log:\n' + log);
      return false;
    }
    // Async spawn (not spawnSync) so this process keeps draining the server's
    // stdout into the log file while the suite runs.
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(__dirname, name)], {
        cwd: ROOT,
        env: Object.assign({}, process.env, { SITE_URL: 'http://127.0.0.1:' + port + '/', SHAGAR_SERVER_LOG: logFile, SHAGAR_DATA_DIR: dataDir }),
        stdio: 'inherit',
      });
      child.on('exit', (c) => resolve(c == null ? 1 : c));
      child.on('error', () => resolve(1));
    });
    return code === 0;
  } finally {
    server.kill();
    await new Promise((r) => setTimeout(r, 350));
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (err) { /* Windows may still hold a handle — temp dir, harmless */ }
    try { fs.unlinkSync(logFile); } catch (err) { /* already gone */ }
  }
}

(async () => {
  const results = [];
  for (const name of suites) {
    // eslint-disable-next-line no-await-in-loop
    results.push({ name, ok: await runSuite(name) });
  }
  console.log('\n===== summary =====');
  results.forEach((r) => console.log((r.ok ? '  PASS  ' : '  FAIL  ') + r.name));
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
