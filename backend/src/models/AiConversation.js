import mongoose from 'mongoose';

const aiConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    owner: {
      type: String,
      required: true,
      trim: true,
      maxlength: 39,
    },
    repository: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    ownerKey: {
      type: String,
      required: true,
      lowercase: true,
    },
    repositoryKey: {
      type: String,
      required: true,
      lowercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
  },
  { timestamps: true },
);

aiConversationSchema.index({ userId: 1, ownerKey: 1, repositoryKey: 1, updatedAt: -1 });

const AiConversation = mongoose.model('AiConversation', aiConversationSchema);

export default AiConversation;
