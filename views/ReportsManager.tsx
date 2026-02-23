
import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { api } from '../services/api';
import { FieldReport, Consumer, User } from '../types';
import ReportPrintPreview from './ReportPrintPreview';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

const REPORT_TYPES = [
  "Njehsori defekt",
  "Njehsori nuk lexohet",
  "Pala nuk lejon lexim",
  "Permiresim gjendje",
  "Rilexim (gabim gjate leximit)",
  "Dallon nr i njehsorit",
  "Ndrrim trafokodi",
  "Ndrrim njehsori",
  "Kalibrim(njehsori per kalibrim)",
  "Sugjerim per zhvendosje te njehsorit jashte",
  "T1/T2 nuk punon",
  "Ora e kohes se njehsorit eshte gabim",
  "Pa qasje pa hargjim",
  "Pa qasje me hargjim",
  "Pa qasje rilexim"
];

interface ReportsManagerProps {
  currentUser: User;
  onSelectConsumer: (dmi: string) => void;
}

const ReportsManager: React.FC<ReportsManagerProps> = ({ currentUser, onSelectConsumer }) => {
  const [activeTab, setActiveTab] = useState<'INBOX' | 'ADD'>('INBOX');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filtrat
  const [filterReader, setFilterReader] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selectedConsumer, setSelectedConsumer] = useState<Consumer | null>(null);
  const [reportType, setReportType] = useState(REPORT_TYPES[0]);
  const [comment, setComment] = useState('');

  const [viewingReport, setViewingReport] = useState<FieldReport | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const canEdit = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EDIT_REPORTS');

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const [reports, setReports] = useState<FieldReport[]>([]);

  useEffect(() => {
    const loadReports = async () => {
      try {
        const data = await api.reports.getAll();
        setReports(data);

        // Opsionale: Sinkronizo lokalisht
        if (data.length > 0) {
          await db.reports.clear();
          await db.reports.bulkAdd(data);
        }
      } catch (err) {
        console.error("Failed to load reports", err);
      }
    };
    loadReports();
  }, [activeTab]);

  const uniqueFilterOptions = useMemo(() => {
    if (!reports) return { readers: [] };
    const readers = new Set<string>();
    reports.forEach(r => {
      if (r.assigned_reader_name) readers.add(r.assigned_reader_name);
    });
    return {
      readers: Array.from(readers).sort()
    };
  }, [reports]);

  const processedReports = useMemo(() => {
    if (!reports) return [];

    return reports.filter(r => {
      const term = debouncedSearch.toLowerCase();
      const matchesSearch = !term ||
        r.customer_code.toLowerCase().includes(term) ||
        r.consumer_name.toLowerCase().includes(term) ||
        (r.meter_number && r.meter_number.toLowerCase().includes(term));

      const matchesReader = filterReader === 'ALL' || r.assigned_reader_name === filterReader;
      const matchesType = filterType === 'ALL' || r.report_type === filterType;

      const rDate = new Date(r.created_at).toISOString().split('T')[0];
      const matchesFrom = !fromDate || rDate >= fromDate;
      const matchesTo = !toDate || rDate <= toDate;

      return matchesSearch && matchesReader && matchesType && matchesFrom && matchesTo;
    });
  }, [reports, debouncedSearch, filterReader, filterType, fromDate, toDate]);

  const resetFilters = () => {
    setFilterReader('ALL');
    setFilterType('ALL');
    setFromDate('');
    setToDate('');
    setSearchTerm('');
  };

  const handleSave = async () => {
    if (!canEdit) {
      setToast({ message: "Nuk keni leje për këtë veprim!", type: 'error' });
      return;
    }
    if (!selectedConsumer) {
      setToast({ message: "Ju lutem zgjedhni një konsumator nga lista.", type: 'error' });
      return;
    }
    if (!comment.trim()) {
      setToast({ message: "Ju lutem shkruani një koment/përshkrim.", type: 'error' });
      return;
    }

    setIsSubmitting(true);
    const source = selectedConsumer.extra_data?.source_list || 'LISTA_KRYESORE';
    const now = new Date().toISOString();
    const userDisplayName = currentUser.firstName && currentUser.lastName ? `${currentUser.firstName} ${currentUser.lastName}` : currentUser.email;

    const newReport: FieldReport = {
      ownerUserId: currentUser.email,
      assigned_reader_id: selectedConsumer.lexuesi || 'ADMIN',
      assigned_reader_name: selectedConsumer.lexuesi || 'I panjohur',
      customer_code: selectedConsumer.dmi,
      consumer_name: selectedConsumer.emri || 'I panjohur',
      meter_number: selectedConsumer.nrNjehsorit || '-',
      report_type: reportType,
      comment: comment.trim(),
      created_at: now,
      consumerSnapshot: { ...selectedConsumer },
      source_list: source as any,
      createdByName: userDisplayName,
      createdByEmail: currentUser.email,
      createdAt: now,
      updatedByName: userDisplayName,
      updatedByEmail: currentUser.email,
      updatedAt: now
    };

    try {
      // Regjistro në Supabase
      await api.reports.create(newReport);

      // Regjistro lokalisht
      await db.reports.add(newReport);

      setToast({ message: "Raportimi u regjistrua me sukses!", type: 'success' });
      setComment('');
      setSelectedConsumer(null);
      setSearchTerm('');
      setActiveTab('INBOX');

      // Ringarko listën e raporteve
      const data = await api.reports.getAll();
      setReports(data);
    } catch (err) {
      console.error(err);
      setToast({ message: "Gabim gjatë ruajtjes në databazë.", type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const searchResultsForAdd = useLiveQuery(async () => {
    if (activeTab !== 'ADD') return [];
    const termRaw = debouncedSearch.trim();
    if (termRaw.length < 2) return [];

    const term = termRaw.toUpperCase().replace(/\s+/g, '');

    // Fillimisht Lista Kryesore
    let resultsByDmi = await db.consumers.where('dmi').startsWith(term).limit(10).toArray();
    let resultsByName = await db.consumers.where('emri').startsWithIgnoreCase(termRaw).limit(10).toArray();

    const combinedMain = [...resultsByDmi, ...resultsByName];
    const uniqueMain = Array.from(new Map(combinedMain.map(item => [item.dmi, item])).values());

    let finalResults = [...uniqueMain];

    // Nese rezultatet jane te pakta, fallback te Lista Shtese
    if (finalResults.length < 5) {
      const extraItems = await db.lista_shtese_items
        .where('keywords')
        .startsWith(termRaw.toLowerCase())
        .limit(10)
        .toArray();

      const mappedExtra: Consumer[] = extraItems.map(item => {
        const data = item.data;
        const getVal = (targets: string[]) => {
          const keys = Object.keys(data);
          for (const t of targets) {
            const foundKey = keys.find(k => k.toLowerCase().trim() === t.toLowerCase().trim());
            if (foundKey) return data[foundKey];
          }
          return '';
        };

        return {
          dmi: String(getVal(['dmi', 'kodi', 'id', 'consumer code', 'kod']) || '').trim(),
          emri: getVal(['konsumatori', 'emri', 'klienti', 'name', 'emri i konsumatorit']),
          adresa: getVal(['adresa', 'address', 'vendi', 'vendndodhja']),
          grupiTarifor: getVal(['grupi tarifor', 'tarifa', 'grupi', 'kategoria']),
          nrNjehsorit: getVal(['njehsori', 'njehsuesi', 'nr njehsorit', 'meter', 'meter_no', 'numri njehsorit']),
          lexuesi: getVal(['lexuesi', 'reader', 'inkasanti']),
          extra_data: { ...data, source_list: 'LISTA_SHTESË' }
        } as Consumer;
      });

      const seenDmis = new Set(finalResults.map(r => r.dmi));
      mappedExtra.forEach(ext => {
        if (ext.dmi && !seenDmis.has(ext.dmi)) {
          finalResults.push(ext);
        }
      });
    }

    return finalResults.slice(0, 10);
  }, [debouncedSearch, activeTab]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-24 relative rounded-none px-2 md:px-0">
      {toast && (
        <div className={`fixed top-24 right-6 z-[110] p-5 rounded-none shadow-2xl animate-slideUp flex items-center gap-3 border ${toast.type === 'success' ? 'bg-green-600 text-white border-green-500' : 'bg-red-600 text-white border-red-500'}`}>
          <div className="text-xs font-black uppercase tracking-widest">{toast.message}</div>
        </div>
      )}

      {viewingReport && (
        <ReportPrintPreview report={viewingReport} onClose={() => setViewingReport(null)} currentUser={currentUser} />
      )}

      <div className="flex flex-col md:flex-row justify-between items-center gap-4 border-b pb-4 rounded-none">
        <h1 className="text-2xl font-black text-gray-800 uppercase tracking-tight">Raportimet</h1>
        <div className="flex bg-gray-100 p-1 rounded-none shadow-inner w-full md:w-auto">
          <button onClick={() => { setActiveTab('INBOX'); resetFilters(); }} className={`flex-1 md:flex-none px-6 py-2.5 rounded-none text-[10px] font-black uppercase transition ${activeTab === 'INBOX' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>Inbox</button>
          {canEdit && (
            <button onClick={() => { setActiveTab('ADD'); resetFilters(); }} className={`flex-1 md:flex-none px-6 py-2.5 rounded-none text-[10px] font-black uppercase transition ${activeTab === 'ADD' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>Shto Raport</button>
          )}
        </div>
      </div>

      {activeTab === 'INBOX' && (
        <div className="space-y-4 animate-slideUp rounded-none">
          <div className="bg-white p-4 md:p-6 rounded-none shadow-sm border border-gray-100 space-y-4">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  className="w-full pl-9 pr-4 py-3 bg-gray-50 rounded-none text-[11px] font-black uppercase outline-none border-none focus:ring-2 focus:ring-blue-500/20 shadow-inner"
                  placeholder="KËRKO (DMI, EMRI, NJEHSORI)..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <svg className="w-4 h-4 absolute left-3 top-3.5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </div>
              <button onClick={resetFilters} className="px-5 py-3 bg-gray-100 text-gray-500 text-[10px] font-black uppercase hover:bg-gray-200 transition">PASTRO</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">LEXUESI</label>
                <select value={filterReader} onChange={(e) => setFilterReader(e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm">
                  <option value="ALL">TË GJITHË</option>
                  {uniqueFilterOptions.readers.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">LLOJI I RAPORTIT</label>
                <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm">
                  <option value="ALL">TË GJITHA</option>
                  {REPORT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-gray-50">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">NGA DATA</label>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">DERI DATA</label>
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm" />
              </div>
            </div>
          </div>

          <div className="hidden md:block bg-white rounded-none shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-left rounded-none">
              <thead className="bg-gray-50/50 text-[10px] font-black text-gray-400 uppercase tracking-widest rounded-none border-b">
                <tr>
                  <th className="px-6 py-4">DATA</th>
                  <th className="px-6 py-4">KONSUMATORI</th>
                  <th className="px-6 py-4">LEXUESI</th>
                  <th className="px-6 py-4 text-right">VEPRIME</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 rounded-none">
                {processedReports.map((r: any) => (
                  <tr key={r.id} className="hover:bg-blue-50/20 transition group rounded-none">
                    <td className="px-6 py-4 text-[9px] font-black text-gray-400 rounded-none italic">{new Date(r.created_at).toLocaleDateString('sq-AL')}</td>
                    <td className="px-6 py-4 rounded-none">
                      <div className="text-xs font-black text-gray-800 uppercase truncate max-w-[180px]">{r.consumer_name}</div>
                      <div className="text-[9px] font-bold text-blue-600">{r.customer_code}</div>
                    </td>
                    <td className="px-6 py-4 text-[10px] font-black text-gray-500 uppercase italic truncate max-w-[140px]">
                      {r.assigned_reader_name || '—'}
                    </td>
                    <td className="px-6 py-4 text-right rounded-none">
                      <button onClick={() => setViewingReport(r)} className="bg-gray-50 text-gray-400 hover:text-blue-700 border border-gray-100 px-4 py-1.5 rounded-none text-[10px] font-black uppercase transition-all">DETAJET</button>
                    </td>
                  </tr>
                ))}
                {processedReports.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-20 text-center text-gray-300 font-black uppercase text-[10px] tracking-widest italic">Nuk ka asnjë raportim që përputhet me filtrat</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-4">
            {processedReports.map((r: any) => (
              <div key={r.id} className="bg-white p-5 rounded-none shadow-sm border border-gray-100 space-y-4">
                <div className="flex justify-between items-start border-b border-gray-50 pb-2">
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-black text-gray-800 uppercase leading-tight truncate">{r.consumer_name}</span>
                    <span className="text-[10px] font-bold text-blue-600">DMI: {r.customer_code}</span>
                  </div>
                  <div className="text-[9px] font-black text-gray-400 text-right uppercase italic flex-shrink-0">
                    {new Date(r.created_at).toLocaleDateString('sq-AL')}
                  </div>
                </div>
                <div className="flex flex-col space-y-1">
                  <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Lexuesi:</span>
                  <span className="text-[10px] font-black text-gray-700 uppercase italic break-words">{r.assigned_reader_name || '—'}</span>
                </div>
                <button
                  onClick={() => setViewingReport(r)}
                  className="w-full bg-blue-700 text-white py-4 rounded-none text-[10px] font-black uppercase tracking-widest shadow-xl active:scale-95 transition-transform"
                >
                  DETAJET &rarr;
                </button>
              </div>
            ))}
            {processedReports.length === 0 && (
              <div className="py-20 text-center opacity-40">
                <div className="text-[10px] font-black uppercase tracking-widest">Nuk u gjet asnjë raportim</div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'ADD' && canEdit && (
        <div className="bg-white p-6 md:p-10 rounded-none shadow-sm border border-gray-100 space-y-6 animate-slideUp">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Kërko Konsumatorin (DMI, Njehsori, Emri)</label>
            <div className="relative rounded-none">
              <input
                type="text"
                placeholder="Kërkimi bëhet në të dyja listat..."
                className="w-full p-4 bg-gray-50 rounded-none border-none font-bold text-xs shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchResultsForAdd && searchResultsForAdd.length > 0 && (
                <div className="absolute top-full left-0 right-0 bg-white shadow-2xl z-50 border border-gray-100 max-h-64 overflow-y-auto mt-1">
                  {(searchResultsForAdd as Consumer[]).map(s => (
                    <button
                      key={s.dmi}
                      onClick={() => { setSelectedConsumer(s); setSearchTerm(''); }}
                      className="w-full text-left p-4 hover:bg-blue-50 border-b border-gray-50 flex flex-col gap-1 transition"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-black uppercase text-gray-800">{s.emri}</span>
                        {s.extra_data?.source_list === 'LISTA_SHTESË' && (
                          <span className="bg-orange-100 text-orange-600 text-[7px] font-black px-1.5 rounded-none uppercase">Shtesë</span>
                        )}
                      </div>
                      <span className="text-[9px] font-bold text-blue-600">DMI: {s.dmi} | Njehsori: {s.nrNjehsorit || '—'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {selectedConsumer && (
            <div className="space-y-8 animate-fadeIn rounded-none">
              <div className="relative">
                <button
                  onClick={() => setSelectedConsumer(null)}
                  className="absolute top-4 right-4 z-10 bg-white/20 hover:bg-white/40 text-white px-3 py-1.5 text-[9px] font-black uppercase tracking-widest transition backdrop-blur-sm border border-white/30"
                >
                  Ndrysho Konsumatorin
                </button>
                <ConsumerProfilePanel consumer={selectedConsumer} />
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Lloji i Raportimit</label>
                  <select className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border-none outline-none focus:ring-1 focus:ring-blue-500" value={reportType} onChange={(e) => setReportType(e.target.value)}>
                    {REPORT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Përshkrimi i situatës në terren</label>
                  <textarea className="w-full p-5 bg-gray-50 rounded-none h-40 font-bold text-xs resize-none outline-none focus:ring-1 focus:ring-blue-500 shadow-inner" placeholder="Shkruani detaje shtesë këtu..." value={comment} onChange={(e) => setComment(e.target.value)}></textarea>
                </div>
              </div>

              <button onClick={handleSave} disabled={isSubmitting} className="w-full bg-blue-700 text-white py-5 rounded-none font-black uppercase text-xs tracking-widest shadow-xl hover:bg-blue-800 transition active:scale-95 disabled:opacity-50">
                {isSubmitting ? 'Duke u ruajtur...' : 'Ruaj Raportin në Terren'}
              </button>
            </div>
          )}

          {!selectedConsumer && !searchTerm && (
            <div className="py-20 text-center border-2 border-dashed border-gray-50 opacity-40">
              <div className="text-4xl mb-4">🔍</div>
              <div className="text-[10px] font-black uppercase tracking-[0.2em] max-w-[200px] mx-auto">Kërko një konsumator për të filluar një raportim të ri</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReportsManager;
