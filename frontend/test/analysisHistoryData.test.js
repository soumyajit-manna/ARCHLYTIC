import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnalysisHistoryQuery,
  getAnalysisHistoryPageMode,
} from '../src/utils/analysisHistory.js';

test('analysis history query includes only active search and filter values', () => {
  assert.deepEqual(buildAnalysisHistoryQuery({
    search: '  react  ',
    language: ' JavaScript ',
    status: 'completed',
    sort: 'oldest',
    offset: 12,
    limit: 24,
  }), {
    search: 'react',
    language: 'JavaScript',
    status: 'completed',
    sort: 'oldest',
    offset: 12,
    limit: 24,
  });

  assert.deepEqual(buildAnalysisHistoryQuery({
    search: ' ',
    language: '',
    status: '',
  }), {
    sort: 'newest',
    offset: 0,
    limit: 12,
  });
});

test('analysis history page mode distinguishes loading, errors, empty, and results', () => {
  assert.equal(getAnalysisHistoryPageMode({
    loading: true,
    error: '',
    history: [],
    search: '',
  }), 'loading');
  assert.equal(getAnalysisHistoryPageMode({
    loading: false,
    error: 'Failed',
    history: [],
    search: '',
  }), 'error');
  assert.equal(getAnalysisHistoryPageMode({
    loading: false,
    error: '',
    history: [],
    search: 'react',
  }), 'empty-results');
  assert.equal(getAnalysisHistoryPageMode({
    loading: false,
    error: '',
    history: [],
    search: '',
  }), 'empty');
  assert.equal(getAnalysisHistoryPageMode({
    loading: false,
    error: '',
    history: [{ id: '1' }],
    search: '',
  }), 'list');
});
