import mongoose from 'mongoose';
import HttpError from '../../utils/HttpError.js';
import AiConversation from '../../models/AiConversation.js';
import AiConversationTurn from '../../models/AiConversationTurn.js';

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 50;
const THREAD_PAGE_SIZE = 40;

function conversationFilter(userId, owner, repository) {
  return {
    userId,
    ownerKey: owner.toLowerCase(),
    repositoryKey: repository.toLowerCase(),
  };
}

function mapTurnMessages(turn) {
  const timestamp = turn.createdAt?.toISOString?.() || null;
  const turnId = turn._id.toString();
  return [
    {
      id: `${turnId}-user`,
      role: 'user',
      content: turn.userMessage,
      createdAt: timestamp,
    },
    {
      id: `${turnId}-assistant`,
      role: 'assistant',
      content: turn.assistantMessage,
      createdAt: timestamp,
      sources: turn.sources || [],
    },
  ];
}

function publicConversation(conversation) {
  return {
    id: conversation._id.toString(),
    owner: conversation.owner,
    repository: conversation.repository,
    title: conversation.title,
    updatedAt: conversation.updatedAt,
  };
}

function requireValidConversationId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(400, 'The saved conversation ID is invalid.');
  }
}

export function createConversationHistoryService({
  Conversation = AiConversation,
  Turn = AiConversationTurn,
} = {}) {
  return {
    async list({ userId, owner, repository, offset = 0, limit = DEFAULT_PAGE_SIZE }) {
      const pageSize = Math.min(Math.max(Number(limit) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
      const pageOffset = Math.max(Number(offset) || 0, 0);
      const items = await Conversation.find(conversationFilter(userId, owner, repository))
        .sort({ updatedAt: -1, _id: -1 })
        .skip(pageOffset)
        .limit(pageSize + 1)
        .select('_id owner repository title updatedAt')
        .lean();
      const hasMore = items.length > pageSize;
      return {
        conversations: items.slice(0, pageSize).map(publicConversation),
        nextOffset: hasMore ? pageOffset + pageSize : null,
      };
    },

    async get({ userId, conversationId, owner, repository, before }) {
      requireValidConversationId(conversationId);
      const filter = {
        _id: conversationId,
        ...conversationFilter(userId, owner, repository),
      };
      const conversation = await Conversation.findOne(filter).lean();
      if (!conversation) {
        throw new HttpError(404, 'Saved conversation not found.');
      }

      const turnFilter = { userId, conversationId: conversation._id };
      if (before) {
        requireValidConversationId(before);
        turnFilter._id = { $lt: new mongoose.Types.ObjectId(before) };
      }
      const turns = await Turn.find(turnFilter)
        .sort({ _id: -1 })
        .limit(THREAD_PAGE_SIZE + 1)
        .lean();
      const hasOlder = turns.length > THREAD_PAGE_SIZE;
      const page = turns.slice(0, THREAD_PAGE_SIZE).reverse();
      return {
        conversation: publicConversation(conversation),
        messages: page.flatMap(mapTurnMessages),
        hasOlder,
        olderCursor: hasOlder ? page[0]?._id.toString() : null,
      };
    },

    async getForChat({ userId, conversationId, owner, repository }) {
      if (!conversationId) return { conversation: null, history: [] };
      requireValidConversationId(conversationId);
      const conversation = await Conversation.findOne({
        _id: conversationId,
        ...conversationFilter(userId, owner, repository),
      }).lean();
      if (!conversation) {
        throw new HttpError(404, 'Saved conversation not found.');
      }
      const turns = await Turn.find({
        userId,
        conversationId: conversation._id,
      })
        .sort({ _id: -1 })
        .limit(4)
        .lean();
      const history = turns.reverse().flatMap((turn) => [
        { role: 'user', content: turn.userMessage.slice(0, 1200) },
        { role: 'assistant', content: turn.assistantMessage.slice(0, 1200) },
      ]);
      return { conversation, history };
    },

    async saveExchange({
      userId,
      conversationId,
      owner,
      repository,
      userMessage,
      assistantMessage,
      sources = [],
    }) {
      let conversation;
      if (conversationId) {
        requireValidConversationId(conversationId);
        conversation = await Conversation.findOne({
          _id: conversationId,
          ...conversationFilter(userId, owner, repository),
        });
        if (!conversation) {
          throw new HttpError(404, 'Saved conversation not found.');
        }
      } else {
        conversation = await Conversation.create({
          ...conversationFilter(userId, owner, repository),
          owner,
          repository,
          title: userMessage.slice(0, 100),
        });
      }

      await Turn.create({
        userId,
        conversationId: conversation._id,
        userMessage,
        assistantMessage,
        sources: sources.slice(0, 12),
      });
      conversation.updatedAt = new Date();
      await conversation.save();
      return publicConversation(conversation);
    },

    async delete({ userId, conversationId }) {
      requireValidConversationId(conversationId);
      const filter = { _id: conversationId, userId };
      const conversation = await Conversation.findOne(filter).select('_id').lean();
      if (!conversation) {
        throw new HttpError(404, 'Saved conversation not found.');
      }
      await Turn.deleteMany({ userId, conversationId: conversation._id });
      await Conversation.deleteOne(filter);
    },
  };
}

const conversationHistoryService = createConversationHistoryService();

export const listAiConversations = (...args) => conversationHistoryService.list(...args);
export const getAiConversation = (...args) => conversationHistoryService.get(...args);
export const getAiConversationForChat = (...args) =>
  conversationHistoryService.getForChat(...args);
export const saveAiConversationExchange = (...args) =>
  conversationHistoryService.saveExchange(...args);
export const deleteAiConversation = (...args) => conversationHistoryService.delete(...args);
