import dotenv from 'dotenv';
import pino from 'pino';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

export const logger = pino({
  level: isTest ? 'silent' : process.env.LOG_LEVEL || 'info',
  base: {
    service: 'messaging-platform-api'
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.text',
      '*.text',
      '*.password',
      '*.secret',
      '*.token',
      '*.mongodbUri'
    ],
    censor: '[REDACTED]'
  },
  timestamp: pino.stdTimeFunctions.isoTime
});
