
import React, { useState, useRef } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { api } from '../services/api';

interface ImportExtraDataProps {
  onFinish: () => void;
}

export const ImportExtraData: React.FC<ImportExtraDataProps> = ({ onFinish }) => {
  const [step, setStep] = useState<'UPLOAD' | 'IMPORTING' | 'REPORT'>('UPLOAD');
  const [progress, setProgress] = useState(0);
  const [stats, setStats] = useState({ current: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /**
   * Normalizimi identik me atë të profilit për të shmangur mismatch të çelësave.
   */
  const normalizeHeader = (header: string) => 
    String(header || '')
      .replace(/\u00A0/g, ' ') 
      .replace(/[\r\n]+/g, ' ') 
      .replace(/\s+/g, ' ')    
      .trim();

  const normalizeForKeywords = (text: string) => 
    String(text || '')
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  const generateKeywords = (data: any) => {
    const keys = Object.keys(data);
    const getVal = (possibleKeys: string[]) => {
      for (const pk of possibleKeys) {
        const found = keys.find(k => k.toLowerCase().trim() === pk.toLowerCase().trim());
        if (found) return data[found];
      }
      return '';
    };

    const dmi = normalizeForKeywords(getVal(["Dmi", "DMI", "Kodi"]));
    const emri = String(getVal(["Konsumatori", "Emri", "Klienti"]) || '').toLowerCase().trim();
    const njehsori = normalizeForKeywords(getVal(["Njehsori", "Meter"]));
    
    const words = new Set<string>();
    if (dmi) words.add(dmi);
    if (njehsori) words.add(njehsori);
    if (emri) {
      words.add(emri);
      const parts = emri.split(/\s+/);
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].length > 1) words.add(parts[i]);
      }
    }
    return Array.from(words);
  };

  const startProcessing = async (file: File) => {
    setIsProcessing(true);
    setStep('IMPORTING');
    
    const fileExt = file.name.split('.').pop()?.toLowerCase();
    try {
      await api.extraList.clear();
      if (fileExt === 'csv') {
        await processCsvStreaming(file);
      } else if (fileExt === 'xlsx' || fileExt === 'xls') {
        await processExcel(file);
      } else {
        alert("Format i pambështetur (.csv ose .xlsx)");
        setStep('UPLOAD');
        setIsProcessing(false);
      }
    } catch (err) {
      console.error(err);
      alert("Gabim gjatë importit.");
      setStep('UPLOAD');
      setIsProcessing(false);
    }
  };

  const processCsvStreaming = (file: File) => {
    return new Promise<void>((resolve, reject) => {
      let count = 0;
      let buffer: any[] = [];
      const BUFFER_SIZE = 3000;

      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        step: (results, parser) => {
          const row = results.data as any;
          const cleanRow: any = {};
          Object.keys(row).forEach(k => {
            const cleanK = normalizeHeader(k);
            cleanRow[cleanK] = row[k];
          });

          buffer.push({
            data: cleanRow,
            keywords: generateKeywords(cleanRow),
            // uploadedAt: new Date().toISOString() // Supabase handles created_at
          });

          count++;
          if (buffer.length >= BUFFER_SIZE) {
            parser.pause();
            api.extraList.bulkImport(buffer).then(() => {
              setStats({ current: count });
              buffer = [];
              parser.resume();
            }).catch(err => {
                console.error("Bulk import failed", err);
                parser.abort();
                reject(err);
            });
          }
        },
        complete: async () => {
          if (buffer.length > 0) await api.extraList.bulkImport(buffer);
          setStats({ current: count });
          setStep('REPORT');
          setIsProcessing(false);
          resolve();
        },
        error: (err) => { reject(err); }
      });
    });
  };

  const processExcel = (file: File) => {
    return new Promise<void>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const bstr = evt.target?.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const data: any[] = XLSX.utils.sheet_to_json(ws);
          
          let buffer: any[] = [];
          const CHUNK_SIZE = 2000;
          
          for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const cleanRow: any = {};
            Object.keys(row).forEach(k => {
              const cleanK = normalizeHeader(k);
              cleanRow[cleanK] = row[k];
            });

            buffer.push({
              data: cleanRow,
              keywords: generateKeywords(cleanRow),
              // uploadedAt: new Date().toISOString()
            });

            if (buffer.length >= CHUNK_SIZE) {
              await api.extraList.bulkImport(buffer);
              buffer = [];
              setProgress(Math.round((i / data.length) * 100));
              setStats({ current: i + 1 });
              await new Promise(r => setTimeout(r, 0));
            }
          }
          
          if (buffer.length > 0) await api.extraList.bulkImport(buffer);
          setStats({ current: data.length });
          setStep('REPORT');
          setIsProcessing(false);
          resolve();
        } catch (err) { reject(err); }
      };
      reader.readAsBinaryString(file);
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-10 animate-fadeIn px-4">
      <div className="text-center">
        <h1 className="text-3xl font-black text-gray-800 uppercase tracking-tighter italic">Importi i Listës Shtesë</h1>
        <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mt-2 opacity-60">Përpunimi i rreshtave me header-a të normalizuar</p>
      </div>

      <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && startProcessing(e.target.files[0])} />

      {step === 'UPLOAD' && (
        <div className="bg-white p-16 border-4 border-dashed border-gray-200 flex flex-col items-center justify-center space-y-8 cursor-pointer hover:border-blue-400 transition" onClick={() => !isProcessing && fileInputRef.current?.click()}>
          <div className="bg-blue-50 w-20 h-20 flex items-center justify-center rounded-full">
            <svg className="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
          </div>
          <div className="text-center font-black uppercase text-xs tracking-widest text-gray-400">Zgjidhni skedarin (.xlsx, .csv)</div>
        </div>
      )}

      {step === 'IMPORTING' && (
        <div className="bg-white p-20 text-center space-y-8 shadow-sm">
          <div className="text-xl font-black uppercase tracking-tighter text-blue-700 animate-pulse">Duke ngarkuar...</div>
          <div className="text-4xl font-black text-gray-900">{stats.current.toLocaleString()}</div>
        </div>
      )}

      {step === 'REPORT' && (
        <div className="bg-white p-16 text-center space-y-8 border-4 border-green-50 shadow-2xl">
          <div className="bg-green-100 w-20 h-20 flex items-center justify-center mx-auto text-green-600 font-black text-4xl rounded-full">✓</div>
          <h2 className="text-3xl font-black text-gray-900 uppercase tracking-tighter italic">U krye!</h2>
          <p className="text-sm font-bold text-gray-500 uppercase tracking-widest">U ruajtën {stats.current.toLocaleString()} rreshta.</p>
          <button onClick={onFinish} className="w-full bg-gray-900 text-white py-6 font-black uppercase text-xs tracking-widest hover:bg-black transition shadow-xl">Kthehu te Lista</button>
        </div>
      )}
    </div>
  );
};

export default ImportExtraData;
