import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, maxlength: 240 },
    path: { type: String, default: null, maxlength: 240 },
    url: { type: String, required: true, maxlength: 2048 },
  },
  { _id: false },
);

const aiConversationTurnSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AiConversation',
      required: true,
    },
    userMessage: {
      type: String,
      required: true,
      maxlength: 1500,
    },
    assistantMessage: {
      type: String,
      required: true,
      maxlength: 50000,
    },
    sources: {
      type: [sourceSchema],
      default: [],
      validate: (sources) => sources.length <= 12,
    },
  },
  { timestamps: true },
);

aiConversationTurnSchema.index({ userId: 1, conversationId: 1, _id: -1 });

const AiConversationTurn = mongoose.model('AiConversationTurn', aiConversationTurnSchema);

export default AiConversationTurn;
