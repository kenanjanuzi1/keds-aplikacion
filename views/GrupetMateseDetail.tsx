
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { api } from '../services/api';
import { User } from '../types';

interface GrupetMateseDetailProps {
  id: number;
  onBack: () => void;
  currentUser: User;
}

const GrupetMateseDetail: React.FC<GrupetMateseDetailProps> = ({ id, onBack, currentUser }) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [undoReason, setUndoReason] = useState('');
  const [showUndoModal, setShowUndoModal] = useState<'UNDO' | 'DELETE' | null>(null);

  const record = useLiveQuery(() => db.grupet_matese.get(id), [id]);

  if (!record) return <div className="py-32 text-center font-black text-gray-300 animate-pulse uppercase tracking-widest text-xs">Duke ngarkuar...</div>;

  const rawData = record.data || {};
  const mappedData = record.mappedData || {};
  const isAdmin = currentUser.role === 'ADMIN';
  const currentUserId = currentUser.workerId || currentUser.email;

  const normalize = (text: string) =>
    String(text || '')
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  const getVal = (key: string) => {
    const findInObj = (obj: any) => {
      if (!obj) return undefined;
      const searchNorm = normalize(key);
      const actualKey = Object.keys(obj).find(k => normalize(k) === searchNorm);
      return actualKey !== undefined ? obj[actualKey] : undefined;
    };
    let val = findInObj(mappedData);
    if (val === undefined) val = findInObj(rawData);
    if (val === 0 || val === "0") return "0";
    return (val !== undefined && val !== null && String(val).trim() !== "") ? val : '—';
  };

  const logAction = async (action: any, reason: string) => {
    try {
      const logData = {
        action_type: action,
        trafo_id: id,
        trafo_name: getVal("Emertimi/TS"),
        ts_code: getVal("TS-Code"),
        user_id: currentUserId,
        user_name: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
        role: currentUser.role,
        timestamp: Date.now(),
        activity_date: new Date().toISOString().split('T')[0],
        details: reason
      };

      // Sinkronizo në Supabase
      await api.grupetMatese.logAction(logData).catch(e => console.error("Supabase log error", e));

      // Ruaj lokalisht
      await db.grupet_matese_logs.add(logData as any);
    } catch (err) {
      console.warn("Log failed", err);
    }
  };

  // Kontrolli i drejtës për veprime kritike
  const canManage = isAdmin || record.assignedToId === currentUserId || record.finishedById === currentUserId;

  const handleBack = () => {
    const targetTab = record.isCompleted === 1 ? 'PERFUNDUARA' : 'AKTIVE';
    localStorage.setItem('keds_grupet_active_tab', targetTab);
    onBack();
  };

  const processUndoAction = async () => {
    if (!canManage || !showUndoModal) return;
    if (isAdmin && !undoReason.trim()) { alert("Admini duhet të shënojë arsyen e veprimit."); return; }

    setIsUpdating(true);
    try {
      const auditLog = {
        action: showUndoModal === 'UNDO' ? 'UNDO_COMPLETED' : 'DELETE_COMPLETED_RECORD',
        user: currentUserId,
        userName: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
        timestamp: new Date().toISOString(),
        reason: undoReason
      };

      const updates: any = {
        isCompleted: 0,
        finishedAt: null,
        finishedAtRaw: null,
        finishedById: null,
        finishedByName: null,
        finishedByRole: null,
        status: "AKTIVE",
        lastAuditAction: auditLog
      };

      if (showUndoModal === 'DELETE') {
        updates.assignedToId = null;
        updates.assignedToName = null;
        updates.assignedAt = null;
        await logAction('DELETE_COMPLETED_RECORD', undoReason);
      } else {
        updates.assignedToId = currentUserId;
        updates.assignedToName = `${currentUser.firstName} ${currentUser.lastName}`.trim();
        await logAction('UNDO_COMPLETE', undoReason);
      }

      // Sinkronizo në Supabase
      await api.grupetMatese.update(id, updates).catch(e => console.error("Supabase update error", e));

      // Ruaj lokalisht
      await db.grupet_matese.update(id, updates);
      localStorage.setItem('keds_grupet_active_tab', 'PERFUNDUARA');
      setShowUndoModal(null);
      setUndoReason('');
      alert("Veprimi u krye me sukses.");
    } catch (err) {
      alert("Gabim gjatë procesimit.");
    } finally {
      setIsUpdating(false);
    }
  };

  const MAIN_COLUMNS = [
    { label: "DMI", key: "DMI" },
    { label: "Grupi Tarifor", key: "Grupi Tarifor" },
    { label: "Emertimi/TS", key: "Emertimi/TS" },
    { label: "TS-Code", key: "TS-Code" },
    { label: "Njehsori", key: "Njehsori" },
    { label: "Konstantja", key: "Konstantja" },
    { label: "Fuqia/TS", key: "Fuqia/TS" }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-24 px-1 md:px-0">
      <div className="flex justify-between items-center no-print px-1">
        <button onClick={handleBack} className="text-[11px] font-black text-gray-400 uppercase tracking-[0.2em] flex items-center gap-2 hover:text-blue-700 transition">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          {record.isCompleted === 1 ? 'Kthehu te Të Përfunduarat' : 'Kthehu te lista aktive'}
        </button>

        {record.isCompleted === 1 && (
          <div className="flex gap-2">
            {canManage ? (
              <>
                <button onClick={() => setShowUndoModal('UNDO')} className="bg-orange-50 text-orange-600 px-4 py-2 text-[9px] font-black uppercase tracking-widest border border-orange-200 hover:bg-orange-600 hover:text-white transition">Rikthe në Aktive</button>
                <button onClick={() => setShowUndoModal('DELETE')} className="bg-red-50 text-red-600 px-4 py-2 text-[9px] font-black uppercase tracking-widest border border-red-200 hover:bg-red-600 hover:text-white transition">Fshi Matjen</button>
              </>
            ) : (
              <div className="text-[9px] font-black text-gray-400 uppercase bg-gray-50 px-4 py-2 border border-gray-100 italic">Menaxhohet nga: {record.finishedByName || 'Admin'}</div>
            )}
          </div>
        )}
      </div>

      <div className="bg-white shadow-2xl border border-gray-100 overflow-hidden">
        <div className={`p-8 md:p-12 text-white relative transition-colors ${record.isCompleted === 1 ? 'bg-green-600' : 'bg-[#003399]'}`}>
          <div className="relative z-10 space-y-4">
            <div className="text-[10px] font-black text-white/60 uppercase tracking-[0.4em]">Detajet e Matjes së Trafos</div>
            <h1 className="text-2xl md:text-4xl font-black uppercase tracking-tighter leading-tight italic">{getVal("Emertimi/TS") !== '—' ? getVal("Emertimi/TS") : 'E PAEMËRTUAR'}</h1>
            <div className="flex flex-wrap gap-3">
              <span className="bg-white/10 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-white/20">DMI: {getVal("DMI")}</span>
              <span className="bg-white/10 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-white/20">TS-CODE: {getVal("TS-Code")}</span>
              {record.isCompleted === 1 && <span className="bg-white text-green-700 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest shadow-md">PËRFUNDUAR</span>}
            </div>
          </div>
          <div className="absolute top-0 right-0 p-8 opacity-10"><svg className="w-32 h-32" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
        </div>

        <div className="p-8 md:p-12">
          {record.isCompleted === 1 && (
            <div className="mb-10 p-6 bg-green-50 border-l-4 border-green-600 space-y-4">
              <h3 className="text-[12px] font-black text-green-700 uppercase tracking-widest">Informacioni i Përfundimit</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div><div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Data & Ora:</div><div className="text-[13px] font-black text-gray-800">{record.finishedAt}</div></div>
                <div><div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Punëtori:</div><div className="text-[13px] font-black text-gray-800 uppercase">{record.finishedByName || '—'}</div></div>
                <div><div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">ID / Roli:</div><div className="text-[12px] font-black text-gray-800 uppercase truncate">{record.finishedById} ({record.finishedByRole})</div></div>
              </div>
            </div>
          )}

          {record.assignedToId && record.isCompleted !== 1 && (
            <div className="mb-10 p-4 bg-blue-50 border-l-4 border-blue-600 flex justify-between items-center">
              <div>
                <div className="text-[9px] font-black text-blue-400 uppercase">Aktualisht në punë nga:</div>
                <div className="text-[13px] font-black text-blue-700 uppercase tracking-tight">{record.assignedToName} (Prej: {new Date(record.assignedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</div>
              </div>
              <div className="text-[10px] font-bold text-blue-300 uppercase italic">Punë aktive</div>
            </div>
          )}

          <h3 className="text-[12px] font-black text-blue-700 uppercase tracking-widest border-b-2 border-blue-50 pb-3 mb-6">Të dhënat kryesore (Matjet)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-1 mb-10">
            {MAIN_COLUMNS.map((col) => (
              <div key={col.key} className="flex justify-between items-baseline py-3 border-b border-gray-50 last:border-0">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-4 shrink-0">{col.label}:</span>
                <span className={`text-[13px] font-black uppercase text-right truncate ${col.key === 'DMI' ? 'text-blue-700' : 'text-gray-900'}`}>{getVal(col.key)}</span>
              </div>
            ))}
          </div>

          <h3 className="text-[12px] font-black text-gray-300 uppercase tracking-widest border-b border-gray-100 pb-3 mb-6">Të gjitha të dhënat origjinale</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-1">
            {Object.entries(rawData).map(([key, value]) => {
              if (typeof value === 'object' && value !== null) return null;
              return (
                <div key={key} className="flex justify-between items-baseline py-3 border-b border-gray-50 last:border-0">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tight mr-4 shrink-0">{key}:</span>
                  <span className="text-[12px] font-medium text-gray-600 uppercase text-right truncate">{value === 0 || value === "0" ? "0" : String(value || '—')}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Undo/Delete Modal */}
      {showUndoModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[250] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-md shadow-2xl animate-slideUp overflow-hidden">
            <div className={`p-6 text-white font-black uppercase text-sm tracking-widest ${showUndoModal === 'UNDO' ? 'bg-orange-600' : 'bg-red-600'}`}>
              Konfirmim: {showUndoModal === 'UNDO' ? 'Rikthe në Aktive' : 'Fshi Regjistrimin'}
            </div>
            <div className="p-8 space-y-6">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest leading-relaxed italic">
                {showUndoModal === 'UNDO'
                  ? "Ky veprim do ta kthejë trafon në listën aktive duke ruajtur përdoruesin aktual si përgjegjës."
                  : "Ky veprim do ta fshijë plotësisht matjen dhe do ta lirojë trafon për ekipet e tjera."}
              </p>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase">Arsyeja (Audit Log) {isAdmin && '*'}</label>
                <textarea
                  className="w-full p-4 bg-gray-50 border-2 border-gray-100 font-bold text-xs outline-none focus:border-blue-700 shadow-inner h-24"
                  placeholder="Psh. Regjistrim i gabuar i njehsorit..."
                  value={undoReason}
                  onChange={e => setUndoReason(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-3">
                <button onClick={processUndoAction} disabled={isUpdating} className={`w-full py-4 text-white font-black uppercase text-xs tracking-widest shadow-xl transition active:scale-95 ${showUndoModal === 'UNDO' ? 'bg-orange-600 hover:bg-orange-700' : 'bg-red-600 hover:bg-red-700'}`}>
                  {isUpdating ? 'Duke procesuar...' : 'Konfirmo Veprimin'}
                </button>
                <button onClick={() => { setShowUndoModal(null); setUndoReason(''); }} className="w-full py-3 bg-gray-100 text-gray-400 font-black uppercase text-[10px] tracking-widest">Anulo</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrupetMateseDetail;
