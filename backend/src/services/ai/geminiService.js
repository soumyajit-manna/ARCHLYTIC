import { GoogleGenAI } from '@google/genai';
import HttpError from '../../utils/HttpError.js';
import { REPOSITORY_ASSISTANT_INSTRUCTIONS } from './systemInstructions.js';

export const GEMINI_MODEL = 'gemini-helium';
export const GEMINI_TIMEOUT_MS = 40000;
export const GEMINI_RETRY_CONFIG = {
  strategy: 'attempt-count-backoff',
  maxRetries: 1,
  backoff: {
    initialInterval: 1000,
    maxInterval: 1000,
    exponent: 2,
  },
  retryConnectionErrors: true,
};
export const GEMINI_RETRY_CODES = ['408', '500', '502', '503', '504', '529'];

export function assertGeminiConfigured(getApiKey = () => process.env.GEMINI_API_KEY) {
  if (!getApiKey()?.trim()) {
    throw new HttpError(
      503,
      'AI assistant is not configured. Add GEMINI_API_KEY to the backend environment.',
    );
  }
}

export function mapGeminiError(error) {
  const status = Number(error?.status);
  if (status === 429) {
    return new HttpError(
      429,
      'The AI assistant has reached its request quota. Try again later.',
      { retryAfterSeconds: 60 },
    );
  }
  if (
    status === 408 ||
    error?.name === 'RequestTimeoutError' ||
    error?.name === 'AbortError' ||
    /timed?\s*out|timeout/i.test(String(error?.message || ''))
  ) {
    return new HttpError(504, 'The AI assistant request timed out. Please try again.');
  }
  if (status === 401 || status === 403) {
    return new HttpError(503, 'The AI assistant is temporarily unavailable.');
  }
  if (error?.name === 'APIConnectionError' || error?.name === 'TypeError') {
    return new HttpError(502, 'Could not connect to the AI assistant. Please try again.');
  }
  return new HttpError(502, 'The AI assistant could not complete this request.');
}

export function createGeminiService({
  getApiKey = () => process.env.GEMINI_API_KEY,
  createClient = (apiKey) => new GoogleGenAI({ apiKey }),
} = {}) {
  let client;

  return {
    async generateAnswer(prompt, systemInstruction = REPOSITORY_ASSISTANT_INSTRUCTIONS) {
      assertGeminiConfigured(getApiKey);
      const apiKey = getApiKey().trim();

      const startedAt = Date.now();
      try {
        client ||= createClient(apiKey);
        const interaction = await client.interactions.create(
          {
            model: GEMINI_MODEL,
            input: prompt,
            system_instruction: systemInstruction,
            store: false,
            generation_config: { max_output_tokens: 2048 },
          },
          {
            timeout_ms: GEMINI_TIMEOUT_MS,
            retries: GEMINI_RETRY_CONFIG,
            retry_codes: GEMINI_RETRY_CODES,
          },
        );
        const answer = interaction.output_text?.trim();
        if (!answer) {
          throw new HttpError(502, 'The AI assistant returned an empty response. Please try again.');
        }
        return answer;
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        const status = Number(error?.status);
        console.warn(
          `[ai] Gemini request failed (${error?.name || 'Error'}, status ${
            Number.isInteger(status) ? status : 'unknown'
          }) after ${Date.now() - startedAt}ms.`,
        );
        throw mapGeminiError(error);
      }
    },
  };
}

const geminiService = createGeminiService();
export const generateGeminiAnswer = (...args) => geminiService.generateAnswer(...args);
