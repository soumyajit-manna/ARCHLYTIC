function safeFilePart(value) {
  const normalized = String(value || 'repository')
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || 'repository';
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return 'Unavailable';
  return new Intl.NumberFormat().format(value);
}

function safeReportUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'github.com'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function buildReportPayload({ analysis, analyzedAt, historical, repositoryUrl, status, failure }) {
  return {
    reportType: historical ? 'historical-analysis' : 'live-analysis',
    generatedAt: new Date().toISOString(),
    analyzedAt: analyzedAt || null,
    repositoryUrl: repositoryUrl || null,
    status: status || (analysis ? 'completed' : 'failed'),
    repository: analysis?.repository || null,
    statistics: analysis?.health?.metrics || null,
    analysis: analysis || null,
    failure: failure || null,
  };
}

export function createAnalysisReportJson({
  analysis,
  analyzedAt,
  historical = false,
  repositoryUrl,
  status,
  failure,
} = {}) {
  return JSON.stringify(buildReportPayload({
    analysis,
    analyzedAt,
    historical,
    repositoryUrl,
    status,
    failure,
  }), null, 2);
}

export function getAnalysisReportFilename({
  repositoryName,
  analyzedAt,
  extension,
}) {
  const date = new Date(analyzedAt);
  const datePart = Number.isNaN(date.getTime())
    ? 'analysis'
    : date.toISOString().slice(0, 10);
  return `${safeFilePart(repositoryName)}-${datePart}.${extension}`;
}

export function downloadAnalysisReportJson(options) {
  const json = createAnalysisReportJson(options);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = getAnalysisReportFilename({
    repositoryName: options.repositoryName ||
      options.analysis?.repository?.fullName ||
      'repository',
    analyzedAt: options.analyzedAt,
    extension: 'json',
  });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function createPdfDocument(options) {
  const {
    analysis,
    analyzedAt,
    historical = false,
    repositoryUrl,
    status,
    failure,
  } = options;
  const repository = analysis?.repository || {};
  const metrics = analysis?.health?.metrics || {};
  const title = repository.fullName || options.repositoryName || 'Repository analysis';
  const reportStatus = status || (analysis ? 'completed' : 'failed');
  const safeRepositoryUrl = safeReportUrl(repositoryUrl);
  const languageRows = Array.isArray(analysis?.languages?.distribution)
    ? analysis.languages.distribution
    : [];
  const commitCounts = analysis?.commits?.recentWindowCounts;
  const contributors = Array.isArray(
    analysis?.contributors?.contributionDistribution,
  )
    ? analysis.contributors.contributionDistribution
    : [];
  const directories = analysis?.structure?.rootDirectories || [];
  const files = analysis?.structure?.rootFiles || [];
  const technologies = Array.isArray(analysis?.technologyStack)
    ? analysis.technologyStack
    : [];
  const insights = Array.isArray(analysis?.insights)
    ? analysis.insights
    : [];
  const unavailableSections = Array.isArray(analysis?.unavailableSections)
    ? analysis.unavailableSections
    : [];

  return {
    title,
    reportStatus,
    historical,
    analyzedAt,
    repository,
    metrics,
    safeRepositoryUrl,
    languageRows,
    commitCounts,
    contributors,
    directories,
    files,
    technologies,
    insights,
    unavailableSections,
    failure,
  };
}

function addPdfFooter(doc, pageWidth, pageHeight, margin) {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(220, 218, 226);
    doc.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 108, 118);
    doc.text('ARCHLYTIC · Repository analysis report', margin, pageHeight - 22);
    doc.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 22, {
      align: 'right',
    });
  }
}

async function buildPdf(options) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const { analysis } = options;
  const report = createPdfDocument(options);
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  let y = 55;

  function ensureSpace(height = 24) {
    if (y + height > pageHeight - 55) {
      pdf.addPage();
      y = 55;
    }
  }

  function addText(text, options = {}) {
    const {
      size = 10,
      color = [42, 42, 48],
      font = 'normal',
      lineHeight = 14,
      indent = 0,
    } = options;
    const value = String(text ?? 'Unavailable');
    const lines = pdf.splitTextToSize(value, contentWidth - indent);
    ensureSpace(lines.length * lineHeight + 4);
    pdf.setFont('helvetica', font);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(lines, margin + indent, y, { lineHeightFactor: lineHeight / size });
    y += lines.length * lineHeight + 5;
  }

  function addSection(title) {
    ensureSpace(34);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.setTextColor(73, 55, 112);
    pdf.text(title, margin, y);
    y += 19;
  }

  function addTable(headers, rows) {
    if (!rows.length) {
      addText('No data returned.', { size: 9, color: [110, 108, 118] });
      return;
    }
    const columnWidth = contentWidth / headers.length;
    ensureSpace(30);
    pdf.setFillColor(242, 239, 248);
    pdf.rect(margin, y, contentWidth, 22, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(73, 55, 112);
    headers.forEach((header, index) => {
      pdf.text(header, margin + 7 + columnWidth * index, y + 14);
    });
    y += 27;

    rows.forEach((row) => {
      const values = row.map((value) => String(value ?? 'Unavailable'));
      const wrapped = values.map((value) =>
        pdf.splitTextToSize(value, columnWidth - 14));
      const rowHeight = Math.max(...wrapped.map((lines) => lines.length)) * 11 + 10;
      ensureSpace(rowHeight + 4);
      pdf.setDrawColor(231, 229, 235);
      pdf.line(margin, y, margin + contentWidth, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(48, 48, 54);
      wrapped.forEach((lines, index) => {
        pdf.text(lines, margin + 7 + columnWidth * index, y + 12, {
          lineHeightFactor: 1.25,
        });
      });
      y += rowHeight;
    });
    y += 8;
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(118, 87, 189);
  pdf.text('ARCHLYTIC · REPOSITORY ANALYSIS REPORT', margin, y);
  y += 24;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(24);
  pdf.setTextColor(32, 32, 38);
  const titleLines = pdf.splitTextToSize(report.title, contentWidth);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 27 + 5;

  addText(report.repository.description || 'Repository analysis snapshot', {
    size: 10,
    color: [102, 100, 110],
  });
  addText(
    `${report.historical ? 'Historical snapshot' : 'Live analysis'} · ${report.reportStatus}`,
    { size: 9, color: [118, 87, 189], font: 'bold' },
  );

  addSection('Repository details');
  addTable(
    ['Field', 'Value'],
    [
      ['Analyzed at', formatDate(report.analyzedAt)],
      ['Visibility', report.repository.visibility || 'Unavailable'],
      ['Primary language', report.repository.primaryLanguage || 'Unavailable'],
      ['Repository URL', report.safeRepositoryUrl || 'Unavailable'],
      ['Default branch', report.repository.defaultBranch || 'Unavailable'],
    ],
  );

  addSection('Repository statistics');
  addTable(
    ['Metric', 'Value'],
    [
      ['Stars', formatNumber(report.metrics.stars)],
      ['Forks', formatNumber(report.metrics.forks)],
      ['Watchers', formatNumber(report.metrics.watchers)],
      ['Open issues', formatNumber(report.metrics.openIssues)],
      ['Repository size', formatNumber(report.metrics.size)],
    ],
  );

  if (report.failure) {
    addSection('Analysis failure');
    addText(report.failure.message || 'Repository analysis failed.', {
      size: 10,
      color: [118, 46, 53],
      font: 'bold',
    });
    if (report.failure.unavailableSections?.length) {
      addTable(
        ['Section', 'Message'],
        report.failure.unavailableSections.map((item) => [
          item.section,
          item.message,
        ]),
      );
    }
  }

  if (analysis) {
    addSection('Languages');
    addTable(
      ['Language', 'Share', 'Bytes'],
      report.languageRows.map((item) => [
        item.name,
        `${item.percentage ?? 0}%`,
        formatNumber(item.bytes),
      ]),
    );

    addSection('Recent activity');
    addTable(
      ['Window', 'Commit count'],
      report.commitCounts
        ? [
            ['Last 7 days', formatNumber(report.commitCounts.last7Days)],
            ['Last 30 days', formatNumber(report.commitCounts.last30Days)],
            ['Last 90 days', formatNumber(report.commitCounts.last90Days)],
          ]
        : [],
    );

    addSection('Contributor sample');
    addTable(
      ['Contributor', 'Contributions', 'Share'],
      report.contributors.map((item) => [
        item.username,
        formatNumber(item.contributions),
        `${item.contributionSharePercentage ?? 0}%`,
      ]),
    );

    addSection('Repository structure');
    addTable(
      ['Directories', 'Files'],
      [
        [
          report.directories.map((item) => `${item.name || item}/`).join(', ') || 'None',
          report.files.map((item) => item.name || item).join(', ') || 'None',
        ],
      ],
    );

    addSection('Technology evidence');
    addTable(
      ['Technology', 'Category', 'Evidence'],
      report.technologies.map((item) => [
        item.name,
        item.category,
        (item.evidence || []).map((evidence) =>
          `${evidence.source}${Array.isArray(evidence.value)
            ? `: ${evidence.value.join(', ')}`
            : evidence.value ? `: ${evidence.value}` : ''}`).join('; '),
      ]),
    );

    addSection('Analysis insights');
    if (report.insights.length) {
      report.insights.forEach((item) => {
        addText(item.title, { size: 10, font: 'bold', color: [73, 55, 112] });
        addText(item.message, { size: 9, color: [48, 48, 54] });
        if (item.evidence?.length) {
          addText(`Evidence: ${item.evidence.join(', ')}`, {
            size: 8,
            color: [110, 108, 118],
          });
        }
      });
    } else {
      addText('No insights returned.', { size: 9, color: [110, 108, 118] });
    }

    if (report.unavailableSections.length) {
      addSection('Unavailable sections');
      addTable(
        ['Section', 'Message'],
        report.unavailableSections.map((item) => [item.section, item.message]),
      );
    }
  }

  addPdfFooter(pdf, pageWidth, pageHeight, margin);
  return pdf;
}

export async function createAnalysisReportPdfBlob(options) {
  const pdf = await buildPdf(options);
  return pdf.output('blob');
}

export async function downloadAnalysisReportPdf(options) {
  const pdf = await buildPdf(options);
  pdf.save(getAnalysisReportFilename({
    repositoryName: options.repositoryName ||
      options.analysis?.repository?.fullName ||
      'repository',
    analyzedAt: options.analyzedAt,
    extension: 'pdf',
  }));
}
