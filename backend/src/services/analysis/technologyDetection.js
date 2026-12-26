const LANGUAGE_TECHNOLOGIES = new Map([
  ['javascript', ['JavaScript', 'language']],
  ['typescript', ['TypeScript', 'language']],
  ['python', ['Python', 'language']],
  ['java', ['Java', 'language']],
  ['php', ['PHP', 'language']],
  ['go', ['Go', 'language']],
  ['rust', ['Rust', 'language']],
  ['ruby', ['Ruby', 'language']],
  ['c#', ['C#', 'language']],
  ['c++', ['C++', 'language']],
]);

function addEvidence(technologies, name, category, evidence) {
  const existing = technologies.get(name);
  if (existing) {
    existing.evidence.push(evidence);
    return;
  }
  technologies.set(name, { name, category, evidence: [evidence] });
}

function isRootFile(item) {
  return item?.type === 'file' && typeof item.name === 'string';
}

export function detectTechnologies({ languages = {}, contents = [] } = {}) {
  const technologies = new Map();
  const languageData = languages &&
    typeof languages === 'object' &&
    !Array.isArray(languages)
    ? languages
    : {};
  const rootFiles = (Array.isArray(contents) ? contents : []).filter(isRootFile);
  const fileNames = rootFiles.map((item) => item.name);
  const lowerFileNames = fileNames.map((name) => name.toLowerCase());

  for (const language of Object.keys(languageData)) {
    const technology = LANGUAGE_TECHNOLOGIES.get(language.toLowerCase());
    if (technology) {
      addEvidence(technologies, technology[0], technology[1], {
        source: 'GitHub language metadata',
        value: language,
      });
    }
  }

  const hasJavaScriptFile = lowerFileNames.some((name) => /\.(cjs|js|jsx|mjs)$/.test(name));
  const hasTypeScriptFile = lowerFileNames.some((name) => /\.(cts|mts|ts|tsx)$/.test(name));
  if (hasJavaScriptFile && !technologies.has('JavaScript')) {
    addEvidence(technologies, 'JavaScript', 'language', {
      source: 'Root-level filename',
      value: fileNames.filter((name) => /\.(cjs|js|jsx|mjs)$/i.test(name)),
    });
  }
  if (hasTypeScriptFile && !technologies.has('TypeScript')) {
    addEvidence(technologies, 'TypeScript', 'language', {
      source: 'Root-level filename',
      value: fileNames.filter((name) => /\.(cts|mts|ts|tsx)$/i.test(name)),
    });
  }

  const fileRules = [
    { match: (name) => name === 'package.json', name: 'Node.js', category: 'runtime' },
    { match: (name) => /^vite\.config\.(js|mjs|cjs|ts|mts|cts)$/.test(name), name: 'Vite', category: 'build tool' },
    { match: (name) => /^next\.config\.(js|mjs|cjs|ts|mts|cts)$/.test(name), name: 'Next.js', category: 'framework' },
    { match: (name) => name === 'requirements.txt' || name === 'pyproject.toml', name: 'Python', category: 'language' },
    { match: (name) => name === 'pom.xml' || /^build\.gradle(\.kts)?$/.test(name), name: 'Java', category: 'language' },
    { match: (name) => name === 'composer.json', name: 'PHP', category: 'language' },
    { match: (name) => name === 'go.mod', name: 'Go', category: 'language' },
    { match: (name) => name === 'cargo.toml', name: 'Rust', category: 'language' },
    { match: (name) => name === 'dockerfile' || /^docker-compose\.(yml|yaml)$/.test(name) || /^compose\.(yml|yaml)$/.test(name), name: 'Docker', category: 'container' },
    { match: (name) => /^jest\.config\./.test(name), name: 'Jest', category: 'testing' },
    { match: (name) => /^vitest\.config\./.test(name), name: 'Vitest', category: 'testing' },
    { match: (name) => /^playwright\.config\./.test(name), name: 'Playwright', category: 'testing' },
  ];

  for (const rule of fileRules) {
    const matchingFiles = fileNames.filter((fileName) => rule.match(fileName.toLowerCase()));
    if (matchingFiles.length) {
      addEvidence(technologies, rule.name, rule.category, {
        source: 'Root-level configuration or manifest',
        value: matchingFiles,
      });
    }
  }

  return [...technologies.values()].sort((left, right) =>
    left.name.localeCompare(right.name));
}
