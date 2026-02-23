
import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ChatMessage } from '../db';
import { User, Consumer } from '../types';
import { GoogleGenAI } from "@google/genai";

interface ChatPanelProps {
  user: User;
  onClose: () => void;
}

const ChatPanel: React.FC<ChatPanelProps> = ({ user, onClose }) => {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const scrollRef = useRef<HTMLDivElement>(null);
  
  // Persistent session ID
  const sessionId = useRef(localStorage.getItem('keds_chat_session_id') || crypto.randomUUID());
  
  useEffect(() => {
    localStorage.setItem('keds_chat_session_id', sessionId.current);
    const handleStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', handleStatus);
    window.addEventListener('offline', handleStatus);
    return () => {
      window.removeEventListener('online', handleStatus);
      window.removeEventListener('offline', handleStatus);
    };
  }, []);

  const messages = useLiveQuery(
    () => db.chat_messages.where('session_id').equals(sessionId.current).sortBy('timestamp'),
    []
  ) || [];

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  // Background Sync when back online
  useEffect(() => {
    if (isOnline && messages.some(m => m.status === 'pending')) {
      syncPendingMessages();
    }
  }, [isOnline]);

  const syncPendingMessages = async () => {
    const pending = await db.chat_messages
      .where('status').equals('pending')
      .and(m => m.role === 'user')
      .toArray();
    
    for (const msg of pending) {
      await processBotResponse(msg.content, msg.id!);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isTyping) return;

    const userText = input.trim();
    setInput('');

    const userMsg: ChatMessage = {
      session_id: sessionId.current,
      role: 'user',
      content: userText,
      timestamp: Date.now(),
      status: isOnline ? 'sent' : 'pending'
    };

    const localId = await db.chat_messages.add(userMsg);

    if (isOnline) {
      await processBotResponse(userText, localId);
    }
  };

  const processBotResponse = async (text: string, localId: number) => {
    setIsTyping(true);
    try {
      // 1. Detektimi i DMI (Kërkimi lokal i konsumatorit)
      const dmiMatch = text.match(/\d{7,8}/);
      let consumerContext = "";

      if (dmiMatch) {
        const dmi = dmiMatch[0];
        const consumer = await db.consumers.get(dmi);
        if (consumer) {
          consumerContext = `
          E RËNDËSISHME: Përdoruesi po pyet për këtë konsumator që e gjetëm në databazën lokale:
          - Emri: ${consumer.emri || 'I panjohur'}
          - DMI: ${consumer.dmi}
          - Njehsori: ${consumer.nrNjehsorit || '—'}
          - Fatura e Fundit (Borxhi): €${consumer.faturaFundit || '0.00'}
          - Statusi: ${consumer.statusi || 'Aktiv'}
          - Grupi Tarifor: ${consumer.grupiTarifor || '—'}
          - Lexuesi: ${consumer.lexuesi || '—'}
          `;
        } else {
          consumerContext = `Përdoruesi përmendi kodin ${dmi}, por ky konsumator nuk u gjet në listën lokale.`;
        }
      }

      // 2. Thirrja e drejtpërdrejtë e Gemini (pa server Supabase)
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: text,
        config: {
          systemInstruction: `Je "KEDS Assistant", një chatbot inteligjent për punëtorët e KEDS-it në terren.
          
          MISIONI YT:
          Ndihmo punëtorët me të dhëna rreth konsumatorëve, faturave, ankesave dhe udhëzimeve për aplikacionin.
          
          RREGULLAT E PËRGJIGJES:
          1. Përgjigju vetëm në gjuhën Shqipe (ose në gjuhën që të shkruan useri).
          2. Je profesional, i sjellshëm dhe shumë i shkurtër.
          3. ${consumerContext ? "Përdor të dhënat e konsumatorit që po të ofroj më poshtë për t'iu përgjigjur pyetjes së përdoruesit." : "Nëse useri të jep një DMI, ti do të marrësh të dhënat e tij automatikisht."}
          4. Nëse të dhënat tregojnë faturën e fundit, thuaja atë saktë.
          
          KONTEKSTI I KONSUMATORIT:
          ${consumerContext || "Nuk u detektua asnjë konsumator specifik në këtë mesazh."}
          
          PËRDORUESI AKTUAL: ${user.firstName} ${user.lastName} (${user.role}).`,
        }
      });

      const reply = response.text || "Më vjen keq, nuk munda të gjeneroj një përgjigje.";

      // 3. Ruajtja e përgjigjes së bot-it
      await db.chat_messages.add({
        session_id: sessionId.current,
        role: 'assistant',
        content: reply,
        timestamp: Date.now(),
        status: 'sent'
      });

      // 4. Mark user msg as sent if it was pending
      await db.chat_messages.update(localId, { status: 'sent' });

    } catch (err) {
      console.error("AI Error:", err);
      await db.chat_messages.add({
        session_id: sessionId.current,
        role: 'assistant',
        content: "Gabim: Nuk munda të lidhem me inteligjencën artificiale. Kontrolloni internetin tuaj.",
        timestamp: Date.now(),
        status: 'sent'
      });
    } finally {
      setIsTyping(false);
    }
  };

  const clearHistory = async () => {
    if (window.confirm("A dëshironi të fshini historikun e kësaj bisede?")) {
      await db.chat_messages.where('session_id').equals(sessionId.current).delete();
    }
  };

  return (
    <div className="fixed inset-0 md:inset-auto md:bottom-28 md:right-10 md:w-[420px] md:h-[650px] bg-white z-[1100] shadow-2xl flex flex-col animate-slideUp overflow-hidden border border-gray-100">
      {/* Header */}
      <div className="bg-blue-700 text-white p-4 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center text-xl">🤖</div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-widest leading-none">KEDS Assistant</h3>
            <span className="text-[9px] font-bold opacity-70 uppercase flex items-center gap-1.5 mt-1">
              <div className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-400'}`}></div>
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={clearHistory} className="p-2 hover:bg-white/10 text-white/50 hover:text-white" title="Pastro Historikun">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
          <button onClick={onClose} className="p-2 hover:bg-white/10 text-white rounded-none">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-gray-50/50 custom-scrollbar">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center opacity-30 space-y-4 px-10">
            <div className="text-6xl">💬</div>
            <p className="text-[10px] font-black uppercase tracking-widest leading-relaxed">
              Përshëndetje {user.firstName}! Pyetni për konsumatorët (shkruaj DMI), kalkulatorin ose raportet.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
            <div className={`max-w-[85%] p-4 rounded-none shadow-sm space-y-1 ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-white text-gray-800 border border-gray-100'}`}>
              <p className="text-[13px] font-medium leading-relaxed whitespace-pre-wrap">{msg.content}</p>
              <div className={`flex items-center justify-end gap-1 text-[8px] font-black uppercase ${msg.role === 'user' ? 'text-blue-200' : 'text-gray-400'}`}>
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {msg.role === 'user' && (msg.status === 'pending' ? ' (Offline)' : ' ✓')}
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex justify-start animate-pulse">
            <div className="bg-white border border-gray-100 p-4 shadow-sm">
               <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest italic">Duke menduar...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-gray-100 flex gap-2 shrink-0 shadow-lg">
        <input 
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isOnline ? "Shkruaj p.sh. 'Sa e ka faturën 1234567?'" : "Offline - do të ruhet..."}
          className="flex-1 px-4 py-3 bg-gray-50 border-none font-bold text-[13px] outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        <button 
          type="submit"
          disabled={!input.trim() || isTyping}
          className="bg-blue-700 text-white px-5 py-3 font-black uppercase text-[10px] tracking-widest disabled:opacity-50"
        >
          Dërgo
        </button>
      </form>
    </div>
  );
};

export default ChatPanel;
