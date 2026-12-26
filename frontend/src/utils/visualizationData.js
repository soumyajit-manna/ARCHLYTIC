const LANGUAGE_COLORS = [
  '#9b7af4',
  '#3ec6d4',
  '#78c895',
  '#e5b85c',
  '#e17cb6',
  '#729dde',
  '#d89059',
  '#9c9ca8',
];

export function getLanguageChartData(analysis, valueMode = 'percentage') {
  if (!Array.isArray(analysis?.distribution)) {
    return [];
  }

  return analysis.distribution
    .filter((language) =>
      typeof language.name === 'string' &&
      Number.isFinite(language.bytes) &&
      Number.isFinite(language.percentage))
    .map((language, index) => ({
      ...language,
      value: valueMode === 'bytes' ? language.bytes : language.percentage,
      color: LANGUAGE_COLORS[index] || `hsl(${(index * 137.5) % 360} 67% 66%)`,
    }))
    .sort((left, right) => right.value - left.value || left.name.localeCompare(right.name));
}

function getCommitAuthor(commit) {
  return commit.authorUsername || commit.authorName || null;
}

export function getCommitActivityChartData(analysis) {
  if (!Array.isArray(analysis?.recentCommits)) {
    return [];
  }

  const grouped = new Map();
  for (const commit of analysis.recentCommits) {
    const timestamp = Date.parse(commit.date);
    if (!Number.isFinite(timestamp)) {
      continue;
    }

    const date = new Date(timestamp).toISOString().slice(0, 10);
    const item = grouped.get(date) || { date, count: 0, authors: new Set() };
    item.count += 1;
    const author = getCommitAuthor(commit);
    if (author) {
      item.authors.add(author);
    }
    grouped.set(date, item);
  }

  return [...grouped.values()]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map(({ date, count, authors }) => ({
      date,
      count,
      authors: [...authors].sort((left, right) => left.localeCompare(right)),
    }));
}

export function getContributorChartData(analysis) {
  if (!Array.isArray(analysis?.topContributors)) {
    return [];
  }

  return analysis.topContributors
    .filter((contributor) => contributor && typeof contributor === 'object')
    .slice()
    .sort((left, right) =>
      (right.contributions ?? -1) - (left.contributions ?? -1))
    .slice(0, 10);
}

export function formatRepositorySize(sizeInKilobytes) {
  if (!Number.isFinite(sizeInKilobytes) || sizeInKilobytes < 0) {
    return null;
  }

  if (sizeInKilobytes < 1024) {
    return `${new Intl.NumberFormat().format(sizeInKilobytes)} KB`;
  }

  return `${(sizeInKilobytes / 1024).toFixed(1)} MB`;
}
