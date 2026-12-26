import { CircleCheck, GitBranch, Layers3, Network } from 'lucide-react';

export default function Loader({ label = 'Loading', className = '', variant = 'default' }) {
  if (variant === 'repository') {
    return (
      <span className={`loader loader--repository ${className}`.trim()} role="status">
        <span className="repository-loader" aria-hidden="true">
          <span className="repository-loader__grid" />
          <span className="repository-loader__topline">
            <GitBranch size={13} />
            <span>Repository analysis</span>
            <i />
          </span>
          <span className="repository-loader__pipeline">
            <span className="repository-loader__step repository-loader__step--metadata"><CircleCheck size={13} /><small>Metadata</small></span>
            <span className="repository-loader__line" />
            <span className="repository-loader__step repository-loader__step--structure"><Layers3 size={13} /><small>Structure</small></span>
            <span className="repository-loader__line" />
            <span className="repository-loader__step repository-loader__step--insights"><Network size={13} /><small>Insights</small></span>
          </span>
          <span className="repository-loader__progress"><i /></span>
        </span>
        <span className="sr-only">{label}</span>
      </span>
    );
  }

  return (
    <span className={`loader ${className}`.trim()} role="status">
      <span className="loader__spinner" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
