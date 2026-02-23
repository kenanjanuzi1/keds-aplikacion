
import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ActivityEntry } from '../db';
import * as XLSX from 'xlsx';

interface ActivitiesHistoryProps {
  onBack: () => void;
}

const ActivitiesHistory: React.FC<ActivitiesHistoryProps> = ({ onBack }) => {
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterType, setFilterType] = useState('ALL');
  const [filterWorker, setFilterWorker] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const activities = useLiveQuery(() => db.activities.reverse().sortBy('created_at')) || [];

  const uniqueWorkers = useMemo(() => {
    const workers = new Set<string>();
    activities.forEach(a => {
      if (a.team_members && a.team_members.length > 0) {
        a.team_members.forEach(m => workers.add(m.name));
      } else {
        workers.add(a.created_by);
      }
    });
    return Array.from(workers).sort();
  }, [activities]);

  const filteredActivities = useMemo(() => {
    return activities.filter(a => {
      const matchesDate = !filterDate || a.activity_date === filterDate;
      const matchesType = filterType === 'ALL' || a.activity_type === filterType;
      
      let matchesWorker = filterWorker === 'ALL';
      if (!matchesWorker) {
        if (a.team_members && a.team_members.length > 0) {
          matchesWorker = a.team_members.some(m => m.name === filterWorker);
        } else {
          matchesWorker = a.created_by === filterWorker;
        }
      }

      const matchesSearch = !searchTerm || 
        a.consumer_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        a.consumer_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.meter_no.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchesDate && matchesType && matchesWorker && matchesSearch;
    });
  }, [activities, filterDate, filterType, filterWorker, searchTerm]);

  const handleExportExcel = () => {
    if (filteredActivities.length === 0) return alert("Nuk ka të dhëna për eksport.");

    const dataToExport = filteredActivities.map(act => ({
      'DATA E ORA': new Date(act.created_at).toLocaleString('sq-AL'),
      'TIPI': act.activity_type,
      'LLOJI SHKYQJES': act.disconnect_type || '—',
      'KONSUMATORI': act.consumer_name,
      'DMI / KODI': act.consumer_id,
      'NJEHSORI': act.meter_no,
      'TS-CODE': act.ts_code || '—',
      'SHUMA (€)': act.amount || 0,
      'ARSYEJA': act.reason || '—',
      'KOMENTI': act.comment || '—',
      'EKIPI': act.team_members ? act.team_members.map(m => m.name).join(' + ') : act.created_by
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Aktivitetet");
    XLSX.writeFile(wb, `Aktivitetet_KEDS_${filterDate || 'Historik'}.xlsx`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-24 px-2 md:px-0">
      <div className="flex flex-col md:flex-row justify-between items-center bg-white p-6 border border-gray-100 shadow-sm gap-4">
        <div>
          <h1 className="text-xl font-black text-gray-800 uppercase tracking-tighter italic">Historiku i Aktiviteteve</h1>
          <button onClick={onBack} className="text-[10px] font-black text-gray-400 uppercase tracking-widest hover:text-blue-700 mt-1 flex items-center gap-1">← Kthehu te Regjistrimi</button>
        </div>
        <button 
          onClick={handleExportExcel}
          className="bg-green-600 text-white px-8 py-3 rounded-none font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-green-700 transition flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          Eksporto XLSX
        </button>
      </div>

      <div className="bg-white p-6 border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Data</label>
          <input type="date" className="w-full p-2.5 bg-gray-50 border-none font-bold text-xs outline-none focus:ring-2 focus:ring-blue-100" value={filterDate} onChange={e => setFilterDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Tipi</label>
          <select className="w-full p-2.5 bg-gray-50 border-none font-bold text-xs outline-none" value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="ALL">Të gjitha</option>
            <option value="INKASIM">Inkasim</option>
            <option value="NEGOCIM">Negocim</option>
            <option value="SHKYQJE">Shkyqje</option>
            <option value="RIKYQJE">Rikyqje</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Punëtori</label>
          <select className="w-full p-2.5 bg-gray-50 border-none font-bold text-xs outline-none" value={filterWorker} onChange={e => setFilterWorker(e.target.value)}>
            <option value="ALL">Të gjithë</option>
            {uniqueWorkers.map(w => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Kërko në rezultate</label>
          <input type="text" placeholder="DMI, Emri..." className="w-full p-2.5 bg-gray-50 border-none font-bold text-xs outline-none focus:ring-2 focus:ring-blue-100 shadow-inner" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
      </div>

      <div className="bg-white border border-gray-100 shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase">Data e Ora</th>
                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase">Konsumatori</th>
                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase">Aktiviteti</th>
                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase text-right">Vlera</th>
                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase">Punëtorët (Ekipi)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredActivities.map(act => (
                <tr key={act.id} className="hover:bg-blue-50/30 transition">
                  <td className="px-6 py-4">
                    <div className="text-[11px] font-black text-gray-800">{new Date(act.created_at).toLocaleDateString('sq-AL')}</div>
                    <div className="text-[9px] font-bold text-gray-400">{new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-[12px] font-black uppercase text-gray-800 truncate max-w-[200px]">{act.consumer_name}</div>
                    <div className="text-[9px] font-bold text-blue-600">DMI: {act.consumer_id}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className={`px-2 py-0.5 text-[9px] font-black uppercase inline-block w-fit ${act.activity_type === 'INKASIM' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {act.activity_type}
                      </span>
                      {act.disconnect_type && <span className="text-[8px] font-bold text-red-500 mt-1 italic">në {act.disconnect_type.toLowerCase()}</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right font-black text-sm text-gray-900">
                    {act.amount ? `€${act.amount.toFixed(2)}` : '—'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1">
                      {act.team_members && act.team_members.length > 0 ? (
                        act.team_members.map((m, idx) => (
                          <div key={idx} className="flex items-center gap-1">
                             <span className="text-[10px] font-black text-gray-800 uppercase tracking-tight truncate max-w-[150px]">{m.name}</span>
                             <span className={`text-[7px] font-bold uppercase px-1 ${idx === 0 ? 'bg-blue-50 text-blue-600 border border-blue-100' : 'bg-gray-50 text-gray-400 border border-gray-100'}`}>
                               {idx === 0 ? 'PR' : 'CO'}
                             </span>
                          </div>
                        ))
                      ) : (
                        <span className="text-[10px] font-black text-gray-500 uppercase italic truncate max-w-[120px]">
                          {act.created_by}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredActivities.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-20 text-center text-[10px] font-black uppercase text-gray-300 italic tracking-widest">Nuk u gjet asnjë aktivitet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ActivitiesHistory;
