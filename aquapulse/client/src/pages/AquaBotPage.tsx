import React, { useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export function AquaBotPage() {
  const { language } = useApp();
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am AquaBot, your smart water assistant. Ask me how to report leaks, track complaints, prepare for water shortages, save water, or understand official water quality advisories.',
    },
  ]);
  const [suggestions, setSuggestions] = useState<string[]>([
    'How do I report a water leakage?',
    'What should I do during a water shortage?',
    'How to track my complaint ID?',
    'Share daily water-saving tips',
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;
    const nextHistory: ChatMsg[] = [...messages, { role: 'user', content: clean }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    try {
      const res = await apiFetch<{ reply: string; suggestions: string[]; aiMode: string }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: clean, history: nextHistory.slice(-6), language }),
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
      if (res.suggestions?.length) setSuggestions(res.suggestions);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: err.message || 'Sorry, I could not process that right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <Bot className="w-7 h-7 text-teal-500" /> AquaBot AI Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
            Powered by Gemini AI (with transparent local fallback when API key is unset).
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-500/15 text-teal-700 dark:text-cyan-300 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" /> 24/7 Smart Guide
        </span>
      </div>

      <div className="glass-card rounded-3xl p-4 sm:p-6 flex flex-col h-[540px]">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-teal-500/20 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-teal-500" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-medium'
                    : 'bg-white/70 dark:bg-white/5 border border-cyan-500/15'
                }`}
              >
                {m.content}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-cyan-400" />
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs text-slate-400 italic pl-11">AquaBot is thinking...</div>}
        </div>

        {/* Quick replies */}
        <div className="flex flex-wrap gap-2 py-3 border-t border-cyan-500/10">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => sendMessage(s)}
              className="px-3 py-1.5 rounded-full bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-xs font-medium transition-colors"
            >
              {s}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AquaBot anything about water management..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
