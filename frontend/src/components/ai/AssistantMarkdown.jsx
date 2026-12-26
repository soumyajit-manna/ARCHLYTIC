import { Children, isValidElement, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import 'highlight.js/styles/github-dark.css';
import { copyTextToClipboard } from '../../utils/clipboard.js';

function extractText(children) {
  return Children.toArray(children).map((child) => {
    if (typeof child === 'string') return child;
    if (!isValidElement(child)) return '';
    return extractText(child.props.children);
  }).join('');
}

function CodeBlock({ children, node, ...props }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const code = extractText(children);
  const languageClass = Children.toArray(children)
    .find((child) => isValidElement(child))
    ?.props?.className;
  const language = languageClass?.match(/language-([\w-]+)/)?.[1] || 'code';

  async function copyCode() {
    try {
      await copyTextToClipboard(code);
      setCopied(true);
      setCopyFailed(false);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <div className="assistant-code-block">
      <div className="assistant-code-block__toolbar">
        <span>{language}</span>
        <button onClick={copyCode} type="button" aria-label="Copy code block">
          {copied ? 'Copied' : copyFailed ? 'Copy unavailable' : 'Copy'}
        </button>
      </div>
      <pre {...props}>{children}</pre>
    </div>
  );
}

function isSafeLink(href) {
  return typeof href === 'string' &&
    (/^https?:\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('#'));
}

export default function AssistantMarkdown({ children }) {
  return (
    <div className="assistant-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre: CodeBlock,
          table: ({ children: tableChildren }) => (
            <div className="assistant-markdown__table-wrap">
              <table>{tableChildren}</table>
            </div>
          ),
          a: ({ href, children: linkChildren }) => (
            <a
              href={isSafeLink(href) ? href : undefined}
              rel="noopener noreferrer"
              target="_blank"
            >
              {linkChildren}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
