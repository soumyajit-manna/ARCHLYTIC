import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHealthScoreFindings } from '../src/services/analysis/healthScoreFindings.js';

test('classifies actionable findings and derives recommendations from them', () => {
  const result = buildHealthScoreFindings([
    {
      id: 'security',
      label: 'Security',
      checks: [
        {
          id: 'workflowPermissions',
          label: 'Workflow permissions',
          status: 'observed',
          score: 0,
          evidence: [{
            source: 'GitHub repository file',
            path: '.github/workflows/deploy.yml',
          }],
        },
        {
          id: 'sensitiveConfiguration',
          label: 'Sensitive configuration',
          status: 'observed',
          score: 0,
          evidence: [{
            source: 'GitHub repository tree',
            path: 'config/production.pem',
          }],
        },
        {
          id: 'dependencyAdvisories',
          label: 'Dependency advisories',
          status: 'unavailable',
          score: null,
          evidence: [],
        },
      ],
    },
    {
      id: 'documentation',
      label: 'Documentation',
      checks: [
        {
          id: 'readmeQuality',
          label: 'README quality',
          status: 'observed',
          score: 0,
          evidence: [{ source: 'GitHub repository tree', path: null }],
        },
        {
          id: 'setupInstructions',
          label: 'Setup instructions',
          status: 'observed',
          score: 0,
          evidence: [{ source: 'GitHub repository tree', path: null }],
        },
      ],
    },
  ]);

  const workflowFinding = result.findings.find((finding) =>
    finding.id === 'security.workflowPermissions');
  const sensitiveFinding = result.findings.find((finding) =>
    finding.id === 'security.sensitiveConfiguration');
  const unavailableAdvisories = result.unavailableChecks.find((check) =>
    check.id === 'security.dependencyAdvisories');

  assert.equal(workflowFinding.severity, 'high');
  assert.equal(workflowFinding.certainty, 'observed');
  assert.equal(sensitiveFinding.severity, 'medium');
  assert.equal(sensitiveFinding.certainty, 'potential');
  assert.equal(result.findings.filter((finding) =>
    finding.id.startsWith('documentation.')).length, 1);
  assert.equal(result.recommendations.length, result.findings.length);
  assert.equal(result.recommendations[0].findingId, result.findings[0].id);
  assert.equal(unavailableAdvisories.reason.includes('does not retrieve'), true);
  assert.equal(JSON.stringify(result).includes('private-key-value'), false);
});

test('does not create findings or recommendations for not-applicable checks', () => {
  const result = buildHealthScoreFindings([{
    id: 'documentation',
    label: 'Documentation',
    checks: [{
      id: 'apiDocumentation',
      label: 'API documentation',
      status: 'not-applicable',
      score: null,
      evidence: [],
    }],
  }]);

  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.recommendations, []);
  assert.deepEqual(result.unavailableChecks, []);
});
