export interface SystemCoreProcess {
  name: string;
  cpu: number;
  /** 0..5 mini bar fill used by the process row. */
  bar: number;
}

export interface SystemCoreSnapshot {
  host: string;
  cpuPercent: number | null;
  cpuThreads: number | null;
  perCore: (number | null)[];
  memoryUsedGB: number | null;
  memoryTotalGB: number | null;
  memoryAppGB: number | null;
  memoryWiredGB: number | null;
  memoryFreeGB: number | null;
  diskPercent: number | null;
  diskLabel: string;
  netUpMBps: number | null;
  netDownMBps: number | null;
  uptimeSeconds: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  processes: SystemCoreProcess[];
  source: 'live' | 'mixed' | 'mock';
}

export interface SystemCoreProvider {
  readSync(): SystemCoreSnapshot;
  read(): Promise<SystemCoreSnapshot>;
}
