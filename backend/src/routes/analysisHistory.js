import { param, query } from 'express-validator';
import { Router } from 'express';
import { createAnalysisHistoryController } from '../controllers/analysisHistoryController.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRequest from '../middleware/validateRequest.js';

const listValidation = [
  query('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search must be 100 characters or fewer.'),
  query('language')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Language filter must be 50 characters or fewer.'),
  query('status')
    .optional()
    .isIn(['completed', 'failed'])
    .withMessage('Choose a supported analysis status.'),
  query('sort')
    .optional()
    .isIn(['newest', 'oldest'])
    .withMessage('Choose a supported history sort order.'),
  query('offset')
    .optional()
    .isInt({ min: 0, max: 10000000 })
    .toInt()
    .withMessage('History offset is invalid.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .toInt()
    .withMessage('History page size is invalid.'),
];

const idValidation = [
  param('id').isMongoId().withMessage('The analysis history ID is invalid.'),
];

export function createAnalysisHistoryRouter({
  authenticate = requireAuth,
  controller = createAnalysisHistoryController(),
} = {}) {
  const router = Router();
  router.use(authenticate);

  router.get('/', ...listValidation, validateRequest, controller.list);
  router.get('/:id', ...idValidation, validateRequest, controller.getDetails);
  router.delete('/:id', ...idValidation, validateRequest, controller.deleteOne);
  router.delete('/', controller.deleteAll);
  return router;
}

const router = createAnalysisHistoryRouter();

export default router;
