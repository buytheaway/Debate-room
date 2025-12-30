import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const boolFromString = z.preprocess((value) => {
  if (typeof value === 'string') {
    return value.toLowerCase() === 'true';
  }
  return value;
}, z.boolean());

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-5'),
  MODERATOR_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-pro'),
  XAI_API_KEY: z.string().optional(),
  XAI_MODEL: z.string().default('grok-4'),
  APP_URL: z.string().default('http://localhost:3000'),
  API_URL: z.string().default('http://localhost:4000'),
  ENABLE_STREAMING: boolFromString.default(true),
  DEFAULT_DEBATE_FORMAT: z.enum(['oxford', 'free', 'qa']).default('oxford'),
  MOCK_PROVIDERS: boolFromString.default(false)
});

export const env = schema.parse(process.env);
