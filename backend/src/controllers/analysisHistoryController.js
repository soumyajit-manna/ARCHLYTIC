import { createAnalysisHistoryService } from '../services/analysisHistoryService.js';

export function createAnalysisHistoryController({
  service = createAnalysisHistoryService(),
} = {}) {
  return {
    async list(req, res) {
      const data = await service.list({
        userId: req.user._id,
        search: req.query.search || '',
        language: req.query.language || '',
        status: req.query.status || '',
        sort: req.query.sort || 'newest',
        offset: Number(req.query.offset || 0),
        limit: Number(req.query.limit || 12),
      });
      res.status(200).json({ success: true, data });
    },

    async getDetails(req, res) {
      const data = await service.getDetails({
        userId: req.user._id,
        id: req.params.id,
      });
      res.status(200).json({ success: true, data });
    },

    async deleteOne(req, res) {
      const data = await service.deleteOne({
        userId: req.user._id,
        id: req.params.id,
      });
      res.status(200).json({ success: true, data });
    },

    async deleteAll(req, res) {
      const data = await service.deleteAll({ userId: req.user._id });
      res.status(200).json({ success: true, data });
    },
  };
}
