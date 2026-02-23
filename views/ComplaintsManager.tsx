
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../services/api';
import { Complaint, Consumer, User } from '../types';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title } from 'chart.js';
import PrintPreview from './PrintPreview';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title);

interface ComplaintsManagerProps {
  currentUser: User;
  onSelectConsumer: (dmi: string) => void;
}

const COMPLAINT_TYPES = [
  "Ankesë për faturë",
  "Ankesë për mos lexim të rregullt të njehsorit",
  "Ankesë për mos funksionimin e tarifës së lirë",
  "Ankesë për vlerën e borxhit",
  "Kërkesë për verifikim të njehsorit",
  "Tjetër"
];

const ComplaintsManager: React.FC<ComplaintsManagerProps> = ({ currentUser, onSelectConsumer }) => {
  const [activeTab, setActiveTab] = useState<'INBOX' | 'ADD' | 'STATS'>('INBOX');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  
  // Filtrat
  const [filterReader, setFilterReader] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [selectedConsumer, setSelectedConsumer] = useState<Consumer | null>(null);
  const [complaintType, setComplaintType] = useState(COMPLAINT_TYPES[0]);
  const [priority, setPriority] = useState<Complaint['priority']>('Mesëm');
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [viewingComplaint, setViewingComplaint] = useState<Complaint | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [searchResults, setSearchResults] = useState<Consumer[]>([]);

  const canEdit = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EDIT_COMPLAINTS');

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const loadComplaints = async () => {
        try {
            const data = await api.complaints.getAll();
            setComplaints(data);
        } catch (err) {
            console.error("Failed to load complaints", err);
        }
    };
    loadComplaints();
  }, [activeTab]); // Reload when tab changes

  useEffect(() => {
    const search = async () => {
        const termRaw = debouncedSearch.trim();
        if (termRaw.length < 2) {
            setSearchResults([]);
            return;
        }
        try {
            const results = await api.consumers.search(termRaw, 0, 10);
            setSearchResults(results);
        } catch (err) {
            console.error("Search failed", err);
        }
    };
    if (activeTab === 'ADD') {
        search();
    }
  }, [debouncedSearch, activeTab]);

  const uniqueFilterOptions = useMemo(() => {
    if (!complaints) return { readers: [] };
    const readers = new Set<string>();
    complaints.forEach(c => {
      if (c.assigned_reader_name) readers.add(c.assigned_reader_name);
    });
    return {
      readers: Array.from(readers).sort()
    };
  }, [complaints]);

  const processedComplaints = useMemo(() => {
    if (!complaints) return [];
    
    return complaints.filter(c => {
      const term = debouncedSearch.toLowerCase();
      const matchesSearch = !term || 
        c.customer_code.toLowerCase().includes(term) || 
        c.consumer_name.toLowerCase().includes(term) || 
        c.meter_number.toLowerCase().includes(term);
      
      const matchesReader = filterReader === 'ALL' || c.assigned_reader_name === filterReader;
      const matchesType = filterType === 'ALL' || c.complaint_type === filterType;
      
      const cDate = new Date(c.created_at).toISOString().split('T')[0];
      const matchesFrom = !fromDate || cDate >= fromDate;
      const matchesTo = !toDate || cDate <= toDate;

      return matchesSearch && matchesReader && matchesType && matchesFrom && matchesTo;
    });
  }, [complaints, debouncedSearch, filterReader, filterType, fromDate, toDate]);

  const handleSave = async () => {
    if (!canEdit || !selectedConsumer || !comment.trim()) return;
    setIsSubmitting(true);
    
    const source = selectedConsumer.extra_data?.source_list || 'LISTA_KRYESORE';
    const snapshot = { ...selectedConsumer };
    const now = new Date().toISOString();
    const userDisplayName = currentUser.firstName && currentUser.lastName ? `${currentUser.firstName} ${currentUser.lastName}` : currentUser.email;

    const newComplaint: Complaint = {
      ownerUserId: currentUser.email,
      assigned_reader_id: selectedConsumer.lexuesi || 'ADMIN',
      assigned_reader_name: selectedConsumer.lexuesi || 'I panjohur',
      customer_code: selectedConsumer.dmi,
      consumer_name: selectedConsumer.emri || 'I panjohur',
      meter_number: selectedConsumer.nrNjehsorit || '-',
      route_id: selectedConsumer.shtegu || '-',
      complaint_type: complaintType,
      comment: comment.trim(),
      priority,
      status: "E hapur",
      created_at: now,
      updated_at: now,
      consumerSnapshot: snapshot,
      source_list: source as any,
      createdByName: userDisplayName,
      createdByEmail: currentUser.email,
      createdAt: now,
      updatedByName: userDisplayName,
      updatedByEmail: currentUser.email,
      updatedAt: now
    };

    try {
      await api.complaints.create(newComplaint);
      setToast({ message: "Ankesa u regjistrua me sukses!", type: 'success' });
      setComment(''); setSelectedConsumer(null); setSearchTerm(''); setActiveTab('INBOX');
      // Reload complaints
      const data = await api.complaints.getAll();
      setComplaints(data);
    } catch (err) {
      setToast({ message: "Gabim gjatë ruajtjes.", type: 'error' });
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetFilters = () => {
    setFilterReader('ALL'); setFilterType('ALL');
    setFromDate(''); setToDate(''); setSearchTerm('');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-24 relative rounded-none px-2 md:px-0">
      {toast && (
        <div className={`fixed top-24 right-6 z-[110] p-5 rounded-none shadow-2xl animate-slideUp flex items-center gap-3 border ${toast.type === 'success' ? 'bg-green-600 text-white border-green-500' : 'bg-red-600 text-white border-red-500'}`}>
          <div className="text-xs font-black uppercase tracking-widest">{toast.message}</div>
        </div>
      )}

      {viewingComplaint && (
        <PrintPreview complaint={viewingComplaint} onClose={() => setViewingComplaint(null)} currentUser={currentUser} />
      )}

      <div className="flex flex-col md:flex-row justify-between items-center gap-4 border-b pb-4 rounded-none">
        <h1 className="text-2xl font-black text-gray-800 uppercase tracking-tight">Ankesat</h1>
        <div className="flex bg-gray-100 p-1 rounded-none shadow-inner w-full md:w-auto">
          <button onClick={() => setActiveTab('INBOX')} className={`flex-1 md:flex-none px-6 py-2.5 rounded-none text-[10px] font-black uppercase transition ${activeTab === 'INBOX' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>Inbox</button>
          {canEdit && <button onClick={() => setActiveTab('ADD')} className={`flex-1 md:flex-none px-6 py-2.5 rounded-none text-[10px] font-black uppercase transition ${activeTab === 'ADD' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>Shto Ankesë</button>}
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
                    <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">LLOJI I ANKESËS</label>
                    <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm">
                       <option value="ALL">TË GJITHA</option>
                       {COMPLAINT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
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
                       <th className="px-6 py-4">STATUSI</th>
                       <th className="px-6 py-4 text-right">VEPRIME</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-50 rounded-none">
                    {processedComplaints.map((c: any) => (
                       <tr key={c.id} className="hover:bg-blue-50/20 transition group">
                          <td className="px-6 py-4 text-[9px] font-black text-gray-400 italic">{new Date(c.created_at).toLocaleDateString('sq-AL')}</td>
                          <td className="px-6 py-4">
                             <div className="text-xs font-black text-gray-800 uppercase truncate max-w-[180px]">{c.consumer_name}</div>
                             <div className="text-[9px] font-bold text-blue-600">{c.customer_code}</div>
                          </td>
                          <td className="px-6 py-4 text-[10px] font-black text-gray-500 uppercase italic truncate max-w-[140px]">
                             {c.assigned_reader_name || '—'}
                          </td>
                          <td className="px-6 py-4">
                             <span className={`px-3 py-1 rounded-none text-[9px] font-black uppercase ${c.status === 'E hapur' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                               {c.status}
                             </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                             <button onClick={() => setViewingComplaint(c)} className="bg-gray-50 text-gray-400 hover:text-blue-700 border border-gray-100 px-4 py-1.5 rounded-none text-[10px] font-black uppercase transition-all">DETAJET</button>
                          </td>
                       </tr>
                    ))}
                 </tbody>
              </table>
           </div>

           <div className="md:hidden space-y-4">
              {processedComplaints.map((c: any) => (
                 <div key={c.id} className="bg-white p-5 rounded-none shadow-sm border border-gray-100 space-y-4">
                    <div className="flex justify-between items-start border-b border-gray-50 pb-2">
                       <div className="flex flex-col min-w-0">
                          <span className="text-sm font-black text-gray-800 uppercase leading-tight truncate">{c.consumer_name}</span>
                          <span className="text-[10px] font-bold text-blue-600">DMI: {c.customer_code}</span>
                       </div>
                       <div className="text-[9px] font-black text-gray-400 text-right uppercase italic flex-shrink-0">
                          {new Date(c.created_at).toLocaleDateString('sq-AL')}
                       </div>
                    </div>
                    <div className="flex flex-col space-y-1">
                       <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Lexuesi:</span>
                       <span className="text-[10px] font-black text-gray-700 uppercase italic break-words">{c.assigned_reader_name || '—'}</span>
                    </div>
                    <div className="flex justify-between items-center">
                       <span className={`px-4 py-1.5 text-[9px] font-black uppercase ${c.status === 'E hapur' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                          {c.status}
                       </span>
                    </div>
                    <button onClick={() => setViewingComplaint(c)} className="w-full bg-blue-700 text-white py-4 rounded-none text-[10px] font-black uppercase tracking-widest shadow-xl active:scale-95 transition-transform">DETAJET &rarr;</button>
                 </div>
              ))}
              {processedComplaints.length === 0 && (
                <div className="py-20 text-center opacity-40">
                   <div className="text-[10px] font-black uppercase tracking-widest">Nuk u gjet asnjë ankesë</div>
                </div>
              )}
           </div>
        </div>
      )}

      {activeTab === 'ADD' && canEdit && (
        <div className="bg-white p-6 md:p-10 rounded-none shadow-sm border border-gray-100 space-y-6 animate-slideUp">
           <div className="space-y-2">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Kërko Konsumatorin (DMI, EMRI, NJEHSORI)</label>
              <div className="relative rounded-none">
                 <input 
                   type="text" 
                   placeholder="Kërkimi bëhet në të dyja listat..." 
                   className="w-full p-4 bg-gray-50 rounded-none border-none font-bold text-xs shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20" 
                   value={searchTerm} 
                   onChange={(e) => setSearchTerm(e.target.value)} 
                 />
                 {searchResults && searchResults.length > 0 && (
                   <div className="absolute top-full left-0 right-0 bg-white shadow-2xl z-50 border border-gray-100 max-h-64 overflow-y-auto mt-1">
                      {searchResults.map(s => (
                        <button key={s.dmi} onClick={() => { setSelectedConsumer(s); setSearchTerm(''); }} className="w-full text-left p-4 hover:bg-blue-50 border-b border-gray-50 flex flex-col gap-1 transition">
                           <div className="flex items-center gap-2">
                             <span className="text-[11px] font-black uppercase text-gray-800">{s.emri}</span>
                             {s.extra_data?.source_list === 'LISTA_SHTESË' && <span className="bg-orange-100 text-orange-600 text-[7px] font-black px-1.5 rounded-none uppercase">Shtesë</span>}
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
                   <button onClick={() => setSelectedConsumer(null)} className="absolute top-4 right-4 z-10 bg-white/20 hover:bg-white/40 text-white px-3 py-1.5 text-[9px] font-black uppercase tracking-widest transition backdrop-blur-sm border border-white/30">Ndrysho Konsumatorin</button>
                   <ConsumerProfilePanel consumer={selectedConsumer} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Lloji i Ankesës</label>
                      <select className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border-none outline-none focus:ring-1 focus:ring-blue-500" value={complaintType} onChange={(e) => setComplaintType(e.target.value)}>
                         {COMPLAINT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                   </div>
                   <div className="space-y-1">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Prioriteti</label>
                      <select className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border-none outline-none focus:ring-1 focus:ring-blue-500" value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                         <option value="Ulët">Ulët</option>
                         <option value="Mesëm">Mesëm</option>
                         <option value="Lartë">Lartë</option>
                      </select>
                   </div>
                </div>
                <div className="space-y-1">
                   <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Përshkrimi i detajuar</label>
                   <textarea className="w-full p-5 bg-gray-50 rounded-none h-40 font-bold text-xs resize-none outline-none focus:ring-1 focus:ring-blue-500 shadow-inner" placeholder="Shkruani detajet këtu..." value={comment} onChange={(e) => setComment(e.target.value)}></textarea>
                </div>
                <button onClick={handleSave} disabled={isSubmitting} className="w-full bg-blue-700 text-white py-5 rounded-none font-black uppercase text-xs tracking-widest shadow-xl hover:bg-blue-800 transition active:scale-95 disabled:opacity-50">Ruaj Ankesën Zyrtare</button>
             </div>
           )}
        </div>
      )}
    </div>
  );
};

export default ComplaintsManager;
