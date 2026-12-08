import mongoose from 'mongoose';
import { AppError } from './appError';

export interface DecodedCursor {
  createdAt: Date;
  id: mongoose.Types.ObjectId;
}

interface RawCursorPayload {
  createdAt?: unknown;
  id?: unknown;
}

export function encodeCursor(createdAt: Date, id: string): string {
  const payload = JSON.stringify({
    createdAt: createdAt.toISOString(),
    id
  });
  return Buffer.from(payload, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): DecodedCursor {
  try {
    const jsonString = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(jsonString) as RawCursorPayload;

    if (
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.id !== 'string' ||
      !mongoose.Types.ObjectId.isValid(parsed.id)
    ) {
      throw new Error('Malformed cursor fields');
    }

    const createdAt = new Date(parsed.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new Error('Invalid cursor timestamp');
    }

    return {
      createdAt,
      id: new mongoose.Types.ObjectId(parsed.id)
    };
  } catch {
    throw AppError.badRequest('Invalid pagination cursor', 'INVALID_CURSOR');
  }
}
