
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, GrupetMateseLog } from '../db';
import { api } from '../services/api';
import { User } from '../types';
import * as XLSX from 'xlsx';
import MonitorimiAdmin from './MonitorimiAdmin';

interface GrupetMateseListProps {
  currentUser: User;
  onImport: () => void;
  onSelect?: (id: number) => void;
}

const GrupetMateseList: React.FC<GrupetMateseListProps> = ({ currentUser, onImport, onSelect }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [page, setPage] = useState(0);
  const [activeTab, setActiveTab] = useState<'AKTIVE' | 'PERFUNDUARA'>(() => {
    const saved = localStorage.getItem('keds_grupet_active_tab');
    return (saved === 'PERFUNDUARA' ? 'PERFUNDUARA' : 'AKTIVE');
  });

  const [viewMode, setViewMode] = useState<'LIST' | 'MONITOR'>('LIST');
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [confirmModal, setConfirmModal] = useState<{ id: number; name: string, ts: string } | null>(null);
  const [exportDate, setExportDate] = useState(new Date().toISOString().split('T')[0]);

  const pageSize = 50;
  const isAdmin = currentUser.role === 'ADMIN';
  const currentUserId = currentUser.workerId || currentUser.email;
  const canImport = isAdmin || currentUser.permissions?.includes('CAN_IMPORT');

  useEffect(() => {
    localStorage.setItem('keds_grupet_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedTerm(searchTerm.toLowerCase().trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const items = useLiveQuery(async () => {
    try {
      const isCompletedVal = activeTab === 'PERFUNDUARA' ? 1 : 0;
      let collection = db.grupet_matese.where('isCompleted').equals(isCompletedVal);
      const allRecords = await collection.toArray();
      let filtered = allRecords;

      if (debouncedTerm) {
        filtered = allRecords.filter(item =>
          item.keywords?.some((k: string) => k.startsWith(debouncedTerm)) ||
          String(getVal(item, "DMI")).toLowerCase().includes(debouncedTerm) ||
          String(getVal(item, "Njehsori")).toLowerCase().includes(debouncedTerm) ||
          String(getVal(item, "Emertimi/TS")).toLowerCase().includes(debouncedTerm)
        );
      }
      return filtered.slice(page * pageSize, (page + 1) * pageSize);
    } catch (err) { return []; }
  }, [debouncedTerm, page, activeTab]);

  const totalCount = useLiveQuery(async () => {
    const isCompletedVal = activeTab === 'PERFUNDUARA' ? 1 : 0;
    return await db.grupet_matese.where('isCompleted').equals(isCompletedVal).count();
  }, [activeTab]) || 0;

  const hasData = useLiveQuery(async () => {
    return (await db.grupet_matese.count()) > 0;
  }, []) || false;

  const normalize = (text: string) => String(text || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

  const getVal = (item: any, key: string) => {
    if (!item) return '—';
    const findInObj = (obj: any) => {
      if (!obj) return undefined;
      const searchNorm = normalize(key);
      const actualKey = Object.keys(obj).find(k => normalize(k) === searchNorm);
      return actualKey !== undefined ? obj[actualKey] : undefined;
    };
    let val = findInObj(item.mappedData) || findInObj(item.data);
    return (val !== undefined && val !== null && String(val).trim() !== "") ? val : '—';
  };

  const logAction = async (action: any, trafo: any) => {
    try {
      const logData = {
        action_type: action,
        trafo_id: trafo.id,
        trafo_name: getVal(trafo, "Emertimi/TS"),
        ts_code: getVal(trafo, "TS-Code"),
        user_id: currentUserId,
        user_name: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
        role: currentUser.role,
        timestamp: Date.now(),
        activity_date: new Date().toISOString().split('T')[0]
      };

      await api.grupetMatese.logAction(logData).catch(e => console.error("Supabase log error", e));
      await db.grupet_matese_logs.add(logData as any);
    } catch (err) { }
  };

  const handleClaim = async (e: React.MouseEvent, trafo: any) => {
    e.stopPropagation();
    try {
      const updates = {
        assignedToId: currentUserId,
        assignedToName: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
        assignedAt: new Date().toISOString()
      };

      await api.grupetMatese.update(trafo.id, updates).catch(e => console.error(e));
      await db.grupet_matese.update(trafo.id, updates);
      await logAction('ASSIGN', trafo);
    } catch (err) { }
  };

  const handleFinalize = async () => {
    if (!confirmModal) return;
    try {
      const now = new Date();
      const trafo = await db.grupet_matese.get(confirmModal.id);
      const updates = {
        isCompleted: 1,
        finishedAt: `${now.toLocaleDateString('sq-AL')} ${now.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' })}`,
        finishedAtRaw: now.toISOString(),
        finishedById: currentUserId,
        finishedByName: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
        finishedByRole: currentUser.role,
        status: "PERFUNDuar"
      };

      await api.grupetMatese.update(confirmModal.id, updates).catch(e => console.error(e));
      await db.grupet_matese.update(confirmModal.id, updates);

      if (trafo) await logAction('COMPLETE_CONFIRMED', trafo);
      setConfirmModal(null);
    } catch (err) { }
  };

  const handleUpdateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm("A je i sigurt që do ta përditësosh listën? Kjo do t’i zëvendësojë të dhënat aktive.")) {
      e.target.value = '';
      return;
    }

    setIsUpdating(true);
    setUpdateProgress(10);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        let newData: any[] = [];
        wb.SheetNames.forEach(name => {
          const ws = wb.Sheets[name];
          const json = XLSX.utils.sheet_to_json(ws);
          newData = [...newData, ...json];
        });

        if (newData.length === 0) throw new Error("Skedari është i zbrazët.");

        setUpdateProgress(30);

        // 1. Merr të gjitha të përfunduarat ekzistuese
        const existingCompleted = await db.grupet_matese.where('isCompleted').equals(1).toArray();

        // Krijojmë një lookup map për efikasitet (Key: DMI + Njehsori)
        const completedMap = new Map();
        existingCompleted.forEach(item => {
          const key = `${getVal(item, "DMI")}-${getVal(item, "Njehsori")}`;
          completedMap.set(key, item);
        });

        setUpdateProgress(50);

        // 2. Fshi tabelën aktuale
        await db.grupet_matese.clear();

        // 3. Përpunimi i rreshtave të rinj
        const processedNewItems = newData.map(row => {
          const rawKeys = Object.keys(row);
          const mappedRow: any = {};
          // Mapping i thjeshtuar i ngjashëm me ImportGrupetMatese
          rawKeys.forEach(rk => {
            const lowK = rk.toLowerCase().trim();
            if (lowK.includes('dmi')) mappedRow["DMI"] = String(row[rk]).trim();
            else if (lowK.includes('njehsor')) mappedRow["Njehsori"] = String(row[rk]).trim();
            else if (lowK.includes('emertim') || lowK.includes('trafo')) mappedRow["Emertimi/TS"] = String(row[rk]).trim();
            else if (lowK.includes('ts-code') || lowK.includes('kod')) mappedRow["TS-Code"] = String(row[rk]).trim();
          });

          const key = `${mappedRow["DMI"] || ''}-${mappedRow["Njehsori"] || ''}`;
          const match = completedMap.get(key);

          if (match) {
            completedMap.delete(key); // Hiqe nga map-i sepse u gjet në listën e re
            return {
              ...match,
              data: row, // Përditësojmë të dhënat e rreshtit me ato të faturës së re nese ka ndryshime
              mappedData: { ...match.mappedData, ...mappedRow }
            };
          }

          const valuesString = Object.values(row).map(v => String(v).toLowerCase()).join(' ');
          const keywords = Array.from(new Set(valuesString.split(/[\s,./\-_]+/).filter(w => w.length > 1)));

          return {
            njehsori: mappedRow["Njehsori"] || '',
            tsCode: mappedRow["TS-Code"] || '',
            emri: mappedRow["Emertimi/TS"] || '',
            isCompleted: 0,
            data: row,
            mappedData: mappedRow,
            keywords: keywords
          };
        });

        setUpdateProgress(80);

        // 4. Shto rreshtat e rinj dhe ata që mbetën si historik
        const historyItems = Array.from(completedMap.values());
        await db.grupet_matese.bulkAdd([...processedNewItems, ...historyItems]);

        setUpdateProgress(100);
        setTimeout(() => {
          setIsUpdating(false);
          alert("Lista u përditësua me sukses.");
        }, 500);

      } catch (err: any) {
        alert("Gabim: " + err.message);
        setIsUpdating(false);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-24 px-1 md:px-0 max-w-full overflow-x-hidden antialiased">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-blue-700 uppercase italic tracking-tighter">Grupet Matëse</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Sektori i matjeve dhe kontrollit</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          {isAdmin && viewMode === 'LIST' && (
            <button
              onClick={() => setViewMode('MONITOR')}
              className="flex-1 lg:flex-none bg-orange-600 text-white px-6 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-orange-700 transition"
            >
              Monitorimi
            </button>
          )}
          {isAdmin && viewMode === 'MONITOR' && (
            <button
              onClick={() => setViewMode('LIST')}
              className="flex-1 lg:flex-none bg-gray-800 text-white px-6 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-black transition"
            >
              Kthehu te Lista
            </button>
          )}
          {canImport && viewMode === 'LIST' && (
            <>
              <button onClick={onImport} className="flex-1 lg:flex-none bg-blue-700 text-white px-6 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-blue-800 transition">Import Excel</button>
              {hasData && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 lg:flex-none bg-green-600 text-white px-6 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-green-700 transition"
                >
                  Përditëso fajllin
                </button>
              )}
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleUpdateFile} />
            </>
          )}
        </div>
      </div>

      {isUpdating && (
        <div className="bg-white border-2 border-blue-100 p-6 shadow-xl animate-pulse space-y-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[11px] font-black uppercase text-blue-700">Duke përditësuar listën...</span>
            <span className="text-[11px] font-black text-blue-700">{updateProgress}%</span>
          </div>
          <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
            <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${updateProgress}%` }}></div>
          </div>
        </div>
      )}

      {viewMode === 'MONITOR' ? (
        <MonitorimiAdmin currentUser={currentUser} />
      ) : (
        <>
          {/* TABS - ORIGINAL STYLE */}
          <div className="flex bg-gray-100 p-1 rounded-none shadow-inner border border-gray-200 no-print">
            <button onClick={() => { setActiveTab('AKTIVE'); setPage(0); }} className={`flex-1 py-3.5 text-[11px] font-black uppercase tracking-widest transition-all ${activeTab === 'AKTIVE' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>Lista Aktive</button>
            <button onClick={() => { setActiveTab('PERFUNDUARA'); setPage(0); }} className={`flex-1 py-3.5 text-[11px] font-black uppercase tracking-widest transition-all ${activeTab === 'PERFUNDUARA' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>Të Përfunduarat</button>
          </div>

          <div className="bg-white border border-gray-200 shadow-sm p-4 no-print">
            <label className="text-[10px] font-black text-gray-500 uppercase block mb-2 tracking-widest">Kërko në {activeTab === 'AKTIVE' ? 'listën aktive' : 'të përfunduarat'}</label>
            <input type="text" className="w-full px-5 py-4 bg-gray-50 border-2 border-gray-100 font-bold text-sm outline-none focus:border-blue-700 transition shadow-inner" placeholder="DMI, Emërtimi, Njehsori..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>

          {/* TABLE VIEW - DESKTOP */}
          <div className="hidden lg:block bg-white border border-gray-200 shadow-xl overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse table-fixed min-w-[1100px]">
                <thead className="bg-[#003399] text-white sticky top-0 z-10 shadow-md">
                  <tr className="divide-x divide-white/10">
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-24">DMI</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight">EMERTIM / TS</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-36">TS-CODE</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-40">NJEHSORI</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-40">GRUPI TARIFOR</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-44">KONST / FUQIA</th>
                    <th className="px-4 py-4 text-[12px] font-black uppercase tracking-tight w-24 text-center">STATUSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items?.map(item => {
                    const isAssigned = !!item.assignedToId;
                    const isMine = item.assignedToId === currentUserId;
                    const canFinish = isAdmin || !isAssigned || isMine;

                    return (
                      <tr key={item.id} className="hover:bg-blue-50/50 transition cursor-pointer group h-16" onClick={() => onSelect && onSelect(item.id)}>
                        <td className="px-4 py-3 font-black text-blue-700 text-[13px] truncate">{getVal(item, "DMI")}</td>
                        <td className="px-4 py-3 font-bold text-gray-900 text-[13.5px] uppercase truncate">{getVal(item, "Emertimi/TS")}</td>
                        <td className="px-4 py-3 font-medium text-gray-500 text-[13px] truncate">{getVal(item, "TS-Code")}</td>
                        <td className="px-4 py-3 font-black text-gray-800 text-[13px] truncate">{getVal(item, "Njehsori")}</td>
                        <td className="px-4 py-3 font-bold text-blue-600/80 text-[13px] truncate">{getVal(item, "Grupi Tarifor")}</td>
                        <td className="px-4 py-3 font-bold text-gray-700 text-[13px] truncate">{getVal(item, "Konstantja")} / {getVal(item, "Fuqia/TS")}</td>
                        <td className="px-4 py-3 text-center">
                          {activeTab === 'AKTIVE' ? (
                            <button
                              disabled={!canFinish}
                              onClick={(e) => { e.stopPropagation(); isAssigned ? setConfirmModal({ id: item.id!, name: getVal(item, "Emertimi/TS"), ts: getVal(item, "TS-Code") }) : handleClaim(e, item); }}
                              className={`w-10 h-10 flex items-center justify-center transition-all ${canFinish ? (isAssigned ? 'text-green-600 scale-110' : 'text-gray-300 hover:text-blue-600') : 'text-gray-100 cursor-not-allowed'} mx-auto`}
                              title={isAssigned ? "Konfirmo Përfundimin" : "Marr në punë"}
                            >
                              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M5 13l4 4L19 7" /></svg>
                            </button>
                          ) : (
                            <div className="w-10 h-10 flex items-center justify-center text-green-600 mx-auto">
                              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" /></svg>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {(!items || items.length === 0) && (
                    <tr>
                      <td colSpan={7} className="py-20 text-center text-gray-300 uppercase font-black tracking-widest text-[10px] italic">Nuk u gjet asnjë rezultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE VIEW */}
          <div className="lg:hidden space-y-4">
            {items?.map(item => {
              const isAssigned = !!item.assignedToId;
              const isMine = item.assignedToId === currentUserId;
              const canFinish = isAdmin || !isAssigned || isMine;

              return (
                <div key={item.id} className={`bg-white border-l-4 p-5 space-y-3 shadow-md ${activeTab === 'PERFUNDUARA' ? 'border-l-green-600' : canFinish ? (isAssigned ? 'border-l-orange-500' : 'border-l-blue-700') : 'border-l-gray-300 opacity-70'}`} onClick={() => onSelect && onSelect(item.id)}>
                  <div className="flex justify-between items-start gap-2">
                    <div className="text-blue-700 font-black text-[11px] uppercase truncate">DMI: {getVal(item, "DMI")}</div>
                    {activeTab === 'AKTIVE' && (
                      <button
                        disabled={!canFinish}
                        onClick={(e) => { e.stopPropagation(); isAssigned ? setConfirmModal({ id: item.id!, name: getVal(item, "Emertimi/TS"), ts: getVal(item, "TS-Code") }) : handleClaim(e, item); }}
                        className={`w-10 h-10 flex items-center justify-center shrink-0 ${canFinish ? (isAssigned ? 'text-green-600' : 'text-gray-300') : 'text-gray-100'}`}
                      >
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M5 13l4 4L19 7" /></svg>
                      </button>
                    )}
                    {activeTab === 'PERFUNDUARA' && (
                      <div className="text-green-600">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" /></svg>
                      </div>
                    )}
                  </div>
                  <h3 className="text-[17px] font-black text-gray-900 uppercase leading-tight line-clamp-2">{getVal(item, "Emertimi/TS")}</h3>
                  {activeTab === 'PERFUNDUARA' && <div className="text-[9px] font-black text-green-600 uppercase border-t pt-2 mt-2 italic">Kryer: {item.finishedAt} nga {item.finishedByName}</div>}
                  {activeTab === 'AKTIVE' && isAssigned && <div className={`text-[8px] font-black uppercase italic ${isMine ? 'text-orange-500' : 'text-red-500'}`}>{isMine ? 'Ju jeni duke punuar këtu' : `Në menaxhim nga: ${item.assignedToName}`}</div>}
                </div>
              );
            })}
          </div>

          {totalCount > pageSize && (
            <div className="flex items-center justify-between px-4 bg-white py-4 border border-gray-200 shadow-sm mt-4">
              <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Faqja {page + 1}</div>
              <div className="flex gap-2">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-6 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-blue-700 hover:text-white transition disabled:opacity-30">Prapa</button>
                <button disabled={items && items.length < pageSize} onClick={() => setPage(p => p + 1)} className="px-6 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-blue-700 hover:text-white transition disabled:opacity-30">Para</button>
              </div>
            </div>
          )}
        </>
      )}

      {confirmModal && (
        <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-md shadow-2xl animate-slideUp overflow-hidden">
            <div className="p-8 text-center space-y-6">
              <div className="w-20 h-20 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto border-4 border-green-100">
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M5 13l4 4L19 7" /></svg>
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-800 uppercase tracking-tight">Konfirmo përfundimin</h3>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-2 px-4 italic">A je i sigurt që kjo trafo është përfunduar? <br /><span className="text-blue-700 not-italic">"{confirmModal.name}"</span></p>
              </div>
              <div className="flex flex-col gap-3 pt-4">
                <button onClick={handleFinalize} className="w-full bg-green-600 text-white py-5 font-black uppercase text-xs tracking-widest shadow-xl hover:bg-green-700 transition active:scale-95">PO, PËRFUNDO</button>
                <button onClick={() => setConfirmModal(null)} className="w-full bg-gray-100 text-gray-500 py-4 font-black uppercase text-[10px] tracking-widest hover:bg-gray-200 transition">ANULO</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrupetMateseList;
