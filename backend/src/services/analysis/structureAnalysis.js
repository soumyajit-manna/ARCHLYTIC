const COMMON_DIRECTORIES = new Set([
  'src',
  'app',
  'components',
  'pages',
  'public',
  'assets',
  'tests',
  'test',
  '__tests__',
  'docs',
  'scripts',
  'lib',
]);

const IMPORTANT_FILES = new Set([
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'readme',
  'readme.md',
  'readme.mdx',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yaml',
  'compose.yml',
  '.gitignore',
]);

function normalizedName(item) {
  return typeof item.name === 'string' ? item.name.toLowerCase() : '';
}

export function analyzeRepositoryStructure(contents = []) {
  const rootItems = Array.isArray(contents) ? contents : [];
  const rootDirectories = rootItems.filter((item) => item?.type === 'dir');
  const rootFiles = rootItems.filter((item) => item?.type === 'file');
  const commonDirectories = rootDirectories
    .filter((item) => COMMON_DIRECTORIES.has(normalizedName(item)))
    .map((item) => item.name);
  const importantFiles = rootFiles
    .filter((item) => IMPORTANT_FILES.has(normalizedName(item)))
    .map((item) => item.name);
  const hasReadme = importantFiles.some((name) => normalizedName({ name }).startsWith('readme'));
  const hasTestDirectory = commonDirectories.some(
    (name) => ['tests', 'test', '__tests__'].includes(name.toLowerCase()),
  );

  return {
    rootItemCount: rootItems.length,
    rootDirectoryCount: rootDirectories.length,
    rootFileCount: rootFiles.length,
    rootDirectories,
    rootFiles,
    commonDirectories,
    importantFiles,
    hasReadme,
    hasTestDirectory,
    observations: [
      ...(hasReadme
        ? [{
            category: 'positive',
            title: 'README at repository root',
            message: 'A README file is present in the root contents.',
            evidence: importantFiles.filter((name) => normalizedName({ name }).startsWith('readme')),
          }]
        : []),
      ...(hasTestDirectory
        ? [{
            category: 'positive',
            title: 'Test directory detected',
            message: 'A root-level directory commonly used for tests is present.',
            evidence: commonDirectories.filter((name) =>
              ['tests', 'test', '__tests__'].includes(name.toLowerCase())),
          }]
        : []),
      ...(commonDirectories.some((name) => name.toLowerCase() === 'src')
        ? [{
            category: 'informational',
            title: 'Source directory detected',
            message: 'The repository has a root-level src directory.',
            evidence: ['src/'],
          }]
        : []),
    ],
    scope: 'Analysis is limited to GitHub root-level contents.',
  };
}
