import { query } from 'express-validator';
import { Router } from 'express';
import { createSavedRepositoryController } from '../controllers/savedRepositoryController.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRepositoryParams from '../middleware/validateRepositoryParams.js';
import validateRequest from '../middleware/validateRequest.js';

const listValidation = [
  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search must be 100 characters or fewer.'),
  query('sort')
    .optional()
    .isIn(['recent', 'oldest', 'name'])
    .withMessage('Choose a supported saved-repository sort order.'),
  query('offset')
    .optional()
    .isInt({ min: 0, max: 10000000 })
    .toInt()
    .withMessage('Saved-repository offset is invalid.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .toInt()
    .withMessage('Saved-repository page size is invalid.'),
];

export function createSavedRepositoriesRouter({
  authenticate = requireAuth,
  controller = createSavedRepositoryController(),
} = {}) {
  const router = Router();
  router.use(authenticate);

  router.get('/', ...listValidation, validateRequest, controller.list);
  router.get('/:owner/:repo', ...validateRepositoryParams, controller.getStatus);
  router.put('/:owner/:repo', ...validateRepositoryParams, controller.save);
  router.delete('/:owner/:repo', ...validateRepositoryParams, controller.remove);
  return router;
}

const router = createSavedRepositoriesRouter();

export default router;
