const MAX_TOP_CONTRIBUTORS = 10;

export function analyzeContributors(result = {}) {
  const contributors = Array.isArray(result?.contributors)
    ? result.contributors.filter((contributor) =>
        contributor && typeof contributor === 'object')
    : [];
  const knownContributionTotal = contributors.reduce(
    (total, contributor) => total +
      (Number.isFinite(contributor.contributions) && contributor.contributions >= 0
        ? contributor.contributions
        : 0),
    0,
  );
  const missingContributionCounts = contributors.some(
    (contributor) => !Number.isFinite(contributor.contributions),
  );
  const distribution = contributors
    .map((contributor) => {
      const contributions = Number.isFinite(contributor.contributions) &&
        contributor.contributions >= 0
        ? contributor.contributions
        : null;
      return {
        username: contributor.username || null,
        avatarUrl: contributor.avatarUrl || null,
        profileUrl: contributor.profileUrl || null,
        contributions,
        contributionSharePercentage: knownContributionTotal > 0 && contributions !== null
          ? (contributions / knownContributionTotal) * 100
          : null,
      };
    })
    .sort((left, right) => (right.contributions ?? -1) - (left.contributions ?? -1));

  return {
    totalContributorsReturned: contributors.length,
    knownContributionTotal,
    topContributors: distribution.slice(0, MAX_TOP_CONTRIBUTORS),
    contributionDistribution: distribution,
    limitReached: Boolean(result?.limitReached),
    contributionCountsIncomplete: missingContributionCounts,
    sampleScope: result?.limitReached
      ? 'The contributor list reached the 300-entry API limit.'
      : 'Statistics represent contributors returned by the GitHub API.',
    isComplete: !result.limitReached && !missingContributionCounts,
  };
}
