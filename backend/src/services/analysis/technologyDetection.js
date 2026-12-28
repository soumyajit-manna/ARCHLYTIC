const LANGUAGE_TECHNOLOGIES = new Map([
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['java', 'Java'],
  ['php', 'PHP'],
  ['c', 'C'],
  ['c#', 'C#'],
  ['c++', 'C++'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['ruby', 'Ruby'],
  ['kotlin', 'Kotlin'],
  ['swift', 'Swift'],
  ['shell', 'Shell'],
]);

const PACKAGE_TECHNOLOGIES = new Map([
  ['react', ['React', 'Frontend']],
  ['next', ['Next.js', 'Frontend']],
  ['vue', ['Vue.js', 'Frontend']],
  ['@angular/core', ['Angular', 'Frontend']],
  ['vite', ['Vite', 'Testing & Build Tools']],
  ['tailwindcss', ['Tailwind CSS', 'Frontend']],
  ['bootstrap', ['Bootstrap', 'Frontend']],
  ['redux', ['Redux', 'Frontend']],
  ['@reduxjs/toolkit', ['Redux', 'Frontend']],
  ['framer-motion', ['Framer Motion', 'Frontend']],
  ['express', ['Express.js', 'Backend']],
  ['@nestjs/core', ['NestJS', 'Backend']],
  ['mongoose', ['MongoDB', 'Database & Storage']],
  ['mongodb', ['MongoDB', 'Database & Storage']],
  ['mysql', ['MySQL', 'Database & Storage']],
  ['mysql2', ['MySQL', 'Database & Storage']],
  ['pg', ['PostgreSQL', 'Database & Storage']],
  ['sqlite3', ['SQLite', 'Database & Storage']],
  ['better-sqlite3', ['SQLite', 'Database & Storage']],
  ['ioredis', ['Redis', 'Database & Storage']],
  ['redis', ['Redis', 'Database & Storage']],
  ['firebase', ['Firebase', 'Database & Storage']],
  ['firebase-admin', ['Firebase', 'Backend']],
  ['@supabase/supabase-js', ['Supabase', 'Database & Storage']],
  ['jest', ['Jest', 'Testing & Build Tools']],
  ['vitest', ['Vitest', 'Testing & Build Tools']],
  ['mocha', ['Mocha', 'Testing & Build Tools']],
  ['cypress', ['Cypress', 'Testing & Build Tools']],
  ['@playwright/test', ['Playwright', 'Testing & Build Tools']],
  ['playwright', ['Playwright', 'Testing & Build Tools']],
  ['webpack', ['Webpack', 'Testing & Build Tools']],
  ['babel', ['Babel', 'Testing & Build Tools']],
  ['eslint', ['ESLint', 'Testing & Build Tools']],
  ['prettier', ['Prettier', 'Testing & Build Tools']],
  ['jsonwebtoken', ['JWT', 'Authentication & Integrations']],
  ['@clerk/clerk-react', ['Clerk', 'Authentication & Integrations']],
  ['@clerk/nextjs', ['Clerk', 'Authentication & Integrations']],
  ['stripe', ['Stripe', 'Authentication & Integrations']],
  ['razorpay', ['Razorpay', 'Authentication & Integrations']],
  ['nodemailer', ['Nodemailer', 'Authentication & Integrations']],
  ['cloudinary', ['Cloudinary', 'Authentication & Integrations']],
]);

const GENERATED_SEGMENTS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  'out',
  '.next',
  'vendor',
  'target',
  '.venv',
]);

function applicationPath(path) {
  const normalized = path.replace(/\\/g, '/');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '/' : `/${normalized.slice(0, slash).replace(/^\/+|\/+$/g, '')}`;
}

function isExcludedPath(path) {
  return path.replace(/\\/g, '/').split('/').some((segment) =>
    GENERATED_SEGMENTS.has(segment.toLowerCase()));
}

function normalizeVersion(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/(?:^|[^0-9])(\d+(?:\.\d+){0,3}(?:[-+][0-9A-Za-z.-]+)?)/);
  return match?.[1] || null;
}

function addTechnology(map, { name, category, version = null, source, path = null, application = '/', confidence = 'high', value = null }) {
  if (!name) return;
  let entry = map.get(name);
  if (!entry) {
    entry = {
      name,
      category,
      version: version || null,
      versions: version ? [version] : [],
      evidence: [],
    };
    map.set(name, entry);
  }
  if (version && !entry.versions.includes(version)) entry.versions.push(version);
  if (entry.versions.length === 1) entry.version = entry.versions[0];
  if (entry.versions.length > 1) entry.version = null;
  const evidence = {
    source,
    value: value ?? name,
    path,
    applicationPath: application,
    confidence,
  };
  if (!entry.evidence.some((item) =>
    item.source === evidence.source &&
    item.path === evidence.path &&
    item.applicationPath === evidence.applicationPath &&
    JSON.stringify(item.value) === JSON.stringify(evidence.value))) {
    entry.evidence.push(evidence);
  }
}

function parsePackageJson(content, path, map) {
  let manifest;
  try {
    manifest = JSON.parse(content);
  } catch {
    return;
  }
  const application = applicationPath(path);
  const sections = [
    manifest.dependencies,
    manifest.devDependencies,
    manifest.peerDependencies,
    manifest.optionalDependencies,
  ].filter((section) => section && typeof section === 'object');

  for (const section of sections) {
    for (const [packageName, rawVersion] of Object.entries(section)) {
      const match = PACKAGE_TECHNOLOGIES.get(packageName.toLowerCase());
      if (match) {
        addTechnology(map, {
          name: match[0],
          category: match[1],
          version: normalizeVersion(rawVersion),
          source: 'package.json dependency',
          path,
          application,
          value: packageName,
        });
      }
    }
  }
  if (typeof manifest.packageManager === 'string') {
    const manager = manifest.packageManager.toLowerCase();
    if (manager.startsWith('npm@')) addTechnology(map, { name: 'npm', category: 'Testing & Build Tools', version: normalizeVersion(manager), source: 'package.json packageManager', path, application, value: 'packageManager' });
    if (manager.startsWith('yarn@')) addTechnology(map, { name: 'Yarn', category: 'Testing & Build Tools', version: normalizeVersion(manager), source: 'package.json packageManager', path, application, value: 'packageManager' });
    if (manager.startsWith('pnpm@')) addTechnology(map, { name: 'pnpm', category: 'Testing & Build Tools', version: normalizeVersion(manager), source: 'package.json packageManager', path, application, value: 'packageManager' });
  }
  if (manifest.dependencies?.express || manifest.devDependencies?.express) addTechnology(map, { name: 'Node.js', category: 'Backend', source: 'package.json runtime evidence', path, application });
  if (manifest.dependencies?.['next'] || manifest.devDependencies?.['next']) addTechnology(map, { name: 'Node.js', category: 'Backend', source: 'package.json runtime evidence', path, application });
  if (manifest.dependencies?.react || manifest.devDependencies?.react) addTechnology(map, { name: 'Node.js', category: 'Backend', source: 'package.json runtime evidence', path, application });
  if (manifest.dependencies?.['@nestjs/core']) addTechnology(map, { name: 'Node.js', category: 'Backend', source: 'package.json runtime evidence', path, application });
}

function parseRequirements(content, path, map) {
  const application = applicationPath(path);
  const lower = content.toLowerCase();
  const packages = [
    ['django', 'Django', 'Backend'],
    ['flask', 'Flask', 'Backend'],
    ['fastapi', 'FastAPI', 'Backend'],
    ['psycopg', 'PostgreSQL', 'Database & Storage'],
    ['mysql', 'MySQL', 'Database & Storage'],
    ['redis', 'Redis', 'Database & Storage'],
  ];
  for (const [needle, name, category] of packages) {
    if (lower.split(/\r?\n/).some((line) => new RegExp(`^${needle}(?:[<=>~!\\[].*)?$`, 'i').test(line.trim()))) {
      const line = content.split(/\r?\n/).find((item) => item.toLowerCase().startsWith(needle));
      addTechnology(map, { name, category, version: normalizeVersion(line || ''), source: path.endsWith('pyproject.toml') ? 'pyproject.toml dependency' : 'requirements.txt dependency', path, application, value: line?.trim() || needle });
    }
  }
  addTechnology(map, { name: 'Python', category: 'Programming Languages', source: path.endsWith('pyproject.toml') ? 'pyproject.toml' : 'requirements.txt', path, application });
}

function parseLockfile(content, path, map) {
  const application = applicationPath(path);
  const fileName = path.split('/').pop().toLowerCase();
  if (fileName === 'yarn.lock') addTechnology(map, { name: 'Yarn', category: 'Testing & Build Tools', source: 'Yarn lockfile', path, application });
  if (fileName === 'pnpm-lock.yaml') addTechnology(map, { name: 'pnpm', category: 'Testing & Build Tools', source: 'pnpm lockfile', path, application });
  if (fileName === 'package-lock.json') addTechnology(map, { name: 'npm', category: 'Testing & Build Tools', source: 'npm lockfile', path, application });
  if (fileName === 'yarn.lock' || fileName === 'pnpm-lock.yaml') {
    for (const packageName of PACKAGE_TECHNOLOGIES.keys()) {
      if (content.includes(`"${packageName}@`) || content.includes(`${packageName}@`)) {
        const match = PACKAGE_TECHNOLOGIES.get(packageName);
        addTechnology(map, { name: match[0], category: match[1], source: 'lockfile dependency', path, application, value: packageName });
      }
    }
  }
}

function parseTextEvidence(content, path, map) {
  const normalizedPath = path.replace(/\\/g, '/');
  const fileName = normalizedPath.split('/').pop();
  const lowerName = fileName.toLowerCase();
  const lowerContent = content.toLowerCase();
  const application = applicationPath(normalizedPath);

  if (lowerName === 'dockerfile' || lowerName.startsWith('dockerfile.') || lowerName === 'docker-compose.yml' || lowerName === 'docker-compose.yaml' || lowerName === 'compose.yml' || lowerName === 'compose.yaml') {
    addTechnology(map, { name: 'Docker', category: 'DevOps & Deployment', source: 'Docker configuration', path: normalizedPath, application });
  }
  if (normalizedPath.startsWith('.github/workflows/') && /\.(ya?ml)$/.test(lowerName)) {
    addTechnology(map, { name: 'GitHub Actions', category: 'DevOps & Deployment', source: 'GitHub Actions workflow', path: normalizedPath, application });
  }
  if (/^vite\.config\./.test(lowerName)) addTechnology(map, { name: 'Vite', category: 'Testing & Build Tools', source: 'Vite configuration', path: normalizedPath, application });
  if (/^next\.config\./.test(lowerName)) addTechnology(map, { name: 'Next.js', category: 'Frontend', source: 'Next.js configuration', path: normalizedPath, application });
  if (/^jest\.config\./.test(lowerName)) addTechnology(map, { name: 'Jest', category: 'Testing & Build Tools', source: 'Jest configuration', path: normalizedPath, application });
  if (/^vitest\.config\./.test(lowerName)) addTechnology(map, { name: 'Vitest', category: 'Testing & Build Tools', source: 'Vitest configuration', path: normalizedPath, application });
  if (/^playwright\.config\./.test(lowerName)) addTechnology(map, { name: 'Playwright', category: 'Testing & Build Tools', source: 'Playwright configuration', path: normalizedPath, application });
  if (/^cypress\.config\./.test(lowerName)) addTechnology(map, { name: 'Cypress', category: 'Testing & Build Tools', source: 'Cypress configuration', path: normalizedPath, application });
  if (/^tailwind\.config\./.test(lowerName)) addTechnology(map, { name: 'Tailwind CSS', category: 'Frontend', source: 'Tailwind CSS configuration', path: normalizedPath, application });
  if (lowerName === 'pom.xml') addTechnology(map, { name: 'Java', category: 'Programming Languages', source: 'Maven configuration', path: normalizedPath, application });
  if (/^build\.gradle(\.kts)?$/.test(lowerName)) addTechnology(map, { name: 'Java', category: 'Programming Languages', source: 'Gradle configuration', path: normalizedPath, application });
  if (lowerName === 'composer.json') addTechnology(map, { name: 'PHP', category: 'Programming Languages', source: 'Composer manifest', path: normalizedPath, application });
  if (lowerName === 'gemfile') addTechnology(map, { name: 'Ruby', category: 'Programming Languages', source: 'Gemfile', path: normalizedPath, application });
  if (lowerName === 'cargo.toml') addTechnology(map, { name: 'Rust', category: 'Programming Languages', source: 'Cargo manifest', path: normalizedPath, application });
  if (lowerName === 'go.mod') addTechnology(map, { name: 'Go', category: 'Programming Languages', source: 'Go module manifest', path: normalizedPath, application });
  if (lowerName === 'kubernetes.yaml' || lowerName === 'k8s.yaml') addTechnology(map, { name: 'Kubernetes', category: 'DevOps & Deployment', source: 'Kubernetes configuration', path: normalizedPath, application });
  if (lowerContent.includes('spring boot') || lowerContent.includes('org.springframework.boot')) addTechnology(map, { name: 'Spring Boot', category: 'Backend', source: 'Spring configuration evidence', path: normalizedPath, application });
  if (lowerContent.includes('laravel')) addTechnology(map, { name: 'Laravel', category: 'Backend', source: 'PHP configuration evidence', path: normalizedPath, application });
  if (lowerName === 'vercel.json') addTechnology(map, { name: 'Vercel', category: 'DevOps & Deployment', source: 'Vercel configuration', path: normalizedPath, application });
  if (lowerName === 'netlify.toml') addTechnology(map, { name: 'Netlify', category: 'DevOps & Deployment', source: 'Netlify configuration', path: normalizedPath, application });
  if (lowerName === 'render.yaml') addTechnology(map, { name: 'Render', category: 'DevOps & Deployment', source: 'Render configuration', path: normalizedPath, application });
}

export function detectTechnologyStack({ languages = {}, contents = [], evidenceFiles = [] } = {}) {
  const technologies = new Map();
  const languageData = languages && typeof languages === 'object' && !Array.isArray(languages) ? languages : {};
  const rootFiles = (Array.isArray(contents) ? contents : []).filter((item) =>
    item?.type === 'file' && typeof item.name === 'string');

  for (const [languageName, bytes] of Object.entries(languageData)) {
    const name = LANGUAGE_TECHNOLOGIES.get(languageName.toLowerCase());
    if (name) addTechnology(technologies, { name, category: 'Programming Languages', source: 'GitHub language metadata', value: languageName, application: '/', confidence: Number(bytes) > 0 ? 'high' : 'medium' });
  }

  for (const item of rootFiles) {
    const lowerName = item.name.toLowerCase();
    if (/\.(cjs|js|jsx|mjs)$/i.test(lowerName)) addTechnology(technologies, { name: 'JavaScript', category: 'Programming Languages', source: 'Repository filename', value: item.name, path: item.path || item.name, application: '/' });
    if (/\.(cts|mts|ts|tsx)$/i.test(lowerName)) addTechnology(technologies, { name: 'TypeScript', category: 'Programming Languages', source: 'Repository filename', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'package.json') addTechnology(technologies, { name: 'Node.js', category: 'Backend', source: 'Root-level package manifest', value: item.name, path: item.path || item.name, application: '/' });
    if (/^vite\.config\./.test(lowerName)) addTechnology(technologies, { name: 'Vite', category: 'Testing & Build Tools', source: 'Root-level configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (/^next\.config\./.test(lowerName)) addTechnology(technologies, { name: 'Next.js', category: 'Frontend', source: 'Root-level configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (/^jest\.config\./.test(lowerName)) addTechnology(technologies, { name: 'Jest', category: 'Testing & Build Tools', source: 'Root-level configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (/^vitest\.config\./.test(lowerName)) addTechnology(technologies, { name: 'Vitest', category: 'Testing & Build Tools', source: 'Root-level configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (/^playwright\.config\./.test(lowerName)) addTechnology(technologies, { name: 'Playwright', category: 'Testing & Build Tools', source: 'Root-level configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'dockerfile' || /^docker-compose\.(yml|yaml)$/.test(lowerName) || /^compose\.(yml|yaml)$/.test(lowerName)) addTechnology(technologies, { name: 'Docker', category: 'DevOps & Deployment', source: 'Root-level Docker configuration', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'requirements.txt' || lowerName === 'pyproject.toml') addTechnology(technologies, { name: 'Python', category: 'Programming Languages', source: 'Root-level Python manifest', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'pom.xml' || /^build\.gradle(\.kts)?$/.test(lowerName)) addTechnology(technologies, { name: 'Java', category: 'Programming Languages', source: 'Root-level Java manifest', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'composer.json') addTechnology(technologies, { name: 'PHP', category: 'Programming Languages', source: 'Root-level Composer manifest', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'go.mod') addTechnology(technologies, { name: 'Go', category: 'Programming Languages', source: 'Root-level Go manifest', value: item.name, path: item.path || item.name, application: '/' });
    if (lowerName === 'cargo.toml') addTechnology(technologies, { name: 'Rust', category: 'Programming Languages', source: 'Root-level Cargo manifest', value: item.name, path: item.path || item.name, application: '/' });
  }

  for (const file of Array.isArray(evidenceFiles) ? evidenceFiles : []) {
    if (!file || typeof file.path !== 'string' || isExcludedPath(file.path)) continue;
    const content = typeof file.content === 'string' ? file.content : '';
    const lowerName = file.path.split('/').pop().toLowerCase();
    if (lowerName === 'package.json') parsePackageJson(content, file.path, technologies);
    if (lowerName === 'requirements.txt' || lowerName === 'pyproject.toml') parseRequirements(content, file.path, technologies);
    if (['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].includes(lowerName)) parseLockfile(content, file.path, technologies);
    parseTextEvidence(content, file.path, technologies);
  }

  const technologyList = [...technologies.values()]
    .sort((left, right) => left.name.localeCompare(right.name));

  const applications = new Map();
  for (const technology of technologyList) {
    for (const evidence of technology.evidence) {
      if (!evidence.applicationPath) continue;
      if (!applications.has(evidence.applicationPath)) applications.set(evidence.applicationPath, new Map());
      const appTechnologies = applications.get(evidence.applicationPath);
      if (!appTechnologies.has(technology.name)) appTechnologies.set(technology.name, technology);
    }
  }
  const applicationList = [...applications.entries()]
    .filter(([path]) => path !== '/')
    .map(([path, appTechnologies]) => ({
      path,
      name: path === '/' ? 'Repository root' : `${path.replace(/^\//, '')} Application`,
      technologies: [...appTechnologies.values()].sort((left, right) => left.name.localeCompare(right.name)),
    }))
    .sort((left, right) => left.path.localeCompare(right.path));

  return {
    technologies: technologyList,
    applications: applicationList.length > 1 ? applicationList : [],
  };
}

export function detectTechnologies(input = {}) {
  return detectTechnologyStack(input).technologies;
}
