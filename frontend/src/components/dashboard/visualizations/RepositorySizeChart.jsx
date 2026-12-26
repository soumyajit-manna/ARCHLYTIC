import { Database, HardDrive } from 'lucide-react';
import VisualizationCard from './VisualizationCard.jsx';
import { formatRepositorySize } from '../../../utils/visualizationData.js';

export default function RepositorySizeChart({ sizeInKilobytes }) {
  const formattedSize = formatRepositorySize(sizeInKilobytes);
  return (
    <VisualizationCard
      description="A single repository-level GitHub metadata value; no file-size distribution is inferred."
      emptyMessage={formattedSize === null ? 'GitHub did not provide repository size metadata.' : null}
      id="analysis-repository-size"
      title="Repository size"
    >
      <div className="repository-size-visualization">
        <span className="repository-size-visualization__icon"><HardDrive size={19} aria-hidden="true" /></span>
        <div>
          <strong>{formattedSize}</strong>
          <span><Database size={13} aria-hidden="true" /> GitHub repository size</span>
        </div>
        <p>Reported in KB by GitHub and converted for readability. This is not a source-code byte count.</p>
      </div>
    </VisualizationCard>
  );
}
