import { Router } from 'express';
import {
  commitAnalysis,
  completeAnalysis,
  contributorAnalysis,
  healthAnalysis,
  healthScoreAnalysis,
  languageAnalysis,
  repositoryTree,
  structureAnalysis,
} from '../controllers/analysisController.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRepositoryParams from '../middleware/validateRepositoryParams.js';

const router = Router();

router.use(requireAuth);

router.get('/:owner/:repo/health-score', ...validateRepositoryParams, healthScoreAnalysis);
router.get('/:owner/:repo/health', ...validateRepositoryParams, healthAnalysis);
router.get('/:owner/:repo/languages', ...validateRepositoryParams, languageAnalysis);
router.get('/:owner/:repo/commits', ...validateRepositoryParams, commitAnalysis);
router.get('/:owner/:repo/contributors', ...validateRepositoryParams, contributorAnalysis);
router.get('/:owner/:repo/structure', ...validateRepositoryParams, structureAnalysis);
router.get('/:owner/:repo/tree', ...validateRepositoryParams, repositoryTree);
router.get('/:owner/:repo', ...validateRepositoryParams, completeAnalysis);

export default router;
