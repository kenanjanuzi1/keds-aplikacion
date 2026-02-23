
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Complaint, User, Consumer } from '../types';
import * as XLSX from 'xlsx';
import { ensureUniqueHeaders } from '../utils/headerSanitizer';

interface AllComplaintsProps {
  currentUser: User;
}

const AllComplaints: React.FC<AllComplaintsProps> = ({ currentUser }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [readerFilter, setReaderFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const pageSize = 50;

  const canExport = currentUser.permissions?.includes('CAN_EXPORT') || currentUser.role === 'ADMIN';

  const complaints = useLiveQuery(() => db.complaints.reverse().toArray(), []);

  const consumerLookup = useLiveQuery(async () => {
    if (!complaints || complaints.length === 0) return new Map<string, Consumer>();
    const dmis = [...new Set(complaints.map(c => c.customer_code).filter(Boolean))];
    const consumers = await db.consumers.where('dmi').anyOf(dmis).toArray();
    const map = new Map<string, Consumer>();
    consumers.forEach(c => map.set(c.dmi, c));
    return map;
  }, [complaints]);

  const enrichedComplaints = useMemo(() => {
    if (!complaints || !consumerLookup) return [];
    return complaints.map(c => {
      const consumerData: Partial<Consumer> = c.consumerSnapshot || consumerLookup.get(c.customer_code) || {};
      return { 
        ...c, 
        fullConsumer: consumerData,
        creatorName: c.createdByName || "Përdorues i Sistemit"
      };
    });
  }, [complaints, consumerLookup]);

  const filteredData = useMemo(() => {
    return enrichedComplaints.filter(c => {
      const term = searchTerm.toLowerCase();
      const matchesSearch = !term || 
        c.customer_code.toLowerCase().includes(term) || 
        c.consumer_name.toLowerCase().includes(term) || 
        c.meter_number.toLowerCase().includes(term);
      
      const matchesReader = readerFilter === 'ALL' || c.creatorName === readerFilter;
      const matchesType = typeFilter === 'ALL' || c.complaint_type === typeFilter;
      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      
      return matchesSearch && matchesReader && matchesType && matchesStatus;
    });
  }, [enrichedComplaints, searchTerm, readerFilter, typeFilter, statusFilter]);

  const uniqueReaders = useMemo(() => Array.from(new Set(enrichedComplaints.map(c => c.creatorName))).sort(), [enrichedComplaints]);
  const paginatedData = useMemo(() => filteredData.slice(page * pageSize, (page + 1) * pageSize), [filteredData, page]);
  const totalPages = Math.ceil(filteredData.length / pageSize);

  const handleExport = () => {
    if (!canExport) return;
    const exportHeaders = ["ID Ankesës", "Data", "Burimi", "DMI", "Konsumatori", "Nr Njehsorit", "Lloji", "Statusi", "Prioriteti", "Krijuar Nga"];
    const uniqueHeaders = ensureUniqueHeaders(exportHeaders);
    const exportData = filteredData.map(c => {
      const obj: Record<string, string> = {};
      obj[uniqueHeaders[0]] = String(c.id || "—");
      obj[uniqueHeaders[1]] = new Date(c.created_at).toLocaleString('sq-AL');
      obj[uniqueHeaders[2]] = c.source_list || "LISTA_KRYESORE";
      obj[uniqueHeaders[3]] = c.customer_code || "—";
      obj[uniqueHeaders[4]] = c.consumer_name || "—";
      obj[uniqueHeaders[5]] = c.meter_number || "—";
      obj[uniqueHeaders[6]] = c.complaint_type || "—";
      obj[uniqueHeaders[7]] = c.status || "—";
      obj[uniqueHeaders[8]] = c.priority || "—";
      obj[uniqueHeaders[9]] = c.creatorName;
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Regjistri i Ankesave");
    XLSX.writeFile(wb, `KEDS_Ankesat_${new Date().getTime()}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-20 px-1 md:px-0">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-gray-800 uppercase tracking-tight">Regjistri i Ankesave</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest italic">{filteredData.length} rezultate</p>
        </div>
        {canExport && (
          <button onClick={handleExport} className="w-full md:w-auto bg-green-600 text-white px-6 py-3 rounded-none text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-green-700 transition">Eksporto Excel</button>
        )}
      </div>

      <div className="bg-white p-4 md:p-6 rounded-none shadow-sm border border-gray-100 flex flex-col md:flex-row flex-wrap gap-4 items-end">
        <div className="w-full md:flex-1 min-w-[200px] space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">KËRKO</label>
          <input type="text" className="w-full px-4 py-3 bg-gray-50 rounded-none text-[11px] font-black uppercase border-none focus:ring-2 focus:ring-blue-500/20 shadow-inner" placeholder="DMI, Emri, Njehsori..." value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setPage(0); }} />
        </div>
        <div className="w-full md:w-auto space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">KRIJUAR NGA</label>
          <select className="w-full md:w-auto px-4 py-3 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm" value={readerFilter} onChange={(e) => { setReaderFilter(e.target.value); setPage(0); }}>
            <option value="ALL">Të gjithë</option>
            {uniqueReaders.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="w-full md:w-auto space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">STATUSI</label>
          <select className="w-full md:w-auto px-4 py-3 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase outline-none shadow-sm" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
            <option value="ALL">Të gjitha</option>
            <option value="E hapur">E hapur</option>
            <option value="Në proces">Në proces</option>
            <option value="E mbyllur">E mbyllur</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-none shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-left min-w-[700px]">
            <thead className="bg-gray-50/50 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b">
              <tr>
                <th className="px-6 py-4">DATA</th>
                <th className="px-6 py-4">KONSUMATORI</th>
                <th className="px-6 py-4">KRIJUAR NGA</th>
                <th className="px-6 py-4 text-center">STATUSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-[11px]">
              {paginatedData.map(c => (
                <tr key={c.id} className="hover:bg-blue-50/30 transition">
                  <td className="px-6 py-4 font-bold text-gray-400">{new Date(c.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4">
                    <div className="font-black text-gray-800 uppercase truncate max-w-[200px]">{c.consumer_name}</div>
                    <div className="text-[9px] text-blue-600 font-bold">DMI: {c.customer_code}</div>
                  </td>
                  <td className="px-6 py-4 font-bold text-gray-700 uppercase">{c.creatorName}</td>
                  <td className="px-6 py-4 text-center">
                    <span className={`px-3 py-1 rounded-none text-[9px] font-black uppercase ${c.status === 'E hapur' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>{c.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between px-3 bg-white py-4 border border-gray-100 shadow-sm gap-4">
          <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Faqja {page + 1} / {totalPages}</div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="flex-1 sm:flex-none px-6 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-blue-700 hover:text-white transition">Prapa</button>
            <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)} className="flex-1 sm:flex-none px-6 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-blue-700 hover:text-white transition">Para</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllComplaints;
