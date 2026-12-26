const MAX_TREE_ENTRIES = 10000;

function isValidTreePath(path) {
  return typeof path === 'string' &&
    path.length > 0 &&
    !path.startsWith('/') &&
    !path.split('/').some((segment) => segment === '..' || segment === '.');
}

function buildHtmlUrl(repositoryUrl, branch, path, type) {
  if (!repositoryUrl || !branch || !path) {
    return null;
  }

  let url;
  try {
    url = new URL(repositoryUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password) {
    return null;
  }

  const branchPath = branch.split('/').map(encodeURIComponent).join('/');
  const filePath = path.split('/').map(encodeURIComponent).join('/');
  const resourceType = type === 'directory' ? 'tree' : 'blob';
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}/${resourceType}/${branchPath}/${filePath}`;
}

export function normalizeGitTreeResponse(
  response,
  {
    repository,
    defaultBranch = null,
    commitSha = null,
    treeSha = null,
    maxEntries = MAX_TREE_ENTRIES,
  } = {},
) {
  const rawEntries = Array.isArray(response?.tree) ? response.tree : [];
  const entries = [];
  let invalidEntryCount = 0;

  for (const item of rawEntries.slice(0, maxEntries)) {
    if (
      !item ||
      typeof item !== 'object' ||
      !isValidTreePath(item.path) ||
      !['tree', 'blob', 'commit'].includes(item.type)
    ) {
      invalidEntryCount += 1;
      continue;
    }

    const type = item.type === 'tree'
      ? 'directory'
      : item.type === 'commit'
        ? 'submodule'
        : 'file';
    entries.push({
      path: item.path,
      name: item.path.slice(item.path.lastIndexOf('/') + 1),
      type,
      size: Number.isFinite(item.size) && item.size >= 0 ? item.size : null,
      sha: typeof item.sha === 'string' ? item.sha : null,
      htmlUrl: buildHtmlUrl(repository?.htmlUrl, defaultBranch, item.path, type),
    });
  }

  const entryLimitReached = rawEntries.length > maxEntries;
  const truncatedByGitHub = response?.truncated === true;
  const truncationReasons = [
    ...(truncatedByGitHub ? ['GitHub marked the recursive tree as truncated.'] : []),
    ...(entryLimitReached ? [`ARCHLYTIC limits the map to ${maxEntries.toLocaleString()} entries.`] : []),
    ...(invalidEntryCount ? ['Some GitHub tree entries could not be normalized.'] : []),
  ];

  return {
    repository,
    defaultBranch,
    commitSha,
    treeSha,
    entries,
    totalEntryCount: rawEntries.length,
    truncated: truncationReasons.length > 0,
    truncatedByGitHub,
    entryLimitReached,
    truncationReasons,
  };
}
