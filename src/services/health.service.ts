import { checkDatabaseHealth } from '../config/database';

export interface HealthStatusResponse {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    database: 'up' | 'down';
    latencyMs?: number;
  };
}

export class HealthService {
  async getHealth(): Promise<HealthStatusResponse> {
    const dbHealth = await checkDatabaseHealth();

    return {
      status: dbHealth.connected ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        database: dbHealth.connected ? 'up' : 'down',
        ...(dbHealth.latencyMs !== undefined ? { latencyMs: dbHealth.latencyMs } : {})
      }
    };
  }
}
