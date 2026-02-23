
import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ChatMessage } from '../db';
import { User } from '../types';
import { GoogleGenAI } from "@google/genai";

interface ChatViewProps {
  currentUser: User;
}

const ChatView: React.FC<ChatViewProps> = ({ currentUser }) => {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Persistent session ID for this view to satisfy required session_id property in ChatMessage
  const sessionId = useRef(localStorage.getItem('keds_chat_main_session_id') || crypto.randomUUID());

  // Filter messages by session_id
  const messages = useLiveQuery(() => db.chat_messages.where('session_id').equals(sessionId.current).sortBy('timestamp')) || [];

  useEffect(() => {
    localStorage.setItem('keds_chat_main_session_id', sessionId.current);
    const handleStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', handleStatus);
    window.addEventListener('offline', handleStatus);
    return () => {
      window.removeEventListener('online', handleStatus);
      window.removeEventListener('offline', handleStatus);
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    // Added session_id to satisfy required property
    const userMessage: ChatMessage = {
      session_id: sessionId.current,
      role: 'user',
      content: input.trim(),
      timestamp: Date.now(),
      status: isOnline ? 'sent' : 'pending'
    };

    setInput('');
    await db.chat_messages.add(userMessage);

    if (isOnline) {
      getBotResponse(userMessage.content);
    }
  };

  const getBotResponse = async (userText: string) => {
    setIsTyping(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: userText,
        config: {
          systemInstruction: `Je një asistent i specializuar i quajtur "KEDS Assistant" për aplikacionin "KEDS Work App". 
          Ndihmo përdoruesit (lexuesit, inkasantët) me pyetje rreth:
          1. Kërkimit të konsumatorëve (DMI, Njehsori).
          2. Importit të të dhënave (CSV/Excel).
          3. Kalkulatorit (Amvisni, Komercial, Fatura 2026).
          4. Regjistrimit të ankesave dhe raporteve në terren.
          Përgjigju shkurt, profesionalisht dhe në shqip. Nëse pyetja është jashtë fushës së KEDS, përgjigju me mirësjellje që je këtu vetëm për ndihmë rreth aplikacionit.`,
        }
      });

      // Added session_id to satisfy required property
      const botReply: ChatMessage = {
        session_id: sessionId.current,
        role: 'assistant',
        content: response.text || "Më vjen keq, nuk munda të gjeneroj një përgjigje.",
        timestamp: Date.now(),
        status: 'sent'
      };

      await db.chat_messages.add(botReply);
    } catch (error) {
      console.error("AI Error:", error);
      // Added session_id to satisfy required property
      const errorReply: ChatMessage = {
        session_id: sessionId.current,
        role: 'assistant',
        content: "Gabim serveri: Chat-i nuk u përgjigj. Ju lutem provoni përsëri ose kontrolloni lidhjen tuaj.",
        timestamp: Date.now(),
        status: 'sent'
      };
      await db.chat_messages.add(errorReply);
    } finally {
      setIsTyping(false);
    }
  };

  const clearChat = async () => {
    if (window.confirm("A dëshironi të fshini historikun e bisedës?")) {
      // Clear messages only for the current session
      await db.chat_messages.where('session_id').equals(sessionId.current).delete();
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-180px)] flex flex-col bg-white border border-gray-200 shadow-xl animate-fadeIn overflow-hidden">
      {/* Header */}
      <div className="p-4 md:p-6 bg-blue-700 text-white flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center text-xl">🤖</div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-widest leading-none">KEDS Assistant</h2>
            <div className="flex items-center gap-1.5 mt-1">
              <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-400'}`}></div>
              <span className="text-[10px] font-bold opacity-80 uppercase">{isOnline ? 'Online' : 'Offline Mode'}</span>
            </div>
          </div>
        </div>
        <button 
          onClick={clearChat}
          className="text-[10px] font-black uppercase tracking-widest hover:text-red-200 transition"
        >
          Pastro
        </button>
      </div>

      {/* Messages Area */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-gray-50/50 custom-scrollbar"
      >
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center opacity-30 space-y-4 px-10">
            <div className="text-6xl">💬</div>
            <p className="text-xs font-black uppercase tracking-widest max-w-[200px]">Mirësevini! Pyetni diçka rreth përdorimit të aplikacionit.</p>
          </div>
        )}

        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-slideUp`}
          >
            <div className={`max-w-[85%] md:max-w-[70%] p-4 rounded-none shadow-sm space-y-1 ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white' 
                : 'bg-white text-gray-800 border border-gray-100'
            }`}>
              <p className="text-[13px] font-medium leading-relaxed whitespace-pre-wrap">{msg.content}</p>
              <div className={`flex items-center justify-end gap-1 text-[8px] font-black uppercase ${msg.role === 'user' ? 'text-blue-200' : 'text-gray-400'}`}>
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {msg.role === 'user' && (
                   msg.status === 'pending' ? ' (Në pritje - Offline)' : ' ✓'
                )}
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex justify-start animate-pulse">
            <div className="bg-white border border-gray-100 p-4 shadow-sm">
               <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest italic">Duke menduar...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <form onSubmit={handleSendMessage} className="p-4 md:p-6 bg-white border-t border-gray-100 flex gap-3 shrink-0">
        <input 
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isOnline ? "Shkruaj mesazhin këtu..." : "Nuk ka internet - mesazhi do të ruhet..."}
          className="flex-1 p-4 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner"
        />
        <button 
          type="submit"
          disabled={!input.trim()}
          className="bg-blue-700 text-white px-8 py-4 font-black uppercase text-xs tracking-widest hover:bg-blue-800 transition shadow-lg active:scale-95 disabled:opacity-50"
        >
          Dërgo
        </button>
      </form>
    </div>
  );
};

export default ChatView;
