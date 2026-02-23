
import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User, ViewMode, UserRole } from '../types';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

interface ExtraListActivitiesProps {
  currentUser: User;
  onBack: () => void;
  onNavigate: (v: ViewMode) => void;
}

const UI_TYPES = [
  { label: "Inkasim", value: "INKASIM" },
  { label: "Negocim", value: "NEGOCIM" },
  { label: "Shkyqje", value: "SHKYQJE" },
  { label: "Rikyqje", value: "RIKYQJE" },
  { label: "Tjetër", value: "TJETER" }
];

const DISCONNECT_TYPES = [
  { label: "Shkyqje në shtyllë", value: "SHTYLLE" },
  { label: "Shkyqje në njëhsor", value: "NJEHSOR" },
  { label: "Shkyqje në siguresa", value: "SIGURESA" }
];

const ExtraListActivities: React.FC<ExtraListActivitiesProps> = ({ currentUser, onBack, onNavigate }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [dailyTotal, setDailyTotal] = useState(0);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);
  const [searchResults, setSearchResults] = useState<any[]>([]);

  // Form State
  const [activityType, setActivityType] = useState<string>(UI_TYPES[0].value);
  const [disconnectType, setDisconnectType] = useState<string>(DISCONNECT_TYPES[0].value);
  const [amount, setAmount] = useState('');
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedTerm(searchTerm.trim());
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const loadDailyStats = async () => {
    const total = await api.activities.getDailyTotal();
    setDailyTotal(total);
  };

  useEffect(() => {
    loadDailyStats();
  }, []);

  useEffect(() => {
    const search = async () => {
        if (debouncedTerm.length < 2) {
            setSearchResults([]);
            return;
        }
        
        const term = debouncedTerm;
        const resultsMain = await api.consumers.search(term, 0, 20);
        const resultsExtra = await api.extraList.search(term);

        const map = new Map();
        resultsMain.forEach(c => {
          if (c.dmi && !map.has(c.dmi)) {
            map.set(c.dmi, { 
              id: c.dmi, 
              type: 'MAIN', 
              data: { ...c, ...(c.extra_data || {}) },
              displayName: c.emri || 'I panjohur',
              displayDmi: c.dmi,
              displayMeter: c.nrNjehsorit || '—'
            });
          }
        });

        resultsExtra.forEach(e => {
          const rawData = e.data || {};
          const findVal = (keys: string[]) => {
            const dKeys = Object.keys(rawData);
            for(const k of keys) {
              const match = dKeys.find(dk => dk.toLowerCase().trim() === k.toLowerCase());
              if (match) return rawData[match];
            }
            return null;
          };

          const dmi = String(findVal(['dmi', 'kodi', 'id', 'consumer code', 'kod']) || '').trim();
          if (dmi && !map.has(dmi)) {
            map.set(dmi, { 
              id: e.id, 
              type: 'EXTRA', 
              data: rawData,
              displayName: findVal(['konsumatori', 'emri', 'klienti', 'name']) || 'I panjohur',
              displayDmi: dmi,
              displayMeter: findVal(['njehsori', 'meter', 'nr njehsorit']) || '—'
            });
          }
        });

        setSearchResults(Array.from(map.values()).slice(0, 15));
    };
    search();
  }, [debouncedTerm]);

  const handleSelectItem = (item: any) => {
    setSelectedItem(item);
    setSearchTerm('');
    setMessage(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || isSubmitting) return;

    if (activityType === 'INKASIM' && !amount) return setMessage({ text: "GABIM: Shuma është e detyrueshme!", type: 'error' });
    if (activityType === 'NEGOCIM' && !comment.trim()) return setMessage({ text: "GABIM: Komenti është i detyrueshëm!", type: 'error' });
    if (activityType === 'SHKYQJE' && !reason.trim()) return setMessage({ text: "GABIM: Arsyeja e shkyqjes kërkohet!", type: 'error' });

    setIsSubmitting(true);
    try {
      const mainWorkerName = `${currentUser.firstName} ${currentUser.lastName}`.trim() || currentUser.email;
      const mainWorkerId = currentUser.workerId || currentUser.email;
      const d = selectedItem.data;

      // 1. Gjej bashkëpunëtorët aktivë sot për këtë inkasant
      // TODO: Add collaborators to API if needed, for now assuming empty or fetching via API later
      // const activeCollabs = await db.field_collaborators...
      const activeCollabs: any[] = []; // Placeholder until collaborators API is ready

      // 2. Ndërto listën e Ekipit (Pjesëmarrësit)
      const teamMembers = [
        { id: mainWorkerId, name: mainWorkerName, role: currentUser.role }
      ];
      activeCollabs.forEach(col => {
        teamMembers.push({ id: col.coworkerId, name: col.coworkerName, role: 'Puntor Terreni' as UserRole });
      });
      
      const payload: any = {
        consumer_id: selectedItem.displayDmi,
        consumer_name: selectedItem.displayName,
        meter_no: selectedItem.displayMeter,
        ts_code: d.tsCode || d['TS-Code'] || d.Tscode || '—',
        address: d.adresa || d.Adresa || '—',
        activity_type: activityType,
        disconnect_type: activityType === 'SHKYQJE' ? disconnectType : undefined,
        amount: amount ? Number(amount) : undefined,
        currency: 'EUR',
        comment: comment,
        reason: reason,
        created_by: mainWorkerName,
        team_members: teamMembers // RUAJTJA E EKIPIT TË PLOTË
      };

      await api.activities.create(payload);
      setMessage({ text: "Aktiviteti u ruajt me sukses!", type: 'success' });
      
      setAmount(''); setComment(''); setReason(''); setSelectedItem(null);
      await loadDailyStats();
    } catch (err: any) {
      setMessage({ text: "Gabim: " + err.message, type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-24 px-2 md:px-0">
      <div className="flex flex-col md:flex-row justify-between items-center bg-white p-6 border border-gray-100 shadow-sm gap-4">
        <div>
          <h1 className="text-xl font-black text-[#003399] uppercase italic tracking-tighter">Regjistrimi i Aktiviteteve</h1>
          <button onClick={onBack} className="text-[10px] font-black text-gray-400 uppercase tracking-widest hover:text-blue-700 mt-1 flex items-center gap-1">← Kthehu te Lista</button>
        </div>
        <div className="flex gap-2">
           <button onClick={() => onNavigate(ViewMode.ACTIVITIES_HISTORY)} className="bg-orange-600 text-white px-6 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-orange-700 transition">Historiku</button>
        </div>
      </div>

      <div className="bg-white p-6 border border-gray-100 shadow-sm space-y-4">
        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Kërko Konsumatorin (DMI, Emri, Njehsori)</label>
        <div className="relative">
          <input 
            type="text" 
            placeholder="Shkruani DMI, emrin ose numrin e njehsorit..." 
            className="w-full p-4 bg-gray-50 border-2 border-gray-100 font-bold outline-none focus:border-[#003399] shadow-inner text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchResults && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-white shadow-2xl z-[100] border border-gray-100 max-h-64 overflow-y-auto mt-1">
              {searchResults.map((item: any) => (
                <button 
                  key={item.displayDmi + item.type} 
                  onClick={() => handleSelectItem(item)}
                  className="w-full text-left p-4 hover:bg-blue-50 border-b border-gray-50 flex flex-col gap-1 transition"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[12px] font-black uppercase text-gray-800">{item.displayName}</span>
                    <span className={`text-[7px] font-black px-1.5 py-0.5 rounded-none ${item.type === 'MAIN' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
                      {item.type === 'MAIN' ? 'KRYESORE' : 'SHTESË'}
                    </span>
                  </div>
                  <span className="text-[9px] font-bold text-blue-600 uppercase">DMI: {item.displayDmi} | Njehsori: {item.displayMeter}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedItem && (
        <div className="animate-slideUp space-y-6">
          <div className="bg-white p-6 border border-gray-200 shadow-lg">
             <div className="text-[10px] font-black text-blue-700 uppercase tracking-widest mb-4 border-b pb-2">Konsumatori i zgjedhur</div>
             <ConsumerProfilePanel consumer={selectedItem.data} />
             <button onClick={() => setSelectedItem(null)} className="w-full mt-4 py-2 bg-gray-100 text-gray-400 text-[9px] font-black uppercase tracking-widest hover:bg-red-50 hover:text-red-500 transition">Ndrysho Konsumatorin</button>
          </div>

          <form onSubmit={handleSave} className="bg-white p-8 border border-gray-100 shadow-sm space-y-6">
            {message && (
              <div className={`p-4 text-[11px] font-black uppercase tracking-tight animate-fadeIn border ${message.type === 'success' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                {message.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Lloji i Aktivitetit</label>
                <select 
                  className="w-full p-4 bg-gray-50 border-none font-black text-xs outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm"
                  value={activityType}
                  onChange={(e) => { setActivityType(e.target.value); setMessage(null); }}
                >
                  {UI_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>

              {activityType === 'INKASIM' && (
                <div className="space-y-1 animate-slideUp">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Shuma e inkasuar (EUR) *</label>
                  <input type="number" step="0.01" required className="w-full p-4 bg-yellow-50 border-none font-black text-lg outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
                </div>
              )}

              {activityType === 'SHKYQJE' && (
                <div className="space-y-1 animate-slideUp">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Lloji i shkyqjes</label>
                  <select 
                    className="w-full p-4 bg-red-50 border-none font-black text-xs outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm"
                    value={disconnectType}
                    onChange={(e) => setDisconnectType(e.target.value)}
                  >
                    {DISCONNECT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
              )}
            </div>

            {activityType === 'SHKYQJE' && (
               <div className="space-y-1 animate-slideUp">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Arsyeja e shkyqjes *</label>
                  <input type="text" required className="w-full p-4 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner" placeholder="Psh. Borxh i pashlyer, keqpërdorim etj." value={reason} onChange={e => setReason(e.target.value)} />
               </div>
            )}

            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                {activityType === 'NEGOCIM' ? 'Çka tha konsumatori? *' : 'Koment shtesë'}
              </label>
              <textarea 
                className="w-full p-4 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner min-h-[120px]"
                placeholder="..."
                value={comment}
                required={activityType === 'NEGOCIM'}
                onChange={e => setComment(e.target.value)}
              />
            </div>

            <button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full bg-[#003399] text-white py-5 font-black uppercase tracking-[0.2em] text-xs shadow-xl hover:bg-blue-900 transition disabled:opacity-50 active:scale-[0.98]"
            >
              {isSubmitting ? 'Duke u ruajtur...' : 'RUAJ AKTIVITETIN'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default ExtraListActivities;
