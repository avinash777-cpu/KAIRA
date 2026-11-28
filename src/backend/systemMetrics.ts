/**
 * Real system metrics for the System Core widget.
 * Uses Node.js built-ins only: os module for CPU/memory/uptime,
 * child_process for disk (df, diskutil) and process list (ps),
 * netstat for network byte counters.
 */
import { cpus, totalmem, freemem, uptime as osUptime } from 'node:os';
import { execSync } from 'node:child_process';

function sampleCpus() {
  return cpus().map((c) => ({
    user: c.times.user,
    sys: c.times.sys,
    idle: c.times.idle,
    nice: c.times.nice,
    irq: c.times.irq,
    total:
      c.times.user +
      c.times.sys +
      c.times.idle +
      c.times.nice +
      c.times.irq,
  }));
}

function cpuPercent(
  prev: ReturnType<typeof sampleCpus>,
  curr: ReturnType<typeof sampleCpus>,
): number[] {
  return curr.map((c, i) => {
    const p = prev[i];
    const totalDelta = c.total - p.total;
    const idleDelta = c.idle - p.idle;
    return totalDelta > 0 ? Math.round((1 - idleDelta / totalDelta) * 100) : 0;
  });
}

function getDiskPercent(): number | null {
  try {
    const mount = process.platform === 'darwin' ? '/System/Volumes/Data' : '/';
    const out = execSync(`df -k ${mount}`, {
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    });
    const lines = out.trim().split('\n');
    if (lines.length < 2) return null;
    const parts = lines[1].split(/\s+/);
    for (const p of parts) {
      if (p.endsWith('%') && !p.includes('iused')) {
        return Number(p.replace('%', ''));
      }
    }
    return null;
  } catch {
    return null;
  }
}

function getDiskType(): string | null {
  try {
    const out = execSync('diskutil info /', {
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    });
    const match = out.match(/Solid State:\s*(\w+)/);
    if (!match) return null;
    return match[1] === 'Yes' ? 'SSD' : 'HDD';
  } catch {
    return null;
  }
}

// Network byte counters, sampled across requests.
// Columns (from the end): Drop(1), Coll(2), Obytes(3? no)... see parseNet.
// Per spec: Obytes is 2nd from last, Ibytes is 5th from last.
let prevNet: { ibytes: number; obytes: number; ts: number } | null = null;

function parseNet(): { up: number | null; down: number | null } {
  try {
    const out = execSync('netstat -ibn', {
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    });
    let ibytes = 0;
    let obytes = 0;
    let found = false;
    for (const line of out.split('\n')) {
      if (!line.includes('<Link#')) continue;
      const parts = line.trim().split(/\s+/);
      if (parts.length < 6) continue;
      const iface = parts[0];
      if (!iface.startsWith('en')) continue;
      found = true;
      const len = parts.length;
      const iBytes = Number(parts[len - 5]);
      const oBytes = Number(parts[len - 2]);
      if (Number.isFinite(iBytes)) ibytes += iBytes;
      if (Number.isFinite(oBytes)) obytes += oBytes;
    }
    if (!found) return { up: null, down: null };

    const now = Date.now();
    if (prevNet === null) {
      prevNet = { ibytes, obytes, ts: now };
      return { up: null, down: null }; // first sample: send nothing
    }
    const dt = (now - prevNet.ts) / 1000;
    const up = dt > 0 ? Math.max(0, (obytes - prevNet.obytes) / dt / 1000000) : null;
    const down = dt > 0 ? Math.max(0, (ibytes - prevNet.ibytes) / dt / 1000000) : null;
    prevNet = { ibytes, obytes, ts: now };
    return { up, down };
  } catch {
    return { up: null, down: null };
  }
}

function getTopProcesses(): { name: string; cpu: number }[] {
  try {
    let cmd: string;
    if (process.platform === 'darwin') {
      cmd = `ps -arcwwwxo "pcpu,comm" | head -4`;
    } else {
      cmd = `ps -eo pcpu,comm --sort=-pcpu | head -4`;
    }
    const out = execSync(cmd, { encoding: 'utf8', maxBuffer: 1024 * 1024 });
    const lines = out.trim().split('\n');
    const procs: { name: string; cpu: number }[] = [];
    for (let i = 1; i < lines.length && procs.length < 3; i++) {
      const parts = lines[i].trim().split(/\s+/);
      if (parts.length >= 2) {
        procs.push({ name: parts[1], cpu: Math.round(Number(parts[0])) });
      }
    }
    return procs;
  } catch {
    return [];
  }
}

export async function getSystemMetrics(): Promise<{
  cpu: number | null;
  cores: number[];
  memUsed: number | null;
  memTotal: number | null;
  diskPercent: number | null;
  diskType: string | null;
  uptimeSeconds: number | null;
  processes: { name: string; cpu: number }[];
  netUp: number | null;
  netDown: number | null;
}> {
  const cpuPrev = sampleCpus();
  await new Promise((r) => setTimeout(r, 200));
  const cpuCurr = sampleCpus();
  const cores = cpuPercent(cpuPrev, cpuCurr);

  const memTotalBytes = totalmem();
  const memFreeBytes = freemem();
  const memUsedBytes = memTotalBytes - memFreeBytes;

  const diskPercent = getDiskPercent();
  const diskType = getDiskType();
  const processes = getTopProcesses();
  const upSeconds = osUptime();
  const net = parseNet();

  const avgCpu =
    cores.length > 0
      ? Math.round(cores.reduce((a, b) => a + b, 0) / cores.length)
      : null;

  return {
    cpu: avgCpu,
    cores,
    memUsed: memUsedBytes / 1073741824,
    memTotal: memTotalBytes / 1073741824,
    diskPercent,
    diskType,
    uptimeSeconds: Math.floor(upSeconds),
    processes,
    netUp: net.up,
    netDown: net.down,
  };
}
