import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { createServer } from 'vite';
import { copyTextToClipboard } from '../src/utils/clipboard.js';

let vite;
let AssistantMarkdown;

test.before(async () => {
  vite = await createServer({
    configFile: './vite.config.js',
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  ({ default: AssistantMarkdown } = await vite.ssrLoadModule(
    '/src/components/ai/AssistantMarkdown.jsx',
  ));
});

test.after(async () => {
  await vite?.close();
});

test('renders safe Markdown, highlighted code, tables, and a copy control', () => {
  const markdown = [
    '## Repository summary',
    '',
    '| File | Role |',
    '| --- | --- |',
    '| `src/App.jsx` | Entry point |',
    '',
    '```js',
    'const answer = 42;',
    '```',
    '',
    '<img src=x onerror=alert(1)>',
  ].join('\n');
  const markup = renderToStaticMarkup(
    createElement(AssistantMarkdown, null, markdown),
  );

  assert.match(markup, /<h2>Repository summary<\/h2>/);
  assert.match(markup, /assistant-markdown__table-wrap/);
  assert.match(markup, /class="[^"]*hljs/);
  assert.match(markup, /assistant-code-block__toolbar/);
  assert.match(markup, />Copy<\/button>/);
  assert.doesNotMatch(markup, /<img[^>]*onerror/i);
});

test('copies code text through the browser clipboard interface', async () => {
  let copied;
  await copyTextToClipboard('const answer = 42;', {
    writeText: async (value) => {
      copied = value;
    },
  });
  assert.equal(copied, 'const answer = 42;');
  await assert.rejects(copyTextToClipboard('value', {}), /Clipboard access is unavailable/);
});
