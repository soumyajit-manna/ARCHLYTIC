import assert from 'node:assert/strict';
import test from 'node:test';
import { createConversationHistoryService } from '../src/services/ai/conversationHistoryService.js';

const userId = '507f1f77bcf86cd799439011';
const conversationId = '507f1f77bcf86cd799439012';

function queryReturning(value) {
  return {
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    select() { return this; },
    lean: async () => value,
  };
}

function conversationDocument() {
  return {
    _id: conversationId,
    owner: 'octocat',
    repository: 'Hello-World',
    title: 'Explain the app',
    updatedAt: new Date('2026-12-26T00:00:00.000Z'),
    async save() {},
  };
}

test('lists conversations only for the authenticated user and selected repository', async () => {
  let filter;
  let offset;
  const service = createConversationHistoryService({
    Conversation: {
      find(value) {
        filter = value;
        return {
          sort() { return this; },
          skip(value) { offset = value; return this; },
          limit() { return this; },
          select() { return this; },
          lean: async () => [{
            _id: conversationId,
            owner: 'OctoCat',
            repository: 'Hello-World',
            title: 'Explain the app',
            updatedAt: new Date('2026-12-26T00:00:00.000Z'),
          }],
        };
      },
    },
  });

  const result = await service.list({
    userId,
    owner: 'OctoCat',
    repository: 'Hello-World',
    offset: 30,
    limit: 30,
  });

  assert.deepEqual(filter, {
    userId,
    ownerKey: 'octocat',
    repositoryKey: 'hello-world',
  });
  assert.equal(offset, 30);
  assert.equal(result.conversations[0].id, conversationId);
  assert.equal(result.nextOffset, null);
});

test('loads a bounded recent page of messages only from the owned conversation', async () => {
  let conversationFilter;
  let turnFilter;
  const service = createConversationHistoryService({
    Conversation: {
      findOne(value) {
        conversationFilter = value;
        return queryReturning(conversationDocument());
      },
    },
    Turn: {
      find(value) {
        turnFilter = value;
        return queryReturning([{
          _id: { toString: () => '507f1f77bcf86cd799439013' },
          userMessage: 'What does the app do?',
          assistantMessage: 'It analyzes repositories.',
          sources: [{ label: 'README.md', path: 'README.md', url: 'https://github.com/octocat/Hello-World/blob/main/README.md' }],
          createdAt: new Date('2026-12-26T00:00:00.000Z'),
        }]);
      },
    },
  });

  const result = await service.get({
    userId,
    conversationId,
    owner: 'OCTOCAT',
    repository: 'hello-world',
  });

  assert.deepEqual(conversationFilter, {
    _id: conversationId,
    userId,
    ownerKey: 'octocat',
    repositoryKey: 'hello-world',
  });
  assert.deepEqual(turnFilter, { userId, conversationId });
  assert.deepEqual(result.messages.map(({ role, content }) => ({ role, content })), [
    { role: 'user', content: 'What does the app do?' },
    { role: 'assistant', content: 'It analyzes repositories.' },
  ]);
  assert.equal(result.messages[1].sources[0].path, 'README.md');
  assert.equal(result.hasOlder, false);
});

test('does not read a conversation that belongs to another user', async () => {
  let turnQueryCalled = false;
  let filter;
  const service = createConversationHistoryService({
    Conversation: {
      findOne(value) {
        filter = value;
        return queryReturning(null);
      },
    },
    Turn: {
      find() {
        turnQueryCalled = true;
        throw new Error('must not load another user’s turns');
      },
    },
  });

  await assert.rejects(
    service.getForChat({
      userId,
      conversationId,
      owner: 'octocat',
      repository: 'Hello-World',
    }),
    (error) => error.statusCode === 404,
  );
  assert.deepEqual(filter, {
    _id: conversationId,
    userId,
    ownerKey: 'octocat',
    repositoryKey: 'hello-world',
  });
  assert.equal(turnQueryCalled, false);
});

test('stores a completed exchange and source links separately from repository source content', async () => {
  let createdConversation;
  let createdTurn;
  const conversation = conversationDocument();
  const service = createConversationHistoryService({
    Conversation: {
      async create(value) {
        createdConversation = value;
        return conversation;
      },
    },
    Turn: {
      async create(value) {
        createdTurn = value;
      },
    },
  });

  const result = await service.saveExchange({
    userId,
    owner: 'OctoCat',
    repository: 'Hello-World',
    userMessage: 'Explain the app.',
    assistantMessage: 'It analyzes repositories.',
    sources: [{
      label: 'README.md',
      path: 'README.md',
      url: 'https://github.com/octocat/Hello-World/blob/main/README.md',
    }],
  });

  assert.equal(createdConversation.userId, userId);
  assert.equal(createdConversation.ownerKey, 'octocat');
  assert.equal(createdConversation.repositoryKey, 'hello-world');
  assert.equal(createdConversation.title, 'Explain the app.');
  assert.equal(createdTurn.userMessage, 'Explain the app.');
  assert.equal(createdTurn.assistantMessage, 'It analyzes repositories.');
  assert.equal('sourceContent' in createdTurn, false);
  assert.deepEqual(createdTurn.sources, [{
    label: 'README.md',
    path: 'README.md',
    url: 'https://github.com/octocat/Hello-World/blob/main/README.md',
  }]);
  assert.equal(result.id, conversationId);
});

test('deletes turns and conversations with both user and conversation scoped filters', async () => {
  const deleted = [];
  const service = createConversationHistoryService({
    Conversation: {
      findOne(filter) {
        deleted.push(['find', filter]);
        return {
          select() { return this; },
          lean: async () => ({ _id: conversationId }),
        };
      },
      async deleteOne(filter) {
        deleted.push(['conversation', filter]);
      },
    },
    Turn: {
      async deleteMany(filter) {
        deleted.push(['turns', filter]);
      },
    },
  });

  await service.delete({ userId, conversationId });

  assert.deepEqual(deleted, [
    ['find', { _id: conversationId, userId }],
    ['turns', { userId, conversationId }],
    ['conversation', { _id: conversationId, userId }],
  ]);
});
