import assert from 'node:assert/strict';
import test from 'node:test';
import HttpError from '../src/utils/HttpError.js';
import { createRepositoryContextBuilder } from '../src/services/ai/repositoryContext.js';

const analysis = {
  repository: {
    name: 'Repo',
    fullName: 'octocat/Repo',
    owner: { username: 'octocat' },
    description: 'Repository description, leaked API_KEY=example-private-key',
    primaryLanguage: 'JavaScript',
    stars: 12,
    forks: 3,
    defaultBranch: 'main',
    size: 125,
    license: { name: 'MIT License', spdxId: 'MIT' },
  },
  languages: {
    distribution: [{ name: 'JavaScript', bytes: 100, percentage: 100 }],
  },
  contributors: {
    totalContributorsReturned: 1,
    knownContributionTotal: 7,
    sampleScope: 'Returned contributors only.',
    topContributors: [{ username: 'octocat', contributions: 7 }],
  },
  commits: {
    recentCommits: [{ sha: '1234567890', date: '2026-01-01', authorUsername: 'octocat', message: 'Initial commit' }],
  },
  health: {
    observations: [{ category: 'positive', title: 'Description available', message: 'Description found.', evidence: ['Repository description'] }],
  },
  technologyStack: [{ name: 'JavaScript', category: 'language', evidence: [{ source: 'GitHub language metadata', value: 'JavaScript' }] }],
  structure: {
    rootDirectories: [{ name: 'src' }],
    importantFiles: ['README.md'],
    scope: 'Root-level contents.',
  },
  unavailableSections: [],
};

const tree = {
  truncated: false,
  truncationReasons: [],
  entries: [
    { path: 'src', type: 'directory' },
    { path: 'src/index.js', name: 'index.js', type: 'file', size: 18 },
    { path: 'package.json', name: 'package.json', type: 'file', size: 80 },
  ],
};

test('builds capped context from repository metadata, analysis, architecture and numbered files', async () => {
  let analysisCalls = 0;
  let treeCalls = 0;
  const builder = createRepositoryContextBuilder({
    loadAnalysis: async () => {
      analysisCalls += 1;
      return analysis;
    },
    loadTree: async () => {
      treeCalls += 1;
      return tree;
    },
    loadFile: async (_owner, _repository, path) => ({
      path,
      size: 19,
      content: 'export const count = 1;\n',
      htmlUrl: 'https://github.com/octocat/Repo/blob/main/src/index.js',
    }),
  });

  const result = await builder.build({
    owner: 'octocat',
    repository: 'Repo',
    filePaths: ['src/index.js'],
  });
  assert.equal(result.repositoryMetadata.fullName, 'octocat/Repo');
  assert.equal(result.repositoryMetadata.stars, 12);
  assert.doesNotMatch(result.repositoryMetadata.description, /example-private-key/);
  assert.equal(result.repositoryAnalysis.languageDistribution[0].name, 'JavaScript');
  assert.equal(result.repositoryAnalysis.contributorStatistics.totalContributorsReturned, 1);
  assert.equal(result.architecture.importantDirectories[0], 'src');
  assert.deepEqual(result.architecture.configurationFiles, [{ path: 'package.json', size: 80 }]);
  assert.match(result.architecture.containmentRelationships[0].contains, /^src\//);
  assert.match(result.selectedSourceFiles[0].content, /1 \| export const count = 1;/);

  await builder.build({ owner: 'octocat', repository: 'Repo' });
  assert.equal(analysisCalls, 1);
  assert.equal(treeCalls, 1);
});

test('rejects unsupported, excessive, and over-budget selected files', async () => {
  const builder = createRepositoryContextBuilder({
    loadAnalysis: async () => analysis,
    loadTree: async () => tree,
    loadFile: async (_owner, _repository, path) => ({
      path,
      size: 18 * 1024,
      content: 'x'.repeat(18 * 1024),
    }),
  });
  await assert.rejects(
    builder.build({ owner: 'octocat', repository: 'Repo', filePaths: ['image.png'] }),
    (error) => error instanceof HttpError && error.statusCode === 415,
  );
  await assert.rejects(
    builder.build({
      owner: 'octocat',
      repository: 'Repo',
      filePaths: ['src/a.js', 'src/b.js', 'src/c.js'],
    }),
    (error) => error instanceof HttpError && error.statusCode === 400,
  );
  await assert.rejects(
    builder.build({
      owner: 'octocat',
      repository: 'Repo',
      filePaths: ['src/a.js', 'src/b.js'],
    }),
    (error) => error instanceof HttpError && error.statusCode === 413,
  );
});

test('marks unavailable architecture as unavailable rather than fabricating it', async () => {
  const builder = createRepositoryContextBuilder({
    loadAnalysis: async () => analysis,
    loadTree: async () => {
      throw new Error('GitHub unavailable');
    },
  });
  const result = await builder.build({ owner: 'octocat', repository: 'Repo' });
  assert.equal(result.architecture.available, false);
  assert.match(result.architecture.message, /could not be loaded/);
});
