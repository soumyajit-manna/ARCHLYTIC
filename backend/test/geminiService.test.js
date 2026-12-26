import assert from 'node:assert/strict';
import test from 'node:test';
import HttpError from '../src/utils/HttpError.js';
import {
  createGeminiService,
  GEMINI_MODEL,
  GEMINI_RETRY_CODES,
  GEMINI_RETRY_CONFIG,
  GEMINI_TIMEOUT_MS,
  mapGeminiError,
} from '../src/services/ai/geminiService.js';

test('uses the official Gemini Interactions API with bounded, stateless requests', async () => {
  let request;
  let options;
  let clientOptions;
  const service = createGeminiService({
    getApiKey: () => 'server-only-key',
    createClient: (apiKey) => {
      clientOptions = { apiKey };
      return {
        interactions: {
          create: async (params, requestOptions) => {
            request = params;
            options = requestOptions;
            return { output_text: 'Grounded response.' };
          },
        },
      };
    },
  });
  const answer = await service.generateAnswer('Use this repository data.');
  assert.equal(answer, 'Grounded response.');
  assert.deepEqual(clientOptions, { apiKey: 'server-only-key' });
  assert.equal(request.model, GEMINI_MODEL);
  assert.equal(request.store, false);
  assert.equal(request.input, 'Use this repository data.');
  assert.deepEqual(request.generation_config, { max_output_tokens: 2048 });
  assert.equal(options.timeout_ms, GEMINI_TIMEOUT_MS);
  assert.deepEqual(options.retries, GEMINI_RETRY_CONFIG);
  assert.deepEqual(options.retry_codes, GEMINI_RETRY_CODES);
  assert.equal(options.retries.maxRetries, 1);
  assert.equal(options.retry_codes.includes('429'), false);
});

test('reports missing API key and empty Gemini responses safely', async () => {
  const missingKeyService = createGeminiService({
    getApiKey: () => '',
    createClient: () => {
      throw new Error('must not construct client');
    },
  });
  await assert.rejects(
    missingKeyService.generateAnswer('question'),
    (error) => error instanceof HttpError && error.statusCode === 503,
  );

  const emptyResponseService = createGeminiService({
    getApiKey: () => 'configured',
    createClient: () => ({
      interactions: { create: async () => ({ output_text: '  ' }) },
    }),
  });
  await assert.rejects(
    emptyResponseService.generateAnswer('question'),
    (error) => error instanceof HttpError && error.statusCode === 502,
  );
});

test('maps quota and timeout errors without exposing provider details', () => {
  const quota = mapGeminiError({ status: 429, message: 'secret provider message' });
  const timeout = mapGeminiError({ name: 'RequestTimeoutError', message: 'private detail' });
  const requestTimeout = mapGeminiError({ status: 408, message: 'private detail' });
  assert.equal(quota.statusCode, 429);
  assert.doesNotMatch(quota.message, /secret/);
  assert.equal(timeout.statusCode, 504);
  assert.doesNotMatch(timeout.message, /private/);
  assert.equal(requestTimeout.statusCode, 504);
});
