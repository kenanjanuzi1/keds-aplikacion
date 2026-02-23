
import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User, ViewMode } from '../types';

interface ExtraConsumerListProps {
  currentUser: User;
  onImport: () => void;
  onSelect?: (id: number) => void;
  onNavigate?: (view: ViewMode) => void;
}

const TABLE_COLUMNS = [
  { key: "Dmi", label: "DMI", width: "70px", align: "left" },
  { key: "Konsumatori", label: "KONSUMATORI", width: "220px", align: "left" },
  { key: "Adresa", label: "ADRESA", width: "240px", align: "left" },
  { key: "TS-Code", label: "TS-CODE", width: "140px", align: "center" },
  { key: "Grupi tarifor", label: "GRUPI", width: "90px", align: "center" },
  { key: "Njehsori", label: "NJEHSORI", width: "120px", align: "center" },
  { key: "Inkasanti", label: "INKASANTI", width: "160px", align: "left" },
  { key: "BORXHI", label: "BORXHI TOTAL", width: "100px", align: "right" },
  { key: "Fatura e fundit", label: "FATURA FUNDIT", width: "110px", align: "right" },
  { key: "Pagesa e fundit", label: "PAGESA FUNDIT", width: "120px", align: "right" },
  { key: "Data e pageses", label: "DATA PAGESËS", width: "120px", align: "center" }
];

const ExtraConsumerList: React.FC<ExtraConsumerListProps> = ({ currentUser, onImport, onSelect, onNavigate }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 50;
  const [items, setItems] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  const isAdmin = currentUser.role === 'ADMIN';
  const canImport = isAdmin || currentUser.permissions?.includes('CAN_IMPORT');
  const hasAktiviteteAccess = isAdmin || currentUser.role === 'INKASANT' || currentUser.canAccessAktivitete === true;

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedTerm(searchTerm.toLowerCase().trim());
      setPage(0); 
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const canonicalKey = (key: string) => 
    String(key || '')
      .replace(/\u00A0/g, ' ') 
      .replace(/[\r\n]+/g, ' ') 
      .replace(/\s+/g, ' ')    
      .trim()
      .toLowerCase();

  const getFlexibleVal = (data: any, columnKey: string, isCurrency = false) => {
    if (!data) return '—';
    let possibleKeys: string[] = [columnKey];
    if (columnKey === "BORXHI") possibleKeys = ["borxhi", "borxhi total", "borgji total", "borxhi_total", "debt", "borgji"];
    const dataKeys = Object.keys(data);
    let value: any = undefined;
    for (const pk of possibleKeys) {
      const normPk = canonicalKey(pk);
      const actualKey = dataKeys.find(dk => canonicalKey(dk) === normPk);
      if (actualKey !== undefined) {
        value = data[actualKey];
        if (value !== undefined && value !== null && String(value).trim() !== '') break;
      }
    }
    if (value === 0 || value === "0") return isCurrency ? "€0.00" : "0";
    if (value === undefined || value === null || String(value).trim() === '' || value === '—') return '—';
    if (isCurrency) {
      const cleanVal = String(value).trim();
      if (cleanVal.includes('€')) return cleanVal;
      const num = parseFloat(cleanVal.replace(/[^0-9.-]+/g, ""));
      return isNaN(num) ? `€${cleanVal}` : `€${num.toLocaleString('de-DE', { minimumFractionDigits: 2 })}`;
    }
    return value;
  };

  useEffect(() => {
    const fetchItems = async () => {
        try {
            let data = [];
            let count = 0;
            if (!debouncedTerm) {
                data = await api.extraList.getAll(page, pageSize);
                count = await api.extraList.count();
            } else {
                data = await api.extraList.search(debouncedTerm, page, pageSize);
                count = await api.extraList.count(debouncedTerm);
            }
            setItems(data);
            setTotalCount(count);
        } catch (err) {
            console.error("Failed to fetch extra list items", err);
            setItems([]);
        }
    };
    fetchItems();
  }, [debouncedTerm, page]);

  return (
    <div className="flex flex-col h-full animate-fadeIn pb-20 px-1 md:px-0 antialiased">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 px-1 mb-4 no-print">
        <div>
          <h1 className="text-[22px] md:text-2xl font-black text-[#003399] uppercase italic tracking-tighter leading-none">LISTA SHTESË</h1>
          <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest mt-1">{totalCount.toLocaleString()} TOTAL REZULTATE</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          {hasAktiviteteAccess && (
            <button 
              onClick={() => onNavigate?.(ViewMode.EXTRA_LIST_ACTIVITIES)}
              className="flex-1 sm:flex-none bg-orange-600 text-white px-6 py-2 rounded-none text-[9px] font-black uppercase tracking-widest shadow-lg hover:bg-orange-700 transition-all"
            >
              AKTIVITETET
            </button>
          )}
          {canImport && <button onClick={onImport} className="flex-1 sm:flex-none bg-[#003399] text-white px-6 py-2 rounded-none text-[9px] font-black uppercase tracking-widest shadow-lg hover:bg-blue-900 transition-all">IMPORT</button>}
        </div>
      </div>

      <div className="bg-white border border-gray-200 shadow-sm p-3 mx-1 mb-4 no-print">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-800 uppercase block tracking-widest">KËRKO NË LISTË</label>
          <input type="text" className="w-full px-4 py-2 bg-gray-50 border border-gray-200 text-[13px] font-bold outline-none focus:border-[#003399] transition shadow-inner" placeholder="DMI, Emri, Njehsori..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        </div>
      </div>

      <div className="hidden lg:block bg-white border border-gray-300 shadow-sm mx-1 flex-1 overflow-hidden">
        <div className="overflow-auto custom-scrollbar" style={{ maxHeight: 'calc(100vh - 280px)' }}>
          <table className="w-full text-left border-collapse table-fixed min-w-[1450px]">
            <thead className="sticky top-0 z-10 bg-[#003399] text-white shadow-sm">
              <tr>
                {TABLE_COLUMNS.map((col) => (
                  <th key={col.key} className={`px-2 py-2.5 font-bold text-[11px] border-r border-white/10 uppercase tracking-tight whitespace-nowrap leading-tight align-middle ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'}`} style={{ width: col.width }}>{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {items?.map((item) => (
                <tr key={item.id} className="hover:bg-blue-50/50 transition cursor-pointer" style={{ height: '32px' }} onClick={() => onSelect && onSelect(item.id)}>
                  <td className="px-2 border-r border-gray-100 font-black text-blue-700 text-[11.5px] truncate align-middle">{getFlexibleVal(item.data, "Dmi")}</td>
                  <td className="px-2 border-r border-gray-100 font-black text-gray-900 text-[11.5px] uppercase truncate align-middle">{getFlexibleVal(item.data, "Konsumatori")}</td>
                  <td className="px-2 border-r border-gray-100 text-[11px] text-gray-500 font-bold truncate uppercase align-middle">{getFlexibleVal(item.data, "Adresa")}</td>
                  <td className="px-2 border-r border-gray-100 text-[11px] text-gray-700 font-black truncate align-middle text-center">{getFlexibleVal(item.data, "TS-Code")}</td>
                  <td className="px-2 border-r border-gray-100 text-[11px] text-gray-600 font-bold truncate align-middle text-center">{getFlexibleVal(item.data, "Grupi tarifor")}</td>
                  <td className="px-2 border-r border-gray-100 text-[11px] text-gray-700 font-bold truncate align-middle text-center">{getFlexibleVal(item.data, "Njehsori")}</td>
                  <td className="px-2 border-r border-gray-100 text-[11px] text-gray-500 font-bold uppercase truncate align-middle">{getFlexibleVal(item.data, "Inkasanti")}</td>
                  <td className="px-2 border-r border-gray-100 font-black text-[11.5px] text-red-600 text-right align-middle tabular-nums">{getFlexibleVal(item.data, "BORXHI", true)}</td>
                  <td className="px-2 border-r border-gray-100 text-[11.5px] text-gray-600 font-black text-right align-middle tabular-nums">{getFlexibleVal(item.data, "Fatura e fundit", true)}</td>
                  <td className="px-2 border-r border-gray-100 text-[11.5px] text-green-700 font-black text-right align-middle tabular-nums">{getFlexibleVal(item.data, "Pagesa e fundit", true)}</td>
                  <td className="px-2 text-[10.5px] text-gray-500 font-black truncate align-middle text-center">{getFlexibleVal(item.data, "Data e pageses")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:hidden space-y-3 mx-1 no-print">
        {items?.map((item) => (
          <div key={item.id} className="bg-white border-l-4 border-[#003399] p-4 shadow-sm space-y-2 active:bg-gray-50" onClick={() => onSelect && onSelect(item.id)}>
            <div className="flex justify-between items-start">
              <div className="text-blue-700 font-black text-[11px]">DMI: {getFlexibleVal(item.data, "Dmi")}</div>
              <div className="text-red-600 font-black text-[11px]">{getFlexibleVal(item.data, "BORXHI", true)}</div>
            </div>
            <h3 className="text-sm font-black text-gray-900 uppercase truncate">{getFlexibleVal(item.data, "Konsumatori")}</h3>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between px-4 bg-white py-3 border border-gray-200 shadow-sm mx-1 mt-4 no-print">
        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-2 bg-gray-50 border text-[10px] font-black uppercase hover:bg-blue-700 transition disabled:opacity-30">Prapa</button>
        <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Faqja {page + 1}</div>
        <button disabled={items && items.length < pageSize} onClick={() => setPage(p => p + 1)} className="px-4 py-2 bg-gray-50 border text-[10px] font-black uppercase hover:bg-blue-700 transition disabled:opacity-30">Para</button>
      </div>
    </div>
  );
};

export default ExtraConsumerList;
