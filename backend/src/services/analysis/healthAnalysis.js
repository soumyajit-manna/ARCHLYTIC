const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_ACTIVITY_DAYS = 30;
const STALE_ACTIVITY_DAYS = 180;

function daysSince(value, now) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return null;
  }
  return Math.max(0, Math.floor((now.getTime() - timestamp) / DAY_MS));
}

function addObservation(observations, category, title, message, evidence) {
  observations.push({ category, title, message, evidence });
}

export function analyzeRepositoryHealth(repository, now = new Date()) {
  const ageDays = daysSince(repository.createdAt, now);
  const lastUpdatedDaysAgo = daysSince(repository.updatedAt, now);
  const lastPushedDaysAgo = daysSince(repository.pushedAt, now);
  const observations = [];

  if (lastPushedDaysAgo === null) {
    addObservation(
      observations,
      'informational',
      'Push activity unavailable',
      'GitHub did not provide a last-push date for this repository.',
      [],
    );
  } else if (lastPushedDaysAgo <= RECENT_ACTIVITY_DAYS) {
    addObservation(
      observations,
      'positive',
      'Recently updated',
      'The repository received a push within the last 30 days.',
      [`Last pushed ${lastPushedDaysAgo} days ago.`],
    );
  } else if (lastPushedDaysAgo > STALE_ACTIVITY_DAYS) {
    addObservation(
      observations,
      'warning',
      'No recent pushes',
      'The repository has not received a push in more than 180 days.',
      [`Last pushed ${lastPushedDaysAgo} days ago.`],
    );
  } else {
    addObservation(
      observations,
      'informational',
      'Recent push not detected',
      'The latest push is between 31 and 180 days old.',
      [`Last pushed ${lastPushedDaysAgo} days ago.`],
    );
  }

  if (repository.license) {
    addObservation(
      observations,
      'positive',
      'License declared',
      `GitHub reports a ${repository.license.name || 'repository'} license.`,
      [repository.license.spdxId || repository.license.name].filter(Boolean),
    );
  } else {
    addObservation(
      observations,
      'warning',
      'No license metadata',
      'GitHub does not report a license for this repository.',
      [],
    );
  }

  if (repository.description) {
    addObservation(
      observations,
      'positive',
      'Description available',
      'The repository has a description on GitHub.',
      [repository.description],
    );
  } else {
    addObservation(
      observations,
      'informational',
      'Description missing',
      'The repository does not have a GitHub description.',
      [],
    );
  }

  if (repository.defaultBranch) {
    addObservation(
      observations,
      'informational',
      'Default branch set',
      `GitHub reports ${repository.defaultBranch} as the default branch.`,
      [repository.defaultBranch],
    );
  } else {
    addObservation(
      observations,
      'warning',
      'Default branch unavailable',
      'GitHub did not report a default branch.',
      [],
    );
  }

  return {
    repositoryAgeDays: ageDays,
    lastUpdatedDaysAgo,
    lastPushedDaysAgo,
    metrics: {
      createdAt: repository.createdAt ?? null,
      updatedAt: repository.updatedAt ?? null,
      pushedAt: repository.pushedAt ?? null,
      stars: Number.isFinite(repository.stars) ? repository.stars : null,
      forks: Number.isFinite(repository.forks) ? repository.forks : null,
      watchers: Number.isFinite(repository.watchers) ? repository.watchers : null,
      openIssues: Number.isFinite(repository.openIssues) ? repository.openIssues : null,
      size: Number.isFinite(repository.size) ? repository.size : null,
      defaultBranch: repository.defaultBranch ?? null,
      license: repository.license ?? null,
      hasDescription: Boolean(repository.description),
    },
    observations,
    methodology: {
      recentActivityDays: RECENT_ACTIVITY_DAYS,
      staleActivityDays: STALE_ACTIVITY_DAYS,
    },
  };
}
