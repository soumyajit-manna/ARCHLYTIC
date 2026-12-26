import { Router } from 'express';
import { createDependencyController } from '../controllers/dependencyController.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRepositoryParams from '../middleware/validateRepositoryParams.js';

export function createDependenciesRouter({
  authenticate = requireAuth,
  controller = createDependencyController(),
} = {}) {
  const router = Router();
  router.use(authenticate);
  router.get('/:owner/:repo', ...validateRepositoryParams, controller.get);
  return router;
}

const router = createDependenciesRouter();

export default router;
