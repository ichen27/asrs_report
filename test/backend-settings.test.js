import { beforeEach, describe, expect, test } from 'vitest';
import { clearSecrets, setSecret } from './helpers/wix-secrets-backend-module.js';
import { getOpenAiKey, getOpenAiStatus } from '../src/backend/settings.js';

beforeEach(() => {
  clearSecrets();
});

describe('OpenAI settings', () => {
  test('reads the OpenAI key from Wix Secrets Manager', async () => {
    setSecret('OPENAI_API_KEY', 'secret-value');

    await expect(getOpenAiKey()).resolves.toBe('secret-value');
    await expect(getOpenAiStatus()).resolves.toEqual({
      openai_configured: true,
      openai_source: 'wix-secrets',
    });
  });

  test('returns an unconfigured status without exposing key material', async () => {
    await expect(getOpenAiKey()).resolves.toBeNull();
    await expect(getOpenAiStatus()).resolves.toEqual({
      openai_configured: false,
      openai_source: 'none',
    });
  });
});
