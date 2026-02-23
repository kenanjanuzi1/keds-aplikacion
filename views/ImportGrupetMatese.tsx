
import React, { useState, useRef } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { db } from '../db';

interface ImportGrupetMateseProps {
  onFinish: () => void;
}

const HEADER_ALIASES: Record<string, string[]> = {
  "DMI": ["dmi", "tr", "kodi", "id", "consumer code", "kod", "nr_dmi"],
  "Grupi Tarifor": ["grupi tarifor", "grupi", "tarifa", "kategoria", "grupi_tarifor", "category", "gr tarifor", "tarifor", "gr. tarifor"],
  "Emertimi/TS": ["emertim/ts", "emertimi/ts", "emertimi_ts", "emertimts", "emri/ts", "emertimi", "emri", "konsumatori", "klienti", "name", "ts", "trafo"],
  "TS-Code": ["ts-code", "ts code", "tscode", "ts_code", "trafokodi", "trafo", "kod_trafo", "kod ts", "ts-kodi"],
  "Njehsori": ["njehsori", "njehsuesi", "nr njehsorit", "meter", "meter_no", "numri njehsorit", "njohësi", "njehsor"],
  "Konstantja": ["konstantja", "konstanta", "factor", "konst", "multiplikatori"],
  "Fuqia/TS": ["fuqia/ts", "fuqiats", "fuqia", "fuqia_ts", "power"]
};

const ImportGrupetMatese: React.FC<ImportGrupetMateseProps> = ({ onFinish }) => {
  const [step, setStep] = useState<'UPLOAD' | 'IMPORTING' | 'REPORT'>('UPLOAD');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stats, setStats] = useState({ current: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalize = (text: string) => 
    String(text || '')
      .toLowerCase()
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9/-]/g, "");

  const createHeaderLookup = (rawKeys: string[]) => {
    const lookup: Record<string, string> = {};
    rawKeys.forEach(rk => {
      const normRaw = normalize(rk);
      let foundCanonical = rk;
      for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
        if (normalize(canonical) === normRaw || aliases.some(a => normalize(a) === normRaw)) {
          foundCanonical = canonical;
          break;
        }
      }
      lookup[rk] = foundCanonical;
    });
    return lookup;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsAnalyzing(true);
    const fileExt = file.name.split('.').pop()?.toLowerCase();

    try {
      if (fileExt === 'csv') {
        await processCsvStreaming(file);
      } else if (fileExt === 'xlsx' || fileExt === 'xls') {
        await processExcel(file);
      } else {
        alert("Format i pambështetur. Përdorni CSV ose Excel (.xlsx, .xls).");
        setIsAnalyzing(false);
      }
    } catch (err) {
      console.error("Import Error:", err);
      alert("Gabim gjatë importit të skedarit.");
      setStep('UPLOAD');
      setIsAnalyzing(false);
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const processCsvStreaming = (file: File) => {
    return new Promise<void>((resolve) => {
      setStep('IMPORTING');
      let count = 0;
      let batch: any[] = [];
      const BATCH_SIZE = 3000;
      let headerLookup: Record<string, string> | null = null;
      let rawKeys: string[] = [];

      db.grupet_matese.clear().then(() => {
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          step: async (results, parser) => {
            const row = results.data as any;
            if (!headerLookup) {
              rawKeys = Object.keys(row);
              headerLookup = createHeaderLookup(rawKeys);
            }
            const mappedRow: any = {};
            for (const rk of rawKeys) {
              mappedRow[headerLookup[rk]] = String(row[rk] || '').trim();
            }
            const valuesString = Object.values(mappedRow).map(v => String(v).toLowerCase()).join(' ');
            const keywords = Array.from(new Set(valuesString.split(/[\s,./\-_]+/).filter(w => w.length > 1)));
            batch.push({
              njehsori: mappedRow["Njehsori"] || '',
              tsCode: mappedRow["TS-Code"] || '',
              emri: mappedRow["Emertimi/TS"] || '',
              isCompleted: 0,
              data: row, 
              mappedData: mappedRow,
              keywords: keywords
            });
            count++;
            if (batch.length >= BATCH_SIZE) {
              parser.pause();
              await db.grupet_matese.bulkAdd(batch);
              setStats({ current: count });
              batch = [];
              parser.resume();
            }
          },
          complete: async () => {
            if (batch.length > 0) await db.grupet_matese.bulkAdd(batch);
            setStep('REPORT');
            setIsAnalyzing(false);
            resolve();
          }
        });
      });
    });
  };

  const processExcel = (file: File) => {
    return new Promise<void>((resolve) => {
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        
        let combinedData: any[] = [];
        
        // Iterojmë nëpër të gjitha faqet (Mitrovica, Vushtrria, Skenderaj etj.)
        wb.SheetNames.forEach(sheetName => {
          const ws = wb.Sheets[sheetName];
          const jsonData: any[] = XLSX.utils.sheet_to_json(ws);
          if (jsonData.length > 0) {
            combinedData = [...combinedData, ...jsonData];
          }
        });
        
        if (combinedData.length === 0) {
          alert("Skedari është i zbrazët.");
          setStep('UPLOAD');
          setIsAnalyzing(false);
          resolve();
          return;
        }

        setStep('IMPORTING');
        await db.grupet_matese.clear();
        
        const BATCH_SIZE = 3000;
        let count = 0;
        
        for (let i = 0; i < combinedData.length; i += BATCH_SIZE) {
          const batchRows = combinedData.slice(i, i + BATCH_SIZE);
          
          const processedBatch = batchRows.map(row => {
            const rawKeys = Object.keys(row);
            const headerLookup = createHeaderLookup(rawKeys);
            const mappedRow: any = {};
            for (const rk of rawKeys) {
              mappedRow[headerLookup[rk]] = String(row[rk] || '').trim();
            }
            const valuesString = Object.values(mappedRow).map(v => String(v).toLowerCase()).join(' ');
            const keywords = Array.from(new Set(valuesString.split(/[\s,./\-_]+/).filter(w => w.length > 1)));
            
            return {
              njehsori: mappedRow["Njehsori"] || '',
              tsCode: mappedRow["TS-Code"] || '',
              emri: mappedRow["Emertimi/TS"] || '',
              isCompleted: 0,
              data: row,
              mappedData: mappedRow,
              keywords: keywords
            };
          });

          await db.grupet_matese.bulkAdd(processedBatch);
          count += processedBatch.length;
          setProgress(Math.round((count / combinedData.length) * 100));
          setStats({ current: count });
          await new Promise(r => setTimeout(r, 0));
        }
        setStep('REPORT');
        setIsAnalyzing(false);
        resolve();
      };
      reader.readAsBinaryString(file);
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-10 animate-fadeIn px-4">
      <div className="text-center">
        <h1 className="text-3xl font-black text-gray-800 uppercase tracking-tighter italic">Importo Grupet Matëse</h1>
        <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mt-2 opacity-60">
          Sistemi do të lexojë automatikisht të gjitha faqet (Mitrovica, Vushtrria, Skenderaj)
        </p>
      </div>

      {step === 'UPLOAD' && (
        <div className="bg-white p-8 md:p-16 border-4 border-dashed border-gray-100 flex flex-col items-center justify-center space-y-8 shadow-sm rounded-none">
          <div className="bg-gray-50 w-24 h-24 flex items-center justify-center border border-gray-100">
            {isAnalyzing ? (
              <div className="w-10 h-10 border-4 border-blue-700 border-t-transparent animate-spin"></div>
            ) : (
              <svg className="w-12 h-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
            )}
          </div>
          <div className="text-center space-y-4">
            <h3 className="text-sm font-black uppercase tracking-widest text-gray-800">Zgjidhni skedarin Excel me shumë sheet-a</h3>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest max-w-xs mx-auto italic">Të gjitha faqet e skedarit do të bashkohen automatikisht në listën kryesore.</p>
          </div>
          <button 
            disabled={isAnalyzing}
            onClick={() => fileInputRef.current?.click()}
            className="bg-blue-700 text-white px-10 py-5 rounded-none font-black uppercase text-xs tracking-[0.2em] shadow-2xl hover:bg-blue-800 active:scale-95 transition-all"
          >
            {isAnalyzing ? 'Duke analizuar...' : 'ZGJIDH SKEDARIN'}
          </button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileSelect} />
        </div>
      )}

      {step === 'IMPORTING' && (
        <div className="bg-white p-12 md:p-20 text-center space-y-8 border border-gray-100 shadow-sm">
          <div className="text-xl font-black uppercase tracking-tighter text-blue-700 animate-pulse">Duke bashkuar faqet dhe duke ngarkuar...</div>
          <div className="w-full bg-gray-100 h-6 rounded-none overflow-hidden shadow-inner border border-gray-200">
            <div className="bg-blue-700 h-full transition-all" style={{ width: `${progress || 0}%` }}></div>
          </div>
          <div className="flex justify-between text-[11px] font-black uppercase tracking-widest text-gray-400">
            <span>Totali i rreshtave: {stats.current.toLocaleString()}</span>
            <span>{progress}%</span>
          </div>
        </div>
      )}

      {step === 'REPORT' && (
        <div className="bg-white p-16 text-center space-y-8 border-4 border-green-50 shadow-2xl">
          <div className="bg-green-100 w-24 h-24 flex items-center justify-center mx-auto text-green-600 font-black text-4xl">✓</div>
          <h2 className="text-3xl font-black text-gray-900 uppercase tracking-tighter italic">Importi u krye me sukses!</h2>
          <div className="bg-gray-50 p-6 border border-gray-100">
            <div className="text-[10px] font-black uppercase tracking-widest text-gray-400">U ruajtën {stats.current.toLocaleString()} rreshta nga të gjitha faqet për punë offline.</div>
          </div>
          <button onClick={onFinish} className="w-full bg-gray-900 text-white py-6 rounded-none font-black uppercase text-xs hover:bg-black transition tracking-widest">Kthehu te Grupet</button>
        </div>
      )}
    </div>
  );
};

export default ImportGrupetMatese;
