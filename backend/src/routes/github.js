import { Router } from 'express';
import {
  repositoryCommits,
  repositoryContents,
  repositoryContributors,
  repositoryLanguages,
  repositoryOverview,
  validateRepository,
} from '../controllers/githubController.js';
import validateRepositoryParams from '../middleware/validateRepositoryParams.js';

const router = Router();

router.post('/validate', validateRepository);
router.get('/repository/:owner/:repo', ...validateRepositoryParams, repositoryOverview);
router.get(
  '/repository/:owner/:repo/languages',
  ...validateRepositoryParams,
  repositoryLanguages,
);
router.get(
  '/repository/:owner/:repo/contributors',
  ...validateRepositoryParams,
  repositoryContributors,
);
router.get(
  '/repository/:owner/:repo/commits',
  ...validateRepositoryParams,
  repositoryCommits,
);
router.get(
  '/repository/:owner/:repo/contents',
  ...validateRepositoryParams,
  repositoryContents,
);

export default router;
