import { getSecret } from 'wix-secrets-backend';

export async function getOpenAiKey() {
  try {
    return (await getSecret('OPENAI_API_KEY')) || null;
  } catch (error) {
    return null;
  }
}

export async function getOpenAiStatus() {
  const key = await getOpenAiKey();
  return {
    openai_configured: Boolean(key),
    openai_source: key ? 'wix-secrets' : 'none',
  };
}
