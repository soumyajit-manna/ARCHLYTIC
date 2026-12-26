import {
  Activity,
  Bot,
  Boxes,
  GitCompareArrows,
  GitFork,
  History,
  Languages,
  PackageSearch,
  Save,
  UsersRound,
} from 'lucide-react';

const features = [
  {
    icon: Activity,
    title: 'Repository overview',
    description: 'Get a clear snapshot of a codebase, its structure, and the signals that matter.',
    tone: 'purple',
  },
  {
    icon: PackageSearch,
    title: 'Dependency explorer',
    description: 'Explore real direct, transitive, production, and development dependency relationships.',
    tone: 'cyan',
  },
  {
    icon: GitCompareArrows,
    title: 'Repository comparison',
    description: 'Compare two or three repositories using the same evidence-based analysis.',
    tone: 'blue',
  },
  {
    icon: GitFork,
    title: 'Architecture visualization',
    description: 'Explore a repository’s visible file and folder structure as an interactive map.',
    tone: 'purple',
  },
  {
    icon: Languages,
    title: 'Language & activity analytics',
    description: 'Understand language shares, recent commit samples, and repository activity.',
    tone: 'cyan',
  },
  {
    icon: UsersRound,
    title: 'Contributor insights',
    description: 'Review recent activity and the contributors present in the returned GitHub sample.',
    tone: 'cyan',
  },
  {
    icon: Bot,
    title: 'AI repository assistant',
    description: 'Ask evidence-grounded questions about repository data and selected source files.',
    tone: 'blue',
  },
  {
    icon: History,
    title: 'Analysis history',
    description: 'Revisit exact repository snapshots without running a new GitHub or Gemini analysis.',
    tone: 'purple',
  },
  {
    icon: Save,
    title: 'Saved workspace',
    description: 'Keep repositories in a personal library and export analysis reports as JSON or PDF.',
    tone: 'cyan',
  },
  {
    icon: Boxes,
    title: 'Technology signals',
    description: 'See frameworks and tools detected from repository languages and root-level evidence.',
    tone: 'blue',
  },
];

export default function FeatureGrid() {
  return (
    <div className="feature-grid">
      {features.map(({ icon: Icon, title, description, tone }) => (
        <article className="feature-card" key={title}>
          <span className={`feature-card__icon feature-card__icon--${tone}`}>
            <Icon size={19} aria-hidden="true" />
          </span>
          <h3>{title}</h3>
          <p>{description}</p>
        </article>
      ))}
    </div>
  );
}
