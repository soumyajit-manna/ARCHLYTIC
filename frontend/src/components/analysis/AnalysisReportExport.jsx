import { useState } from 'react';
import { ChevronDown, Download, FileJson, Printer } from 'lucide-react';
import {
  downloadAnalysisReportJson,
  downloadAnalysisReportPdf,
} from '../../utils/analysisReport.js';

export default function AnalysisReportExport({
  analysis,
  analyzedAt,
  failure,
  historical = false,
  repositoryName,
  repositoryUrl,
  status,
}) {
  const [error, setError] = useState('');

  function closeMenu(event) {
    event.currentTarget.closest('details')?.removeAttribute('open');
  }

  function handleJson(event) {
    closeMenu(event);
    setError('');
    try {
      downloadAnalysisReportJson({
        analysis,
        analyzedAt,
        failure,
        historical,
        repositoryName,
        repositoryUrl,
        status,
      });
    } catch {
      setError('Could not create the JSON report.');
    }
  }

  async function handlePdf(event) {
    closeMenu(event);
    setError('');
    try {
      await downloadAnalysisReportPdf({
        analysis,
        analyzedAt,
        failure,
        historical,
        repositoryName,
        repositoryUrl,
        status,
      });
    } catch (requestError) {
      setError(requestError.message || 'Could not open the PDF report.');
    }
  }

  return (
    <div className="analysis-report-export">
      <details className="analysis-report-export__menu">
        <summary>
          <Download size={15} aria-hidden="true" />
          <span>Export analysis report</span>
          <ChevronDown size={13} aria-hidden="true" />
        </summary>
        <div className="analysis-report-export__options">
          <button onClick={handleJson} type="button">
            <FileJson size={15} aria-hidden="true" />
            <span><strong>JSON</strong><small>Download complete stored data</small></span>
          </button>
          <button onClick={handlePdf} type="button">
            <Printer size={15} aria-hidden="true" />
            <span><strong>PDF</strong><small>Download a professional PDF report</small></span>
          </button>
        </div>
      </details>
      {error && <p className="analysis-report-export__error" role="alert">{error}</p>}
    </div>
  );
}
