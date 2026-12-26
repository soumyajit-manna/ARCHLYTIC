import HttpError from '../../utils/HttpError.js';

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSelector(selector) {
  let normalized = stripQuotes(selector).trim();
  if (normalized.startsWith('npm:')) normalized = normalized.slice(4);
  const separator = normalized.startsWith('@')
    ? normalized.indexOf('@', normalized.indexOf('/') + 1)
    : normalized.indexOf('@');
  if (separator <= 0) return null;
  return {
    name: normalized.slice(0, separator),
    requestedRange: normalized.slice(separator + 1),
  };
}

function splitEntryKeys(value) {
  const result = [];
  let current = '';
  let quote = null;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if ((character === '"' || character === "'") && value[index - 1] !== '\\') {
      quote = quote === character ? null : (quote || character);
    }
    if (character === ',' && !quote) {
      result.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result.map(stripQuotes);
}

function parseDependencyLine(line) {
  const trimmed = line.trim();
  const match = /^("?[^"]+"?|'?[^']+'?)\s+"([^"]+)"$/.exec(trimmed);
  if (match) {
    return {
      name: stripQuotes(match[1]),
      requestedRange: match[2],
    };
  }
  const rawMatch = /^(\S+)\s+(.+)$/.exec(trimmed);
  if (!rawMatch) return null;
  return {
    name: stripQuotes(rawMatch[1]),
    requestedRange: stripQuotes(rawMatch[2]),
  };
}

export function parseYarnLock(content, directDependencies = []) {
  if (typeof content !== 'string') {
    throw new HttpError(422, 'yarn.lock must contain text.');
  }

  const lines = content.split(/\r?\n/);
  const entries = [];
  let current = null;
  let dependencyBlock = null;

  function flush() {
    if (current) entries.push(current);
    current = null;
    dependencyBlock = null;
  }

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indentation = line.length - line.trimStart().length;
    if (indentation === 0 && line.trim().endsWith(':')) {
      flush();
      const keyText = line.trim().slice(0, -1);
      const selectors = splitEntryKeys(keyText);
      current = {
        selectors,
        version: null,
        dependencies: [],
        optionalDependencies: [],
      };
      dependencyBlock = null;
      continue;
    }
    if (!current) continue;
    const trimmed = line.trim();
    if (indentation === 2 && trimmed === 'dependencies:') {
      dependencyBlock = 'dependencies';
      continue;
    }
    if (indentation === 2 && trimmed === 'optionalDependencies:') {
      dependencyBlock = 'optionalDependencies';
      continue;
    }
    if (indentation === 2 && trimmed.startsWith('version ')) {
      current.version = stripQuotes(trimmed.slice('version'.length).trim());
      dependencyBlock = null;
      continue;
    }
    if (indentation === 2 && trimmed.startsWith('resolution ')) {
      dependencyBlock = null;
      continue;
    }
    if (indentation >= 4 && dependencyBlock) {
      const dependency = parseDependencyLine(trimmed);
      if (dependency) current[dependencyBlock].push(dependency);
    }
  }
  flush();

  const selectorMap = new Map();
  const parsedEntries = [];
  for (const entry of entries) {
    const selectorDetails = entry.selectors
      .map(parseSelector)
      .filter(Boolean);
    if (!selectorDetails.length) continue;
    const packageName = selectorDetails[0].name;
    const parsed = {
      name: packageName,
      version: entry.version,
      dependencies: [
        ...entry.dependencies,
        ...entry.optionalDependencies,
      ],
      source: 'yarn.lock',
    };
    parsedEntries.push(parsed);
    for (const selector of selectorDetails) {
      selectorMap.set(
        `${selector.name}@${selector.requestedRange}`,
        parsed,
      );
    }
  }

  const relationships = [];
  for (const parsed of parsedEntries) {
    for (const dependency of parsed.dependencies) {
      const target = selectorMap.get(
        `${dependency.name}@${dependency.requestedRange}`,
      );
      if (!target) continue;
      relationships.push({
        fromName: parsed.name,
        fromVersion: parsed.version,
        toName: target.name,
        toVersion: target.version,
        requestedRange: dependency.requestedRange,
        source: 'yarn.lock',
      });
    }
  }

  const directResolved = new Map();
  const directRanges = new Map();
  for (const direct of directDependencies) {
    directRanges.set(direct.name, {
      requestedRange: direct.requestedRange,
      dependencyType: direct.dependencyType,
    });
    const resolved = selectorMap.get(
      `${direct.name}@${direct.requestedRange}`,
    );
    if (resolved?.version) {
      directResolved.set(direct.name, resolved.version);
    }
  }

  return {
    packages: parsedEntries,
    relationships,
    directResolved,
    directRanges,
  };
}
