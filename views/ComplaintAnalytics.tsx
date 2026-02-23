
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Complaint } from '../types';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

interface ReaderStats {
  name: string;
  count: number;
  types: Record<string, number>;
  statuses: Record<string, number>;
  lastComplaints: Complaint[];
}

const ComplaintAnalytics: React.FC = () => {
  const [selectedReader, setSelectedReader] = useState<string | null>(null);
  const [filterDate, setFilterDate] = useState<'ALL' | '7D' | '30D' | '90D'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const complaints = useLiveQuery(() => db.complaints.toArray(), []);

  const filteredComplaints = useMemo(() => {
    if (!complaints) return [];
    let result = [...complaints];

    // Date Filter
    if (filterDate !== 'ALL') {
      const now = new Date();
      const days = filterDate === '7D' ? 7 : filterDate === '30D' ? 30 : 90;
      const cutoff = new Date(now.setDate(now.getDate() - days));
      result = result.filter(c => new Date(c.created_at) >= cutoff);
    }

    // Status Filter
    if (filterStatus !== 'ALL') {
      result = result.filter(c => c.status === filterStatus);
    }

    return result;
  }, [complaints, filterDate, filterStatus]);

  const analytics = useMemo(() => {
    if (!filteredComplaints.length) return null;

    const readerMap: Record<string, ReaderStats> = {};
    const totalTypes: Record<string, number> = {};
    
    filteredComplaints.forEach(c => {
      const readerName = c.assigned_reader_name || 'I paemërtuar';
      
      if (!readerMap[readerName]) {
        readerMap[readerName] = {
          name: readerName,
          count: 0,
          types: {},
          statuses: {},
          lastComplaints: []
        };
      }

      const r = readerMap[readerName];
      r.count++;
      r.types[c.complaint_type] = (r.types[c.complaint_type] || 0) + 1;
      r.statuses[c.status] = (r.statuses[c.status] || 0) + 1;
      r.lastComplaints.push(c);

      totalTypes[c.complaint_type] = (totalTypes[c.complaint_type] || 0) + 1;
    });

    // Fix: Added explicit type assertions for numeric comparison in sort
    const sortedReaders = Object.values(readerMap).sort((a, b) => (b.count as number) - (a.count as number));
    // Fix: Added explicit type assertions for numeric comparison in sort
    const topType = Object.entries(totalTypes).sort((a, b) => (b[1] as number) - (a[1] as number))[0] || [null, 0];

    // Added topReader variable to fix the error where it was missing in the returned object.
    const topReader = sortedReaders[0] || null;

    return {
      total: filteredComplaints.length,
      readerCount: Object.keys(readerMap).length,
      topReader,
      topType: { label: topType[0], count: topType[1] },
      readers: sortedReaders,
      totalTypes
    };
  }, [filteredComplaints]);

  const readerList = useMemo(() => {
    if (!analytics) return [];
    if (!searchTerm.trim()) return analytics.readers;
    return analytics.readers.filter(r => 
      r.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [analytics, searchTerm]);

  const currentReaderData = useMemo(() => {
    if (!selectedReader || !analytics) return null;
    return analytics.readers.find(r => r.name === selectedReader);
  }, [selectedReader, analytics]);

  if (!complaints) {
    return (
      <div className="py-20 text-center animate-pulse">
        <div className="text-sm font-black text-gray-400 uppercase tracking-widest">Duke llogaritur analitikat...</div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-fadeIn pb-20">
      {/* Header & Global Filters */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <h1 className="text-3xl font-black text-gray-800 uppercase tracking-tighter">Analitika e Ankesave</h1>
          <p className="text-xs text-gray-400 font-bold uppercase tracking-widest italic">Analiza e performancës së lexuesve në terren</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select 
            className="px-4 py-2 bg-white border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none shadow-sm focus:ring-2 focus:ring-blue-500/20"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value as any)}
          >
            <option value="ALL">Gjithë Koha</option>
            <option value="7D">7 Ditët e Fundit</option>
            <option value="30D">30 Ditët e Fundit</option>
            <option value="90D">90 Ditët e Fundit</option>
          </select>
          <select 
            className="px-4 py-2 bg-white border rounded-xl text-[10px] font-black uppercase tracking-widest outline-none shadow-sm focus:ring-2 focus:ring-blue-500/20"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="ALL">Gjithë Statuset</option>
            <option value="E hapur">E hapur</option>
            <option value="Në proces">Në proces</option>
            <option value="E mbyllur">E mbyllur</option>
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        <KPICard label="Gjithsej Ankesa" value={analytics?.total || 0} color="blue" icon="📊" />
        <KPICard label="Lexues me Ankesa" value={analytics?.readerCount || 0} color="indigo" icon="👥" />
        <KPICard label="Lexuesi Top" value={analytics?.topReader?.name || "N/A"} subValue={analytics?.topReader?.count ? `${analytics.topReader.count} ankesa` : ""} color="red" icon="🏆" />
        <KPICard label="Kategoria Top" value={analytics?.topType?.label || "N/A"} subValue={analytics?.topType?.count ? `${analytics.topType.count} raste` : ""} color="yellow" icon="⚠️" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Reader Ranking Table */}
        <div className="lg:col-span-2 bg-white rounded-[40px] shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-8 border-b border-gray-50 flex justify-between items-center">
            <h2 className="text-lg font-black text-gray-800 uppercase tracking-tight">Renditja e Lexuesve</h2>
            <div className="relative w-48 md:w-64">
              <input 
                type="text" 
                placeholder="Kërko lexuesin..." 
                className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-xl border-none text-[10px] font-bold uppercase tracking-widest outline-none shadow-inner"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <svg className="w-3.5 h-3.5 absolute left-3.5 top-2.5 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50/50 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                <tr>
                  <th className="px-8 py-4 w-16">#</th>
                  <th className="px-6 py-4">Lexuesi</th>
                  <th className="px-6 py-4 text-center">Ankesa</th>
                  <th className="px-6 py-4 text-center">%</th>
                  <th className="px-6 py-4 text-right">Top Arsyeja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {readerList.map((r, idx) => {
                  // Fix: Added explicit type assertions for numeric comparison in sort
                  const topReason = Object.entries(r.types).sort((a,b) => (b[1] as number)-(a[1] as number))[0]?.[0] || "-";
                  const percentage = ((r.count / (analytics?.total || 1)) * 100).toFixed(1);
                  return (
                    <tr 
                      key={r.name} 
                      onClick={() => setSelectedReader(r.name)}
                      className={`cursor-pointer transition hover:bg-blue-50/30 ${selectedReader === r.name ? 'bg-blue-50/50' : ''}`}
                    >
                      <td className="px-8 py-5 text-xs font-black text-gray-300 italic">{idx + 1}</td>
                      <td className="px-6 py-5">
                        <div className="text-xs font-black text-gray-800 uppercase tracking-tight">{r.name}</div>
                      </td>
                      <td className="px-6 py-5 text-center">
                        <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-lg font-black text-xs">{r.count}</span>
                      </td>
                      <td className="px-6 py-5 text-center text-[10px] font-bold text-gray-400">{percentage}%</td>
                      <td className="px-6 py-5 text-right text-[10px] font-black text-gray-500 uppercase truncate max-w-[150px]">{topReason}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Global Chart: Top Categories */}
        <div className="bg-white p-10 rounded-[40px] shadow-sm border border-gray-100 flex flex-col h-full">
           <h3 className="text-sm font-black uppercase tracking-tight text-gray-800 mb-8">Arsyet Kryesore (Total)</h3>
           <div className="flex-1 min-h-[300px]">
             {analytics && (
               <Bar 
                data={{
                  labels: Object.keys(analytics.totalTypes).slice(0, 10),
                  datasets: [{
                    label: 'Ankesa',
                    data: Object.values(analytics.totalTypes).slice(0, 10),
                    backgroundColor: '#1d4ed8',
                    borderRadius: 12
                  }]
                }}
                options={{
                  indexAxis: 'y',
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { font: { size: 9, weight: 'bold' } } },
                    y: { ticks: { font: { size: 8, weight: 'bold' } } }
                  }
                }}
               />
             )}
           </div>
           <div className="mt-8 pt-8 border-t space-y-3">
              {/* Fix: Added explicit type assertions for numeric comparison in sort */}
              {analytics && Object.entries(analytics.totalTypes).sort((a,b) => (b[1] as number)-(a[1] as number)).slice(0, 3).map(([label, count]) => (
                <div key={label} className="flex justify-between items-center">
                   <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest truncate mr-4">{label}</span>
                   <span className="text-[10px] font-black text-gray-800">{count}</span>
                </div>
              ))}
           </div>
        </div>
      </div>

      {/* Reader Drill-down Panel */}
      {selectedReader && currentReaderData && (
        <div className="bg-white p-10 md:p-14 rounded-[50px] shadow-2xl border-4 border-blue-700/5 animate-slideUp space-y-12">
           <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                 <div className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] mb-2">Detajet e Lexuesit</div>
                 <h2 className="text-4xl font-black text-gray-900 uppercase tracking-tighter italic">{selectedReader}</h2>
              </div>
              <button 
                onClick={() => setSelectedReader(null)}
                className="p-3 bg-gray-50 text-gray-400 hover:text-red-500 rounded-full transition"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              <div className="space-y-6">
                 <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b pb-3">Shpërndarja e Ankesave</h3>
                 <div className="h-64">
                    <Doughnut 
                      data={{
                        labels: Object.keys(currentReaderData.types),
                        datasets: [{
                          data: Object.values(currentReaderData.types),
                          backgroundColor: ['#1d4ed8', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe'],
                          borderWidth: 0
                        }]
                      }}
                      options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { size: 9, weight: 'bold' } } } } }}
                    />
                 </div>
              </div>

              <div className="space-y-6">
                 <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b pb-3">Statuset e Ankesave</h3>
                 <div className="space-y-3">
                    {Object.entries(currentReaderData.statuses).map(([status, count]) => (
                      <div key={status} className="flex justify-between items-center p-4 bg-gray-50 rounded-2xl">
                         <span className="text-[10px] font-black uppercase text-gray-600">{status}</span>
                         <span className={`px-3 py-1 rounded-lg text-[10px] font-black ${status === 'E hapur' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-700'}`}>{count}</span>
                      </div>
                    ))}
                 </div>
              </div>

              <div className="space-y-6">
                 <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b pb-3">Ankesat e Fundit</h3>
                 <div className="space-y-3">
                    {currentReaderData.lastComplaints.slice(-3).reverse().map(c => (
                      <div key={c.id} className="p-4 border rounded-2xl hover:border-blue-200 transition">
                         <div className="text-[10px] font-black text-gray-800 uppercase truncate">{c.consumer_name}</div>
                         <div className="flex justify-between items-center mt-2">
                            <span className="text-[8px] font-bold text-blue-600 uppercase tracking-tighter">{c.customer_code}</span>
                            <span className="text-[8px] font-black text-gray-300">{new Date(c.created_at).toLocaleDateString()}</span>
                         </div>
                      </div>
                    ))}
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

/* Added missing KPICard component */
const KPICard: React.FC<{ label: string, value: string | number, subValue?: string, color: string, icon: string }> = ({ label, value, subValue, color, icon }) => {
  const colors: any = {
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    red: 'bg-red-50 text-red-700 border-red-100',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-100'
  };
  return (
    <div className={`p-8 rounded-[32px] border ${colors[color]} text-center shadow-sm flex flex-col items-center justify-center`}>
       <div className="text-2xl mb-2">{icon}</div>
       <div className="text-[10px] font-black uppercase opacity-60 tracking-widest mb-1">{label}</div>
       <div className="text-2xl font-black tracking-tighter truncate w-full">{value}</div>
       {subValue && <div className="text-[9px] font-bold opacity-60 mt-1 uppercase">{subValue}</div>}
    </div>
  );
};

/* Added missing default export */
export default ComplaintAnalytics;
