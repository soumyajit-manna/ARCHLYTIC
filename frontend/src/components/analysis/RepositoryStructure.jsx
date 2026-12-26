import { FileCode2, Folder, FolderTree } from 'lucide-react';
import Card from '../common/Card.jsx';
import AnalysisSection from './AnalysisSection.jsx';

export default function RepositoryStructure({ analysis }) {
  if (!analysis) {
    return (
      <AnalysisSection title="Repository structure">
        <p className="analysis-empty">Root-level structure data is unavailable.</p>
      </AnalysisSection>
    );
  }

  return (
    <AnalysisSection
      description={analysis.scope}
      title="Repository structure"
    >
      <div className="structure-summary">
        <Card>
          <FolderTree size={17} aria-hidden="true" />
          <span>Root folders</span>
          <strong>{analysis.rootDirectoryCount}</strong>
        </Card>
        <Card>
          <FileCode2 size={17} aria-hidden="true" />
          <span>Root files</span>
          <strong>{analysis.rootFileCount}</strong>
        </Card>
      </div>
      <div className="structure-columns">
        <Card className="structure-list-card">
          <h3><Folder size={16} aria-hidden="true" /> Root folders</h3>
          {analysis.rootDirectories.length
            ? <ul>{analysis.rootDirectories.slice(0, 30).map((item) => <li key={item.path}>{item.name}</li>)}</ul>
            : <p>No root-level folders were returned.</p>}
          {analysis.rootDirectories.length > 30 && (
            <small>Showing 30 of {analysis.rootDirectoryCount} folders.</small>
          )}
        </Card>
        <Card className="structure-list-card">
          <h3><FileCode2 size={16} aria-hidden="true" /> Important root files</h3>
          {analysis.importantFiles.length
            ? <ul>{analysis.importantFiles.map((name) => <li key={name}>{name}</li>)}</ul>
            : <p>No recognized configuration or project marker files were found.</p>}
        </Card>
      </div>
    </AnalysisSection>
  );
}
