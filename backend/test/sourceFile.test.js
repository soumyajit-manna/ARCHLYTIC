import assert from 'node:assert/strict';
import test from 'node:test';
import HttpError from '../src/utils/HttpError.js';
import {
  decodeGitHubTextFile,
  isSupportedRepositoryFilePath,
  isValidRepositoryFilePath,
  MAX_SOURCE_FILE_BYTES,
} from '../src/services/ai/sourceFile.js';

function githubFile(content, overrides = {}) {
  const bytes = Buffer.from(content);
  return {
    type: 'file',
    encoding: 'base64',
    size: bytes.length,
    content: bytes.toString('base64'),
    html_url: 'https://github.com/octocat/Hello-World/blob/main/src/index.js',
    ...overrides,
  };
}

test('validates repository-relative text paths and rejects traversal', () => {
  assert.equal(isValidRepositoryFilePath('packages/react/src/React.js'), true);
  assert.equal(isValidRepositoryFilePath('../secrets.env'), false);
  assert.equal(isValidRepositoryFilePath('src/../../secrets.env'), false);
  assert.equal(isValidRepositoryFilePath('src\\index.js'), false);
  assert.equal(isSupportedRepositoryFilePath('README.md'), true);
  assert.equal(isSupportedRepositoryFilePath('assets/logo.png'), false);
});

test('decodes small UTF-8 source with a trusted GitHub URL', () => {
  const result = decodeGitHubTextFile(
    'src/index.js',
    githubFile('export default 1;\n'),
  );
  assert.equal(result.content, 'export default 1;\n');
  assert.equal(result.path, 'src/index.js');
  assert.match(result.htmlUrl, /^https:\/\/github\.com\//);
});

test('rejects oversized, binary, and unsupported files', () => {
  assert.throws(
    () => decodeGitHubTextFile(
      'src/index.js',
      githubFile('', { size: MAX_SOURCE_FILE_BYTES + 1 }),
    ),
    (error) => error instanceof HttpError && error.statusCode === 413,
  );
  assert.throws(
    () => decodeGitHubTextFile('assets/logo.png', githubFile('not actually an image')),
    (error) => error instanceof HttpError && error.statusCode === 415,
  );
  assert.throws(
    () => decodeGitHubTextFile('src/index.js', githubFile('\u0000binary')),
    (error) => error instanceof HttpError && error.statusCode === 415,
  );
});
