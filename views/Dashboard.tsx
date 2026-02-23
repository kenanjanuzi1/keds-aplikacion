
import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { ViewMode, User } from '../types';
import KedsLogo from '../components/KedsLogo';

interface DashboardProps {
  onNavigate: (view: ViewMode) => void;
  currentUser: User;
}

const Dashboard: React.FC<DashboardProps> = ({ onNavigate, currentUser }) => {
  const [stats, setStats] = useState({ 
    total: 0, 
    activeComplaints: 0,
    extraCount: 0
  });

  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const data = await api.dashboard.getStats();
        setStats(data);
      } catch (err) {
        console.error("Failed to load dashboard stats", err);
      }
    };
    loadStats();
    // Optional: Set interval to refresh stats
    const interval = setInterval(loadStats, 60000);
    return () => clearInterval(interval);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Gabim gjatë aktivizimit të Full Screen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn max-w-[1400px] mx-auto pb-20 px-2 md:px-0">
      <div className="relative overflow-hidden bg-white border border-gray-200 rounded-none p-8 md:p-14 text-gray-800 shadow-xl">
        <div className="absolute top-0 right-0 p-10 opacity-5 hidden lg:block">
           <KedsLogo className="h-48" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="space-y-4 text-center md:text-left">
            <div className="flex justify-center md:justify-start mb-6">
               <KedsLogo className="h-12 md:h-14" />
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight uppercase leading-none text-blue-900">
              Sistemi i Menaxhimit <br/><span className="text-red-600 font-medium italic">në Terren</span>
            </h1>
            <p className="text-gray-400 text-lg font-medium mt-4">
              Mirëseerdhët, <span className="text-blue-700 font-bold">{currentUser.firstName} {currentUser.lastName}</span>
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-4 pt-6">
              <button onClick={() => onNavigate(ViewMode.LIST)} className="bg-blue-900 text-white px-8 py-4 font-bold text-xs uppercase tracking-widest shadow-xl hover:bg-blue-800 transition">Hap Konsumatorët</button>
              <button 
                onClick={toggleFullScreen} 
                className="bg-white text-blue-900 border border-blue-900 px-8 py-4 font-bold text-xs uppercase tracking-widest hover:bg-gray-50 transition flex items-center gap-3"
              >
                {isFullscreen ? "Mbyll Full Screen" : "Aktivizo Full Screen"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard title="Konsumatorë" value={stats.total.toLocaleString()} icon="👥" />
        <StatCard title="Ankesat" value={stats.activeComplaints.toString()} icon="⚠️" />
        <StatCard title="Lista Shtesë" value={stats.extraCount.toLocaleString()} icon="📂" />
        <button onClick={toggleFullScreen} className="bg-white p-8 rounded-none shadow-sm border border-gray-100 text-center hover:bg-blue-50 transition group flex flex-col items-center justify-center">
          <div className="text-4xl mb-4">🖥️</div>
          <div className="text-[10px] font-bold text-blue-900 uppercase tracking-widest">Full Screen Mode</div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-8 border border-gray-100">
             <h2 className="text-xl font-bold text-gray-800 uppercase tracking-tight mb-8 border-b pb-4">Veglat e Punës</h2>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <QuickToolBtn label="Kalkulatori" desc="Llogarit konsumin" icon="🧮" onClick={() => onNavigate(ViewMode.CALCULATOR)} />
                <QuickToolBtn label="Fatura 2026" desc="Llogarit faturat e reja" icon="🧾" onClick={() => onNavigate(ViewMode.INVOICE_2026)} />
                <QuickToolBtn label="Grupet Matëse" desc="Menaxhimi i trafove" icon="⚡" onClick={() => onNavigate(ViewMode.GRUPET_MATESE)} />
                <QuickToolBtn label="Raportimet" desc="Raportet në terren" icon="📝" onClick={() => onNavigate(ViewMode.REPORTS)} />
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ title: string, value: string, icon: string }> = ({ title, value, icon }) => (
  <div className="bg-white p-8 border border-gray-100 text-center flex flex-col items-center justify-center">
    <div className="text-4xl mb-4">{icon}</div>
    <div className="text-3xl font-bold text-gray-800 tracking-tight">{value}</div>
    <div className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mt-1">{title}</div>
  </div>
);

const QuickToolBtn: React.FC<{ label: string, desc: string, icon: string, onClick: () => void }> = ({ label, desc, icon, onClick }) => (
  <button onClick={onClick} className="flex items-center gap-6 p-6 border border-gray-50 text-left hover:bg-gray-50 transition group">
    <div className="text-3xl grayscale group-hover:grayscale-0 transition-all">{icon}</div>
    <div>
      <div className="text-sm font-bold uppercase text-gray-800 leading-none mb-1">{label}</div>
      <div className="text-[10px] text-gray-400 font-medium uppercase tracking-widest">{desc}</div>
    </div>
  </button>
);

export default Dashboard;
