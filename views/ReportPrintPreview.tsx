
import React, { useState, useEffect, useMemo } from 'react';
import { FieldReport, User, Consumer } from '../types';
import { db } from '../db';
import { generateConsumerPDF } from '../utils/pdfExport';
import { useLiveQuery } from 'dexie-react-hooks';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

interface ReportPrintPreviewProps {
  report: FieldReport;
  onClose: () => void;
  currentUser: User;
}

const REPORT_TYPES_LIST = [
  "Njehsori defekt",
  "Njehsori nuk lexohet",
  "Pala nuk lejon lexim",
  "Permiresim gjendje",
  "Rilexim (gabim gjate leximit)",
  "Dallon nr i njehsorit",
  "Ndrrim trafokodi",
  "Ndrrim njehsori",
  "Kalibrim(njehsori per kalibrim)",
  "Sugjerim per zhvendosje te njehsorit jashte",
  "T1/T2 nuk punon",
  "Ora e kohes se njehsorit eshte gabim",
  "Pa qasje pa hargjim",
  "Pa qasje me hargjim",
  "Pa qasje rilexim"
];

const ReportPrintPreview: React.FC<ReportPrintPreviewProps> = ({ report: initialReport, onClose, currentUser }) => {
  const [report, setReport] = useState<FieldReport>(initialReport);
  const [isEditing, setIsEditing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Marrim të dhënat live nga databaza kryesore bazuar në DMI
  const liveConsumer = useLiveQuery(() => db.consumers.get(report.customer_code), [report.customer_code]);

  // Prioriteti: 1. Të dhënat live (Full Data), 2. Snapshot-i i ruajtur
  const displayConsumer = useMemo((): Partial<Consumer> => {
    if (liveConsumer) return liveConsumer;
    return report.consumerSnapshot || {};
  }, [report.consumerSnapshot, liveConsumer]);

  const canEdit = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EDIT_REPORTS');
  const canExport = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EXPORT');

  const [editType, setEditType] = useState(report.report_type);
  const [editComment, setEditComment] = useState(report.comment);

  useEffect(() => {
    const cleanup = () => document.body.classList.remove("PRINT_MODE");
    window.addEventListener("afterprint", cleanup);
    return () => window.removeEventListener("afterprint", cleanup);
  }, []);

  const handlePrint = () => {
    if (!canExport || isEditing) return;
    document.body.classList.add("PRINT_MODE");
    setTimeout(() => { window.print(); }, 150);
  };

  const handleDownloadPDF = async () => {
    if (!canExport || isGenerating || isEditing) return;
    setIsGenerating(true);
    try {
      const fileName = `Raporti_${report.customer_code}_${new Date().getTime()}`;
      // Përdorim displayConsumer (me të gjitha fushat) për PDF
      await generateConsumerPDF("Raport Zyrtar i Terrenit", displayConsumer, report.comment, fileName);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!canEdit) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const updates: Partial<FieldReport> = {
        report_type: editType,
        comment: editComment,
        updatedAt: now
      };
      if (report.id) {
        await db.reports.update(report.id, updates);
        setReport({ ...report, ...updates });
        setIsEditing(false);
      }
    } catch (err) {
      alert("Gabim gjatë ruajtjes.");
    } finally {
      setIsSaving(false);
    }
  };

  const getActorLabel = (name?: string, email?: string) => {
    if (email === "kenanjanuzi1@gmail.com") return "Nga Admini";
    if (name && name.trim() && !name.includes('@')) return name.trim();
    return "Përdorues";
  };

  return (
    <div className="fixed inset-0 bg-gray-900/95 z-[100] flex flex-col overflow-hidden animate-fadeIn rounded-none">
      <div className="bg-white p-4 flex justify-between items-center shadow-2xl no-print relative z-10 rounded-none flex-shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-none transition text-gray-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
          <h2 className="text-sm font-black uppercase tracking-widest text-gray-800">Raport i Terrenit</h2>
        </div>
        <div className="flex items-center gap-2">
          {!isEditing ? (
            <>
              {canEdit && <button onClick={() => setIsEditing(true)} className="bg-orange-50 text-orange-600 px-6 py-4 rounded-none text-[11px] font-black uppercase">Ndrysho</button>}
              {canExport && (
                <>
                  <button onClick={handlePrint} className="bg-gray-100 text-gray-700 px-6 py-4 rounded-none text-[11px] font-black uppercase">Printo</button>
                  <button onClick={handleDownloadPDF} disabled={isGenerating} className="bg-blue-700 text-white px-8 py-4 rounded-none text-[11px] font-black uppercase shadow-xl">{isGenerating ? "Duke gjeneruar..." : "Shkarko PDF"}</button>
                </>
              )}
            </>
          ) : (
            <>
              <button onClick={() => setIsEditing(false)} className="text-gray-500 bg-gray-50 px-6 py-4 rounded-none text-[11px] font-black uppercase border">Anulo</button>
              <button onClick={handleSaveEdit} disabled={isSaving} className="bg-green-600 text-white px-8 py-4 rounded-none text-[11px] font-black uppercase shadow-lg active:scale-95 transition">{isSaving ? "Duke ruajtur..." : "Ruaj"}</button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-gray-100 custom-scrollbar">
        <div className="flex justify-center p-2 md:p-8 pb-32">
          {isEditing ? (
            <div className="bg-white p-6 md:p-12 w-full max-w-2xl shadow-2xl space-y-6 animate-slideUp">
              <h3 className="text-lg font-black text-gray-800 uppercase tracking-tight border-b-2 border-black pb-4">Redaktimi i Raportit</h3>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Lloji i Raportit</label>
                  <select className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border border-gray-200" value={editType} onChange={(e) => setEditType(e.target.value)}>
                    {REPORT_TYPES_LIST.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Komenti i detajuar</label>
                  <textarea className="w-full p-5 bg-gray-50 rounded-none h-48 font-bold text-xs border border-gray-200 resize-none" value={editComment} onChange={(e) => setEditComment(e.target.value)}></textarea>
                </div>
              </div>
            </div>
          ) : (
            <div id="print-area" className="bg-white shadow-2xl flex flex-col w-full max-w-[210mm] min-h-screen md:min-h-[297mm] rounded-none">
              {/* PANELI I PLOTË I KONSUMATORIT */}
              <div className="flex-shrink-0 p-4 md:p-10 pb-0">
                <ConsumerProfilePanel consumer={displayConsumer} isPrintMode />
              </div>

              <div className="p-4 md:p-10 pt-4 space-y-8 flex-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-6 border border-gray-200">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Lloji i Raportit:</span>
                    <div className="text-sm font-black text-gray-800 uppercase italic leading-tight">{report.report_type}</div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Data e Regjistrimit:</span>
                    <div className="text-xs font-black text-gray-800">{new Date(report.created_at).toLocaleString('sq-AL')}</div>
                  </div>
                </div>
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Përshkrimi / Komenti:</span>
                  <div className="bg-white p-6 border border-black min-h-[150px] md:min-h-[200px] text-sm leading-relaxed text-black italic break-words whitespace-normal shadow-inner">
                    {report.comment || "Nuk ka koment shtesë."}
                  </div>
                </div>
              </div>
              <div className="mt-auto p-6 md:p-10 pt-8 border-t border-gray-100 space-y-2 opacity-70 no-print-background">
                <div className="text-[9px] font-black uppercase tracking-widest text-gray-500 break-words">
                  Krijuar nga: {getActorLabel(report.createdByName, report.createdByEmail)} – {report.createdAt ? new Date(report.createdAt).toLocaleString('sq-AL') : '—'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReportPrintPreview;
