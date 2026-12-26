function createInsight(category, title, message, evidence = []) {
  return {
    id: `${category}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    category,
    title,
    message,
    evidence,
  };
}

export function generateRepositoryInsights({
  health,
  languages,
  commits,
  contributors,
  structure,
  technologies = [],
} = {}) {
  const insights = [];

  for (const observation of health?.observations || []) {
    insights.push(createInsight(
      observation.category,
      observation.title,
      observation.message,
      observation.evidence,
    ));
  }

  if (languages) {
    if (languages.dominantLanguage) {
      insights.push(createInsight(
        'informational',
        'Dominant language',
        `${languages.dominantLanguage} has the largest share of reported language bytes.`,
        [
          `${languages.dominantLanguage}: ${languages.dominantLanguagePercentage.toFixed(2)}%`,
        ],
      ));
    }
    if (languages.languageCount > 1) {
      insights.push(createInsight(
        'informational',
        'Multiple languages detected',
        `GitHub reported ${languages.languageCount} languages for this repository.`,
        [`${languages.totalBytes} total language bytes.`],
      ));
    } else if (languages.languageCount === 0) {
      insights.push(createInsight(
        'informational',
        'Language data unavailable',
        'GitHub returned no language byte data for this repository.',
      ));
    }
  }

  if (commits) {
    if (commits.retrievedCommitCount === 0) {
      insights.push(createInsight(
        'informational',
        'No recent commits returned',
        'GitHub returned no commits in the recent-commit sample; this does not establish lifetime commit activity.',
        ['Recent commits endpoint'],
      ));
    } else if (commits.latestCommitDate) {
      insights.push(createInsight(
        'informational',
        'Recent commit sample',
        `${commits.retrievedCommitCount} recent commits were retrieved; lifetime commit totals are not available.`,
        [`Most recent returned commit: ${commits.latestCommitDate}.`],
      ));
    }
  }

  if (contributors) {
    if (contributors.totalContributorsReturned === 0) {
      insights.push(createInsight(
        'informational',
        'No contributors returned',
        'GitHub returned no contributor entries for this repository.',
      ));
    } else {
      const topThreeShare = contributors.contributionDistribution
        .slice(0, 3)
        .reduce((total, contributor) =>
          total + (contributor.contributionSharePercentage || 0), 0);
      if (contributors.knownContributionTotal > 0 && topThreeShare >= 80) {
        insights.push(createInsight(
          'informational',
          'Contribution concentration',
          `The top three returned contributors account for ${topThreeShare.toFixed(1)}% of known contributions in this sample.`,
          [contributors.sampleScope],
        ));
      }
    }
  }

  if (structure?.hasReadme) {
    insights.push(createInsight(
      'positive',
      'README available',
      'A README file is present in the repository root.',
      structure.importantFiles.filter((name) => name.toLowerCase().startsWith('readme')),
    ));
  }
  if (structure?.hasTestDirectory) {
    insights.push(createInsight(
      'positive',
      'Test directory detected',
      'A common test directory is present at the repository root.',
      structure.commonDirectories.filter((name) =>
        ['tests', 'test', '__tests__'].includes(name.toLowerCase())),
    ));
  }
  if (technologies.some((technology) => technology.name === 'Docker')) {
    insights.push(createInsight(
      'informational',
      'Docker configuration detected',
      'A Docker configuration file is present at the repository root.',
      technologies.find((technology) => technology.name === 'Docker').evidence
        .flatMap((evidence) => evidence.value),
    ));
  }

  return insights;
}
