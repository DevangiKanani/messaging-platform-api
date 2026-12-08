import dotenv from 'dotenv';
import Joi from 'joi';

dotenv.config();

interface EnvConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: string;
  mongodbUri: string;
  defaultPageLimit: number;
  maxPageLimit: number;
}

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  MONGODB_URI: Joi.string()
    .uri({ scheme: ['mongodb', 'mongodb+srv'] })
    .when('NODE_ENV', {
      is: 'test',
      then: Joi.optional().default('mongodb://localhost:27017/messaging_platform_test'),
      otherwise: Joi.required()
    }),
  DEFAULT_PAGE_LIMIT: Joi.number().integer().min(1).max(100).default(20),
  MAX_PAGE_LIMIT: Joi.number().integer().min(1).max(200).default(100)
}).unknown(true);

const { value, error } = envSchema.validate(process.env, {
  abortEarly: false,
  convert: true
});

if (error) {
  throw new Error(
    `Invalid environment configuration: ${error.details.map((d) => d.message).join('; ')}`
  );
}

export const env: EnvConfig = {
  nodeEnv: value.NODE_ENV,
  port: value.PORT,
  logLevel: value.LOG_LEVEL,
  mongodbUri: value.MONGODB_URI,
  defaultPageLimit: value.DEFAULT_PAGE_LIMIT,
  maxPageLimit: value.MAX_PAGE_LIMIT
};
