export function getPostLoginDestination(locationState) {
  if (locationState?.logoutCompleted) {
    return '/dashboard';
  }

  const requestedPath = locationState?.from;
  return requestedPath?.pathname?.startsWith('/dashboard')
    ? {
        pathname: requestedPath.pathname,
        search: requestedPath.search,
        hash: requestedPath.hash,
      }
    : '/dashboard';
}
