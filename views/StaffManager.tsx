
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Complaint, Consumer, FieldReport } from '../types';

interface StaffMember {
  id: string;
  name: string;
  role: 'Lexues' | 'Inkasant';
  complaintCount: number;
  reportCount: number;
}

interface StaffManagerProps {
  onSelectConsumer: (dmi: string) => void;
}

const StaffManager: React.FC<StaffManagerProps> = ({ onSelectConsumer }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'Lexues' | 'Inkasant'>('ALL');
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [staffData, setStaffData] = useState<StaffMember[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);
  const [loadInfo, setLoadInfo] = useState("");

  // Sync role from Navbar navigation
  useEffect(() => {
    const savedRole = localStorage.getItem('keds_staff_active_role');
    if (savedRole === 'Lexues' || savedRole === 'Inkasant' || savedRole === 'ALL') {
      setRoleFilter(savedRole as any);
      localStorage.removeItem('keds_staff_active_role');
    }
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Live counts for cache invalidation
  const counts = useLiveQuery(async () => {
    const cons = await db.consumers.count();
    const comp = await db.complaints.count();
    const rep = await db.reports.count();
    return { cons, comp, rep };
  }, []);

  const rebuildCache = useCallback(async (currentCounts: { cons: number, comp: number, rep: number }) => {
    console.time("Workers rebuilt");
    
    // 1. Get unique names from indexed columns (extremely fast)
    const rawReaders = await db.consumers.orderBy('lexuesi').uniqueKeys() as string[];
    const rawCollectors = await db.consumers.orderBy('inkasanti').uniqueKeys() as string[];

    // 2. Get additional reader names from complaints/reports (secondary source)
    const complaintsArr = await db.complaints.toArray();
    const reportsArr = await db.reports.toArray();
    
    const compReaderNames = complaintsArr.map(c => c.assigned_reader_name).filter(Boolean);
    const repReaderNames = reportsArr.map(r => r.assigned_reader_name).filter(Boolean);

    const allReaders = Array.from(new Set([...rawReaders, ...compReaderNames, ...repReaderNames]));
    const allCollectors = Array.from(new Set([...rawCollectors]));

    // Helper to generate worker object
    const createWorker = (name: string, role: 'Lexues' | 'Inkasant'): StaffMember => {
      const clean = name.trim();
      const parts = clean.split(/[-/]/);
      let displayName = clean;
      let id = "";
      if (parts.length > 1) {
        const p1 = parts[0].trim();
        const p2 = parts[1].trim();
        if (/\d/.test(p1) && p1.length < p2.length) { id = p1; displayName = p2; }
        else if (/\d/.test(p2)) { id = p2; displayName = p1; }
        else { displayName = p1; id = p2; }
      } else {
        id = clean.substring(0, 3).toUpperCase() + clean.length;
      }
      return { id: id.toUpperCase(), name: displayName, role, complaintCount: 0, reportCount: 0 };
    };

    const staffMap = new Map<string, StaffMember>();
    allReaders.forEach(n => {
      if (!n || n === '-' || n.toLowerCase() === 'n/a') return;
      const w = createWorker(n, 'Lexues');
      staffMap.set(`Lexues-${n.toUpperCase()}`, w);
    });
    allCollectors.forEach(n => {
      if (!n || n === '-' || n.toLowerCase() === 'n/a') return;
      const w = createWorker(n, 'Inkasant');
      staffMap.set(`Inkasant-${n.toUpperCase()}`, w);
    });

    // 3. Aggregate Stats (Fast in-memory reduce)
    complaintsArr.forEach(c => {
      const name = c.assigned_reader_name?.trim();
      if (name) {
        const key = `Lexues-${name.toUpperCase()}`;
        const worker = staffMap.get(key);
        if (worker) worker.complaintCount++;
      }
    });

    reportsArr.forEach(r => {
      const name = r.assigned_reader_name?.trim();
      if (name) {
        const key = `Lexues-${name.toUpperCase()}`;
        const worker = staffMap.get(key);
        if (worker) worker.reportCount++;
      }
    });

    const finalData = Array.from(staffMap.values());
    
    // Save to IndexedDB Cache table
    await db.workers_cache.clear();
    await db.workers_cache.bulkAdd(finalData.map(s => ({
      name: s.name,
      role: s.role,
      workerId: s.id,
      complaintCount: s.complaintCount,
      reportCount: s.reportCount
    })));

    // Save Sync Token for next comparison
    localStorage.setItem('keds_staff_sync_token', JSON.stringify(currentCounts));
    
    setStaffData(finalData);
    console.timeEnd("Workers rebuilt");
    setLoadInfo(`Rifreskuar në background: ${finalData.length} punëtorë.`);
  }, []);

  // Initialization and Sync logic
  useEffect(() => {
    const init = async () => {
      setIsInitializing(true);
      console.time("Workers loaded from cache");
      
      // Attempt load from Cache first
      const cached = await db.workers_cache.toArray();
      const mappedCached: StaffMember[] = cached.map(c => ({
        id: c.workerId,
        name: c.name,
        role: c.role,
        complaintCount: c.complaintCount,
        reportCount: c.reportCount
      }));

      if (mappedCached.length > 0) {
        setStaffData(mappedCached);
        setIsInitializing(false);
        console.timeEnd("Workers loaded from cache");
        setLoadInfo(`Ngarkuar nga cache.`);
      }

      // Check if current DB state matches cache
      if (counts) {
        const syncToken = localStorage.getItem('keds_staff_sync_token');
        const lastCounts = syncToken ? JSON.parse(syncToken) : null;
        
        const needsRebuild = !lastCounts || 
          lastCounts.cons !== counts.cons || 
          lastCounts.comp !== counts.comp || 
          lastCounts.rep !== counts.rep;

        if (needsRebuild) {
          await rebuildCache(counts);
          setIsInitializing(false);
        }
      } else {
        // useLiveQuery hasn't fired yet
        setIsInitializing(false);
      }
    };

    init();
  }, [counts, rebuildCache]);

  const filteredStaff = useMemo(() => {
    console.time("Render list");
    const result = staffData.filter(s => {
      const matchesSearch = !debouncedSearch || 
        s.name.toLowerCase().includes(debouncedSearch.toLowerCase()) || 
        s.id.toLowerCase().includes(debouncedSearch.toLowerCase());
      const matchesRole = roleFilter === 'ALL' || s.role === roleFilter;
      return matchesSearch && matchesRole;
    });
    console.timeEnd("Render list");
    return result;
  }, [staffData, debouncedSearch, roleFilter]);

  const staffStats = useMemo(() => ({
    readers: staffData.filter(s => s.role === 'Lexues').length,
    collectors: staffData.filter(s => s.role === 'Inkasant').length
  }), [staffData]);

  // Lazy load complaints for sidebar
  const selectedStaffComplaints = useLiveQuery(async () => {
    if (!selectedStaff) return [];
    return db.complaints
      .filter(c => 
        c.assigned_reader_name?.trim().toUpperCase() === selectedStaff.name.toUpperCase() ||
        c.assigned_reader_name?.toUpperCase().includes(selectedStaff.id.toUpperCase())
      )
      .toArray();
  }, [selectedStaff]);

  return (
    <div className="space-y-6 animate-fadeIn pb-20">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-800 uppercase tracking-tight">
            {roleFilter === 'ALL' ? 'Regjistri i Punëtorëve' : roleFilter === 'Lexues' ? 'Regjistri i Lexuesve' : 'Regjistri i Inkasantëve'}
          </h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest italic">{loadInfo}</p>
        </div>
        <div className="flex gap-3 w-full lg:w-auto">
          <div className="bg-blue-50 border border-blue-100 px-6 py-2 text-center">
            <div className="text-[9px] font-black text-blue-400 uppercase tracking-tighter">Lexues</div>
            <div className="text-xl font-black text-blue-700">{staffStats.readers}</div>
          </div>
          <div className="bg-indigo-50 border border-indigo-100 px-6 py-2 text-center">
            <div className="text-[9px] font-black text-indigo-400 uppercase tracking-tighter">Inkasantë</div>
            <div className="text-xl font-black text-indigo-700">{staffStats.collectors}</div>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-none shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-[250px] space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Kërko Punëtorin</label>
          <div className="relative">
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-gray-50 rounded-none text-xs font-black uppercase outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner border-none"
              placeholder="Shkruaj emrin ose ID-në..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <svg className="w-4 h-4 absolute right-3 top-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Filtro Rolin</label>
          <select 
            className="px-4 py-3 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
          >
            <option value="ALL">Të gjithë</option>
            <option value="Lexues">Lexuesit</option>
            <option value="Inkasant">Inkasantët</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-none shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar min-h-[400px]">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b">
                <tr>
                  <th className="px-6 py-4">ID Pune</th>
                  <th className="px-6 py-4">Emri dhe Mbiemri</th>
                  <th className="px-6 py-4 text-center">Ankesa</th>
                  <th className="px-6 py-4 text-center">Raporte</th>
                  <th className="px-6 py-4 text-right">Roli</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-[11px]">
                {isInitializing && staffData.length === 0 ? (
                  Array.from({ length: 10 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-4"><div className="h-4 w-12 bg-gray-100"></div></td>
                      <td className="px-6 py-4"><div className="h-4 w-40 bg-gray-100"></div></td>
                      <td className="px-6 py-4 text-center"><div className="h-4 w-8 bg-gray-100 mx-auto"></div></td>
                      <td className="px-6 py-4 text-center"><div className="h-4 w-8 bg-gray-100 mx-auto"></div></td>
                      <td className="px-6 py-4 text-right"><div className="h-4 w-16 bg-gray-100 ml-auto"></div></td>
                    </tr>
                  ))
                ) : (
                  filteredStaff.map(s => (
                    <tr 
                      key={`${s.role}-${s.name}-${s.id}`} 
                      className={`hover:bg-blue-50/40 transition cursor-pointer ${selectedStaff?.name === s.name && selectedStaff?.role === s.role ? 'bg-blue-50/60' : ''}`}
                      onClick={() => setSelectedStaff(s)}
                    >
                      <td className="px-6 py-4 font-mono text-gray-400 font-bold">{s.id}</td>
                      <td className="px-6 py-4 font-black text-gray-800 uppercase">{s.name}</td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-2 py-0.5 font-black rounded-none ${s.complaintCount > 0 ? 'bg-red-50 text-red-600' : 'text-gray-300'}`}>
                          {s.complaintCount}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-2 py-0.5 font-black rounded-none ${s.reportCount > 0 ? 'bg-orange-50 text-orange-600' : 'text-gray-300'}`}>
                          {s.reportCount}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className={`px-2 py-1 text-[9px] font-black uppercase ${s.role === 'Lexues' ? 'text-blue-600 bg-blue-50' : 'text-indigo-600 bg-indigo-50'}`}>
                          {s.role}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
                {!isInitializing && filteredStaff.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-24 text-center">
                      <div className="flex flex-col items-center space-y-3 opacity-30">
                        <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                        <div className="text-[11px] font-black uppercase tracking-widest">Nuk u gjet asnjë punëtor</div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-none shadow-sm border border-gray-100 flex flex-col h-full min-h-[500px]">
          {selectedStaff ? (
            <div className="flex-1 flex flex-col animate-slideUp">
              <div className="p-6 bg-blue-700 text-white shadow-lg">
                <div className="text-[9px] font-black opacity-60 uppercase tracking-[0.2em] mb-1">Detajet e Aktivitetit:</div>
                <div className="text-lg font-black uppercase tracking-tight leading-tight">{selectedStaff.name}</div>
                <div className="flex gap-4 mt-3 pt-3 border-t border-white/10">
                   <div className="text-center flex-1">
                      <div className="text-[8px] font-black opacity-50 uppercase">Ankesa</div>
                      <div className="text-lg font-black">{selectedStaff.complaintCount}</div>
                   </div>
                   <div className="text-center flex-1 border-x border-white/10">
                      <div className="text-[8px] font-black opacity-50 uppercase">Raporte</div>
                      <div className="text-lg font-black">{selectedStaff.reportCount}</div>
                   </div>
                   <div className="text-center flex-1">
                      <div className="text-[8px] font-black opacity-50 uppercase">Roli</div>
                      <div className="text-[9px] font-black mt-1 uppercase text-blue-200">{selectedStaff.role}</div>
                   </div>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 px-1">Ankesat e Adresuara:</h3>
                {selectedStaffComplaints?.map(c => (
                  <div key={c.id} className="p-4 bg-gray-50 border-l-4 border-l-blue-600 border border-gray-100 rounded-none group hover:bg-white transition shadow-sm">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[9px] font-black text-blue-600 uppercase tracking-tighter">{c.customer_code}</span>
                      <span className="text-[8px] font-bold text-gray-400">{new Date(c.created_at).toLocaleDateString('sq-AL')}</span>
                    </div>
                    <div className="text-[11px] font-black text-gray-800 uppercase mb-1 truncate">{c.consumer_name}</div>
                    <div className="text-[9px] font-bold text-gray-500 mb-4 line-clamp-2 italic">"{c.complaint_type}"</div>
                    <button 
                      onClick={() => onSelectConsumer(c.customer_code)}
                      className="w-full py-2 bg-white border border-gray-200 text-[9px] font-black uppercase text-gray-400 hover:text-blue-700 hover:border-blue-700 transition active:scale-95"
                    >
                      Hap Profilin
                    </button>
                  </div>
                ))}
                {(!selectedStaffComplaints || selectedStaffComplaints.length === 0) && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-12 space-y-4 opacity-30">
                    <div className="text-4xl">📂</div>
                    <div className="text-[9px] font-black text-gray-400 uppercase tracking-[0.2em]">Nuk ka ankesa të regjistruara</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-16 space-y-6 opacity-30">
              <div className="w-16 h-16 border-2 border-dashed border-gray-300 rounded-none flex items-center justify-center text-2xl font-black">?</div>
              <div className="text-[10px] font-black text-gray-400 uppercase tracking-[0.3em] max-w-[150px]">Zgjidhni një punëtor për të parë detajet</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StaffManager;
