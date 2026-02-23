
import React, { useState, useEffect, useMemo } from 'react';
import { Complaint, User, Consumer } from '../types';
import { db } from '../db';
import { generateConsumerPDF } from '../utils/pdfExport';
import { useLiveQuery } from 'dexie-react-hooks';
import ConsumerProfilePanel from '../components/ConsumerProfilePanel';

interface PrintPreviewProps {
  complaint: Complaint;
  onClose: () => void;
  currentUser: User;
}

const PrintPreview: React.FC<PrintPreviewProps> = ({ complaint: initialComplaint, onClose, currentUser }) => {
  const [complaint, setComplaint] = useState<Complaint>(initialComplaint);
  const [isEditing, setIsEditing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const liveConsumer = useLiveQuery(() => db.consumers.get(complaint.customer_code), [complaint.customer_code]);
  
  const displayConsumer = useMemo((): Partial<Consumer> => {
    if (liveConsumer) return liveConsumer;
    return complaint.consumerSnapshot || {};
  }, [complaint.consumerSnapshot, liveConsumer]);

  const canEdit = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EDIT_COMPLAINTS');
  const canExport = currentUser.role === 'ADMIN' || currentUser.permissions?.includes('CAN_EXPORT');

  const [editType, setEditType] = useState(complaint.complaint_type);
  const [editStatus, setEditStatus] = useState(complaint.status);
  const [editComment, setEditComment] = useState(complaint.comment);

  useEffect(() => {
    const cleanup = () => document.body.classList.remove("PRINT_MODE");
    window.addEventListener("afterprint", cleanup);
    return () => window.removeEventListener("afterprint", cleanup);
  }, []);

  const handlePrint = () => {
    if (!canExport || isEditing) return;
    document.body.classList.add("PRINT_MODE");
    setTimeout(() => { window.print(); }, 200);
  };

  const handleDownloadPDF = async () => {
    if (!canExport || isGenerating || isEditing) return;
    setIsGenerating(true);
    
    // DEBUG DETYRUES
    console.log("COMPLAINT PAYLOAD FOR PDF:", complaint);

    try {
      const fileName = `Ankesa_${complaint.customer_code}_${new Date().getTime()}`;
      
      // Normalizimi i fushës së arsyes me fallbacks
      const complaintReason =
        complaint.complaint_type ??
        (complaint as any).llojiAnkeses ??
        (complaint as any).arsyeja ??
        (complaint as any).arsyejaAnkeses ??
        (complaint as any).ankesaType ??
        (complaint as any).reason ??
        (complaint as any).complaint_reason ??
        (complaint as any).complaintReason ??
        "Nuk është zgjedhur";

      await generateConsumerPDF(
        "Ankesë Zyrtare", 
        displayConsumer, 
        complaint.comment, 
        fileName, 
        "ARSYEJA E ANKESËS", 
        complaintReason
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!canEdit) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const userDisplayName = currentUser.firstName && currentUser.lastName ? `${currentUser.firstName} ${currentUser.lastName}` : "Përdorues";
      const updates: Partial<Complaint> = {
        complaint_type: editType,
        status: editStatus,
        comment: editComment,
        updated_at: now,
        updatedByName: currentUser.email === "kenanjanuzi1@gmail.com" ? "Nga Admini" : userDisplayName,
        updatedByEmail: currentUser.email,
        updatedAt: now
      };
      if (complaint.id) {
        await db.complaints.update(complaint.id, updates);
        setComplaint({ ...complaint, ...updates });
        setIsEditing(false);
      }
    } catch (err) {
      alert("Gabim gjatë ruajtjes.");
    } finally {
      setIsSaving(false);
    }
  };

  const getActorLabel = (name?: string, email?: string) => {
    if (email === "kenanjanuzi1@gmail.com") return "Administratori i Sistemit";
    if (name && name.trim() && !name.includes('@')) return name.trim();
    return email || "Përdorues i autorizuar";
  };

  return (
    <div className="fixed inset-0 bg-gray-900/95 z-[100] flex flex-col overflow-hidden animate-fadeIn rounded-none print-container">
      <div className="bg-white border-b p-4 flex justify-between items-center no-print flex-shrink-0">
        <h2 className="text-sm font-black uppercase tracking-widest text-gray-800">Detajet e Ankesës</h2>
        <button onClick={onClose} className="p-2 hover:bg-gray-100 text-gray-600 rounded-none">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      <div className="bg-white p-4 shadow-md no-print border-b z-10 flex-shrink-0">
        <div className="max-w-[210mm] mx-auto flex flex-col sm:flex-row items-center gap-2">
          {!isEditing ? (
            <>
              {canEdit && <button onClick={() => setIsEditing(true)} className="w-full sm:flex-1 bg-orange-50 text-orange-600 px-6 py-3.5 rounded-none text-[11px] font-black uppercase border border-orange-100 shadow-sm">Ndrysho</button>}
              {canExport && (
                <>
                  <button onClick={handlePrint} className="w-full sm:flex-1 bg-gray-100 text-gray-700 px-6 py-3.5 rounded-none text-[11px] font-black uppercase border border-gray-200">Printo</button>
                  <button onClick={handleDownloadPDF} disabled={isGenerating} className="w-full sm:flex-1 bg-blue-700 text-white px-8 py-3.5 rounded-none text-[11px] font-black uppercase shadow-lg active:scale-95 transition">{isGenerating ? "gjenerimi..." : "Shkarko PDF"}</button>
                </>
              )}
            </>
          ) : (
            <>
              <button onClick={() => setIsEditing(false)} className="w-full sm:flex-1 text-gray-500 bg-gray-50 px-6 py-3.5 rounded-none text-[11px] font-black uppercase border">Anulo</button>
              <button onClick={handleSaveEdit} disabled={isSaving} className="w-full sm:flex-1 bg-green-600 text-white px-8 py-3.5 rounded-none text-[11px] font-black uppercase shadow-lg active:scale-95 transition">Ruaj Ndryshimet</button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-gray-100 custom-scrollbar">
        <div className="flex justify-center p-2 md:p-8 pb-32">
          {isEditing ? (
            <div className="bg-white p-6 md:p-12 w-full max-w-2xl shadow-2xl space-y-6 animate-slideUp">
              <h3 className="text-lg font-black text-gray-800 uppercase tracking-tight border-b-2 border-black pb-4">Redaktimi i Ankesës</h3>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Lloji i Ankesës</label>
                  <input className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border border-gray-200" value={editType} onChange={(e) => setEditType(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-400 uppercase">Statusi</label>
                  <select className="w-full p-4 bg-gray-50 rounded-none font-black text-xs border border-gray-200" value={editStatus} onChange={(e) => setEditStatus(e.target.value as any)}>
                    <option value="E hapur">E hapur</option>
                    <option value="Në proces">Në proces</option>
                    <option value="E mbyllur">E mbyllur</option>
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
              <div className="flex-shrink-0 p-4 md:p-10 pb-0">
                <div className="mb-4 border-b-4 border-blue-700 pb-4">
                   <h1 className="text-3xl font-black uppercase text-blue-800">DOKUMENT ZYRTAR: ANKESË</h1>
                   <div className="text-[10px] font-bold text-gray-500 mt-1">KEDS WORK APP - MODULI I ANKESAVE</div>
                </div>
                <ConsumerProfilePanel consumer={displayConsumer} isPrintMode />
              </div>

              <div className="p-4 md:p-10 pt-4 space-y-8 flex-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-6 border border-gray-200 print:bg-white">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">ARSYEJA E ANKESËS:</span>
                    <div className="text-[15px] font-black text-black uppercase underline decoration-blue-500 decoration-2 underline-offset-4">
                      {complaint.complaint_type || "ANKESË E REGJISTRUAR"}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">STATUSI AKTUAL:</span>
                    <div className="pt-1">
                      <span className={`px-4 py-1.5 text-[10px] font-black uppercase inline-block border-2 ${complaint.status === 'E hapur' ? 'bg-red-50 text-red-600 border-red-600' : 'bg-blue-50 text-blue-700 border-blue-700'}`}>
                        {complaint.status}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">PRIORITETI:</span>
                    <div className="text-xs font-black text-black uppercase">{complaint.priority}</div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">DATA E REGJISTRIMIT:</span>
                    <div className="text-xs font-black text-black">{new Date(complaint.created_at).toLocaleString('sq-AL')}</div>
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">KOMENTI DHE PËRSHKRIMI I DETAJUAR:</span>
                  <div className="bg-white p-6 border-2 border-black min-h-[150px] md:min-h-[200px] text-[13px] leading-relaxed text-black italic break-words whitespace-pre-wrap shadow-inner font-bold">
                    {complaint.comment || "Nuk ka koment shtesë."}
                  </div>
                </div>

                <div className="hidden print:grid grid-cols-2 gap-20 pt-16">
                   <div className="border-t border-black pt-4">
                      <div className="text-[10px] font-black uppercase text-gray-400">PUNËTORI I TERRENIT:</div>
                      <div className="text-[12px] font-black uppercase text-black mt-2">{getActorLabel(complaint.createdByName, complaint.createdByEmail)}</div>
                   </div>
                   <div className="border-t border-black pt-4">
                      <div className="text-[10px] font-black uppercase text-gray-400">PALA (KONSUMATORI):</div>
                      <div className="text-[12px] font-black uppercase text-black mt-2 italic">{displayConsumer.emri}</div>
                   </div>
                </div>
              </div>

              <div className="mt-auto p-6 md:p-10 pt-8 border-t border-gray-100 space-y-2 opacity-70 no-print-background">
                <div className="text-[9px] font-black uppercase tracking-widest text-gray-500 break-words">
                  Gjeneruar nga: {getActorLabel(complaint.createdByName, complaint.createdByEmail)} | Identifikuesi: {complaint.createdByEmail}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PrintPreview;
