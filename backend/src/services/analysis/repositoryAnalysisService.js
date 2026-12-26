import HttpError from '../../utils/HttpError.js';
import { getRepositorySnapshot } from '../githubService.js';
import { analyzeCommitActivity } from './commitAnalysis.js';
import { analyzeContributors } from './contributorAnalysis.js';
import { analyzeRepositoryHealth as buildHealthAnalysis } from './healthAnalysis.js';
import { analyzeLanguages } from './languageAnalysis.js';
import { generateRepositoryInsights } from './insightsGenerator.js';
import { analyzeRepositoryStructure as buildStructureAnalysis } from './structureAnalysis.js';
import { detectTechnologies } from './technologyDetection.js';

function buildAvailability(snapshot) {
  const failedSections = new Set(snapshot.errors.map((error) => error.section));
  const failedTechnologySources = Number(
    failedSections.has('languages'),
  ) + Number(failedSections.has('contents'));
  return {
    health: 'available',
    languages: failedSections.has('languages') ? 'unavailable' : 'available',
    commits: failedSections.has('commits') ? 'unavailable' : 'available',
    contributors: failedSections.has('contributors') ? 'unavailable' : 'available',
    structure: failedSections.has('contents') ? 'unavailable' : 'available',
    technologyStack: failedTechnologySources === 2
      ? 'unavailable'
      : failedTechnologySources === 1
        ? 'partial'
        : 'available',
  };
}

export function buildRepositoryAnalysis(snapshot, now = new Date()) {
  const health = buildHealthAnalysis(snapshot.overview, now);
  const languages = snapshot.languages === null
    ? null
    : analyzeLanguages(snapshot.languages, snapshot.overview.primaryLanguage);
  const commits = snapshot.commits === null
    ? null
    : analyzeCommitActivity(snapshot.commits, now);
  const contributors = snapshot.contributors === null
    ? null
    : analyzeContributors(snapshot.contributors);
  const structure = snapshot.contents === null
    ? null
    : buildStructureAnalysis(snapshot.contents);
  const technologies = detectTechnologies({
    languages: snapshot.languages || {},
    contents: snapshot.contents || [],
  });
  const availability = buildAvailability(snapshot);
  const insights = generateRepositoryInsights({
    health,
    languages,
    commits,
    contributors,
    structure,
    technologies,
  });

  return {
    repository: snapshot.overview,
    health,
    languages,
    commits,
    contributors,
    structure,
    technologyStack: technologies,
    insights,
    availability,
    unavailableSections: snapshot.errors.map(({ section, message, statusCode, retryAfterSeconds }) => ({
      section,
      message,
      statusCode,
      ...(Number.isInteger(retryAfterSeconds) ? { retryAfterSeconds } : {}),
    })),
  };
}

async function loadAnalysis(owner, repository, sections, now) {
  const snapshot = await getRepositorySnapshot(owner, repository, sections);
  return buildRepositoryAnalysis(snapshot, now);
}

function throwSectionError(analysis, section) {
  const unavailable = analysis.unavailableSections.find((item) => item.section === section);
  if (unavailable) {
    throw new HttpError(
      unavailable.statusCode,
      unavailable.message,
      { retryAfterSeconds: unavailable.retryAfterSeconds },
    );
  }
}

export async function analyzeRepository(owner, repository, now = new Date()) {
  return loadAnalysis(owner, repository, undefined, now);
}

export async function analyzeRepositoryHealth(owner, repository, now = new Date()) {
  const analysis = await loadAnalysis(owner, repository, [], now);
  return analysis.health;
}

export async function analyzeRepositoryLanguages(owner, repository, now = new Date()) {
  const analysis = await loadAnalysis(owner, repository, ['languages'], now);
  throwSectionError(analysis, 'languages');
  return analysis.languages;
}

export async function analyzeRepositoryCommits(owner, repository, now = new Date()) {
  const analysis = await loadAnalysis(owner, repository, ['commits'], now);
  throwSectionError(analysis, 'commits');
  return analysis.commits;
}

export async function analyzeRepositoryContributors(owner, repository, now = new Date()) {
  const analysis = await loadAnalysis(owner, repository, ['contributors'], now);
  throwSectionError(analysis, 'contributors');
  return analysis.contributors;
}

export async function analyzeRepositoryStructure(owner, repository, now = new Date()) {
  const analysis = await loadAnalysis(owner, repository, ['contents'], now);
  throwSectionError(analysis, 'contents');
  return analysis.structure;
}
