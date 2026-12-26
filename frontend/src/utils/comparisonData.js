const REPOSITORY_COLORS = ['#9b7af4', '#3ec6d4', '#78c895'];
const MAX_LANGUAGE_SERIES = 12;

export function getComparisonRepositoryName(repository) {
  return repository?.analysis?.repository?.fullName ||
    `${repository?.owner || 'unknown'}/${repository?.repo || 'repository'}`;
}

export function getComparisonRepositoryStack(repository) {
  const stack = new Map();
  const technologies = repository?.analysis?.technologyStack;
  if (Array.isArray(technologies)) {
    for (const technology of technologies) {
      if (
        typeof technology?.name !== 'string' ||
        !technology.name ||
        technology.category === 'language'
      ) continue;
      stack.set(technology.name, {
        ...technology,
        evidence: Array.isArray(technology.evidence) ? [...technology.evidence] : [],
      });
    }
  }

  return [...stack.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export function getComparisonLanguageChartData(repositories) {
  const totals = new Map();
  const availableRepositories = repositories
    .map((repository, index) => ({ repository, index }))
    .filter(({ repository }) =>
      repository.success && Array.isArray(repository.analysis?.languages?.distribution));

  for (const { repository } of availableRepositories) {
    for (const language of repository.analysis.languages.distribution) {
      if (typeof language.name !== 'string' || !Number.isFinite(language.percentage)) continue;
      totals.set(language.name, (totals.get(language.name) || 0) + language.percentage);
    }
  }

  const languages = [...totals.entries()]
    .filter(([, total]) => total > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const visibleLanguages = languages.slice(0, MAX_LANGUAGE_SERIES);

  return {
    repositories: availableRepositories.map(({ repository, index }) => ({
      name: getComparisonRepositoryName(repository),
      dataKey: `repo${index}`,
      color: REPOSITORY_COLORS[index],
    })),
    data: visibleLanguages.map(([name]) => {
      const item = { name };
      for (const { repository, index } of availableRepositories) {
        const language = repository.analysis.languages.distribution.find(
          (entry) => entry.name === name,
        );
        item[`repo${index}`] = language?.percentage ?? 0;
      }
      return item;
    }),
    omittedLanguageCount: Math.max(0, languages.length - MAX_LANGUAGE_SERIES),
  };
}

export function getComparisonActivityChartData(repositories) {
  return repositories
    .map((repository) => ({
      repository,
      commits: repository.success ? repository.analysis?.commits : null,
    }))
    .filter(({ commits }) => commits?.recentWindowCounts)
    .map(({ repository, commits }) => ({
      name: getComparisonRepositoryName(repository),
      last7Days: commits.recentWindowCounts.last7Days ?? 0,
      last30Days: commits.recentWindowCounts.last30Days ?? 0,
      last90Days: commits.recentWindowCounts.last90Days ?? 0,
    }));
}

export function getComparisonContributorChartData(repositories) {
  return repositories
    .filter((repository) =>
      repository.success &&
      Number.isFinite(repository.analysis?.contributors?.totalContributorsReturned))
    .map((repository) => ({
      name: getComparisonRepositoryName(repository),
      returnedContributors: repository.analysis.contributors.totalContributorsReturned,
    }));
}
