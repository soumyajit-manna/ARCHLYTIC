import mongoose from 'mongoose';

const statisticsSchema = new mongoose.Schema(
  {
    stars: { type: Number, min: 0, default: null },
    forks: { type: Number, min: 0, default: null },
    watchers: { type: Number, min: 0, default: null },
    openIssues: { type: Number, min: 0, default: null },
    size: { type: Number, min: 0, default: null },
    defaultBranch: { type: String, maxlength: 100, default: null },
    createdAt: { type: Date, default: null },
    pushedAt: { type: Date, default: null },
    licenseName: { type: String, maxlength: 100, default: null },
    licenseSpdxId: { type: String, maxlength: 100, default: null },
  },
  { _id: false },
);

const failureSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, maxlength: 500 },
    statusCode: { type: Number, min: 400, max: 599, default: 500 },
    retryAfterSeconds: { type: Number, min: 0, default: null },
    unavailableSections: {
      type: [{
        section: { type: String, required: true, maxlength: 50 },
        message: { type: String, maxlength: 500 },
        statusCode: { type: Number, min: 400, max: 599 },
        retryAfterSeconds: { type: Number, min: 0 },
      }],
      default: [],
    },
  },
  { _id: false },
);

const metadataSchema = new mongoose.Schema(
  {
    analysisVersion: { type: Number, min: 1, default: 1 },
    source: { type: String, enum: ['repository-analysis'], default: 'repository-analysis' },
  },
  { _id: false },
);

const analysisHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requestId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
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
    repositoryKeyComposite: {
      type: String,
      required: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 141,
    },
    fullNameKey: {
      type: String,
      required: true,
      lowercase: true,
    },
    repositoryUrl: {
      type: String,
      required: true,
      maxlength: 2048,
    },
    description: {
      type: String,
      maxlength: 2000,
      default: null,
    },
    visibility: {
      type: String,
      enum: ['public', 'private', 'unknown'],
      default: 'unknown',
    },
    primaryLanguage: {
      type: String,
      maxlength: 100,
      default: null,
    },
    primaryLanguageKey: {
      type: String,
      lowercase: true,
      default: null,
    },
    statistics: {
      type: statisticsSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: ['completed', 'failed'],
      required: true,
    },
    analysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    failure: {
      type: failureSchema,
      default: null,
    },
    metadata: {
      type: metadataSchema,
      default: () => ({}),
    },
    analyzedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true },
);

analysisHistorySchema.pre('validate', function validateStatusPayload() {
  if (this.status === 'completed' && this.analysis == null) {
    this.invalidate('analysis', 'Completed analysis history requires an analysis snapshot.');
  }
  if (this.status === 'failed' && !this.failure?.message) {
    this.invalidate('failure', 'Failed analysis history requires failure details.');
  }
});

analysisHistorySchema.index({ userId: 1, analyzedAt: -1, _id: -1 });
analysisHistorySchema.index({ userId: 1, primaryLanguageKey: 1, analyzedAt: -1 });
analysisHistorySchema.index({ userId: 1, status: 1, analyzedAt: -1 });
analysisHistorySchema.index({ userId: 1, fullNameKey: 1, analyzedAt: -1 });
analysisHistorySchema.index(
  { userId: 1, requestId: 1 },
  { unique: true },
);

const AnalysisHistory = mongoose.model('AnalysisHistory', analysisHistorySchema);

export default AnalysisHistory;
