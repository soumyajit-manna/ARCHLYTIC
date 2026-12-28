const LAST_REPOSITORY_KEY_PREFIX = 'repolens:last-repository:';

export function getRepositoryOverviewPath(repository) {
  if (!repository?.owner || !repository?.repo) {
    return '/dashboard/repositories';
  }

  return `/dashboard/repositories/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repo)}`;
}

export function getRepositoryContextFromPathname(pathname) {
  const match = pathname.match(
    /^\/dashboard\/repositories\/([^/]+)\/([^/]+)(?:\/(?:architecture|dependencies|ai-assistant|technology|health-score))?\/?$/,
  );
  if (!match) {
    return null;
  }

  try {
    const owner = decodeURIComponent(match[1]);
    const repo = decodeURIComponent(match[2]);
    return owner && repo ? { owner, repo } : null;
  } catch {
    return null;
  }
}

export function readLastRepository(userId) {
  if (!userId || typeof window === 'undefined') {
    return null;
  }

  try {
    const value = window.sessionStorage.getItem(`${LAST_REPOSITORY_KEY_PREFIX}${userId}`);
    if (!value) {
      return null;
    }

    const repository = JSON.parse(value);
    return typeof repository?.owner === 'string' &&
      repository.owner.length > 0 &&
      typeof repository?.repo === 'string' &&
      repository.repo.length > 0
      ? repository
      : null;
  } catch {
    return null;
  }
}

export function rememberRepository(userId, repository) {
  if (!userId || !repository?.owner || !repository?.repo || typeof window === 'undefined') {
    return;
  }

  try {
    window.sessionStorage.setItem(
      `${LAST_REPOSITORY_KEY_PREFIX}${userId}`,
      JSON.stringify(repository),
    );
  } catch (error) {
    console.warn('[navigation] Could not persist the current repository for this tab.', error);
  }
}

export function clearLastRepository(userId) {
  if (!userId || typeof window === 'undefined') {
    return;
  }

  try {
    window.sessionStorage.removeItem(`${LAST_REPOSITORY_KEY_PREFIX}${userId}`);
  } catch (error) {
    console.warn('[navigation] Could not clear the current repository for this tab.', error);
  }
}
