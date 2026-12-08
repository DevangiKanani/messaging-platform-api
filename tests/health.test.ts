import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('Health and Routing', () => {
  it('GET /health returns 200 with database connectivity check and no secrets', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.checks.database).toBe('up');
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
    expect(JSON.stringify(res.body)).not.toContain('mongodb://');
  });

  it('returns 404 JSON error for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
