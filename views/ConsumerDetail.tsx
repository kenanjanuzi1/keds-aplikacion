
import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User, Consumer, Complaint } from '../types';
import { generateConsumerPDF } from '../utils/pdfExport';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

interface ConsumerDetailProps {
  dmi: string;
  onBack: () => void;
  currentUser: User;
}

const ConsumerDetail: React.FC<ConsumerDetailProps> = ({ dmi, onBack, currentUser }) => {
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [consumer, setConsumer] = useState<Consumer | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const consumerData = await api.consumers.get(dmi);
        if (consumerData) {
            setConsumer({ ...consumerData, ...(consumerData.extra_data || {}) });
        }
        
        const complaintsData = await api.complaints.getByConsumer(dmi);
        setComplaints(complaintsData);
      } catch (err) {
        console.error("Error fetching consumer details:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [dmi]);

  const canExport = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EXPORT');

  if (loading) return <div className="py-20 text-center font-black text-gray-300 animate-pulse uppercase tracking-widest text-xs">Duke hapur profilin...</div>;
  if (!consumer) return <div className="py-20 text-center font-black text-red-300 uppercase tracking-widest text-xs">Konsumatori nuk u gjet.</div>;

  const handlePrint = () => {
    if (!canExport) return;
    document.body.classList.add("PRINT_MODE");
    window.print();
    setTimeout(() => { document.body.classList.remove("PRINT_MODE"); }, 500);
  };

  const handleDownloadPDF = async () => {
    if (!canExport) return;
    setIsGeneratingPDF(true);
    const fileName = `Konsumatori_${consumer["DMI"] || consumer.dmi}_${new Date().getTime()}`;
    await generateConsumerPDF("Profili i Plotë i Konsumatorit", consumer, "Dokument zyrtar nga KEDS Work App.", fileName);
    setIsGeneratingPDF(false);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn pb-24 px-1 md:px-0 font-sans antialiased">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 no-print px-1">
        <button onClick={onBack} className="text-[11px] font-black text-gray-400 uppercase tracking-[0.2em] flex items-center gap-2 hover:text-blue-700 transition">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          Kthehu te lista
        </button>
        <div className="flex gap-2 w-full sm:w-auto">
          <button onClick={onBack} className="flex-1 sm:flex-none bg-white text-gray-500 border border-gray-200 px-6 py-3 rounded-none text-[10px] font-black uppercase tracking-widest shadow-sm">MBYLL</button>
          {canExport && (
            <>
              <button onClick={handlePrint} className="flex-1 sm:flex-none bg-gray-100 text-gray-700 px-6 py-3 rounded-none text-[10px] font-black uppercase tracking-widest border border-gray-200 shadow-sm">Printo</button>
              <button onClick={handleDownloadPDF} disabled={isGeneratingPDF} className="flex-1 sm:flex-none bg-blue-700 text-white px-8 py-3 rounded-none text-[10px] font-black uppercase tracking-widest shadow-lg hover:bg-blue-800 transition disabled:opacity-50">
                {isGeneratingPDF ? 'gjenerimi...' : 'Shkarko PDF'}
              </button>
            </>
          )}
        </div>
      </div>

      <div id="print-area" className="bg-white rounded-none shadow-xl border border-gray-200 overflow-hidden">
        <div className="bg-blue-600 p-8 md:p-14 text-white">
          <div className="flex flex-col md:flex-row justify-between items-start gap-6">
            <div className="space-y-6">
              <div className="text-[10px] font-black text-blue-200 uppercase tracking-[0.3em]">PROFILI I KONSUMATORIT</div>
              <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-none">{consumer["Konsumatori"] || consumer.emri || 'I panjohur'}</h1>
              <div className="flex flex-wrap items-center gap-3">
                <span className="bg-blue-700/50 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-blue-400/30">DMI: {consumer["DMI"] || consumer.dmi}</span>
                <span className="bg-blue-700/50 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest border border-blue-400/30">METER: {consumer["Njesori"] || consumer.nrNjehsorit || '—'}</span>
              </div>
            </div>
            <div className="md:text-right">
              <div className="text-[10px] font-black text-blue-200 uppercase tracking-widest mb-1 opacity-70">STATUSI AKTUAL</div>
              <div className="text-3xl font-black uppercase tracking-tight">{consumer["Rikthimi"] || consumer.statusi || 'AKTIV'}</div>
            </div>
          </div>
        </div>

        <div className="p-6 md:p-12">
          {/* Kalojmë objektin e pasuruar me kolonat e Excel në panel */}
          <ConsumerProfilePanel consumer={consumer} />
        </div>
      </div>

      <div className="bg-white p-8 md:p-12 rounded-none shadow-sm border border-gray-200 no-print mx-1">
        <div className="flex justify-between items-center mb-8 border-b pb-4">
          <h3 className="text-lg font-black text-gray-800 uppercase tracking-tight">Historiku i Ankesave</h3>
          <span className="bg-blue-50 text-blue-700 px-3 py-1 text-[10px] font-black rounded-none border border-blue-100">{complaints.length} ANKESA</span>
        </div>
        <div className="space-y-4">
          {complaints.map(c => (
            <div key={c.id} className="bg-gray-50 p-6 border border-gray-100">
              <div className="flex flex-col md:flex-row justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{new Date(c.created_at).toLocaleDateString('sq-AL')}</div>
                  <div className="text-[12px] font-black text-gray-900 uppercase tracking-tight">{c.complaint_type}</div>
                  <p className="text-[12px] text-gray-600 italic font-bold">"{c.comment}"</p>
                </div>
                <span className={`self-start px-4 py-1.5 text-[9px] font-black uppercase border ${c.status === 'E hapur' ? 'bg-red-50 text-red-600 border-red-600' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>{c.status}</span>
              </div>
            </div>
          ))}
          {complaints.length === 0 && <div className="py-16 text-center border-2 border-dashed border-gray-100 text-[10px] font-black text-gray-300 uppercase italic tracking-[0.2em]">Nuk ka asnjë ankesë të regjistruar</div>}
        </div>
      </div>
    </div>
  );
};

export default ConsumerDetail;
