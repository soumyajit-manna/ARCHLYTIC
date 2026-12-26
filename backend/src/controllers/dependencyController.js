import { createDependencyApiService } from '../services/dependencies/dependencyApiService.js';

export function createDependencyController({
  service = createDependencyApiService(),
} = {}) {
  return {
    async get(req, res) {
      const data = await service.analyze({
        owner: req.params.owner,
        repository: req.params.repo,
      });
      res.status(200).json({ success: true, data });
    },
  };
}
