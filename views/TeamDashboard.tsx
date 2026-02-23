
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ActivityEntry } from '../db';
import { User, Collaborator } from '../types';

interface WorkerTodayStats {
  workerName: string;
  workerId: string;
  totalActivities: number;
  totalCollection: number;
  activityBreakdown: Record<string, number>;
  lastActivity: ActivityEntry | null;
  startTime: number | null;
  endTime: number | null;
  activities: ActivityEntry[];
  isActive: boolean;
  coworkers: string[]; // Emrat e bashkëpunëtorëve
}

const TeamDashboard: React.FC<{ currentUser: User }> = ({ currentUser }) => {
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showOnlyActive, setShowOnlyActive] = useState(true);
  const [selectedWorkerDetails, setSelectedWorkerDetails] = useState<WorkerTodayStats | null>(null);

  const allActivities = useLiveQuery(
    () => db.activities.where('activity_date').equals(filterDate).toArray(),
    [filterDate]
  ) || [];

  const workers = useLiveQuery(() => db.workers_cache.toArray(), []) || [];

  const allCollaborations = useLiveQuery(
    () => db.field_collaborators.where('status').equals('aktiv').toArray(),
    []
  ) || [];

  const teamStats = useMemo(() => {
    const statsMap: Record<string, WorkerTodayStats> = {};

    workers.forEach(w => {
      statsMap[w.name] = {
        workerName: w.name,
        workerId: w.workerId,
        totalActivities: 0,
        totalCollection: 0,
        activityBreakdown: {},
        lastActivity: null,
        startTime: null,
        endTime: null,
        activities: [],
        isActive: false,
        coworkers: []
      };
    });

    allCollaborations.forEach(col => {
      const worker = Object.values(statsMap).find(w => w.workerId === col.inkasantId);
      if (worker) {
        worker.coworkers.push(col.coworkerName);
      }
    });

    allActivities.forEach(act => {
      const creator = act.created_by;
      if (!statsMap[creator]) {
        statsMap[creator] = {
          workerName: creator,
          workerId: "—",
          totalActivities: 0,
          totalCollection: 0,
          activityBreakdown: {},
          lastActivity: null,
          startTime: null,
          endTime: null,
          activities: [],
          isActive: false,
          coworkers: []
        };
      }

      const s = statsMap[creator];
      s.totalActivities++;
      s.isActive = true;
      s.activities.push(act);

      if (act.activity_type === 'INKASIM' && act.amount) {
        s.totalCollection += act.amount;
      }

      const typeKey = act.activity_type === 'SHKYQJE' && act.disconnect_type 
        ? `SHKYQJE_${act.disconnect_type}` 
        : act.activity_type;
      
      s.activityBreakdown[typeKey] = (s.activityBreakdown[typeKey] || 0) + 1;

      if (!s.startTime || act.created_at < s.startTime) s.startTime = act.created_at;
      if (!s.endTime || act.created_at > s.endTime) {
        s.endTime = act.created_at;
        s.lastActivity = act;
      }
    });

    let results = Object.values(statsMap);
    if (showOnlyActive) results = results.filter(r => r.isActive);

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      results = results.filter(r => 
        r.workerName.toLowerCase().includes(q) || 
        r.workerId.toLowerCase().includes(q)
      );
    }

    return results.sort((a, b) => b.totalCollection - a.totalCollection);
  }, [allActivities, workers, allCollaborations, searchTerm, showOnlyActive]);

  const totalInkasimiTeam = useMemo(() => 
    teamStats.reduce((sum, w) => sum + w.totalCollection, 0)
  , [teamStats]);

  return (
    <div className="space-y-6 animate-fadeIn pb-24 px-4">
      <div className="bg-white p-8 border border-gray-100 shadow-sm flex flex-col md:flex-row justify-between items-center gap-6">
        <div>
          <h1 className="text-2xl font-black text-[#003399] uppercase italic tracking-tighter leading-tight">Panel i Ekipeve në Terren</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Monitorimi i Inkasimit dhe Bashkëpunëtorëve (Live Mode)</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4">
          <div className="bg-blue-50 px-6 py-3 border border-blue-100 text-center">
             <div className="text-[8px] font-black text-blue-400 uppercase tracking-widest">Inkasimi Total i Ekipit</div>
             <div className="text-xl font-black text-blue-700">€{totalInkasimiTeam.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</div>
          </div>
          <input 
            type="date" 
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="p-3 bg-gray-50 border-none font-black text-xs uppercase shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>

      <div className="bg-white p-4 border border-gray-100 flex flex-col md:flex-row gap-4 items-center">
        <div className="flex-1 relative w-full">
           <input 
             type="text" 
             placeholder="Kërko punëtorin..."
             className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none font-bold text-xs uppercase outline-none shadow-inner"
             value={searchTerm}
             onChange={(e) => setSearchTerm(e.target.value)}
           />
           <svg className="w-4 h-4 absolute left-3 top-3.5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        </div>
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input 
            type="checkbox" 
            checked={showOnlyActive} 
            onChange={(e) => setShowOnlyActive(e.target.checked)}
            className="w-5 h-5 accent-[#003399]"
          />
          <span className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Vetëm aktivët sot</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {teamStats.map(w => (
          <div key={w.workerName} className={`bg-white border-t-4 p-6 shadow-md space-y-5 transition-all hover:shadow-xl ${w.isActive ? 'border-t-[#003399]' : 'border-t-gray-200 opacity-60'}`}>
            <div className="flex justify-between items-start">
               <div>
                 <h3 className="text-[16px] font-black text-gray-900 uppercase leading-none">{w.workerName}</h3>
                 <div className="text-[9px] font-bold text-blue-600 mt-1 uppercase">NR PUNE: {w.workerId}</div>
                 {w.coworkers.length > 0 && (
                   <div className="mt-2 flex items-center gap-1.5">
                      <span className="text-[8px] font-black bg-orange-100 text-orange-700 px-1.5 py-0.5 uppercase tracking-tighter">Ekipi sot:</span>
                      <span className="text-[9px] font-black text-gray-600 uppercase italic">{w.workerName} + {w.coworkers.join(', ')}</span>
                   </div>
                 )}
               </div>
               <span className={`px-2 py-0.5 text-[8px] font-black uppercase rounded-none border ${w.isActive ? 'bg-green-50 text-green-700 border-green-100' : 'bg-gray-50 text-gray-400 border-gray-100'}`}>
                 {w.isActive ? 'AKTIv' : 'JO AKTIV'}
               </span>
            </div>

            <div className="grid grid-cols-2 gap-4 border-y border-gray-50 py-4">
               <div>
                  <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">Inkasimi Sot</div>
                  <div className="text-lg font-black text-green-700 leading-none">€{w.totalCollection.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</div>
               </div>
               <div className="text-right border-l border-gray-50 pl-4">
                  <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">Aktivitete Totale</div>
                  <div className="text-lg font-black text-gray-800 leading-none">{w.totalActivities}</div>
               </div>
            </div>

            <BreakdownSummary breakdown={w.activityBreakdown} />

            <div className="flex justify-between items-center pt-2">
               <div className="text-[8px] font-black text-gray-300 uppercase">
                 Puna: {w.startTime ? new Date(w.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'} 
               </div>
               <button 
                 onClick={() => setSelectedWorkerDetails(w)}
                 className="bg-gray-900 text-white px-4 py-2 text-[9px] font-black uppercase tracking-widest hover:bg-[#003399] transition"
               >
                 Shih Aktivitetet
               </button>
            </div>
          </div>
        ))}
      </div>

      {selectedWorkerDetails && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[1000] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-4xl shadow-2xl animate-slideUp max-h-[90vh] flex flex-col">
            <div className="bg-[#003399] p-6 text-white flex justify-between items-center shrink-0">
               <div>
                  <h2 className="text-xl font-black uppercase tracking-tight italic">{selectedWorkerDetails.workerName}</h2>
                  <div className="text-[10px] font-bold text-blue-200 uppercase mt-1 italic">
                    Regjistri i punës së ekipit për datën {filterDate}
                  </div>
               </div>
               <button onClick={() => setSelectedWorkerDetails(null)} className="p-2 hover:bg-white/10 rounded-full transition">
                 <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
               </button>
            </div>
            
            <div className="flex-1 overflow-auto p-6">
               <table className="w-full text-left border-collapse">
                  <thead className="bg-gray-50 text-[10px] font-black text-gray-400 uppercase tracking-widest sticky top-0 border-b z-10">
                     <tr>
                        <th className="p-4">Ora</th>
                        <th className="p-4">Ekipi i lidhur</th>
                        <th className="p-4">Konsumatori</th>
                        <th className="p-4 text-right">Vlera</th>
                        <th className="p-4">Aktiviteti</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-[11px]">
                     {selectedWorkerDetails.activities.sort((a,b) => b.created_at - a.created_at).map(act => (
                       <tr key={act.id} className="hover:bg-blue-50/30 transition">
                          <td className="p-4 font-black text-gray-400 whitespace-nowrap">{new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                          <td className="p-4">
                             <div className="flex flex-col gap-0.5">
                                {act.team_members && act.team_members.length > 0 ? (
                                   act.team_members.map((m, idx) => (
                                     <span key={idx} className="text-[10px] font-black text-gray-600 uppercase truncate max-w-[140px]">
                                        {idx === 0 ? '👤' : '🤝'} {m.name}
                                     </span>
                                   ))
                                ) : (
                                   <span className="text-[10px] font-black text-gray-400 uppercase italic">{act.created_by}</span>
                                )}
                             </div>
                          </td>
                          <td className="p-4">
                             <div className="font-black text-gray-800 uppercase leading-none truncate max-w-[180px]">{act.consumer_name}</div>
                             <div className="text-[9px] font-bold text-blue-600 mt-1">DMI: {act.consumer_id}</div>
                          </td>
                          <td className="p-4 text-right font-black text-base whitespace-nowrap">
                             {act.amount ? `€${act.amount.toFixed(2)}` : '—'}
                          </td>
                          <td className="p-4">
                             <div className="flex flex-col">
                                <span className={`px-2 py-0.5 font-black uppercase text-[9px] w-fit ${act.activity_type === 'INKASIM' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                                   {act.activity_type.replace('_', ' ')}
                                </span>
                                <span className="text-[8px] italic text-gray-400 mt-0.5 truncate max-w-[120px]">{act.reason || act.comment || ''}</span>
                             </div>
                          </td>
                       </tr>
                     ))}
                  </tbody>
               </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const BreakdownSummary: React.FC<{ breakdown: Record<string, number> }> = ({ breakdown }) => (
  <div className="flex flex-wrap gap-2">
     <BreakdownBadge label="INK" count={breakdown['INKASIM']} color="green" />
     <BreakdownBadge label="NEG" count={breakdown['NEGOCIM']} color="blue" />
     <BreakdownBadge label="SHK" count={(breakdown['SHKYQJE_SHTYLLE'] || 0) + (breakdown['SHKYQJE_NJEHSOR'] || 0) + (breakdown['SHKYQJE_SIGURESA'] || 0)} color="red" />
     <BreakdownBadge label="RIK" count={breakdown['RIKYQJE']} color="indigo" />
  </div>
);

const BreakdownBadge: React.FC<{ label: string, count: number, color: string }> = ({ label, count, color }) => {
  if (!count) return null;
  const colors: any = {
    green: 'bg-green-50 text-green-700 border-green-100',
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    red: 'bg-red-50 text-red-700 border-red-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100'
  };
  return (
    <span className={`px-2 py-0.5 text-[8px] font-black uppercase rounded-none border ${colors[color]}`}>
      {label}: {count}
    </span>
  );
};

export default TeamDashboard;
