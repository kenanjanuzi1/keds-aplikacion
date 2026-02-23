
import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { api } from '../services/api';
import { User, PrivateThread, PrivateMessage } from '../types';

interface PrivateChatPanelProps {
  user: User;
  onClose: () => void;
}

const PrivateChatPanel: React.FC<PrivateChatPanelProps> = ({ user, onClose }) => {
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPERVIZOR';
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [workerSearch, setWorkerSearch] = useState('');
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Identifikuesi unik i puntorit aktual ose të zgjedhur
  const getWorkerId = (u: User) => u.workerId || u.email;

  // 1. Standartizimi i Thread Key: admin_global__worker_[ID]
  const computeThreadKey = (workerId: string) => `admin_global__worker_${workerId}`;

  // 2. Marrim thread-et për Admin (Inbox)
  const allThreads = useLiveQuery(() =>
    db.private_threads.orderBy('last_message_at').reverse().toArray()
    , []) || [];

  // 3. Puntorët për kërkim (Admin)
  const activeWorkers = useLiveQuery(async () => {
    if (!isAdmin) return [];
    const query = workerSearch.toLowerCase().trim();
    const allUsers = await db.users
      .filter(u => (u.role === 'INKASANT' || u.role === 'LEXUES') && u.status === 'APPROVED' && !u.isDisabled)
      .toArray();
    if (!query) return allUsers.slice(0, 5);
    return allUsers.filter(u =>
      (u.firstName + ' ' + u.lastName).toLowerCase().includes(query) ||
      (u.workerId || '').toLowerCase().includes(query)
    ).slice(0, 10);
  }, [isAdmin, workerSearch]) || [];

  // 4. Mesazhet e thread-it aktiv (PA FILTRA ROLE-i)
  const messages = useLiveQuery(async () => {
    if (!activeThreadId) return [];
    const msgs = await db.private_messages.where('thread_id').equals(activeThreadId).sortBy('timestamp');
    return msgs;
  }, [activeThreadId]) || [];

  // Sinkronizim fillestar i threads nga Supabase
  useEffect(() => {
    const syncThreads = async () => {
      try {
        const threads = await api.threads.getAll();
        if (threads && threads.length > 0) {
          // Filtrimi i thread-eve sipas përdoruesit nëse s'është admin (Admin i sheh të gjitha)
          const relevantThreads = isAdmin
            ? threads
            : threads.filter(t => t.participant_user_id === getWorkerId(user));

          await db.private_threads.bulkPut(relevantThreads);
        }
      } catch (err) {
        console.error("Failed to sync threads from Supabase", err);
      }
    };
    syncThreads();
  }, [isAdmin, user]);

  // Sinkronizim i mesazheve kur hapet një thread aktiv
  useEffect(() => {
    const syncMessages = async () => {
      if (!activeThreadId) return;
      try {
        const serverMessages = await api.messages.getByThread(activeThreadId);
        if (serverMessages && serverMessages.length > 0) {
          // Supabase ID mund te jete e ndryshme nga Dexie ID, ndaj mos shto 'id' nese vec ka,
          // ose me mire thjesht përdor bulkPut nese tabela eshte e njejte
          // Për siguri, ne fshijmë lokalisht pastaj shtojmë nga serveri për këtë thread 
          // (ose vetem bulkPut)
          // Meqe private_messages ka auto-increment, mesazhet e serverit per kete thread zëvendësojnë gjithcka 
          // Por kjo ndikon ne Dexie sync. Nje menyre e lehte eshte të fshihen pastaj shtohen:
          await db.private_messages.where('thread_id').equals(activeThreadId).delete();
          await db.private_messages.bulkAdd(serverMessages.map(m => {
            const { id, ...rest } = m;
            return rest; // heqim ID per te mos prishur auto-increment nese ndryshon type
          }));
        }
      } catch (err) {
        console.error("Failed to sync messages from Supabase", err);
      }
    };
    syncMessages();
    // Refresh çdo 5 sekonda nëse është i hapur (Poor man's realtime)
    const interval = setInterval(syncMessages, 5000);
    return () => clearInterval(interval);
  }, [activeThreadId]);

  const activeThread = useLiveQuery(() =>
    activeThreadId ? db.private_threads.get(activeThreadId) : Promise.resolve(null)
    , [activeThreadId]);

  // Initial Setup për Puntorin (VETËM KËTU PËRCAKTOHET KEY-I I PUNTORIT)
  useEffect(() => {
    if (!isAdmin) {
      const workerId = getWorkerId(user);
      const threadKey = computeThreadKey(workerId);

      const initThread = async () => {
        let thread = await db.private_threads.get(threadKey);
        if (!thread) {
          const newThread: PrivateThread = {
            id: threadKey,
            participant_user_id: workerId,
            participant_name: `${user.firstName} ${user.lastName}`,
            participant_work_no: user.workerId || 'N/A',
            last_message_at: Date.now(),
            last_message_preview: 'Biseda u hap.',
            unread_count_admin: 0,
            unread_count_worker: 0
          };
          await db.private_threads.add(newThread);
          api.threads.upsert(newThread).catch(e => console.error(e));
        }
        setActiveThreadId(threadKey);
      };
      initThread();
    }
  }, [isAdmin, user]);

  // Mark as read kur hapet thread-i
  useEffect(() => {
    if (activeThreadId && activeThread) {
      const updateUnread = async () => {
        let updated = false;
        if (isAdmin && activeThread.unread_count_admin > 0) {
          await db.private_threads.update(activeThreadId, { unread_count_admin: 0 });
          updated = true;
        } else if (!isAdmin && activeThread.unread_count_worker > 0) {
          await db.private_threads.update(activeThreadId, { unread_count_worker: 0 });
          updated = true;
        }

        if (updated) {
          const updatedThread = await db.private_threads.get(activeThreadId);
          if (updatedThread) {
            api.threads.upsert(updatedThread).catch(e => console.error(e));
          }
        }
      };
      updateUnread();
    }
  }, [activeThreadId, messages.length, isAdmin, activeThread]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const handleStartChatWithWorker = async (targetUser: User) => {
    const workerId = getWorkerId(targetUser);
    const threadKey = computeThreadKey(workerId);

    let thread = await db.private_threads.get(threadKey);
    if (!thread) {
      const newThread: PrivateThread = {
        id: threadKey,
        participant_user_id: workerId,
        participant_name: `${targetUser.firstName} ${targetUser.lastName}`,
        participant_work_no: targetUser.workerId || 'N/A',
        last_message_at: Date.now(),
        last_message_preview: 'Admini nisi bisedën.',
        unread_count_admin: 0,
        unread_count_worker: 0
      };
      await db.private_threads.add(newThread);
      api.threads.upsert(newThread).catch(e => console.error(e));
    }
    setActiveThreadId(threadKey);
    setWorkerSearch('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeThreadId || !activeThread) return;

    const myId = getWorkerId(user);
    const targetId = activeThread.participant_user_id;

    const msg: PrivateMessage = {
      thread_id: activeThreadId,
      sender_id: myId,
      sender_role: isAdmin ? 'ADMIN' : 'WORKER',
      content: input.trim(),
      timestamp: Date.now()
    };

    const newId = await db.private_messages.add(msg);
    api.messages.add(msg).catch(e => console.error(e));

    // Update thread preview dhe unread counts
    const updates = {
      last_message_at: msg.timestamp,
      last_message_preview: msg.content,
      unread_count_admin: isAdmin ? 0 : (activeThread.unread_count_admin + 1),
      unread_count_worker: isAdmin ? (activeThread.unread_count_worker + 1) : 0
    };

    await db.private_threads.update(activeThreadId, updates);
    const updatedThread = await db.private_threads.get(activeThreadId);
    if (updatedThread) {
      api.threads.upsert(updatedThread).catch(e => console.error(e));
    }

    setInput('');
  };

  const isOnline = (lastSeen?: number) => {
    if (!lastSeen) return false;
    return (Date.now() - lastSeen) < 900000; // 15 min
  };

  return (
    <div className="fixed inset-0 md:inset-auto md:bottom-28 md:right-10 md:w-[450px] md:h-[650px] bg-white z-[1100] shadow-2xl flex flex-col animate-slideUp overflow-hidden border border-gray-100">
      {/* Header */}
      <div className="bg-gray-900 text-white p-4 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          {isAdmin && activeThreadId && (
            <button onClick={() => setActiveThreadId(null)} className="p-1 hover:bg-white/10 rounded-none">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
            </button>
          )}
          <div>
            <h3 className="text-sm font-black uppercase tracking-widest leading-none">
              {isAdmin ? (activeThreadId ? activeThread?.participant_name : 'Inbox i Ekipeve') : 'Chat me Adminin'}
            </h3>
            <div className="flex items-center gap-1.5 mt-1">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400"></div>
              <span className="text-[9px] font-bold opacity-60 uppercase">Live Sync</span>
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-none">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col bg-gray-50/30">
        {isAdmin && !activeThreadId ? (
          /* ADMIN INBOX */
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 bg-white border-b border-gray-100 space-y-3">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Nis bisedë të re</label>
              <div className="relative">
                <input
                  type="text"
                  value={workerSearch}
                  onChange={(e) => setWorkerSearch(e.target.value)}
                  placeholder="Kërko puntorin (Emër / Nr.Pune)..."
                  className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border-none font-bold text-xs outline-none focus:ring-2 focus:ring-blue-100"
                />
                <svg className="w-4 h-4 absolute left-3 top-2.5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </div>

              {workerSearch.length > 0 && activeWorkers.length > 0 && (
                <div className="absolute left-4 right-4 top-32 bg-white shadow-2xl border border-gray-100 z-[10] max-h-48 overflow-y-auto">
                  {activeWorkers.map(w => (
                    <button key={w.id} onClick={() => handleStartChatWithWorker(w)} className="w-full p-3 text-left hover:bg-blue-50 border-b border-gray-50 flex justify-between items-center">
                      <div>
                        <div className="text-[11px] font-black text-gray-800 uppercase">{w.firstName} {w.lastName}</div>
                        <div className="text-[9px] font-bold text-blue-600">{w.workerId}</div>
                      </div>
                      <div className={`w-2 h-2 rounded-full ${isOnline(w.lastSeen) ? 'bg-green-500' : 'bg-gray-200'}`}></div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar bg-white">
              {allThreads.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-12 text-center opacity-20">
                  <div className="text-5xl mb-4">📥</div>
                  <div className="text-[10px] font-black uppercase tracking-widest">Nuk ka biseda aktive</div>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {allThreads.map(t => (
                    <button key={t.id} onClick={() => setActiveThreadId(t.id)} className="w-full p-4 text-left hover:bg-blue-50 transition flex justify-between items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[12px] font-black text-gray-800 uppercase tracking-tight">{t.participant_name}</span>
                          <span className="text-[8px] font-bold text-blue-600 bg-blue-50 px-1.5">{t.participant_work_no}</span>
                        </div>
                        <p className="text-[11px] text-gray-500 truncate italic">"{t.last_message_preview}"</p>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <span className="text-[8px] font-bold text-gray-300">{new Date(t.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {t.unread_count_admin > 0 && (
                          <span className="bg-red-600 text-white text-[9px] font-black px-1.5 h-4 flex items-center justify-center rounded-full">{t.unread_count_admin}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* CHAT WINDOW */
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 custom-scrollbar">
              {messages.map((msg) => {
                const isMe = msg.sender_id === getWorkerId(user);
                return (
                  <div key={msg.id || msg.timestamp} className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-fadeIn`}>
                    <div className={`max-w-[85%] p-4 rounded-none shadow-sm space-y-1 ${isMe ? 'bg-gray-800 text-white' : 'bg-white text-gray-800 border border-gray-100'}`}>
                      <p className="text-[13px] font-medium leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      <div className={`flex items-center justify-end text-[8px] font-black uppercase ${isMe ? 'text-gray-400' : 'text-gray-300'}`}>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSend} className="p-4 bg-white border-t border-gray-100 flex gap-2 shrink-0 shadow-lg">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Shkruaj mesazhin..."
                className="flex-1 px-4 py-3 bg-gray-50 border-none font-bold text-[13px] outline-none focus:ring-2 focus:ring-gray-200"
                maxLength={1000}
                disabled={!activeThreadId}
              />
              <button
                type="submit"
                disabled={!input.trim() || !activeThreadId}
                className="bg-gray-900 text-white px-5 py-3 font-black uppercase text-[10px] tracking-widest active:scale-95 transition"
              >
                Dërgo
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default PrivateChatPanel;
