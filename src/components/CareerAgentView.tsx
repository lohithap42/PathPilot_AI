import { useState, type FormEvent } from 'react';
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
import { sendAgentChatApi } from '../utils/api';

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

export function CareerAgentView({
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

  const sendMessage = async (text: string, isRetry = false) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyBefore = isRetry
      ? messages.slice(0, Math.max(0, messages.length - 1))
      : messages;

    if (!isRetry) {
      setInput('');
      onAddMessages([userMsg]);
    }
    setError(null);
    setLastFailedPrompt(null);
    setLoading(true);

    try {
      const reply = await sendAgentChatApi({
        profile,
        activeCareer,
        skillGap,
        messages: historyBefore,
        userMessage: trimmed,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
      };
      onAddMessages([assistantMsg]);
    } catch (err) {
      setLastFailedPrompt(trimmed);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the AI Career Agent.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-9.5rem)] min-h-[520px]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            AI Career Agent
          </h1>
          <p className="text-xs text-slate-400">
            Grounded on your profile: {profile.name} · {profile.degree} {profile.branch}
            {activeCareer ? ` · Target: ${activeCareer.title}` : ''}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-rose-300 bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      {/* Chat Transcript */}
      <div className="flex-1 rounded-xl bg-[#11182C] border border-slate-800/90 p-5 overflow-y-auto space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-6">
            <div className="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center">
              <Bot className="w-6 h-6 text-violet-300" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-slate-100">
                Ask anything about your engineering career path
              </h2>
              <p className="text-sm text-slate-400">
                PathPilot AI remembers your branch, skills ({(Array.isArray(profile.skills) ? profile.skills : []).join(', ') || 'your profile'}), and goals to give practical next steps.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="p-3 text-xs text-slate-200 bg-[#0B1120] hover:bg-slate-800/80 border border-slate-800 hover:border-violet-500/40 rounded-lg transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-violet-600/25 border border-violet-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-violet-300" aria-hidden="true" />
                </div>
              )}

              <div
                className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white whitespace-pre-wrap'
                    : 'bg-[#0B1120] border border-slate-800 text-slate-200 space-y-2'
                }`}
              >
                {msg.role === 'user' ? (
                  typeof msg.content === 'string' ? msg.content : ''
                ) : (
                  <FormattedAgentText text={typeof msg.content === 'string' ? msg.content : ''} />
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-slate-300" aria-hidden="true" />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-violet-600/25 border border-violet-400/30 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-violet-300" aria-hidden="true" />
            </div>
            <div className="rounded-xl px-4 py-3 bg-[#0B1120] border border-slate-800 text-sm text-slate-400 animate-pulse">
              Thinking about your profile and next steps...
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedPrompt, true)}
                className="self-start sm:self-auto px-3 py-1 text-xs font-medium text-rose-100 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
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
          className="flex-1 px-4 py-3 text-sm bg-[#11182C] border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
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
}

function renderInlineFormatting(line: unknown) {
  const safeLine = typeof line === 'string' ? line : '';
  const tokens = safeLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-800/90 text-violet-200 font-mono text-xs"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function FormattedAgentText({ text }: { text?: string | null }) {
  const safeText = typeof text === 'string' ? text : '';
  const lines = safeText.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return <div key={index} className="h-1" />;

        if (line.startsWith('* ') || line.startsWith('- ')) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="text-violet-400 mt-0.5 shrink-0" aria-hidden="true">
                •
              </span>
              <span>{renderInlineFormatting(line.slice(2))}</span>
            </div>
          );
        }

        if (line.startsWith('### ') || line.startsWith('## ')) {
          const clean = line.replace(/^#{2,3}\s+/, '');
          return (
            <p key={index} className="font-semibold text-slate-50 pt-1">
              {clean}
            </p>
          );
        }

        return <p key={index}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

