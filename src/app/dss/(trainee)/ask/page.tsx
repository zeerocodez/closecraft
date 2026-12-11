'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, User, Sparkles } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function AITutorPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content:
        "Hello! Ask me anything about your lessons — for example, how to answer a client enquiry, what to say when a buyer says the price is too high, or how to write clear notes after a chat. What would you like help with?",
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = input.trim();
    if (!query || isLoading) return;

    const userMessage: ChatMessage = {
      id: `${Date.now()}-user`,
      role: 'user',
      content: query,
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    const assistantMessageId = `${Date.now()}-assistant`;
    const initialAssistantMessage: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
    };
    setMessages([...newMessages, initialAssistantMessage]);

    try {
      const res = await fetch('/api/dss/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!res.ok) {
        throw new Error(`Failed to send message: ${res.statusText}`);
      }

      if (res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          accumulated += chunk;

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessageId ? { ...msg, content: accumulated } : msg
            )
          );
        }
      }
    } catch (err) {
      console.error('Chat stream error:', err);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content:
                  'Sorry — that did not go through. Your question is not lost; please send it again.',
              }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-w-5xl mx-auto w-full px-4 pb-24 pt-4 md:px-8 md:pt-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-student-blue-soft border border-student-line flex items-center justify-center text-student-blue shadow-lg">
          <Sparkles size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-student-navy">Ask for help</h1>
          <p className="text-sm text-student-muted">Ask about a lesson, a practice chat, or anything you did not understand. Plain words, no question is too basic.</p>
        </div>
      </div>

      <div className="flex-1 bg-student-surface border border-student-line rounded-2xl shadow-[0_1px_2px_rgba(10,46,110,0.06)] flex flex-col overflow-hidden relative">
        <div className="bg-dot-grid absolute inset-0 opacity-[0.02]"></div>
        
        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 z-10">
          {messages.map((m: any) => (
            <div key={m.id} className={`flex items-start gap-4 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center border shadow-sm ${
                m.role === 'user' 
                  ? 'bg-student-raised border-white/20 text-student-navy' 
                  : 'bg-student-blue-soft border-student-blue/40 text-student-blue'
              }`}>
                {m.role === 'user' ? <User size={18} /> : <Bot size={18} />}
              </div>
              
              <div className={`max-w-[80%] rounded-2xl p-4 shadow-sm ${
                m.role === 'user'
                  ? 'bg-student-raised text-student-navy rounded-tr-sm border border-student-line'
                  : 'bg-student-raised text-student-body rounded-tl-sm border border-student-line '
              }`}>
                {m.role === 'assistant' ? (
                  <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                ) : (
                  <p className="leading-relaxed">{m.content}</p>
                )}
              </div>
            </div>
          ))}
          {isLoading && messages[messages.length - 1]?.role === 'user' && (
            <div className="flex items-start gap-4">
              <div className="shrink-0 w-10 h-10 rounded-full bg-student-blue-soft border border-student-blue/40 text-student-blue flex items-center justify-center shadow-sm">
                <Bot size={18} />
              </div>
              <div className="bg-student-raised text-student-body rounded-2xl rounded-tl-sm border border-student-line p-4 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-student-navy animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-2 h-2 rounded-full bg-student-navy animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-2 h-2 rounded-full bg-student-navy animate-bounce" style={{ animationDelay: '300ms' }}></div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-student-canvas border-t border-student-line z-10">
          <form onSubmit={handleSubmit} className="relative max-w-4xl mx-auto flex items-center gap-3">
            <input
              className="flex-1 bg-student-canvas border border-student-line rounded-xl py-4 pl-5 pr-12 text-student-navy placeholder-gray-500 focus:outline-none focus:border-student-blue transition-colors shadow-inner"
              value={input}
              placeholder="Type your question… e.g. How do I answer a price question?"
              onChange={handleInputChange}
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-student-navy hover:bg-student-blue text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
            >
              <Send size={18} />
            </button>
          </form>
          <div className="text-center text-[10px] text-student-muted uppercase tracking-widest mt-3 font-bold">
            This helper can make mistakes. If an answer disagrees with your lesson, trust the lesson and ask a teacher.
          </div>
        </div>
      </div>
    </div>
  );
}
