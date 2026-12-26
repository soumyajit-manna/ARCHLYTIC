import { param } from 'express-validator';
import validateRequest from './validateRequest.js';
import {
  isValidGitHubOwner,
  isValidGitHubRepository,
} from '../utils/githubRepository.js';

const validationRules = [
  param('owner')
    .custom(isValidGitHubOwner)
    .withMessage('Enter a valid GitHub owner name.'),
  param('repo')
    .custom(isValidGitHubRepository)
    .withMessage('Enter a valid GitHub repository name.'),
];

export default [validationRules, validateRequest];
