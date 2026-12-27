import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw || 3010);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${raw}`);
  }
  return port;
}

function parseBackendUrl(raw: string | undefined): string {
  const cleaned = (raw || 'http://localhost:3001').replace(/\/$/, '');
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid BACKEND_API_URL protocol: ${parsed.protocol}`);
  }
  return cleaned;
}

export const config = {
  port: parsePort(process.env.PORT),
  geminiApiKey: required('GEMINI_API_KEY'),
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest',
  backendApiUrl: parseBackendUrl(process.env.BACKEND_API_URL),
  internalToken: process.env.AI_SERVICE_INTERNAL_TOKEN?.trim() || '',
  knowledgeBasePath: process.env.KNOWLEDGE_BASE_PATH || './knowledgeBase.json',
};
