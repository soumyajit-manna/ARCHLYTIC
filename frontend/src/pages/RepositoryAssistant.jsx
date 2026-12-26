import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Bot,
  Check,
  CircleAlert,
  Clock3,
  Copy,
  FileCode2,
  FolderSearch,
  MessageCircle,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import AssistantMarkdown from '../components/ai/AssistantMarkdown.jsx';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import { useDashboardNotifications } from '../context/DashboardNotificationContext.jsx';
import {
  askRepositoryAssistant,
  deleteAssistantConversation,
  explainRepositoryFile,
  getAssistantConversation,
  getRepositoryAssistantFiles,
  listAssistantConversations,
} from '../services/ai.js';
import { copyTextToClipboard } from '../utils/clipboard.js';

const SUGGESTED_QUESTIONS = [
  'Explain this repository.',
  'Summarize the project architecture.',
  'What technologies are used?',
  'Explain the main source files.',
  'How is the frontend structured?',
  'How is the backend structured?',
];

function createMessage(role, content, sources = []) {
  return { id: `${Date.now()}-${Math.random()}`, role, content, sources };
}

function describeRequestError(error) {
  if (error.code === 'ECONNABORTED') {
    return 'This request exceeded the page time limit. If it finishes in the background, its reply may still appear in saved history.';
  }
  const status = error.response?.status;
  const message = error.response?.data?.message ||
    'The assistant could not complete that request. Check your connection and try again.';
  const retryAfter = error.response?.data?.retryAfterSeconds;
  return status === 429 && Number.isInteger(retryAfter)
    ? `${message} Retry in about ${retryAfter} seconds.`
    : message;
}

function isTrustedGitHubUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      url.hostname === 'github.com' &&
      !url.username &&
      !url.password;
  } catch {
    return false;
  }
}

function formatThreadDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes)) return 'Size unknown';
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export default function RepositoryAssistant() {
  const { owner, repo } = useParams();
  const { addNotification } = useDashboardNotifications();
  const [searchParams] = useSearchParams();
  const queryFilePath = searchParams.get('filePath') || '';
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [selectedFile, setSelectedFile] = useState(queryFilePath);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryRequest, setRetryRequest] = useState(null);
  const [requestStartedAt, setRequestStartedAt] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [copiedMessageId, setCopiedMessageId] = useState('');
  const [copyErrorId, setCopyErrorId] = useState('');
  const [conversations, setConversations] = useState([]);
  const [conversationOffset, setConversationOffset] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [activeConversationId, setActiveConversationId] = useState('');
  const [threadLoading, setThreadLoading] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [olderMessageCursor, setOlderMessageCursor] = useState('');
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState('');
  const [fileBrowserOpen, setFileBrowserOpen] = useState(false);
  const [repositoryFiles, setRepositoryFiles] = useState([]);
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [filesTruncated, setFilesTruncated] = useState(false);
  const [fileSearch, setFileSearch] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const messagesEndRef = useRef(null);
  const requestId = useRef(0);
  const requestInFlight = useRef(false);
  const abortController = useRef(null);
  const historyController = useRef(null);
  const filesController = useRef(null);
  const autoExplainKey = useRef('');
  const activeLocationKey = useRef('');
  const historyLoadedKey = useRef('');
  const repositoryPath = useMemo(
    () => `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    [owner, repo],
  );
  const architecturePath = `${repositoryPath}/architecture`;
  const matchingFiles = useMemo(() => {
    const search = fileSearch.trim().toLowerCase();
    return repositoryFiles
      .filter((file) => !search || file.path.toLowerCase().includes(search));
  }, [fileSearch, repositoryFiles]);
  const visibleFiles = matchingFiles.slice(0, 100);

  const openConversation = useCallback(async (conversationId) => {
    historyController.current?.abort();
    const controller = new AbortController();
    historyController.current = controller;
    setThreadLoading(true);
    setHistoryError('');
    try {
      const result = await getAssistantConversation(
        conversationId,
        owner,
        repo,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setActiveConversationId(result.conversation.id);
      setMessages(result.messages);
      setHasOlderMessages(result.hasOlder);
      setOlderMessageCursor(result.olderCursor || '');
      setSelectedFile('');
      setError('');
      setRetryRequest(null);
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setHistoryError(describeRequestError(requestError));
      }
    } finally {
      if (historyController.current === controller) {
        historyController.current = null;
        setThreadLoading(false);
      }
    }
  }, [owner, repo]);

  const updateConversationList = useCallback((conversation) => {
    if (!conversation?.id) return;
    const hasMore = conversationOffset !== null || conversations.length >= 30;
    setConversationOffset(hasMore ? 30 : null);
    setConversations((current) => [
      conversation,
      ...current.filter((item) => item.id !== conversation.id),
    ].slice(0, 30));
  }, [conversationOffset, conversations.length]);

  useEffect(() => {
    const locationKey = `${owner}/${repo}:${queryFilePath}`;
    if (activeLocationKey.current === locationKey) return;
    activeLocationKey.current = locationKey;
    abortController.current?.abort();
    historyController.current?.abort();
    filesController.current?.abort();
    abortController.current = null;
    historyController.current = null;
    filesController.current = null;
    setMessages([]);
    setSelectedFile(queryFilePath);
    setInput('');
    setError('');
    setRetryRequest(null);
    setActiveConversationId('');
    setThreadLoading(false);
    setHasOlderMessages(false);
    setOlderMessageCursor('');
    setConversations([]);
    setConversationOffset(null);
    setHistoryReady(false);
    historyLoadedKey.current = '';
    setHistoryLoading(true);
    setHistoryError('');
    setRepositoryFiles([]);
    setFilesLoaded(false);
    setFilesTruncated(false);
    setFileBrowserOpen(false);
    setFileSearch('');
    setFileError('');
    setFileLoading(false);
    setLoading(false);
    setRequestStartedAt(0);
    requestInFlight.current = false;
    requestId.current += 1;
  }, [owner, queryFilePath, repo]);

  useEffect(() => {
    const controller = new AbortController();
    const locationKey = `${owner}/${repo}:${queryFilePath}`;
    historyController.current?.abort();
    setHistoryLoading(true);
    setHistoryReady(false);
    setHistoryError('');

    async function loadHistory() {
      try {
        const result = await listAssistantConversations(owner, repo, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setConversations(result.conversations);
        setConversationOffset(result.nextOffset);
        if (!queryFilePath && result.conversations[0]) {
          await openConversation(result.conversations[0].id);
        }
        if (!controller.signal.aborted) {
          historyLoadedKey.current = locationKey;
          setHistoryReady(true);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setHistoryError(describeRequestError(requestError));
          historyLoadedKey.current = locationKey;
          setHistoryReady(true);
        }
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    }

    void loadHistory();
    return () => {
      controller.abort();
      historyController.current?.abort();
    };
  }, [openConversation, owner, queryFilePath, repo]);

  useEffect(() => {
    if (!loading || !requestStartedAt) return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - requestStartedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading, requestStartedAt]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const runChat = useCallback(async (question) => {
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion || requestInFlight.current || !historyReady) return;

    const id = ++requestId.current;
    const controller = new AbortController();
    const userMessage = createMessage('user', trimmedQuestion);
    abortController.current = controller;
    requestInFlight.current = true;
    setMessages((current) => [...current, userMessage]);
    setLoading(true);
    setRequestStartedAt(Date.now());
    setElapsedSeconds(0);
    setError('');
    setRetryRequest(null);
    setInput('');

    try {
      const result = await askRepositoryAssistant({
        owner,
        repo,
        message: trimmedQuestion,
        filePaths: selectedFile.trim() ? [selectedFile.trim()] : [],
        conversationId: activeConversationId || undefined,
      }, { signal: controller.signal });
      if (requestId.current === id) {
        setMessages((current) => [
          ...current,
          createMessage('assistant', result.answer, result.sources),
        ]);
        setActiveConversationId(result.conversationId);
        updateConversationList(result.conversation);
        addNotification({
          kind: 'assistant',
          title: 'AI answer ready',
          message: `ARCHLYTIC answered your question about ${owner}/${repo}.`,
          href: `${repositoryPath}/ai-assistant`,
        });
      }
    } catch (requestError) {
      if (requestId.current === id) {
        setError(describeRequestError(requestError));
        setRetryRequest({
          type: 'chat',
          question: trimmedQuestion,
          messageId: userMessage.id,
        });
      }
    } finally {
      if (requestId.current === id) {
        abortController.current = null;
        requestInFlight.current = false;
        setLoading(false);
        setRequestStartedAt(0);
      }
    }
  }, [activeConversationId, addNotification, historyReady, owner, repo, repositoryPath, selectedFile, updateConversationList]);

  const explainFile = useCallback(async (path) => {
    const filePath = path.trim();
    if (!filePath || requestInFlight.current || !historyReady) return;

    const id = ++requestId.current;
    const controller = new AbortController();
    const prompt = `Explain ${filePath}`;
    const userMessage = createMessage('user', prompt);
    abortController.current = controller;
    requestInFlight.current = true;
    setSelectedFile(filePath);
    setMessages((current) => [...current, userMessage]);
    setLoading(true);
    setRequestStartedAt(Date.now());
    setElapsedSeconds(0);
    setError('');
    setRetryRequest(null);

    try {
      const result = await explainRepositoryFile({
        owner,
        repo,
        filePath,
        conversationId: activeConversationId || undefined,
      }, { signal: controller.signal });
      if (requestId.current === id) {
        setMessages((current) => [
          ...current,
          createMessage(
            'assistant',
            `**${result.filePath}**\n\n${result.explanation}`,
            result.sources,
          ),
        ]);
        setActiveConversationId(result.conversationId);
        updateConversationList(result.conversation);
        addNotification({
          kind: 'assistant',
          title: 'File explanation ready',
          message: `ARCHLYTIC explained ${filePath} in ${owner}/${repo}.`,
          href: `${repositoryPath}/ai-assistant`,
        });
      }
    } catch (requestError) {
      if (requestId.current === id) {
        setError(describeRequestError(requestError));
        setRetryRequest({
          type: 'file',
          filePath,
          messageId: userMessage.id,
        });
      }
    } finally {
      if (requestId.current === id) {
        abortController.current = null;
        requestInFlight.current = false;
        setLoading(false);
        setRequestStartedAt(0);
      }
    }
  }, [activeConversationId, addNotification, historyReady, owner, repo, repositoryPath, updateConversationList]);

  useEffect(() => {
    const locationKey = `${owner}/${repo}:${queryFilePath}`;
    if (
      !queryFilePath ||
      !historyReady ||
      historyLoadedKey.current !== locationKey ||
      threadLoading
    ) {
      if (!queryFilePath) autoExplainKey.current = '';
      return;
    }
    const key = `${owner}/${repo}:${queryFilePath}`;
    if (autoExplainKey.current === key) return;
    autoExplainKey.current = key;
    void explainFile(queryFilePath);
  }, [explainFile, historyReady, owner, queryFilePath, repo, threadLoading]);

  function submitQuestion(event) {
    event.preventDefault();
    void runChat(input);
  }

  function startNewConversation() {
    abortController.current?.abort();
    abortController.current = null;
    requestId.current += 1;
    requestInFlight.current = false;
    setActiveConversationId('');
    setMessages([]);
    setSelectedFile('');
    setInput('');
    setError('');
    setRetryRequest(null);
    setLoading(false);
    setRequestStartedAt(0);
  }

  function retryFailedRequest() {
    if (!retryRequest) return;
    const pending = retryRequest;
    setMessages((current) => current.filter((message) => message.id !== pending.messageId));
    setError('');
    setRetryRequest(null);
    if (pending.type === 'file') {
      void explainFile(pending.filePath);
    } else {
      void runChat(pending.question);
    }
  }

  async function copyAnswer(message) {
    try {
      await copyTextToClipboard(message.content);
      setCopiedMessageId(message.id);
      setCopyErrorId('');
      window.setTimeout(() => setCopiedMessageId(''), 1600);
    } catch {
      setCopyErrorId(message.id);
      setCopiedMessageId('');
    }
  }

  async function loadMoreConversations() {
    if (conversationOffset === null || historyLoading || loading) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await listAssistantConversations(owner, repo, {
        offset: conversationOffset,
      });
      setConversations((current) => [...current, ...result.conversations]);
      setConversationOffset(result.nextOffset);
    } catch (requestError) {
      setHistoryError(describeRequestError(requestError));
    } finally {
      setHistoryLoading(false);
    }
  }

  async function loadOlderMessages() {
    if (!activeConversationId || !olderMessageCursor || loadingOlderMessages) return;
    setLoadingOlderMessages(true);
    setHistoryError('');
    try {
      const result = await getAssistantConversation(
        activeConversationId,
        owner,
        repo,
        { before: olderMessageCursor },
      );
      setMessages((current) => [...result.messages, ...current]);
      setHasOlderMessages(result.hasOlder);
      setOlderMessageCursor(result.olderCursor || '');
    } catch (requestError) {
      setHistoryError(describeRequestError(requestError));
    } finally {
      setLoadingOlderMessages(false);
    }
  }

  async function removeConversation(conversation) {
    if (!window.confirm(`Delete "${conversation.title}" permanently? This cannot be undone.`)) {
      return;
    }
    setDeletingConversationId(conversation.id);
    setHistoryError('');
    try {
      await deleteAssistantConversation(conversation.id);
      setConversations((current) =>
        current.filter((item) => item.id !== conversation.id));
      if (activeConversationId === conversation.id) {
        startNewConversation();
      }
    } catch (requestError) {
      setHistoryError(describeRequestError(requestError));
    } finally {
      setDeletingConversationId('');
    }
  }

  async function openFileBrowser() {
    setFileBrowserOpen(true);
    setFileError('');
    if (filesLoaded || fileLoading) return;

    const controller = new AbortController();
    filesController.current?.abort();
    filesController.current = controller;
    setFileLoading(true);
    try {
      const result = await getRepositoryAssistantFiles(owner, repo, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setRepositoryFiles(result.files);
        setFilesTruncated(result.truncated);
        setFilesLoaded(true);
      }
    } catch (requestError) {
      if (!controller.signal.aborted) setFileError(describeRequestError(requestError));
    } finally {
      if (filesController.current === controller) {
        filesController.current = null;
        setFileLoading(false);
      }
    }
  }

  function selectRepositoryFile(filePath) {
    setSelectedFile(filePath);
    setFileBrowserOpen(false);
  }

  const repositoryLabel = `${owner}/${repo}`;

  return (
    <div className="repository-assistant-page">
      <div className="repository-assistant-page__toolbar">
        <Link className="repository-back-link" to={repositoryPath}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to repository
        </Link>
        <Link
          className="button button--secondary button--small"
          to={architecturePath}
        >
          <FileCode2 size={15} aria-hidden="true" /> Architecture map
        </Link>
      </div>

      <header className="repository-assistant-heading">
        <span className="repository-assistant-heading__icon"><Sparkles size={20} aria-hidden="true" /></span>
        <div>
          <span className="eyebrow">Repository-aware assistant</span>
          <h1>Ask about {repositoryLabel}</h1>
          <p>Answers use retrieved repository evidence and any source file you select. Saved chats are private to your account.</p>
        </div>
      </header>

      <div className="repository-assistant-context">
        <label htmlFor="assistant-file-path">Source file context <span>optional</span></label>
        <div className="repository-assistant-context__controls">
          <input
            autoComplete="off"
            id="assistant-file-path"
            onChange={(event) => setSelectedFile(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void explainFile(selectedFile);
              }
            }}
            placeholder="e.g. src/App.jsx"
            value={selectedFile}
          />
          <Button
            disabled={!selectedFile.trim() || loading || !historyReady}
            icon={FileCode2}
            onClick={() => void explainFile(selectedFile)}
            size="small"
            variant="secondary"
          >
            Explain file
          </Button>
          <button
            aria-expanded={fileBrowserOpen}
            className="repository-assistant-file-picker__toggle"
            onClick={() => {
              if (fileBrowserOpen) setFileBrowserOpen(false);
              else void openFileBrowser();
            }}
            type="button"
          >
            <FolderSearch size={15} aria-hidden="true" /> Browse files
          </button>
        </div>
        <small>Only supported text files are listed. Files are limited to 20 KB; repository code is never executed.</small>
        {fileBrowserOpen && (
          <div className="repository-assistant-file-picker">
            <div className="repository-assistant-file-picker__search">
              <Search size={15} aria-hidden="true" />
              <input
                aria-label="Search repository files"
                onChange={(event) => setFileSearch(event.target.value)}
                placeholder="Search file paths"
                type="search"
                value={fileSearch}
              />
              <button
                aria-label="Close file browser"
                onClick={() => setFileBrowserOpen(false)}
                type="button"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            {fileLoading && <Loader label="Loading supported repository files" />}
            {fileError && <p className="repository-assistant-file-picker__error" role="alert">{fileError}</p>}
            {filesTruncated && (
              <p className="repository-assistant-file-picker__limit">
                GitHub returned a partial tree. Search may miss files; you can still enter a path manually.
              </p>
            )}
            {!fileLoading && !fileError && !repositoryFiles.length && (
              <p className="repository-assistant-file-picker__empty">No supported text files were found.</p>
            )}
            {!fileLoading && !fileError && repositoryFiles.length > 0 && !visibleFiles.length && (
              <p className="repository-assistant-file-picker__empty">No files match this search.</p>
            )}
            {!!visibleFiles.length && (
              <div className="repository-assistant-file-picker__list" role="listbox" aria-label="Supported repository files">
                {visibleFiles.map((file) => {
                  const tooLarge = Number.isFinite(file.size) && file.size > 20 * 1024;
                  return (
                    <button
                      aria-selected={selectedFile === file.path}
                      className="repository-assistant-file-picker__file"
                      disabled={tooLarge}
                      key={file.path}
                      onClick={() => selectRepositoryFile(file.path)}
                      role="option"
                      title={tooLarge ? 'Files larger than 20 KB cannot be sent to the assistant.' : file.path}
                      type="button"
                    >
                      <span>{file.path}</span>
                      <small>{tooLarge ? 'Over 20 KB' : formatFileSize(file.size)}</small>
                    </button>
                  );
                })}
              </div>
            )}
            {!fileLoading && matchingFiles.length > visibleFiles.length && (
              <small className="repository-assistant-file-picker__limit">
                Showing the first 100 matches. Search to narrow the file list.
              </small>
            )}
          </div>
        )}
      </div>

      <div className="repository-assistant-workspace">
        <aside className="repository-assistant-history" aria-label="Saved conversations">
          <div className="repository-assistant-history__header">
            <div>
              <strong>Chat history</strong>
              <small>Saved to your account</small>
            </div>
            <button
              aria-label="Start a new conversation"
              className="repository-assistant-history__new"
              disabled={loading || threadLoading || !historyReady}
              onClick={startNewConversation}
              type="button"
            >
              <Plus size={15} aria-hidden="true" /> New
            </button>
          </div>
          {historyError && <p className="repository-assistant-history__error" role="alert">{historyError}</p>}
          {historyLoading && !conversations.length && <Loader label="Loading saved conversations" />}
          {!historyLoading && !historyError && !conversations.length && (
            <p className="repository-assistant-history__empty">Your saved chats for this repository will appear here.</p>
          )}
          <div className="repository-assistant-history__list">
            {conversations.map((conversation) => (
              <div
                className={`repository-assistant-history__item${activeConversationId === conversation.id ? ' is-active' : ''}`}
                key={conversation.id}
              >
                <button
                  aria-current={activeConversationId === conversation.id ? 'true' : undefined}
                  className="repository-assistant-history__thread"
                  disabled={loading || threadLoading}
                  onClick={() => void openConversation(conversation.id)}
                  type="button"
                >
                  <span>{conversation.title}</span>
                  <time dateTime={conversation.updatedAt}>{formatThreadDate(conversation.updatedAt)}</time>
                </button>
                <button
                  aria-label={`Delete conversation: ${conversation.title}`}
                  className="repository-assistant-history__delete"
                  disabled={loading || deletingConversationId === conversation.id}
                  onClick={() => void removeConversation(conversation)}
                  type="button"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          {conversationOffset !== null && (
            <button
              className="repository-assistant-history__older"
              disabled={historyLoading || loading}
              onClick={() => void loadMoreConversations()}
              type="button"
            >
              {historyLoading ? 'Loading…' : 'Load older chats'}
            </button>
          )}
          <p className="repository-assistant-history__privacy">
            Completed chats and GitHub links are saved. Retrieved files are not stored separately; answers may include excerpts.
          </p>
        </aside>

        <Card className="repository-assistant-chat">
          <div className="repository-assistant-chat__header">
            <div>
              <span className="repository-assistant-chat__status"><span /> Private chat history</span>
              <strong><Bot size={17} aria-hidden="true" /> ARCHLYTIC Assistant</strong>
            </div>
          </div>

          <div className="repository-assistant-chat__messages" aria-live="polite">
            {hasOlderMessages && activeConversationId && (
              <button
                className="repository-assistant-history__older"
                disabled={loadingOlderMessages}
                onClick={() => void loadOlderMessages()}
                type="button"
              >
                {loadingOlderMessages ? 'Loading…' : 'Load older messages'}
              </button>
            )}
            {threadLoading && !messages.length && (
              <Loader label="Loading saved conversation" />
            )}
            {!messages.length && !loading && !threadLoading && (
              <div className="repository-assistant-welcome">
                <span><MessageCircle size={20} aria-hidden="true" /></span>
                <h2>What would you like to understand?</h2>
                <p>Ask a repository question or choose a starting point below.</p>
                <div className="repository-assistant-suggestions">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      disabled={loading || !historyReady}
                      key={question}
                      onClick={() => void runChat(question)}
                      type="button"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <motion.article
                animate={{ opacity: 1, y: 0 }}
                className={`assistant-message assistant-message--${message.role}`}
                initial={{ opacity: 0, y: 8 }}
                key={message.id}
                transition={{ duration: 0.18 }}
              >
                <span className="assistant-message__avatar" aria-hidden="true">
                  {message.role === 'assistant' ? <Bot size={16} /> : <span>Y</span>}
                </span>
                <div className="assistant-message__body">
                  <span className="assistant-message__label">
                    {message.role === 'assistant' ? 'ARCHLYTIC Assistant' : 'You'}
                  </span>
                  {message.role === 'assistant'
                    ? (
                      <>
                        <div className="assistant-message__toolbar">
                          <button
                            aria-label="Copy assistant response"
                            onClick={() => void copyAnswer(message)}
                            type="button"
                          >
                            {copiedMessageId === message.id
                              ? <Check size={13} aria-hidden="true" />
                              : <Copy size={13} aria-hidden="true" />}
                            {copiedMessageId === message.id
                              ? 'Copied'
                              : copyErrorId === message.id
                                ? 'Copy unavailable'
                                : 'Copy answer'}
                          </button>
                        </div>
                        <AssistantMarkdown>{message.content}</AssistantMarkdown>
                        {!!message.sources?.length && (
                          <div className="assistant-message__sources">
                            <span>Repository references</span>
                            <div>
                              {message.sources.filter((source) => isTrustedGitHubUrl(source.url)).map((source) => (
                                <a
                                  href={source.url}
                                  key={`${source.url}-${source.label}`}
                                  rel="noopener noreferrer"
                                  target="_blank"
                                >
                                  {source.label}
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )
                    : <p>{message.content}</p>}
                </div>
              </motion.article>
            ))}
            {loading && (
              <div className="assistant-message assistant-message--assistant">
                <span className="assistant-message__avatar"><Bot size={16} aria-hidden="true" /></span>
                <div className="assistant-message__body">
                  <span className="assistant-message__label">Preparing repository context and generating an answer</span>
                  <Loader className="repository-assistant-loader" label="Generating a repository-grounded response" />
                  <small aria-live="off" className="repository-assistant-progress">
                    <Clock3 size={13} aria-hidden="true" /> {elapsedSeconds}s elapsed. First requests may take longer.
                  </small>
                </div>
              </div>
            )}
            {error && (
              <div className="repository-assistant-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                <span>{error}</span>
                {retryRequest && (
                  <button
                    disabled={loading}
                    onClick={retryFailedRequest}
                    type="button"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="repository-assistant-composer" onSubmit={submitQuestion}>
            <textarea
              aria-label="Ask the repository assistant"
              maxLength={1500}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  submitQuestion(event);
                }
              }}
              placeholder={`Ask anything about ${repositoryLabel}…`}
              rows={2}
              value={input}
            />
            <div className="repository-assistant-composer__footer">
              <span>Repository code is never executed; completed Q&A is saved to your account.</span>
              <div>
                <small>{input.length}/1500</small>
                <button
                  aria-label="Send message"
                  className="repository-assistant-composer__send"
                  disabled={!input.trim() || loading || threadLoading || !historyReady}
                  type="submit"
                >
                  <Send size={16} aria-hidden="true" /> Send
                </button>
              </div>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
