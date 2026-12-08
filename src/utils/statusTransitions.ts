export enum MessageStatus {
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED'
}

export type WebhookStatus =
  | MessageStatus.SENT
  | MessageStatus.DELIVERED
  | MessageStatus.READ
  | MessageStatus.FAILED;

export const WEBHOOK_STATUSES: readonly WebhookStatus[] = [
  MessageStatus.SENT,
  MessageStatus.DELIVERED,
  MessageStatus.READ,
  MessageStatus.FAILED
];

export type StatusTimestampField =
  | 'sentAt'
  | 'deliveredAt'
  | 'readAt'
  | 'failedAt';

/**
 * Forward-only status transition rules:
 * - QUEUED    -> SENT | DELIVERED | READ | FAILED  (supports out-of-order arrival skipping intermediate states)
 * - SENT      -> DELIVERED | READ | FAILED
 * - DELIVERED -> READ
 * - READ      -> (terminal: no backwards or failure transitions allowed)
 * - FAILED    -> (terminal: no transitions allowed)
 */
const ALLOWED_PREVIOUS_STATUSES: Record<WebhookStatus, readonly MessageStatus[]> = {
  [MessageStatus.SENT]: [MessageStatus.QUEUED],
  [MessageStatus.DELIVERED]: [MessageStatus.QUEUED, MessageStatus.SENT],
  [MessageStatus.READ]: [MessageStatus.QUEUED, MessageStatus.SENT, MessageStatus.DELIVERED],
  [MessageStatus.FAILED]: [MessageStatus.QUEUED, MessageStatus.SENT]
};

const STATUS_TIMESTAMP_FIELDS: Record<WebhookStatus, StatusTimestampField> = {
  [MessageStatus.SENT]: 'sentAt',
  [MessageStatus.DELIVERED]: 'deliveredAt',
  [MessageStatus.READ]: 'readAt',
  [MessageStatus.FAILED]: 'failedAt'
};

export function getAllowedPreviousStatuses(targetStatus: WebhookStatus): MessageStatus[] {
  return [...ALLOWED_PREVIOUS_STATUSES[targetStatus]];
}

export function canTransitionStatus(
  currentStatus: MessageStatus,
  targetStatus: WebhookStatus
): boolean {
  return ALLOWED_PREVIOUS_STATUSES[targetStatus].includes(currentStatus);
}

export function getStatusTimestampField(targetStatus: WebhookStatus): StatusTimestampField {
  return STATUS_TIMESTAMP_FIELDS[targetStatus];
}
