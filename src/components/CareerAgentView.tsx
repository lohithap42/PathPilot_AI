import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Bot,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import type {
  CareerPath,
  ChatMessage,
  SkillGapResult,
  StudentProfile,
} from '../types';
import { isAbortError, sendAgentChatApi } from '../utils/api';
import { createUniqueId } from '../utils/careerLogic';

interface CareerAgentViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  messages: ChatMessage[];
  onAddMessages: (newMessages: ChatMessage[]) => void;
  onClearChat: () => void;
}

const STARTER_PROMPTS = [
  'What 3 things should I focus on this week as a student in my branch?',
  'How do I prepare for my first hackathon with my current skills?',
  'What is my biggest skill gap right now and how should I close it?',
  'Suggest a 15-day mini sprint to build a portfolio project.',
];

export const CareerAgentView = memo(function CareerAgentView({
  profile,
  activeCareer,
  skillGap,
  messages,
  onAddMessages,
  onClearChat,
}: CareerAgentViewProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const skillsSummary = useMemo(
    () =>
      (Array.isArray(profile.skills) ? profile.skills : []).join(', ') ||
      'your profile',
    [profile.skills]
  );

  const sendMessage = useCallback(
    async (text: string, isRetry = false) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const lastMessage = messages[messages.length - 1];
      const shouldExcludeLastUserMsg =
        isRetry &&
        lastMessage?.role === 'user' &&
        lastMessage.content.trim() === trimmed;
      const historyBefore = shouldExcludeLastUserMsg
        ? messages.slice(0, -1)
        : messages;

      if (!isRetry) {
        const userMsg: ChatMessage = {
          id: createUniqueId('msg-u'),
          role: 'user',
          content: trimmed,
          timestamp: new Date().toISOString(),
        };
        setInput('');
        onAddMessages([userMsg]);
      }
      setError(null);
      setLastFailedPrompt(null);
      setLoading(true);

      try {
        const reply = await sendAgentChatApi(
          {
            profile,
            activeCareer,
            skillGap,
            messages: historyBefore,
            userMessage: trimmed,
          },
          { signal: controller.signal }
        );

        if (!controller.signal.aborted && isMountedRef.current) {
          const assistantMsg: ChatMessage = {
            id: createUniqueId('msg-a'),
            role: 'assistant',
            content: reply,
            timestamp: new Date().toISOString(),
          };
          onAddMessages([assistantMsg]);
        }
      } catch (err) {
        if (isAbortError(err) || !isMountedRef.current) return;
        setLastFailedPrompt(trimmed);
        setError(
          err instanceof Error
            ? err.message
            : 'Could not reach the AI Career Agent.'
        );
      } finally {
        if (isMountedRef.current && abortControllerRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [loading, messages, profile, activeCareer, skillGap, onAddMessages]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleClear = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setError(null);
    setLastFailedPrompt(null);
    onClearChat();
  }, [onClearChat]);

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-9.5rem)] min-h-[420px] sm:min-h-[520px]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            AI Career Agent
          </h1>
          <p className="text-xs pp-text-muted">
            Grounded on your profile: {profile.name} · {profile.degree} {profile.branch} ({profile.year}
            {profile.semester ? ` · ${profile.semester}` : ''})
            {activeCareer ? ` · Target: ${activeCareer.title}` : ''}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium border pp-btn-secondary hover:text-rose-600 dark:hover:text-rose-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      {/* Chat Transcript */}
      <div
        role="log"
        aria-label="Conversation with AI Career Agent"
        aria-live="polite"
        aria-relevant="additions"
        className="flex-1 rounded-xl pp-surface border p-5 overflow-y-auto space-y-5 shadow-xs"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-6">
            <div className="w-12 h-12 rounded-xl bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
              <Bot className="w-6 h-6 text-violet-700 dark:text-violet-300" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold pp-text-primary">
                Ask anything about your engineering career path
              </h2>
              <p className="text-sm pp-text-muted">
                PathPilot AI remembers your branch, skills ({skillsSummary}), and goals to give practical next steps.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="p-3 text-xs pp-text-secondary pp-surface-inset hover:border-violet-500/50 border rounded-lg transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => <ChatMessageBubble key={msg.id} msg={msg} />)
        )}

        {loading && (
          <div className="flex items-start gap-3" role="status" aria-live="polite">
            <div className="w-8 h-8 rounded-lg bg-violet-600/15 dark:bg-violet-600/25 border border-violet-500/30 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-violet-700 dark:text-violet-300" aria-hidden="true" />
            </div>
            <div className="rounded-xl px-4 py-3 pp-surface-inset border text-sm pp-text-secondary animate-pulse">
              Thinking about your profile and next steps...
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedPrompt, true)}
                className="self-start sm:self-auto px-3 py-1 text-xs font-medium text-rose-800 dark:text-rose-100 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="flex gap-2.5 shrink-0">
        <label htmlFor="agent-chat-input" className="sr-only">
          Ask PathPilot AI Career Agent
        </label>
        <input
          id="agent-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          placeholder="Ask about internships, skills to learn next, or project ideas..."
          className="flex-1 px-4 py-3 text-sm border pp-surface pp-text-primary placeholder:text-[var(--pp-text-muted)] rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message to AI Career Agent"
          className="px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
});

const ChatMessageBubble = memo(function ChatMessageBubble({
  msg,
}: {
  msg: ChatMessage;
}) {
  return (
    <div
      className={`flex items-start gap-3 ${
        msg.role === 'user' ? 'justify-end' : 'justify-start'
      }`}
    >
      {msg.role === 'assistant' && (
        <div className="w-8 h-8 rounded-lg bg-violet-600/15 dark:bg-violet-600/25 border border-violet-500/30 flex items-center justify-center shrink-0 mt-0.5">
          <Bot className="w-4 h-4 text-violet-700 dark:text-violet-300" aria-hidden="true" />
        </div>
      )}

      <div
        className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
          msg.role === 'user'
            ? 'bg-violet-600 text-white whitespace-pre-wrap'
            : 'pp-surface-inset border pp-text-secondary space-y-2'
        }`}
      >
        <span className="sr-only">
          {msg.role === 'user' ? 'You said: ' : 'PathPilot AI said: '}
        </span>
        {msg.role === 'user' ? (
          typeof msg.content === 'string' ? (
            msg.content
          ) : (
            ''
          )
        ) : (
          <FormattedAgentText
            text={typeof msg.content === 'string' ? msg.content : ''}
          />
        )}
      </div>

      {msg.role === 'user' && (
        <div className="w-8 h-8 rounded-lg border pp-btn-secondary flex items-center justify-center shrink-0 mt-0.5">
          <User className="w-4 h-4 pp-text-secondary" aria-hidden="true" />
        </div>
      )}
    </div>
  );
});

function renderInlineFormatting(line: unknown) {
  const safeLine = typeof line === 'string' ? line : '';
  const tokens = safeLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold pp-text-primary">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800/90 text-violet-800 dark:text-violet-200 font-mono text-xs"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

type FormattedBlock =
  | { kind: 'spacer'; key: number }
  | { kind: 'heading'; key: number; text: string }
  | { kind: 'paragraph'; key: number; text: string }
  | { kind: 'list'; key: number; items: string[] };

const FormattedAgentText = memo(function FormattedAgentText({
  text,
}: {
  text?: string | null;
}) {
  const safeText = typeof text === 'string' ? text : '';
  const lines = safeText.split('\n');
  const blocks: FormattedBlock[] = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) {
      blocks.push({ kind: 'spacer', key: index });
      continue;
    }

    if (line.startsWith('* ') || line.startsWith('- ')) {
      const itemText = line.slice(2);
      const last = blocks[blocks.length - 1];
      if (last && last.kind === 'list') {
        last.items.push(itemText);
      } else {
        blocks.push({ kind: 'list', key: index, items: [itemText] });
      }
      continue;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      blocks.push({
        kind: 'heading',
        key: index,
        text: line.replace(/^#{2,3}\s+/, ''),
      });
      continue;
    }

    blocks.push({ kind: 'paragraph', key: index, text: line });
  }

  return (
    <div className="space-y-1.5">
      {blocks.map((block) => {
        if (block.kind === 'spacer') {
          return <div key={block.key} className="h-1" aria-hidden="true" />;
        }
        if (block.kind === 'heading') {
          return (
            <h3 key={block.key} className="font-semibold pp-text-primary pt-1">
              {block.text}
            </h3>
          );
        }
        if (block.kind === 'list') {
          return (
            <ul key={block.key} className="space-y-1.5 pl-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2">
                  <span className="text-violet-600 dark:text-violet-400 mt-0.5 shrink-0" aria-hidden="true">
                    •
                  </span>
                  <span>{renderInlineFormatting(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={block.key}>{renderInlineFormatting(block.text)}</p>;
      })}
    </div>
  );
});
