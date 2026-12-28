import { randomUUID } from 'node:crypto';
import {
  analyzeRepository,
  analyzeRepositoryCommits,
  analyzeRepositoryContributors,
  analyzeRepositoryHealth,
  analyzeRepositoryHealthScore,
  analyzeRepositoryLanguages,
  analyzeRepositoryStructure,
} from '../services/analysis/repositoryAnalysisService.js';
import { getRepositoryTree } from '../services/githubService.js';
import { createAnalysisHistoryService } from '../services/analysisHistoryService.js';

function getRequestId(req) {
  const headerValue = req.get('x-analysis-request-id');
  if (typeof headerValue === 'string' && headerValue.trim()) {
    return headerValue.trim();
  }

  function shouldSkipHistory(req) {
    return req.get('x-analysis-skip-history') === 'true';
  }
  return randomUUID();
}

function shouldSkipHistory(req) {
  return req.get('x-analysis-skip-history') === 'true';
}

function repositoryUrl(owner, repository) {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

function getHistoryRepositoryIdentity(repository, fallbackOwner, fallbackRepository) {
  if (typeof repository?.fullName === 'string') {
    const parts = repository.fullName.split('/');
    if (
      parts.length === 2 &&
      parts.every((part) => part.trim().length > 0)
    ) {
      return { owner: parts[0], repository: parts[1] };
    }
  }
  return { owner: fallbackOwner, repository: fallbackRepository };
}

function buildStatistics(repository = {}) {
  return {
    stars: repository.stars,
    forks: repository.forks,
    watchers: repository.watchers,
    openIssues: repository.openIssues,
    size: repository.size,
    defaultBranch: repository.defaultBranch,
    createdAt: repository.createdAt,
    pushedAt: repository.pushedAt,
    licenseName: repository.license?.name,
    licenseSpdxId: repository.license?.spdxId,
  };
}

function buildFailure(error, unavailableSections = []) {
  const statusCode = Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
    ? error.statusCode
    : 500;
  return {
    message: typeof error?.message === 'string'
      ? error.message
      : 'Repository analysis failed.',
    statusCode,
    retryAfterSeconds: Number.isInteger(error?.retryAfterSeconds)
      ? error.retryAfterSeconds
      : undefined,
    unavailableSections,
  };
}

export function createAnalysisController({
  loadAnalysis = analyzeRepository,
  historyService = createAnalysisHistoryService(),
} = {}) {
  return {
    async completeAnalysis(req, res) {
      const { owner, repo } = req.params;
      const requestId = getRequestId(req);
      const skipHistory = shouldSkipHistory(req);
      let data;
      try {
        data = await loadAnalysis(owner, repo);
      } catch (error) {
        if (!skipHistory) {
          try {
            await historyService.record({
              userId: req.user._id,
              requestId,
              owner,
              repository: repo,
              repositoryUrl: repositoryUrl(owner, repo),
              status: 'failed',
              failure: buildFailure(error),
            });
          } catch (historyError) {
            console.error(
              `[history] Could not record failed analysis for ${owner}/${repo}: ${historyError.message}`,
            );
          }
        }
        throw error;
      }

      const unavailableSections = Array.isArray(data?.unavailableSections)
        ? data.unavailableSections
        : [];
      const repository = data?.repository;
      const historyIdentity = getHistoryRepositoryIdentity(
        repository,
        owner,
        repo,
      );
      const completed = unavailableSections.length === 0 &&
        repository &&
        typeof repository.fullName === 'string';
      if (!skipHistory) {
        await historyService.record({
          userId: req.user._id,
          requestId,
          owner: historyIdentity.owner,
          repository: historyIdentity.repository,
          repositoryUrl: repository?.htmlUrl ||
            repositoryUrl(historyIdentity.owner, historyIdentity.repository),
          description: repository?.description,
          visibility: repository?.visibility,
          primaryLanguage: repository?.primaryLanguage,
          statistics: buildStatistics(repository),
          status: completed ? 'completed' : 'failed',
          analysis: completed ? data : null,
          failure: completed
            ? undefined
            : buildFailure(
                { message: 'Repository analysis completed with unavailable sections.' },
                unavailableSections,
              ),
        });
      }

      res.status(200).json({ success: true, data });
    },
  };
}

const analysisController = createAnalysisController();

export async function completeAnalysis(req, res) {
  return analysisController.completeAnalysis(req, res);
}

export async function healthAnalysis(req, res) {
  const data = await analyzeRepositoryHealth(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function healthScoreAnalysis(req, res) {
  const data = await analyzeRepositoryHealthScore(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function languageAnalysis(req, res) {
  const data = await analyzeRepositoryLanguages(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function commitAnalysis(req, res) {
  const data = await analyzeRepositoryCommits(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function contributorAnalysis(req, res) {
  const data = await analyzeRepositoryContributors(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function structureAnalysis(req, res) {
  const data = await analyzeRepositoryStructure(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}

export async function repositoryTree(req, res) {
  const data = await getRepositoryTree(req.params.owner, req.params.repo);
  res.status(200).json({ success: true, data });
}
