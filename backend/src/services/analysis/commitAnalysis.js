const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WINDOWS_DAYS = [7, 30, 90];
const CONVENTIONAL_PREFIX = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?:/i;
const MERGE_PREFIX = /^(merge|revert)\b/i;

function parseCommitDate(commit) {
  const timestamp = Date.parse(commit.date);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function getAuthorKey(commit) {
  const author = commit.authorUsername || commit.authorName;
  return typeof author === 'string' && author.trim()
    ? author.trim().toLowerCase()
    : null;
}

export function analyzeCommitActivity(commits = [], now = new Date()) {
  const datedCommits = commits
    .map((commit) => ({ commit, timestamp: parseCommitDate(commit) }))
    .filter(({ timestamp }) => timestamp !== null);
  const timestamps = datedCommits.map(({ timestamp }) => timestamp);
  const latestTimestamp = timestamps.length ? Math.max(...timestamps) : null;
  const earliestTimestamp = timestamps.length ? Math.min(...timestamps) : null;
  const sampleRangeDays = earliestTimestamp === null || latestTimestamp === null
    ? null
    : Math.max(1, Math.ceil((latestTimestamp - earliestTimestamp) / DAY_MS));
  const authorKeys = new Set(commits.map(getAuthorKey).filter(Boolean));
  const messages = commits
    .map((commit) => commit.message)
    .filter((message) => typeof message === 'string' && message.trim());
  const nowTimestamp = now.getTime();
  const recentWindowCounts = Object.fromEntries(
    RECENT_WINDOWS_DAYS.map((days) => [
      `last${days}Days`,
      datedCommits.filter(({ timestamp }) => {
        const age = nowTimestamp - timestamp;
        return age >= 0 && age <= days * DAY_MS;
      }).length,
    ]),
  );

  return {
    retrievedCommitCount: commits.length,
    latestCommitDate: latestTimestamp === null
      ? null
      : new Date(latestTimestamp).toISOString(),
    contributorsRepresented: authorKeys.size,
    datedCommitCount: datedCommits.length,
    sampleRange: {
      startDate: earliestTimestamp === null
        ? null
        : new Date(earliestTimestamp).toISOString(),
      endDate: latestTimestamp === null
        ? null
        : new Date(latestTimestamp).toISOString(),
      durationDays: sampleRangeDays,
    },
    commitsPerDayInSample: commits.length > 1 && sampleRangeDays
      ? datedCommits.length / sampleRangeDays
      : null,
    recentWindowCounts,
    messagePatterns: {
      commitsWithMessages: messages.length,
      conventionalPrefixCommits: messages.filter((message) => CONVENTIONAL_PREFIX.test(message)).length,
      mergeOrRevertCommits: messages.filter((message) => MERGE_PREFIX.test(message)).length,
    },
    recentCommits: commits.slice(0, 10),
    lifetimeCommitCountKnown: false,
  };
}
