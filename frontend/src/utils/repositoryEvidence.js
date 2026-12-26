export function getRepositoryEvidenceUrl(value, structure) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalizedValue = value.trim().replace(/\/+$/, '');
  if (!normalizedValue) {
    return null;
  }

  const entries = [
    ...(Array.isArray(structure?.rootFiles) ? structure.rootFiles : []),
    ...(Array.isArray(structure?.rootDirectories) ? structure.rootDirectories : []),
  ];
  const entry = entries.find((item) =>
    item &&
    typeof item.htmlUrl === 'string' &&
    (item.path === normalizedValue || item.name === normalizedValue));
  if (!entry) {
    return null;
  }

  try {
    const url = new URL(entry.htmlUrl);
    return url.protocol === 'https:' && url.hostname === 'github.com'
      ? url.href
      : null;
  } catch {
    return null;
  }
}
