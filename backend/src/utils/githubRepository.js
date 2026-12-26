import HttpError from './HttpError.js';

const OWNER_PATTERN = /^(?=.{1,39}$)[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const REPOSITORY_PATTERN = /^(?!\.{1,2}$)[A-Za-z0-9_.-]{1,100}$/;

export function isValidGitHubOwner(owner) {
  return typeof owner === 'string' && OWNER_PATTERN.test(owner);
}

export function isValidGitHubRepository(repository) {
  return typeof repository === 'string' && REPOSITORY_PATTERN.test(repository);
}

export function parseGitHubRepositoryUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 2048) {
    throw new HttpError(
      400,
      'Enter a valid public GitHub repository URL in the form https://github.com/owner/repository.',
    );
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new HttpError(
      400,
      'Enter a valid public GitHub repository URL in the form https://github.com/owner/repository.',
    );
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'github.com' ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new HttpError(
      400,
      'Only public repository URLs hosted on https://github.com are supported.',
    );
  }

  const match = /^\/([^/]+)\/([^/]+)\/?$/.exec(url.pathname);
  if (!match) {
    throw new HttpError(
      400,
      'Enter a repository URL containing both an owner and repository name.',
    );
  }

  const owner = match[1];
  const repository = match[2].replace(/\.git$/i, '');
  if (
    ['orgs', 'users'].includes(owner.toLowerCase()) ||
    !isValidGitHubOwner(owner) ||
    !isValidGitHubRepository(repository)
  ) {
    throw new HttpError(
      400,
      'The GitHub owner or repository name is not valid.',
    );
  }

  return {
    owner,
    repository,
    normalizedUrl: `https://github.com/${owner}/${repository}`,
  };
}
