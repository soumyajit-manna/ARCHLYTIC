import api from './api.js';

const AI_TIMEOUT_MS = 120000;
const AI_FILES_TIMEOUT_MS = 45000;

export async function askRepositoryAssistant(payload, { signal } = {}) {
  const { data } = await api.post('/ai/chat', payload, { timeout: AI_TIMEOUT_MS, signal });
  return data.data;
}

export async function explainRepositoryFile(payload, { signal } = {}) {
  const { data } = await api.post('/ai/explain-file', payload, { timeout: AI_TIMEOUT_MS, signal });
  return data.data;
}

export async function getRepositoryAssistantFiles(owner, repo, { signal } = {}) {
  const { data } = await api.get('/ai/files', {
    params: { owner, repo },
    timeout: AI_FILES_TIMEOUT_MS,
    signal,
  });
  return data.data;
}

export async function listAssistantConversations(owner, repo, { offset = 0, signal } = {}) {
  const { data } = await api.get('/ai/conversations', {
    params: { owner, repo, offset, limit: 30 },
    signal,
  });
  return data.data;
}

export async function getAssistantConversation(
  conversationId,
  owner,
  repo,
  { before, signal } = {},
) {
  const { data } = await api.get(`/ai/conversations/${encodeURIComponent(conversationId)}`, {
    params: { owner, repo, before },
    signal,
  });
  return data.data;
}

export async function deleteAssistantConversation(conversationId, { signal } = {}) {
  await api.delete(`/ai/conversations/${encodeURIComponent(conversationId)}`, { signal });
}
