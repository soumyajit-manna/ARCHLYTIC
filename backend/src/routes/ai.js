import { body, param, query } from 'express-validator';
import { Router } from 'express';
import { createAiController } from '../controllers/aiController.js';
import aiRateLimit from '../middleware/aiRateLimit.js';
import requireAuth from '../middleware/requireAuth.js';
import validateRequest from '../middleware/validateRequest.js';
import { isValidGitHubOwner, isValidGitHubRepository } from '../utils/githubRepository.js';
import {
  isSupportedRepositoryFilePath,
  isValidRepositoryFilePath,
  MAX_CHAT_SOURCE_FILES,
} from '../services/ai/sourceFile.js';

const repositoryFields = [
  body('owner').custom(isValidGitHubOwner).withMessage('Enter a valid GitHub owner name.'),
  body('repo')
    .custom(isValidGitHubRepository)
    .withMessage('Enter a valid GitHub repository name.'),
];

const repositoryQueryFields = [
  query('owner').custom(isValidGitHubOwner).withMessage('Enter a valid GitHub owner name.'),
  query('repo')
    .custom(isValidGitHubRepository)
    .withMessage('Enter a valid GitHub repository name.'),
];

const chatValidation = [
  ...repositoryFields,
  body('message')
    .isString()
    .withMessage('Enter a question for the repository assistant.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 1500 })
    .withMessage('Questions must be between 1 and 1500 characters.'),
  body('filePaths')
    .optional()
    .isArray({ max: MAX_CHAT_SOURCE_FILES })
    .withMessage(`Select no more than ${MAX_CHAT_SOURCE_FILES} source files.`)
    .bail()
    .custom((paths) => paths.every((path) =>
      isValidRepositoryFilePath(path) && isSupportedRepositoryFilePath(path)))
    .withMessage('One or more selected file paths are invalid or unsupported.'),
  body('conversationId')
    .optional()
    .isMongoId()
    .withMessage('The saved conversation ID is invalid.'),
];

const fileExplanationValidation = [
  ...repositoryFields,
  body('filePath')
    .custom((path) => isValidRepositoryFilePath(path) &&
      isSupportedRepositoryFilePath(path))
    .withMessage('Enter a valid supported source file path.'),
  body('conversationId')
    .optional()
    .isMongoId()
    .withMessage('The saved conversation ID is invalid.'),
];

const conversationParams = [
  param('id').isMongoId().withMessage('The saved conversation ID is invalid.'),
];

const conversationPagination = [
  query('offset')
    .optional()
    .isInt({ min: 0, max: 10000000 })
    .toInt()
    .withMessage('Conversation offset is invalid.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .toInt()
    .withMessage('Conversation page size is invalid.'),
];

const conversationCursor = [
  query('before').optional().isMongoId().withMessage('The message cursor is invalid.'),
];

export function createAiRouter({
  authenticate = requireAuth,
  rateLimit = aiRateLimit,
  controller = createAiController(),
} = {}) {
  const router = Router();

  router.post(
    '/chat',
    authenticate,
    rateLimit,
    ...chatValidation,
    validateRequest,
    controller.chatWithRepository,
  );
  router.post(
    '/explain-file',
    authenticate,
    rateLimit,
    ...fileExplanationValidation,
    validateRequest,
    controller.explainRepositoryFile,
  );
  router.get(
    '/files',
    authenticate,
    ...repositoryQueryFields,
    validateRequest,
    controller.listRepositoryFiles,
  );
  router.get(
    '/conversations',
    authenticate,
    ...repositoryQueryFields,
    ...conversationPagination,
    validateRequest,
    controller.listConversations,
  );
  router.get(
    '/conversations/:id',
    authenticate,
    ...conversationParams,
    ...repositoryQueryFields,
    ...conversationCursor,
    validateRequest,
    controller.getConversation,
  );
  router.delete(
    '/conversations/:id',
    authenticate,
    ...conversationParams,
    validateRequest,
    controller.deleteConversation,
  );
  return router;
}

const router = createAiRouter();

export default router;
