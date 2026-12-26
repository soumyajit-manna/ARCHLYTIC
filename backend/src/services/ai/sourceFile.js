import HttpError from '../../utils/HttpError.js';

export const MAX_SOURCE_FILE_BYTES = 20 * 1024;
export const MAX_CHAT_SOURCE_FILES = 2;
export const MAX_TOTAL_SOURCE_BYTES = 32 * 1024;

const SUPPORTED_EXTENSIONS = new Set([
  '.c', '.cc', '.cpp', '.cs', '.css', '.go', '.h', '.hpp', '.html', '.java',
  '.js', '.jsx', '.json', '.md', '.mdx', '.mjs', '.mts', '.php', '.py',
  '.rb', '.rs', '.scss', '.sh', '.sql', '.svg', '.toml', '.ts', '.tsx',
  '.txt', '.vue', '.xml', '.yaml', '.yml',
]);
const SUPPORTED_EXTENSIONLESS_FILES = new Set([
  'dockerfile', 'gemfile', 'makefile', 'license', 'readme', 'procfile',
]);
const SENSITIVE_FILE_NAMES = new Set([
  '.env', '.npmrc', '.netrc', 'credentials', 'credentials.json',
  'id_rsa', 'id_ed25519', 'secrets.json', 'service-account.json',
]);
const SENSITIVE_PATH_SEGMENTS = new Set(['.ssh', 'secrets', 'credentials']);

export function isValidRepositoryFilePath(path) {
  return typeof path === 'string' &&
    path.length > 0 &&
    path.length <= 240 &&
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !/[\u0000-\u001f\u007f]/.test(path) &&
    !path.split('/').some((segment) => !segment || segment === '.' || segment === '..');
}

export function isSupportedRepositoryFilePath(path) {
  if (!isValidRepositoryFilePath(path)) {
    return false;
  }

  if (isSensitiveRepositoryFilePath(path)) return false;
  const fileName = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex > 0
    ? SUPPORTED_EXTENSIONS.has(fileName.slice(dotIndex))
    : SUPPORTED_EXTENSIONLESS_FILES.has(fileName);
}

export function isSensitiveRepositoryFilePath(path) {
  if (!isValidRepositoryFilePath(path)) return false;
  const segments = path.toLowerCase().split('/');
  const fileName = segments[segments.length - 1];
  return SENSITIVE_FILE_NAMES.has(fileName) ||
    /^\.env\.(?!example$|sample$)/.test(fileName) ||
    /(?:^|[-_.])(?:credentials?|secrets?)(?:[-_.]|$)/.test(fileName) ||
    /^service[-_.]?account(?:[-_.]|$)/.test(fileName) ||
    /\.(?:pem|key|p8|p12|pfx|keystore)$/i.test(fileName) ||
    segments.some((segment) => SENSITIVE_PATH_SEGMENTS.has(segment));
}

export function redactSourceSecrets(content) {
  return content
    .replace(
      /^(\s*[A-Z0-9_]*(?:API[_-]?KEY|TOKEN|SECRET|PASSWORD|PRIVATE[_-]?KEY|CREDENTIALS?)[A-Z0-9_]*\s*=\s*).+$/gim,
      '$1[REDACTED]',
    )
    .replace(
      /((?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|jwt|password|private[_-]?key|secret|token)\s*["']?\s*[:=]\s*["']?)[^"'`\s,;}\]]+/gi,
      '$1[REDACTED]',
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9_-]{20,})\b/g, '[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED JWT]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY]');
}

export function decodeGitHubTextFile(path, file) {
  if (isSensitiveRepositoryFilePath(path)) {
    throw new HttpError(415, 'Files likely to contain credentials or private keys cannot be sent.');
  }
  if (!isSupportedRepositoryFilePath(path)) {
    throw new HttpError(415, 'This file type is not supported for AI explanations.');
  }
  if (!file || file.type !== 'file') {
    throw new HttpError(400, 'Select a repository file, not a directory.');
  }
  if (!Number.isInteger(file.size) || file.size < 0) {
    throw new HttpError(502, 'GitHub did not provide a valid file size.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new HttpError(
      413,
      `Files must be ${MAX_SOURCE_FILE_BYTES / 1024} KB or smaller for AI explanations.`,
    );
  }
  if (file.encoding !== 'base64' || typeof file.content !== 'string') {
    throw new HttpError(415, 'GitHub did not return this file as supported text.');
  }

  const encoded = file.content.replace(/\s/g, '');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new HttpError(502, 'GitHub returned an invalid file encoding.');
  }

  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > MAX_SOURCE_FILE_BYTES) {
    throw new HttpError(413, 'The selected file exceeds the AI explanation size limit.');
  }
  if (bytes.includes(0)) {
    throw new HttpError(415, 'Binary files cannot be sent for AI explanations.');
  }

  const content = bytes.toString('utf8');
  if (!Buffer.from(content, 'utf8').equals(bytes)) {
    throw new HttpError(415, 'This file is not valid UTF-8 text.');
  }

  return {
    path,
    size: bytes.length,
    content: redactSourceSecrets(content),
    htmlUrl: typeof file.html_url === 'string' &&
      file.html_url.startsWith('https://github.com/')
      ? file.html_url
      : null,
  };
}
