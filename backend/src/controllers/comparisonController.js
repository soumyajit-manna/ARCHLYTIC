import { compareRepositories } from '../services/comparisonService.js';

export function createComparisonController({ compare = compareRepositories } = {}) {
  return {
    async compareRepositories(req, res) {
      const data = await compare(req.body.repositories);
      res.status(200).json({ success: true, data });
    },
  };
}

const controller = createComparisonController();
export const compareRepositoriesController = (...args) =>
  controller.compareRepositories(...args);
