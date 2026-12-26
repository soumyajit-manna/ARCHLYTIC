import { createSavedRepositoryService } from '../services/savedRepositoryService.js';
import Notification from '../models/Notification.js';
import mongoose from 'mongoose';

export function createSavedRepositoryController({
  service = createSavedRepositoryService(),
} = {}) {
  return {
    async list(req, res) {
      const data = await service.list({
        userId: req.user._id,
        search: req.query.search || '',
        sort: req.query.sort || 'recent',
        offset: Number(req.query.offset || 0),
        limit: Number(req.query.limit || 12),
      });
      res.status(200).json({ success: true, data });
    },

    async getStatus(req, res) {
      const data = await service.getStatus({
        userId: req.user._id,
        owner: req.params.owner,
        repository: req.params.repo,
      });
      res.status(200).json({ success: true, data });
    },

    async save(req, res) {
      const data = await service.save({
        userId: req.user._id,
        owner: req.params.owner,
        repository: req.params.repo,
      });
      if (mongoose.isValidObjectId(req.user._id)) {
        await Notification.create({
          userId: req.user._id,
          type: 'saved-repository',
          title: 'Repository saved',
          message: `${req.params.owner}/${req.params.repo} was added to your saved repositories.`,
          href: `/dashboard/repositories/${encodeURIComponent(req.params.owner)}/${encodeURIComponent(req.params.repo)}`,
        });
      }
      res.status(200).json({ success: true, data });
    },

    async remove(req, res) {
      const data = await service.remove({
        userId: req.user._id,
        owner: req.params.owner,
        repository: req.params.repo,
      });
      if (mongoose.isValidObjectId(req.user._id)) {
        await Notification.create({
          userId: req.user._id,
          type: 'saved-repository',
          title: 'Repository removed',
          message: `${req.params.owner}/${req.params.repo} was removed from your saved repositories.`,
        });
      }
      res.status(200).json({ success: true, data });
    },
  };
}
