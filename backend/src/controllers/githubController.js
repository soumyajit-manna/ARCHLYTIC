import {
  getRepositoryCommits,
  getRepositoryContents,
  getRepositoryContributors,
  getRepositoryLanguages,
  getRepositoryOverview,
} from '../services/githubService.js';
import { parseGitHubRepositoryUrl } from '../utils/githubRepository.js';

export function validateRepository(req, res, next) {
  try {
    const repository = parseGitHubRepositoryUrl(req.body?.repositoryUrl);
    res.status(200).json({
      success: true,
      valid: true,
      ...repository,
    });
  } catch (error) {
    if (error.statusCode === 400) {
      res.status(400).json({
        success: false,
        valid: false,
        owner: null,
        repository: null,
        normalizedUrl: null,
        message: error.message,
      });
      return;
    }
    next(error);
  }
}

export async function repositoryOverview(req, res) {
  const data = await getRepositoryOverview(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function repositoryLanguages(req, res) {
  const languages = await getRepositoryLanguages(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data: { languages } });
}

export async function repositoryContributors(req, res) {
  const data = await getRepositoryContributors(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function repositoryCommits(req, res) {
  const commits = await getRepositoryCommits(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data: { commits } });
}

export async function repositoryContents(req, res) {
  const contents = await getRepositoryContents(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data: { contents } });
}
