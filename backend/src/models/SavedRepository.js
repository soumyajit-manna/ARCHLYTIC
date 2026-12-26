import mongoose from 'mongoose';

const savedRepositorySchema = new mongoose.Schema({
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
  savedAt: {
    type: Date,
    required: true,
    default: Date.now,
  },
});

savedRepositorySchema.index(
  { userId: 1, ownerKey: 1, repositoryKey: 1 },
  { unique: true },
);
savedRepositorySchema.index({ userId: 1, savedAt: -1, _id: -1 });

const SavedRepository = mongoose.model('SavedRepository', savedRepositorySchema);

export default SavedRepository;
