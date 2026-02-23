
import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Consumer, User, ViewMode } from '../types';

interface ConsumerListProps {
  onSelect: (dmi: string) => void;
  currentUser?: User;
  onNavigate?: (view: ViewMode) => void;
}

// Kolonat me gjerësi të rregulluar për font 14px
const TABLE_COLUMNS = [
  { key: 'dmi', label: 'DMI', width: '100px' },
  { key: 'emri', label: 'Konsumatori', width: '250px' },
  { key: 'njehsori', label: 'Njehsori', width: '130px' },
  { key: 'tsCode', label: 'Ts-code', width: '130px' },
  { key: 'fatura', label: 'Fatura', width: '110px' },
  { key: 'grupi', label: 'Grupi', width: '100px' },
  { key: 'dita', label: 'Dita', width: '100px' },
  { key: 'lexuesi', label: 'Lexuesi', width: '160px' },
  { key: 'inkasanti', label: 'Inkasanti', width: '160px' }
];

const ConsumerList: React.FC<ConsumerListProps> = ({ onSelect, currentUser, onNavigate }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [page, setPage] = useState(0);
  const [consumers, setConsumers] = useState<Consumer[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const pageSize = 50;

  const isAdmin = currentUser?.role === 'ADMIN';
  const canImport = isAdmin || currentUser?.permissions?.includes('CAN_IMPORT');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedTerm(searchTerm);
      setPage(0); 
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  useEffect(() => {
    const fetchConsumers = async () => {
      setLoading(true);
      try {
        const data = await api.consumers.search(debouncedTerm, page, pageSize);
        setConsumers(data);
        
        // Only fetch count if searching or initial load
        if (!debouncedTerm || page === 0) {
            const count = await api.consumers.count();
            setTotalCount(count);
        }
      } catch (err) {
        console.error("Query failed", err);
        setConsumers([]);
      } finally {
        setLoading(false);
      }
    };
    fetchConsumers();
  }, [debouncedTerm, page]);

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="space-y-4 animate-fadeIn pb-24 px-1 md:px-0 max-w-full antialiased" style={{ textRendering: 'optimizeLegibility' }}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 px-1 no-print">
        <div>
          <h1 className="text-[24px] md:text-2xl font-black text-[#003399] uppercase italic tracking-tighter leading-none">KONSUMATORËT</h1>
          <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest mt-1">
            {totalCount.toLocaleString()} REZULTATE
          </p>
        </div>
        
        {canImport && (
          <button 
            onClick={() => onNavigate?.(ViewMode.IMPORT)}
            className="bg-[#003399] text-white px-6 py-2 rounded-none text-[9px] font-black uppercase tracking-widest shadow-lg hover:bg-blue-900 transition-all"
          >
            IMPORT
          </button>
        )}
      </div>

      <div className="bg-white border border-gray-200 shadow-sm p-4 mx-1 no-print">
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-gray-800 uppercase block tracking-widest">KËRKO</label>
          <div className="relative">
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 text-[14px] font-bold outline-none focus:border-[#003399] transition shadow-inner placeholder:text-gray-400" 
              placeholder="DMI, Emri, Njehsori..." 
              value={searchTerm} 
              onChange={(e) => setSearchTerm(e.target.value)} 
            />
            {loading && <div className="absolute right-4 top-3 text-xs text-gray-400">Duke kërkuar...</div>}
          </div>
        </div>
      </div>

      <div className="hidden lg:block bg-white border border-gray-200 shadow-sm overflow-hidden mx-1">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[1200px] table-fixed">
            <thead className="bg-[#003399] text-white">
              <tr>
                {TABLE_COLUMNS.map((col) => (
                  <th 
                    key={col.key} 
                    className="px-3 py-3.5 font-semibold text-[14px] border-r border-white/10 uppercase tracking-[0.2px] whitespace-nowrap leading-tight"
                    style={{ width: col.width }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {consumers?.map((c) => (
                <tr 
                  key={c.dmi} 
                  className="hover:bg-black/[0.02] transition cursor-pointer group" 
                  style={{ height: '46px' }}
                  onClick={() => onSelect(c.dmi)}
                >
                  <td className="px-3 py-3 border-r border-gray-100 font-black text-blue-700 text-[14px] truncate tracking-[0.2px] leading-tight">{c.dmi}</td>
                  <td className="px-3 py-3 border-r border-gray-100 font-medium text-gray-900 text-[14px] uppercase truncate tracking-[0.2px] leading-tight">{c.emri || '—'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 text-[14px] text-gray-700 font-medium truncate tracking-[0.2px] leading-tight">{c.nrNjehsorit || '—'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 text-[14px] text-gray-600 font-medium truncate tracking-[0.2px] leading-tight">{c.tsCode || '—'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 font-black text-blue-700 text-[14px] truncate tracking-[0.2px] leading-tight">€{c.faturaFundit || '0.00'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 text-[14px] text-gray-700 font-medium truncate tracking-[0.2px] leading-tight">{c.grupiTarifor || '—'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 text-[14px] text-gray-700 font-medium truncate tracking-[0.2px] leading-tight">{c.dataLeximit || '—'}</td>
                  <td className="px-3 py-3 border-r border-gray-100 text-[14px] text-gray-500 font-medium uppercase truncate tracking-[0.2px] leading-tight">{c.lexuesi || '—'}</td>
                  <td className="px-3 py-3 text-[14px] text-gray-500 font-medium uppercase truncate tracking-[0.2px] leading-tight">{c.inkasanti || '—'}</td>
                </tr>
              ))}
              {(!consumers || consumers.length === 0) && !loading && (
                <tr>
                  <td colSpan={9} className="py-20 text-center text-gray-300 font-black uppercase text-[10px] tracking-widest italic">
                    Nuk u gjet asnjë rezultat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:hidden space-y-4 mx-1">
        {consumers?.map((c) => (
          <div 
            key={c.dmi} 
            className="bg-white border border-gray-200 shadow-md border-l-[4px] border-l-[#003399] p-4 space-y-3 active:scale-[0.98] transition-all"
            onClick={() => onSelect(c.dmi)}
          >
            <div className="flex justify-between items-start">
              <div className="text-blue-700 font-black text-[11px] uppercase tracking-tight">DMI: {c.dmi}</div>
              <div className="bg-blue-50 text-[#003399] px-2 py-0.5 text-[8px] font-black uppercase rounded-none border border-blue-100">KRYESORE</div>
            </div>
            <h3 className="text-[16px] font-black text-gray-900 uppercase leading-none tracking-tight">{c.emri || 'I PANJOHUR'}</h3>
            <div className="grid grid-cols-2 gap-y-3 pt-1">
              <div>
                <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest">NJEHSORI</div>
                <div className="text-[10px] font-black text-gray-800">{c.nrNjehsorit || '—'}</div>
              </div>
              <div className="text-right">
                <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest">FATURA</div>
                <div className="text-[12px] font-black text-blue-700">€{c.faturaFundit || '0.00'}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 bg-white py-3 border border-gray-200 shadow-sm mx-1 no-print">
          <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Faqja {page + 1} / {totalPages}</div>
          <div className="flex gap-2">
            <button 
              disabled={page === 0} 
              onClick={() => { setPage(p => p - 1); window.scrollTo(0,0); }} 
              className="px-4 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-[#003399] hover:text-white transition disabled:opacity-30"
            >
              Prapa
            </button>
            <button 
              disabled={page >= totalPages - 1} 
              onClick={() => { setPage(p => p + 1); window.scrollTo(0,0); }} 
              className="px-4 py-2 bg-gray-50 border border-gray-200 text-[10px] font-black uppercase hover:bg-[#003399] hover:text-white transition disabled:opacity-30"
            >
              Para
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConsumerList;
