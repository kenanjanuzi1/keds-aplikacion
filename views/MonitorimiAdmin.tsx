
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, GrupetMateseLog } from '../db';
import { User } from '../types';

interface MonitorimiAdminProps {
  currentUser: User;
}

const MonitorimiAdmin: React.FC<MonitorimiAdminProps> = ({ currentUser }) => {
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [filterAction, setFilterAction] = useState('ALL');
  const [searchWorker, setSearchWorker] = useState('');

  // 1. Live Audit Feed
  const auditLogs = useLiveQuery(
    () => db.grupet_matese_logs
      .where('activity_date').equals(filterDate)
      .reverse()
      .sortBy('timestamp'),
    [filterDate]
  ) || [];

  // 2. Currently Working List
  const currentlyWorking = useLiveQuery(
    () => db.grupet_matese
      .where('isCompleted').equals(0)
      .filter(item => !!item.assignedToId)
      .toArray(),
    []
  ) || [];

  // 3. Stats Calculation
  const stats = useMemo(() => {
    const workerStats: Record<string, { name: string, active: number, completed: number, lastDone: number | null }> = {};
    let totalCompletedToday = 0;

    auditLogs.forEach(log => {
      const name = log.user_name;
      if (!workerStats[name]) {
        workerStats[name] = { name, active: 0, completed: 0, lastDone: null };
      }

      if (log.action_type === 'COMPLETE_CONFIRMED') {
        workerStats[name].completed++;
        totalCompletedToday++;
        if (!workerStats[name].lastDone || log.timestamp > workerStats[name].lastDone) {
          workerStats[name].lastDone = log.timestamp;
        }
      }
    });

    // Count currently active from the other table
    currentlyWorking.forEach(item => {
      const name = item.assignedToName;
      if (name) {
        if (!workerStats[name]) workerStats[name] = { name, active: 0, completed: 0, lastDone: null };
        workerStats[name].active++;
      }
    });

    return {
      workerStats: Object.values(workerStats).sort((a, b) => b.completed - a.completed),
      totalCompletedToday
    };
  }, [auditLogs, currentlyWorking]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter(log => {
      const matchesAction = filterAction === 'ALL' || log.action_type === filterAction;
      const matchesWorker = !searchWorker || log.user_name.toLowerCase().includes(searchWorker.toLowerCase());
      return matchesAction && matchesWorker;
    });
  }, [auditLogs, filterAction, searchWorker]);

  const getActionColor = (type: string) => {
    switch (type) {
      case 'COMPLETE_CONFIRMED': return 'text-green-600 bg-green-50 border-green-100';
      case 'ASSIGN': return 'text-blue-600 bg-blue-50 border-blue-100';
      case 'UNDO_COMPLETE': return 'text-orange-600 bg-orange-50 border-orange-100';
      case 'DELETE_COMPLETED_RECORD': return 'text-red-600 bg-red-50 border-red-100';
      default: return 'text-gray-600 bg-gray-50 border-gray-100';
    }
  };

  const getActionLabel = (type: string) => {
    switch (type) {
      case 'COMPLETE_CONFIRMED': return '✓ Përfundoi';
      case 'ASSIGN': return '⚡ Mori në punë';
      case 'UNDO_COMPLETE': return '⟲ Riktheu';
      case 'DELETE_COMPLETED_RECORD': return '✖ Fshiu matjen';
      default: return type;
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-24 px-1 md:px-0 max-w-full overflow-x-hidden antialiased">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-gray-800 uppercase italic tracking-tighter">Monitorimi i Ekipeve</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Statusi i Grupeve Matëse në Kohë Reale</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="bg-green-50 px-6 py-3 border border-green-100 text-center">
             <div className="text-[8px] font-black text-green-600 uppercase tracking-widest">Të përfunduara Sot</div>
             <div className="text-xl font-black text-green-700">{stats.totalCompletedToday}</div>
          </div>
          <input 
            type="date" 
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="p-3 bg-white border border-gray-200 font-black text-xs uppercase shadow-sm outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* LEFT COLUMN: LIVE FEED */}
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white border border-gray-200 shadow-xl rounded-none flex flex-col h-[700px]">
            <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row justify-between items-center gap-4 shrink-0">
               <h2 className="text-sm font-black uppercase tracking-widest text-blue-700">Live Activity Stream</h2>
               <div className="flex gap-2 w-full md:w-auto">
                 <select 
                    value={filterAction} 
                    onChange={(e) => setFilterAction(e.target.value)}
                    className="p-2 bg-gray-50 border border-gray-100 text-[10px] font-black uppercase outline-none"
                 >
                   <option value="ALL">Gjithë veprimet</option>
                   <option value="COMPLETE_CONFIRMED">Përfundimet</option>
                   <option value="ASSIGN">Marrjet në punë</option>
                 </select>
                 <input 
                   type="text" 
                   placeholder="Kërko punëtorin..." 
                   className="p-2 bg-gray-50 border border-gray-100 text-[10px] font-bold uppercase outline-none flex-1"
                   value={searchWorker}
                   onChange={(e) => setSearchWorker(e.target.value)}
                 />
               </div>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4">
               {filteredLogs.length === 0 ? (
                 <div className="h-full flex flex-col items-center justify-center opacity-20 italic space-y-4">
                    <div className="text-5xl">📡</div>
                    <div className="text-[10px] font-black uppercase tracking-widest">Nuk ka aktivitet për këtë ditë</div>
                 </div>
               ) : (
                 filteredLogs.map((log: GrupetMateseLog) => (
                   <div key={log.id} className="flex gap-4 items-start animate-slideUp group">
                      <div className="text-[10px] font-black text-gray-300 w-16 pt-1">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </div>
                      <div className="flex-1 bg-gray-50/50 border border-gray-100 p-4 group-hover:bg-white group-hover:border-blue-200 transition-all shadow-sm">
                         <div className="flex justify-between items-start mb-2">
                            <span className="text-[11px] font-black text-gray-900 uppercase">{log.user_name}</span>
                            <span className={`px-2 py-0.5 text-[8px] font-black uppercase border rounded-none ${getActionColor(log.action_type)}`}>
                               {getActionLabel(log.action_type)}
                            </span>
                         </div>
                         <div className="text-[12px] font-bold text-gray-600 uppercase">
                            {log.trafo_name}
                         </div>
                         <div className="flex justify-between items-center mt-2 pt-2 border-t border-dashed border-gray-200">
                            <span className="text-[9px] font-black text-blue-600">TS: {log.ts_code || '—'}</span>
                            <span className="text-[8px] font-black text-gray-300 uppercase tracking-tighter">Trafo ID: {log.trafo_id}</span>
                         </div>
                         {log.details && (
                           <div className="mt-2 text-[9px] font-bold text-red-500 italic bg-red-50 p-2 border-l-2 border-red-500">
                              Arsyeja: {log.details}
                           </div>
                         )}
                      </div>
                   </div>
                 ))
               )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: TEAM STATS & CURRENTLY ACTIVE */}
        <div className="space-y-6">
           <div className="bg-white border border-gray-200 shadow-lg p-6">
              <h2 className="text-sm font-black uppercase tracking-widest text-gray-800 mb-6 border-b pb-3">Performanca e Ekipeve</h2>
              <div className="overflow-x-auto">
                 <table className="w-full text-left">
                    <thead className="text-[9px] font-black text-gray-400 uppercase tracking-widest border-b">
                       <tr>
                          <th className="pb-3">Ekipi / Punëtori</th>
                          <th className="pb-3 text-center">Punë</th>
                          <th className="pb-3 text-center">Kryer</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 text-[11px]">
                       {stats.workerStats.map(w => (
                         <tr key={w.name} className="group">
                            <td className="py-3 font-black text-gray-700 uppercase truncate max-w-[120px]" title={w.name}>{w.name}</td>
                            <td className="py-3 text-center">
                               <span className={`px-2 py-0.5 rounded-none font-black ${w.active > 0 ? 'bg-orange-50 text-orange-600 border border-orange-100' : 'text-gray-300'}`}>{w.active}</span>
                            </td>
                            <td className="py-3 text-center">
                               <span className={`px-2 py-0.5 rounded-none font-black ${w.completed > 0 ? 'bg-green-50 text-green-700 border border-green-100' : 'text-gray-300'}`}>{w.completed}</span>
                            </td>
                         </tr>
                       ))}
                       {stats.workerStats.length === 0 && (
                         <tr><td colSpan={3} className="py-10 text-center text-gray-300 italic">Asnjë aktivitet deri tani</td></tr>
                       )}
                    </tbody>
                 </table>
              </div>
           </div>

           <div className="bg-white border border-gray-200 shadow-lg overflow-hidden">
              <div className="p-4 bg-gray-900 text-white flex justify-between items-center">
                 <h2 className="text-[10px] font-black uppercase tracking-widest">Në punë aktualisht</h2>
                 <span className="bg-blue-600 px-2 py-0.5 text-[10px] font-black">{currentlyWorking.length}</span>
              </div>
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                 {currentlyWorking.map(item => (
                   <div key={item.id} className="p-4 border-b border-gray-100 hover:bg-blue-50 transition-colors">
                      <div className="text-[11px] font-black text-gray-800 uppercase truncate">{item.emri || '—'}</div>
                      <div className="flex justify-between items-center mt-2">
                         <span className="text-[9px] font-bold text-blue-600 uppercase tracking-tighter truncate max-w-[150px]">{item.assignedToName}</span>
                         <span className="text-[8px] font-black text-gray-400">Që nga {new Date(item.assignedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                   </div>
                 ))}
                 {currentlyWorking.length === 0 && (
                   <div className="p-10 text-center text-gray-300 italic text-xs">Asnjë trafo në proces pune</div>
                 )}
              </div>
           </div>
        </div>

      </div>
    </div>
  );
};

export default MonitorimiAdmin;
