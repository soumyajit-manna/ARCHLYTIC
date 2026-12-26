import { Router } from 'express';
import { body } from 'express-validator';
import { createComparisonController } from '../controllers/comparisonController.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  isValidGitHubOwner,
  isValidGitHubRepository,
} from '../utils/githubRepository.js';

const repositoryListValidation = body('repositories')
  .isArray({ min: 2, max: 3 })
  .withMessage('Compare between 2 and 3 repositories.')
  .bail()
  .custom((repositories) => {
    const keys = new Set();
    for (const repository of repositories) {
      if (
        !repository ||
        typeof repository !== 'object' ||
        Array.isArray(repository) ||
        !isValidGitHubOwner(repository.owner) ||
        !isValidGitHubRepository(repository.repo)
      ) {
        return false;
      }
      const key = `${repository.owner.toLowerCase()}/${repository.repo.toLowerCase()}`;
      if (keys.has(key)) return false;
      keys.add(key);
    }
    return true;
  })
  .withMessage('Provide valid, unique GitHub owner and repository names.');

export function createComparisonRouter({
  authenticate = requireAuth,
  controller = createComparisonController(),
} = {}) {
  const router = Router();
  router.post(
    '/',
    authenticate,
    repositoryListValidation,
    validateRequest,
    controller.compareRepositories,
  );
  return router;
}

const router = createComparisonRouter();
export default router;
