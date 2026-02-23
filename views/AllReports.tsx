
import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { FieldReport, User } from '../types';
import * as XLSX from 'xlsx';
import { ensureUniqueHeaders } from '../utils/headerSanitizer';

interface AllReportsProps {
  onSelectConsumer: (dmi: string) => void;
  currentUser: User;
}

const STORAGE_KEY = 'keds_reports_filters';

const AllReports: React.FC<AllReportsProps> = ({ onSelectConsumer, currentUser }) => {
  const initialFilters = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"fromDate":"","toDate":"","typeFilter":"ALL","searchTerm":""}');

  const [fromDate, setFromDate] = useState(initialFilters.fromDate);
  const [toDate, setToDate] = useState(initialFilters.toDate);
  const [typeFilter, setTypeFilter] = useState(initialFilters.typeFilter);
  const [searchTerm, setSearchTerm] = useState(initialFilters.searchTerm);
  const [page, setPage] = useState(0);
  const pageSize = 50;

  const canExport = currentUser.permissions?.includes('CAN_EXPORT') || currentUser.role === 'ADMIN';

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ fromDate, toDate, typeFilter, searchTerm }));
  }, [fromDate, toDate, typeFilter, searchTerm]);

  const reports = useLiveQuery(() => db.reports.reverse().toArray(), []);

  const filteredData = useMemo(() => {
    if (!reports) return [];
    return reports.filter(r => {
      const reportDate = new Date(r.created_at).toISOString().split('T')[0];
      const matchesFrom = !fromDate || reportDate >= fromDate;
      const matchesTo = !toDate || reportDate <= toDate;
      const matchesType = typeFilter === 'ALL' || r.report_type === typeFilter;
      const matchesSearch = !searchTerm || 
        r.consumer_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        r.customer_code.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchesFrom && matchesTo && matchesType && matchesSearch;
    });
  }, [reports, fromDate, toDate, typeFilter, searchTerm]);

  const uniqueTypes = useMemo(() => {
    if (!reports) return [];
    return Array.from(new Set(reports.map(r => r.report_type))).sort();
  }, [reports]);

  const paginatedData = useMemo(() => 
    filteredData.slice(page * pageSize, (page + 1) * pageSize)
  , [filteredData, page]);

  const handleExportAll = () => {
    if (!canExport) return;
    
    const exportHeaders = ["ID", "Data", "Burimi", "DMI", "Konsumatori", "Lloji i Raportit", "Lexuesi", "Koment"];
    const uniqueHeaders = ensureUniqueHeaders(exportHeaders);

    const dataToExport = filteredData.map(r => {
      const obj: Record<string, string> = {};
      obj[uniqueHeaders[0]] = String(r.id);
      obj[uniqueHeaders[1]] = new Date(r.created_at).toLocaleString('sq-AL');
      obj[uniqueHeaders[2]] = r.source_list || "LISTA_KRYESORE";
      obj[uniqueHeaders[3]] = r.customer_code;
      obj[uniqueHeaders[4]] = r.consumer_name;
      obj[uniqueHeaders[5]] = r.report_type;
      obj[uniqueHeaders[6]] = r.assigned_reader_name;
      obj[uniqueHeaders[7]] = r.comment;
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Raportimet");
    XLSX.writeFile(wb, `KEDS_Raportet_${new Date().getTime()}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-20 px-1 md:px-0">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-gray-800 uppercase tracking-tight">Regjistri i Raportimeve</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest italic">{filteredData.length} rezultate</p>
        </div>
        {canExport && (
          <button 
            onClick={handleExportAll}
            className="w-full md:w-auto bg-green-600 text-white px-6 py-3 rounded-none text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-green-700 transition flex items-center justify-center gap-2"
          >
            Eksporto Excel
          </button>
        )}
      </div>

      <div className="bg-white p-4 md:p-6 rounded-none shadow-sm border border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Nga Data</label>
          <input type="date" className="w-full px-4 py-3 bg-gray-50 border-none rounded-none font-black text-[11px] shadow-inner" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Deri Data</label>
          <input type="date" className="w-full px-4 py-3 bg-gray-50 border-none rounded-none font-black text-[11px] shadow-inner" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Lloji</label>
          <select className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-[10px] font-black uppercase shadow-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">Të gjitha</option>
            {uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Kërko</label>
          <input type="text" placeholder="DMI, Emri..." className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-[11px] font-black uppercase shadow-inner" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        </div>
      </div>

      <div className="bg-white rounded-none shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-left min-w-[700px]">
            <thead className="bg-gray-50/50 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b">
              <tr>
                <th className="px-6 py-4">Data</th>
                <th className="px-6 py-4">Konsumatori</th>
                <th className="px-6 py-4 text-right">Veprime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-[11px]">
              {paginatedData.map(r => (
                <tr key={r.id} className="hover:bg-blue-50/30 transition">
                  <td className="px-6 py-4 font-bold text-gray-400">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4">
                    <div className="font-black text-gray-800 uppercase truncate max-w-[200px]">{r.consumer_name}</div>
                    <div className="text-[9px] text-blue-600 font-bold">{r.customer_code}</div>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button onClick={() => onSelectConsumer(r.customer_code)} className="text-[10px] font-black text-blue-700 uppercase">Profili</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AllReports;
