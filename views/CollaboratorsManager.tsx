
import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { api } from '../services/api';
import { User, Collaborator } from '../types';

interface CollaboratorsManagerProps {
  currentUser: User;
}

const CollaboratorsManager: React.FC<CollaboratorsManagerProps> = ({ currentUser }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isPopulating, setIsPopulating] = useState(false);

  // Marrim të gjithë punëtorët nga cache-i ekzistues
  const allWorkers = useLiveQuery(() => db.workers_cache.toArray(), []) || [];

  // Sigurohemi që kashi të jetë i populluar
  useEffect(() => {
    const ensureCache = async () => {
      if (allWorkers.length === 0 && !isPopulating) {
        setIsPopulating(true);
        try {
          const rawReaders = await db.consumers.orderBy('lexuesi').uniqueKeys() as string[];
          const rawCollectors = await db.consumers.orderBy('inkasanti').uniqueKeys() as string[];
          const combined = Array.from(new Set([...rawReaders, ...rawCollectors])).filter(n => n && n !== '-' && n.length > 2);

          if (combined.length > 0) {
            const workersToCache = combined.map(name => ({
              name,
              workerId: name.replace(/[^A-Z0-9]/gi, '').substring(0, 10).toUpperCase(),
              role: 'Lexues' as const,
              complaintCount: 0,
              reportCount: 0
            }));
            await db.workers_cache.bulkPut(workersToCache);
          }
        } catch (err) {
          console.error("[Collaborators] Populating error:", err);
        } finally {
          setIsPopulating(false);
        }
      }
    };
    ensureCache();
  }, [allWorkers.length]);

  // Marrim bashkëpunëtorët aktivë për ditën e sotme
  const myCollaborators = useLiveQuery(
    () => db.field_collaborators.where('inkasantId').equals(currentUser.workerId || currentUser.email).toArray(),
    [currentUser]
  ) || [];

  const filteredWorkers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return [];

    // FILTRIMI: Vetëm ata me rol 'Lexues' (Puntor Terreni) dhe jo 'Inkasant'
    return allWorkers.filter(w =>
      (w.name.toLowerCase().includes(term) || w.workerId.toLowerCase().includes(term)) &&
      w.role === 'Lexues'
    ).slice(0, 10);
  }, [allWorkers, searchTerm]);

  const activeCollaborators = useMemo(() => {
    return myCollaborators.filter(c => c.status === 'aktiv');
  }, [myCollaborators]);

  const handleAdd = async (worker: any) => {
    const inkasantId = currentUser.workerId || currentUser.email;

    const exists = myCollaborators.find(c => c.coworkerId === worker.workerId && c.status === 'aktiv');
    if (exists) {
      alert("Ky bashkëpunëtor është tashmë aktiv në ekipin tuaj.");
      return;
    }

    const newCollab: Collaborator = {
      inkasantId,
      coworkerId: worker.workerId,
      coworkerName: worker.name,
      createdAt: new Date().toISOString(),
      status: 'aktiv'
    };

    // Sinkronizo në Supabase
    await api.collaborators.add(newCollab).catch(e => console.error("Supabase collab add error", e));

    // Ruaj lokalisht
    await db.field_collaborators.add(newCollab);
    setSearchTerm('');
    alert(`Bashkëpunëtori ${worker.name} u shtua me sukses!`);
  };

  const handleRemove = async (c: any) => {
    if (window.confirm("A jeni i sigurt që dëshironi ta hiqni këtë bashkëpunëtor nga terreni sot?")) {
      const inkasantId = currentUser.workerId || currentUser.email;

      // Sinkronizo në Supabase
      await api.collaborators.remove(inkasantId, c.coworkerId).catch(e => console.error("Supabase collab remove error", e));

      // Përditëso lokalisht
      await db.field_collaborators.update(c.id, { status: 'joaktiv' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fadeIn pb-24 px-4">
      <div className="bg-white p-8 rounded-none border border-gray-100 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-black text-[#003399] uppercase italic tracking-tighter leading-tight">Shto bashkëpunëtor në terren</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Inkasanti:</span>
              <span className="text-[10px] text-blue-700 font-black uppercase tracking-widest">{currentUser.firstName} {currentUser.lastName} ({currentUser.workerId})</span>
            </div>
          </div>
          <div className="bg-orange-50 text-orange-600 px-4 py-1.5 border border-orange-100 text-[9px] font-black uppercase tracking-widest">Dita e Punës: {new Date().toLocaleDateString('sq-AL')}</div>
        </div>

        <div className="space-y-2 pt-4 border-t border-gray-50">
          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Puntori i Terrenit (Lexuesi)</label>
          <div className="relative">
            <input
              type="text"
              className="w-full px-4 py-4 bg-gray-50 border-2 border-gray-100 rounded-none font-bold outline-none focus:border-[#003399] shadow-inner text-sm"
              placeholder={isPopulating ? "Duke hapur listën e puntorëve..." : "Shkruaj emrin ose ID-në e puntorit..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              disabled={isPopulating}
            />

            {filteredWorkers.length > 0 && (
              <div className="absolute top-full left-0 right-0 bg-white shadow-2xl z-50 border border-gray-100 mt-1 max-h-60 overflow-y-auto">
                {filteredWorkers.map(w => (
                  <div key={w.workerId} className="flex justify-between items-center p-4 border-b border-gray-50 hover:bg-blue-50 transition">
                    <div>
                      <div className="text-[12px] font-black uppercase text-gray-800">{w.name}</div>
                      <div className="text-[9px] font-bold text-blue-600 uppercase">NR PUNE: {w.workerId} | ROLI: {w.role}</div>
                    </div>
                    <button
                      onClick={() => handleAdd(w)}
                      className="bg-[#003399] text-white px-5 py-2.5 text-[9px] font-black uppercase tracking-widest hover:bg-blue-800 transition shadow-md"
                    >
                      SHTO NË EKIP
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {activeCollaborators.length > 0 && (
        <div className="bg-white p-8 rounded-none border border-gray-100 shadow-sm space-y-6 animate-slideUp">
          <div className="flex justify-between items-center border-b pb-3">
            <h2 className="text-sm font-black text-gray-800 uppercase tracking-widest">Ekipi im në terren</h2>
            <span className="bg-green-100 text-green-700 px-2 py-0.5 text-[9px] font-black uppercase">{activeCollaborators.length} AKTIV</span>
          </div>
          <div className="divide-y divide-gray-100">
            {activeCollaborators.map(c => (
              <div key={c.id} className="py-5 flex justify-between items-center group">
                <div>
                  <div className="text-[14px] font-black uppercase text-gray-900 flex items-center gap-2">
                    {c.coworkerName}
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 text-[8px] font-black rounded-none border border-blue-100 uppercase">Puntor Terreni</span>
                  </div>
                  <div className="flex flex-wrap gap-4 mt-1.5">
                    <span className="text-[9px] font-bold text-blue-600 uppercase">ID: {c.coworkerId}</span>
                    <span className="text-[9px] font-bold text-gray-300 uppercase">AKTIVIZUAR: {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleRemove(c)}
                  className="bg-red-50 text-red-500 px-4 py-2 text-[9px] font-black uppercase border border-red-100 hover:bg-red-600 hover:text-white transition tracking-widest"
                >
                  HIQ NGA TERRENI
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeCollaborators.length === 0 && !isPopulating && (
        <div className="py-20 text-center border-2 border-dashed border-gray-200 bg-white/50 opacity-60">
          <div className="text-5xl mb-6 grayscale">🤝</div>
          <h3 className="text-sm font-black uppercase text-gray-400 tracking-[0.2em]">Asnjë bashkëpunëtor aktiv sot</h3>
          <p className="text-[10px] text-gray-400 font-bold uppercase mt-2">Shto kolegët me të cilët po punon për t'u shfaqur në monitorim</p>
        </div>
      )}
    </div>
  );
};

export default CollaboratorsManager;
