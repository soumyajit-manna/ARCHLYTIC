import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Boxes,
  Braces,
  ChevronDown,
  CircleHelp,
  Database,
  KeyRound,
  Layers3,
  Wrench,
} from 'lucide-react';
import {
  SiAngular,
  SiBabel,
  SiBootstrap,
  SiCloudinary,
  SiCplusplus,
  SiCypress,
  SiDjango,
  SiDocker,
  SiEslint,
  SiExpress,
  SiFastapi,
  SiFirebase,
  SiFlask,
  SiFramer,
  SiGithubactions,
  SiGo,
  SiJavascript,
  SiJest,
  SiKubernetes,
  SiLaravel,
  SiMocha,
  SiMongodb,
  SiMysql,
  SiNestjs,
  SiNextdotjs,
  SiNodedotjs,
  SiNpm,
  SiPhp,
  SiOpenjdk,
  SiPnpm,
  SiPostgresql,
  SiPrettier,
  SiPython,
  SiReact,
  SiRedis,
  SiRedux,
  SiRuby,
  SiRust,
  SiSpringboot,
  SiSqlite,
  SiStripe,
  SiSupabase,
  SiTailwindcss,
  SiTypescript,
  SiVite,
  SiVitest,
  SiVuedotjs,
  SiWebpack,
  SiYarn,
} from '@icons-pack/react-simple-icons';
import Badge from '../common/Badge.jsx';
import Card from '../common/Card.jsx';
import AnalysisSection from './AnalysisSection.jsx';
import RepositoryEvidence from './RepositoryEvidence.jsx';

const CATEGORY_CONFIG = [
  { name: 'Programming Languages', aliases: ['language', 'languages', 'Programming Languages'], icon: Braces },
  { name: 'Frontend', aliases: ['frontend', 'Frontend', 'framework'], icon: Layers3 },
  { name: 'Backend', aliases: ['backend', 'Backend', 'runtime', 'framework'], icon: Boxes },
  { name: 'Database & Storage', aliases: ['Database & Storage', 'database'], icon: Database },
  { name: 'DevOps & Deployment', aliases: ['DevOps & Deployment', 'container', 'devops'], icon: Wrench },
  { name: 'Testing & Build Tools', aliases: ['Testing & Build Tools', 'testing', 'build tool'], icon: Wrench },
  { name: 'Authentication & Integrations', aliases: ['Authentication & Integrations', 'authentication', 'integration'], icon: KeyRound },
];

const BRAND_ICONS = {
  JavaScript: SiJavascript,
  TypeScript: SiTypescript,
  Python: SiPython,
  Java: SiOpenjdk,
  PHP: SiPhp,
  'C++': SiCplusplus,
  Go: SiGo,
  Ruby: SiRuby,
  Rust: SiRust,
  React: SiReact,
  'Next.js': SiNextdotjs,
  'Vue.js': SiVuedotjs,
  Angular: SiAngular,
  Vite: SiVite,
  'Tailwind CSS': SiTailwindcss,
  Bootstrap: SiBootstrap,
  Redux: SiRedux,
  'Framer Motion': SiFramer,
  'Node.js': SiNodedotjs,
  'Express.js': SiExpress,
  NestJS: SiNestjs,
  Django: SiDjango,
  Flask: SiFlask,
  FastAPI: SiFastapi,
  'Spring Boot': SiSpringboot,
  Laravel: SiLaravel,
  MongoDB: SiMongodb,
  MySQL: SiMysql,
  PostgreSQL: SiPostgresql,
  SQLite: SiSqlite,
  Redis: SiRedis,
  Firebase: SiFirebase,
  Supabase: SiSupabase,
  Docker: SiDocker,
  Kubernetes: SiKubernetes,
  'GitHub Actions': SiGithubactions,
  Jest: SiJest,
  Vitest: SiVitest,
  Mocha: SiMocha,
  Cypress: SiCypress,
  Webpack: SiWebpack,
  Babel: SiBabel,
  ESLint: SiEslint,
  Prettier: SiPrettier,
  npm: SiNpm,
  Yarn: SiYarn,
  pnpm: SiPnpm,
  Stripe: SiStripe,
  Cloudinary: SiCloudinary,
};

function AnimatedCount({ value }) {
  const [displayValue, setDisplayValue] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion || value === 0) {
      setDisplayValue(value);
      return;
    }
    let frame;
    const startedAt = performance.now();
    const duration = 550;
    const tick = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      setDisplayValue(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, prefersReducedMotion]);

  return <strong>{displayValue}</strong>;
}

function categoryMatches(technology, config) {
  return config.aliases.includes(technology.category);
}

export default function TechnologyStack({
  technologies = [],
  availability,
  structure,
  loading = false,
  applications = [],
  repositoryLabel = 'Repository',
}) {
  const prefersReducedMotion = useReducedMotion();
  const [expandedApplications, setExpandedApplications] = useState(() => new Set());
  const [expandedCategories, setExpandedCategories] = useState(
    () => new Set(CATEGORY_CONFIG.map((category) => category.name)),
  );
  const safeTechnologies = Array.isArray(technologies) ? technologies : [];
  const categoryGroups = CATEGORY_CONFIG.map((config) => ({
    ...config,
    items: safeTechnologies.filter((item) => categoryMatches(item, config)),
  })).filter(({ items }) => items.length > 0);
  const languageCount = safeTechnologies.filter((item) =>
    CATEGORY_CONFIG[0].aliases.includes(item.category)).length;
  const frameworkCount = safeTechnologies.filter((item) =>
    ['Frontend', 'Backend', 'frontend', 'backend', 'framework', 'runtime'].includes(item.category)).length;
  const toolCount = safeTechnologies.filter((item) =>
    ['DevOps & Deployment', 'Testing & Build Tools', 'devops', 'container', 'testing', 'build tool'].includes(item.category)).length;
  const integrationCount = safeTechnologies.filter((item) =>
    ['Authentication & Integrations', 'authentication', 'integration'].includes(item.category)).length;

  const summary = [
    { label: 'Total Technologies Detected', value: safeTechnologies.length, icon: Boxes },
    { label: 'Programming Languages', value: languageCount, icon: Braces },
    { label: 'Frameworks & Libraries', value: frameworkCount, icon: Layers3 },
    { label: 'Developer Tools', value: toolCount, icon: Wrench },
    { label: 'Integrations', value: integrationCount, icon: KeyRound },
  ];

  function toggleApplication(path) {
    setExpandedApplications((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function toggleCategory(name) {
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  return (
    <AnalysisSection
      description="Explore the technologies, frameworks, tools, and integrations powering this repository."
      title="Technology Stack"
    >
      {loading ? (
        <div className="technology-loading" aria-label="Loading technology stack">
          {Array.from({ length: 5 }).map((_, index) => (
            <span className="technology-loading__card" key={index} />
          ))}
        </div>
      ) : safeTechnologies.length === 0 ? (
        <p className="analysis-empty">
          {availability === 'unavailable'
            ? 'Technology evidence is unavailable because its source data could not be loaded.'
            : availability === 'partial'
              ? 'Some evidence sources could not be loaded; no supported technologies were identified in the available data.'
              : 'No supported technologies were identified from manifest, configuration, or GitHub language evidence.'}
        </p>
      ) : (
        <>
          {availability === 'partial' && (
            <p className="technology-partial-notice">
              Some evidence sources could not be loaded; detections below use only the available data.
            </p>
          )}
          <div className="technology-summary-grid">
            {summary.map(({ label, value, icon: Icon }, index) => (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="technology-summary-card"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                key={label}
                transition={{ delay: index * 0.055, duration: 0.32 }}
              >
                <span><Icon size={15} aria-hidden="true" /></span>
                <div>
                  <AnimatedCount value={value} />
                  <small>{label}</small>
                </div>
              </motion.div>
            ))}
          </div>

          {Array.isArray(applications) && applications.length > 1 && (
            <section className="application-breakdown" aria-labelledby="application-breakdown-title">
              <div className="application-breakdown__heading">
                <div>
                  <span className="eyebrow">Multi-app structure</span>
                  <h3 id="application-breakdown-title">Application Breakdown</h3>
                </div>
                <Badge tone="cyan">{applications.length} applications</Badge>
              </div>
              <div className="application-breakdown__list">
                {applications.map((application, index) => {
                  const expanded = expandedApplications.has(application.path);
                  const appTechnologies = Array.isArray(application.technologies)
                    ? application.technologies
                    : [];
                  return (
                    <motion.article
                      animate={{ opacity: 1, y: 0 }}
                      className="application-card"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      key={application.path}
                      transition={{ delay: index * 0.055, duration: 0.28 }}
                    >
                      <button
                        aria-expanded={expanded}
                        className="application-card__toggle"
                        onClick={() => toggleApplication(application.path)}
                        type="button"
                      >
                        <span>
                          <strong>{application.name}</strong>
                          <code>{application.path}</code>
                        </span>
                        <span className="application-card__count">
                          {appTechnologies.length} technologies
                          <motion.span
                            animate={{ rotate: expanded ? 180 : 0 }}
                            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                          >
                            <ChevronDown size={15} aria-hidden="true" />
                          </motion.span>
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.div
                            animate={{ height: 'auto', opacity: 1 }}
                            className="application-card__content"
                            exit={{ height: 0, opacity: 0 }}
                            initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: 'easeOut' }}
                          >
                            <div className="application-card__technologies">
                              {appTechnologies.map((technology) => (
                                <span key={technology.name}>
                                  {technology.name}
                                  {technology.version ? ` v${technology.version}` : ''}
                                </span>
                              ))}
                            </div>
                            {appTechnologies.flatMap((technology) =>
                              (technology.evidence || []).slice(0, 1)).slice(0, 6).map((item, evidenceIndex) => (
                                <p className="application-card__manifest" key={`${item.path}-${evidenceIndex}`}>
                                  <CircleHelp size={12} aria-hidden="true" />
                                  <RepositoryEvidence
                                    linkFiles={Boolean(item.path)}
                                    prefix={item.source}
                                    structure={structure}
                                    values={[item.path || item.value]}
                                  />
                                </p>
                              ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  );
                })}
              </div>
            </section>
          )}

          <section className="technology-tree" aria-label="Technology stack category tree">
            <div className="technology-tree__root">
              <span className="technology-tree__root-icon">
                <Boxes size={17} aria-hidden="true" />
              </span>
              <span className="technology-tree__root-copy">
                <small>Repository root</small>
                <strong>{repositoryLabel}</strong>
              </span>
              <Badge tone="cyan">{safeTechnologies.length} technologies</Badge>
            </div>
            <p className="technology-tree__note">
              Branches group detected technologies by category; they do not represent dependencies.
            </p>
            <div className="technology-tree__branches">
              {categoryGroups.map((group, categoryIndex) => {
                const config = group;
                const { items } = group;
                const expanded = expandedCategories.has(config.name);
                const CategoryIcon = config.icon;
                const branchId = `technology-branch-${categoryIndex}`;
                return (
                  <motion.section
                    animate={{ opacity: 1, y: 0 }}
                    className="technology-tree__branch"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                    key={config.name}
                    transition={{ delay: categoryIndex * 0.045, duration: 0.3 }}
                  >
                    <button
                      aria-controls={branchId}
                      aria-expanded={expanded}
                      className="technology-tree__branch-toggle"
                      onClick={() => toggleCategory(config.name)}
                      type="button"
                    >
                      <span className="technology-tree__category-icon">
                        <CategoryIcon size={15} aria-hidden="true" />
                      </span>
                      <span className="technology-tree__category-copy">
                        <strong>{config.name}</strong>
                        <small>
                          {items.length} {items.length === 1 ? 'technology' : 'technologies'}
                        </small>
                      </span>
                      <Badge tone="cyan">{items.length}</Badge>
                      <motion.span
                        animate={{ rotate: expanded ? 0 : -90 }}
                        className="technology-tree__branch-chevron"
                        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                      >
                        <ChevronDown size={15} aria-hidden="true" />
                      </motion.span>
                    </button>
                    <div
                      aria-hidden={!expanded}
                      className="technology-tree__branch-content"
                      id={branchId}
                    >
                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.ul
                            animate={{ height: 'auto', opacity: 1 }}
                            className="technology-tree__leaves"
                            exit={{ height: 0, opacity: 0 }}
                            initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                            transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: 'easeOut' }}
                          >
                            {items.map((technology, technologyIndex) => {
                              const BrandIcon = BRAND_ICONS[technology.name] || Boxes;
                              const version = technology.version ||
                                (Array.isArray(technology.versions) && technology.versions.length === 1
                                  ? technology.versions[0]
                                  : null);
                              const evidence = Array.isArray(technology.evidence)
                                ? technology.evidence
                                : [];
                              const technologyContent = (
                                <>
                                  <span className="technology-tree__brand-icon">
                                    <BrandIcon size={17} aria-hidden="true" />
                                  </span>
                                  <span className="technology-tree__leaf-copy">
                                    <strong>{technology.name}</strong>
                                  </span>
                                  <span className="technology-tree__leaf-meta">
                                    {version && <span className="technology-version">v{version}</span>}
                                    {Array.isArray(technology.versions) && technology.versions.length > 1 && (
                                      <span className="technology-version">Multiple versions</span>
                                    )}
                                    {evidence[0]?.confidence && (
                                      <span className={`technology-confidence technology-confidence--${evidence[0].confidence}`}>
                                        {evidence[0].confidence}
                                      </span>
                                    )}
                                  </span>
                                </>
                              );

                              return (
                                <motion.li
                                  animate={{ opacity: 1, x: 0 }}
                                  className="technology-tree__leaf"
                                  initial={prefersReducedMotion ? false : { opacity: 0, x: -7 }}
                                  key={technology.name}
                                  transition={{
                                    delay: prefersReducedMotion ? 0 : technologyIndex * 0.035,
                                    duration: prefersReducedMotion ? 0 : 0.2,
                                  }}
                                >
                                  {evidence.length > 0 ? (
                                    <details className="technology-tree__leaf-details">
                                      <summary className="technology-tree__leaf-summary">
                                        {technologyContent}
                                        <ChevronDown
                                          className="technology-tree__leaf-chevron"
                                          size={14}
                                          aria-hidden="true"
                                        />
                                      </summary>
                                      <div className="technology-tree__leaf-evidence">
                                        <strong>Detection evidence</strong>
                                        <ul>
                                          {evidence.slice(0, 3).map((item, index) => (
                                            <li key={`${item.source}-${item.path || index}`}>
                                              <CircleHelp size={13} aria-hidden="true" />
                                              <RepositoryEvidence
                                                linkFiles={Boolean(item.path)}
                                                prefix={item.source}
                                                structure={structure}
                                                values={[item.path || item.value]}
                                              />
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    </details>
                                  ) : (
                                    <div className="technology-tree__leaf-static">
                                      {technologyContent}
                                    </div>
                                  )}
                                </motion.li>
                              );
                            })}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.section>
                );
              })}
            </div>
          </section>
        </>
      )}
    </AnalysisSection>
  );
}
