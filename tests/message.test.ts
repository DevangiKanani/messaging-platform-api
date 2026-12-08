import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('Messages API', () => {
  describe('POST /api/v1/messages', () => {
    it('creates a message with status QUEUED and persists it', async () => {
      const res = await request(app).post('/api/v1/messages').send({
        tenantId: 'tenant-a',
        conversationId: 'conv-100',
        to: '+919876543210',
        text: 'Your Order has shipped'
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.messageId).toMatch(/^msg_/);
      expect(res.body.data.status).toBe('QUEUED');
      expect(res.body.data.tenantId).toBe('tenant-a');
      expect(res.body.data.conversationId).toBe('conv-100');
      expect(res.body.data.timestamps.queuedAt).toBeDefined();

      const getRes = await request(app)
        .get(`/api/v1/messages/${res.body.data.messageId}`)
        .set('x-tenant-id', 'tenant-a');

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.messageId).toBe(res.body.data.messageId);
      expect(getRes.body.data.text).toBe('Your Order has shipped');
    });

    it('returns 400 on missing required fields, invalid phone, or oversized text', async () => {
      const res = await request(app).post('/api/v1/messages').send({
        tenantId: 'tenant-a',
        conversationId: '',
        to: 'not-a-phone',
        text: 'a'.repeat(4097)
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
      expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
    });

    it('returns 400 on malformed JSON payload', async () => {
      const res = await request(app)
        .post('/api/v1/messages')
        .set('Content-Type', 'application/json')
        .send('{"tenantId": "tenant-a",');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_JSON');
    });

    it('returns 403 when x-tenant-id header mismatches payload tenantId', async () => {
      const res = await request(app)
        .post('/api/v1/messages')
        .set('x-tenant-id', 'tenant-b')
        .send({
          tenantId: 'tenant-a',
          conversationId: 'conv-100',
          to: '+919876543210',
          text: 'Mismatch test'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('TENANT_MISMATCH');
    });
  });

  describe('GET /api/v1/messages/:messageId', () => {
    it('enforces tenant isolation on message lookup', async () => {
      const createRes = await request(app).post('/api/v1/messages').send({
        tenantId: 'tenant-a',
        conversationId: 'conv-100',
        to: '+919876543210',
        text: 'Secret tenant A message'
      });
      const messageId = createRes.body.data.messageId;

      const missingHeaderRes = await request(app).get(`/api/v1/messages/${messageId}`);
      expect(missingHeaderRes.status).toBe(401);

      const crossTenantRes = await request(app)
        .get(`/api/v1/messages/${messageId}`)
        .set('x-tenant-id', 'tenant-b');
      expect(crossTenantRes.status).toBe(404);
      expect(crossTenantRes.body.error.code).toBe('MESSAGE_NOT_FOUND');
    });
  });

  describe('GET /api/v1/conversations/:conversationId/messages', () => {
    it('returns messages in stable chronological order with cursor pagination and tenant isolation', async () => {
      const createdIds: string[] = [];

      for (let i = 1; i <= 5; i++) {
        const res = await request(app).post('/api/v1/messages').send({
          tenantId: 'tenant-a',
          conversationId: 'conv-paginated',
          to: '+919876543210',
          text: `Message ${i}`
        });
        createdIds.push(res.body.data.messageId);
      }

      // Create message for another tenant in the same conversationId
      await request(app).post('/api/v1/messages').send({
        tenantId: 'tenant-b',
        conversationId: 'conv-paginated',
        to: '+919876543211',
        text: 'Tenant B message'
      });

      const page1 = await request(app)
        .get('/api/v1/conversations/conv-paginated/messages?limit=2')
        .set('x-tenant-id', 'tenant-a');

      expect(page1.status).toBe(200);
      expect(page1.body.data).toHaveLength(2);
      expect(page1.body.pagination.hasMore).toBe(true);
      expect(page1.body.pagination.nextCursor).toBeTruthy();

      const page2 = await request(app)
        .get(
          `/api/v1/conversations/conv-paginated/messages?limit=2&cursor=${page1.body.pagination.nextCursor}`
        )
        .set('x-tenant-id', 'tenant-a');

      expect(page2.status).toBe(200);
      expect(page2.body.data).toHaveLength(2);
      expect(page2.body.pagination.hasMore).toBe(true);

      const page3 = await request(app)
        .get(
          `/api/v1/conversations/conv-paginated/messages?limit=2&cursor=${page2.body.pagination.nextCursor}`
        )
        .set('x-tenant-id', 'tenant-a');

      expect(page3.status).toBe(200);
      expect(page3.body.data).toHaveLength(1);
      expect(page3.body.pagination.hasMore).toBe(false);
      expect(page3.body.pagination.nextCursor).toBeNull();

      const fetchedIds = [
        ...page1.body.data,
        ...page2.body.data,
        ...page3.body.data
      ].map((m: { messageId: string }) => m.messageId);

      expect(fetchedIds).toEqual(createdIds);

      // Verify tenant-b only sees its own message
      const tenantBPage = await request(app)
        .get('/api/v1/conversations/conv-paginated/messages?limit=20')
        .set('x-tenant-id', 'tenant-b');

      expect(tenantBPage.status).toBe(200);
      expect(tenantBPage.body.data).toHaveLength(1);
      expect(tenantBPage.body.data[0].text).toBe('Tenant B message');
    });

    it('returns 400 on invalid cursor or invalid limit', async () => {
      const badCursorRes = await request(app)
        .get('/api/v1/conversations/conv-100/messages?cursor=not_valid_base64_json')
        .set('x-tenant-id', 'tenant-a');

      expect(badCursorRes.status).toBe(400);
      expect(badCursorRes.body.error.code).toBe('INVALID_CURSOR');

      const badLimitRes = await request(app)
        .get('/api/v1/conversations/conv-100/messages?limit=-5')
        .set('x-tenant-id', 'tenant-a');

      expect(badLimitRes.status).toBe(400);
      expect(badLimitRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
