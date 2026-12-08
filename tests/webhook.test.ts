import request from 'supertest';
import { createApp } from '../src/app';
import { WebhookEventModel, WebhookOutcome } from '../src/models/webhookEvent.model';

const app = createApp();

async function createSampleMessage(): Promise<string> {
  const res = await request(app).post('/api/v1/messages').send({
    tenantId: 'tenant-a',
    conversationId: 'conv-100',
    to: '+919876543210',
    text: 'Your Order has shipped'
  });
  return res.body.data.messageId;
}

describe('Provider Webhooks API', () => {
  it('applies forward status progression (QUEUED -> SENT -> DELIVERED -> READ)', async () => {
    const messageId = await createSampleMessage();

    const sentRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-sent-1',
      messageId,
      status: 'SENT',
      occurredAt: '2026-10-16T08:28:00.000Z'
    });
    expect(sentRes.status).toBe(200);
    expect(sentRes.body.data.applied).toBe(true);
    expect(sentRes.body.data.currentStatus).toBe('SENT');

    const deliveredRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-deliv-1',
      messageId,
      status: 'DELIVERED',
      occurredAt: '2026-10-16T08:30:00.000Z'
    });
    expect(deliveredRes.status).toBe(200);
    expect(deliveredRes.body.data.applied).toBe(true);
    expect(deliveredRes.body.data.currentStatus).toBe('DELIVERED');

    const readRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-read-1',
      messageId,
      status: 'READ',
      occurredAt: '2026-10-16T08:31:00.000Z'
    });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.applied).toBe(true);
    expect(readRes.body.data.currentStatus).toBe('READ');

    const msgRes = await request(app)
      .get(`/api/v1/messages/${messageId}`)
      .set('x-tenant-id', 'tenant-a');

    expect(msgRes.status).toBe(200);
    expect(msgRes.body.data.status).toBe('READ');
    expect(msgRes.body.data.timestamps.sentAt).toBe('2026-10-16T08:28:00.000Z');
    expect(msgRes.body.data.timestamps.deliveredAt).toBe('2026-10-16T08:30:00.000Z');
    expect(msgRes.body.data.timestamps.readAt).toBe('2026-10-16T08:31:00.000Z');
  });

  it('handles duplicate eventId idempotently across retries and concurrent requests', async () => {
    const messageId = await createSampleMessage();

    const payload = {
      eventId: 'evt-dup-001',
      messageId,
      status: 'DELIVERED',
      occurredAt: '2026-10-16T08:30:00.000Z'
    };

    const [r1, r2, r3] = await Promise.all([
      request(app).post('/api/v1/webhooks/provider').send(payload),
      request(app).post('/api/v1/webhooks/provider').send(payload),
      request(app).post('/api/v1/webhooks/provider').send(payload)
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);

    const appliedCount = [r1, r2, r3].filter((r) => r.body.data.applied === true).length;
    expect(appliedCount).toBe(1);

    const sequentialRetry = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(payload);
    expect(sequentialRetry.status).toBe(200);
    expect(sequentialRetry.body.data.duplicate).toBe(true);
    expect(sequentialRetry.body.data.applied).toBe(false);

    const storedEvents = await WebhookEventModel.find({ eventId: 'evt-dup-001' }).exec();
    expect(storedEvents).toHaveLength(1);
  });

  it('prevents out-of-order backward transitions (READ -> SENT)', async () => {
    const messageId = await createSampleMessage();

    // Out-of-order arrival: READ arrives first while message is QUEUED
    const readRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-ooo-read',
      messageId,
      status: 'READ',
      occurredAt: '2026-10-16T08:35:00.000Z'
    });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.applied).toBe(true);
    expect(readRes.body.data.currentStatus).toBe('READ');

    // Delayed SENT arrives afterwards: must NOT move READ backwards to SENT
    const delayedSentRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-ooo-sent',
      messageId,
      status: 'SENT',
      occurredAt: '2026-10-16T08:29:00.000Z'
    });
    expect(delayedSentRes.status).toBe(200);
    expect(delayedSentRes.body.data.duplicate).toBe(false);
    expect(delayedSentRes.body.data.applied).toBe(false);
    expect(delayedSentRes.body.data.outcome).toBe(WebhookOutcome.IGNORED_OUT_OF_ORDER);
    expect(delayedSentRes.body.data.currentStatus).toBe('READ');

    const msgRes = await request(app)
      .get(`/api/v1/messages/${messageId}`)
      .set('x-tenant-id', 'tenant-a');
    expect(msgRes.body.data.status).toBe('READ');
  });

  it('allows QUEUED/SENT -> FAILED and treats FAILED as terminal', async () => {
    const messageId = await createSampleMessage();

    const failRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-fail-1',
      messageId,
      status: 'FAILED',
      occurredAt: '2026-10-16T08:30:00.000Z'
    });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.applied).toBe(true);
    expect(failRes.body.data.currentStatus).toBe('FAILED');

    const laterSentRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-after-fail',
      messageId,
      status: 'SENT',
      occurredAt: '2026-10-16T08:29:00.000Z'
    });
    expect(laterSentRes.status).toBe(200);
    expect(laterSentRes.body.data.applied).toBe(false);
    expect(laterSentRes.body.data.outcome).toBe(WebhookOutcome.IGNORED_OUT_OF_ORDER);
    expect(laterSentRes.body.data.currentStatus).toBe('FAILED');

    const msgRes = await request(app)
      .get(`/api/v1/messages/${messageId}`)
      .set('x-tenant-id', 'tenant-a');
    expect(msgRes.body.data.status).toBe('FAILED');
    expect(msgRes.body.data.timestamps.failedAt).toBe('2026-10-16T08:30:00.000Z');
  });

  it('returns 400 on invalid webhook payload and 404 for unknown messageId', async () => {
    const invalidRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: '',
      messageId: 'msg_123',
      status: 'UNKNOWN_STATUS',
      occurredAt: 'not-a-date'
    });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    const unknownMsgRes = await request(app).post('/api/v1/webhooks/provider').send({
      eventId: 'evt-unknown-msg',
      messageId: 'msg_does_not_exist',
      status: 'DELIVERED',
      occurredAt: '2026-10-16T08:30:00.000Z'
    });

    expect(unknownMsgRes.status).toBe(404);
    expect(unknownMsgRes.body.success).toBe(false);
    expect(unknownMsgRes.body.error.code).toBe('MESSAGE_NOT_FOUND');
  });
});
