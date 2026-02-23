
import React, { useState, useRef } from 'react';
import Papa from 'papaparse';
import { api } from '../services/api';
import { Consumer } from '../types';
import { sanitizeHeaders, getDuplicateHeaders } from '../utils/headerSanitizer';

interface ImportDataProps {
  onFinish: () => void;
}

interface ColumnMapping {
  dmi: string; emri: string; adresa: string; grupiTarifor: string; tsCode: string;
  shtegu: string; t1Paraprake: string; t1Tanishme: string; t2Paraprake: string;
  t2Tanishme: string; latitude: string; longitude: string; faturaFundit: string;
  caseCode: string; dataLeximit: string; statusi: string; nrNjehsorit: string;
  tipiNjehsorit: string; menyraLeximit: string; lexuesi: string; inkasanti: string;
}

export const ImportData: React.FC<ImportDataProps> = ({ onFinish }) => {
  const [step, setStep] = useState<'UPLOAD' | 'MAP' | 'IMPORTING' | 'REPORT'>('UPLOAD');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stats, setStats] = useState({ current: 0, total: 0 });
  const [duplicateError, setDuplicateError] = useState<string[]>([]);
  
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    dmi: '', emri: '', adresa: '', grupiTarifor: '', tsCode: '', shtegu: '',
    t1Paraprake: '', t1Tanishme: '', t2Paraprake: '', t2Tanishme: '',
    latitude: '', longitude: '', faturaFundit: '', caseCode: '', dataLeximit: '',
    statusi: '', nrNjehsorit: '', tipiNjehsorit: '', menyraLeximit: '',
    lexuesi: '', inkasanti: ''
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizeHeader = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]/g, '');

  const aliases: Record<keyof ColumnMapping, string[]> = {
    dmi: ["dmi", "kodi"],
    emri: ["konsumatori", "emri", "emrikonsumatorit", "consumername"],
    adresa: ["adresa", "address"],
    grupiTarifor: ["grupi tarifor", "grupi", "kategoria"],
    tsCode: ["ts-code", "tscode", "ts_code"],
    shtegu: ["shtegu", "route"],
    t1Paraprake: ["t1-paraprake", "t1_p"],
    t1Tanishme: ["t1-tanishm", "t1-tanishme", "t1_t"],
    t2Paraprake: ["t2-paraprake", "t2_p"],
    t2Tanishme: ["t2-tanishme", "t2_t"],
    latitude: ["kordinatat", "latitude", "lat"],
    longitude: ["unnamed: 11", "longitude", "lng", "kordinata2"],
    faturaFundit: ["fatura e fundit", "faturafundit"],
    caseCode: ["cas code", "case code", "casecode", "cascode"],
    dataLeximit: ["dita e leximit", "dataleximit", "data"],
    statusi: ["statusi", "status"],
    nrNjehsorit: ["njehsori", "numrinjehsorit", "meterno"],
    tipiNjehsorit: ["tipi i njehsorit", "tipinjehsorit", "metertype"],
    menyraLeximit: ["menyra e leximit", "menyraleximit", "method"],
    lexuesi: ["lexuesi", "reader"],
    inkasanti: ["inkasanti", "collector", "inkasant"]
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAnalyzing(true);
    setRawFile(file);
    setDuplicateError([]);

    Papa.parse(file, {
      header: true,
      preview: 1,
      complete: (results) => {
        const headers = results.meta.fields || [];
        const sanitized = sanitizeHeaders(headers);
        const duplicates = getDuplicateHeaders(sanitized);

        if (duplicates.length > 0) {
          setDuplicateError(duplicates);
          setIsAnalyzing(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
          return;
        }

        setCsvHeaders(sanitized);
        const newMapping: any = {};
        sanitized.forEach(h => {
          const norm = normalizeHeader(h);
          Object.entries(aliases).forEach(([key, list]) => {
            if (!newMapping[key] && list.map(normalizeHeader).includes(norm)) {
              newMapping[key] = h;
            }
          });
        });
        setMapping(prev => ({ ...prev, ...newMapping }));
        setStep('MAP');
        setIsAnalyzing(false);
      }
    });
  };

  const startImport = async () => {
    if (!rawFile || !mapping.dmi) return alert("DMI kërkohet për import.");
    
    setStep('IMPORTING');
    
    try {
      await api.consumers.clear();
    } catch (err) {
      console.error("[Import] Failed to clear database", err);
      // alert("Gabim kritik gjatë pastrimit të databazës.");
      // setStep('MAP');
      // return;
    }

    let processed = 0;
    let batch: Consumer[] = [];
    const BATCH_SIZE = 500;

    Papa.parse(rawFile, {
      header: true,
      skipEmptyLines: true,
      step: async (results, parser) => {
        const row = results.data as any;
        const dmiValue = String(row[mapping.dmi] || '').trim();
        if (!dmiValue) return;

        // Ruajmë të dhënat origjinale EXACT si në rreshtin e fajllit
        const rawRowData: any = { ...row };

        batch.push({
          dmi: dmiValue,
          emri: row[mapping.emri],
          adresa: row[mapping.adresa],
          grupiTarifor: row[mapping.grupiTarifor],
          tsCode: row[mapping.tsCode],
          shtegu: row[mapping.shtegu],
          t1Paraprake: row[mapping.t1Paraprake],
          t1Tanishme: row[mapping.t1Tanishme],
          t2Paraprake: row[mapping.t2Paraprake],
          t2Tanishme: row[mapping.t2Tanishme],
          latitude: row[mapping.latitude],
          longitude: row[mapping.longitude],
          faturaFundit: row[mapping.faturaFundit],
          caseCode: row[mapping.caseCode],
          dataLeximit: row[mapping.dataLeximit],
          statusi: row[mapping.statusi],
          nrNjehsorit: row[mapping.nrNjehsorit],
          tipiNjehsorit: row[mapping.tipiNjehsorit],
          menyraLeximit: row[mapping.menyraLeximit],
          lexuesi: row[mapping.lexuesi],
          inkasanti: row[mapping.inkasanti],
          extra_data: rawRowData // RUHEN HEADERAT EXACT
        });

        processed++;
        if (batch.length >= BATCH_SIZE) {
          parser.pause();
          try {
            await api.consumers.bulkImport(batch);
          } catch (err) {
            console.error("Batch import failed", err);
          }
          setStats({ current: processed, total: 0 });
          batch = [];
          parser.resume();
        }
      },
      complete: async () => {
        if (batch.length > 0) await api.consumers.bulkImport(batch);
        setStep('REPORT');
      },
      error: (err) => {
        console.error("CSV Parse Error", err);
        alert(`Gabim gjatë leximit: ${err.message}`);
        setStep('MAP');
      }
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 md:space-y-8 py-6 md:py-10 animate-fadeIn px-4">
      <div className="text-center">
        <h1 className="text-2xl md:text-3xl font-black text-gray-800 uppercase tracking-tighter">Importi i Dhënave</h1>
        <p className="text-gray-500 text-[10px] md:text-xs font-bold uppercase tracking-widest italic mt-2">Përpunimi i skedarit zyrtar (.csv)</p>
      </div>

      {duplicateError.length > 0 && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 md:p-6 animate-slideUp shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <svg className="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
            <h3 className="text-xs md:text-sm font-black text-red-800 uppercase">Gabim: Header-a të duplikuar</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {duplicateError.map(h => (
              <span key={h} className="bg-red-100 text-red-800 px-3 py-1 text-[9px] md:text-[10px] font-black uppercase rounded-none border border-red-200">{h}</span>
            ))}
          </div>
        </div>
      )}

      {step === 'UPLOAD' && (
        <div className="bg-white p-8 md:p-16 rounded-none border-4 border-dashed border-gray-100 flex flex-col items-center justify-center space-y-6 hover:border-blue-200 transition cursor-pointer shadow-sm group" onClick={() => fileInputRef.current?.click()}>
          <div className="bg-gray-50 w-16 h-16 md:w-20 md:h-20 rounded-none flex items-center justify-center group-hover:bg-blue-50 transition">
            {isAnalyzing ? (
               <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent animate-spin"></div>
            ) : (
               <svg className="w-8 h-8 md:w-10 md:h-10 text-gray-300 group-hover:text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
            )}
          </div>
          <span className="text-[9px] md:text-[10px] font-black uppercase text-gray-400 tracking-widest text-center">
            {isAnalyzing ? 'Duke analizuar strukturën...' : 'Klikoni këtu për të zgjedhur skedarin .csv'}
          </span>
          <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleFileSelect} disabled={isAnalyzing} />
        </div>
      )}

      {step === 'MAP' && (
        <div className="bg-white p-6 md:p-10 rounded-none shadow-sm border border-gray-100 space-y-8 animate-slideUp overflow-hidden">
          <div className="bg-red-50 p-4 border border-red-100 flex gap-3 items-center">
            <svg className="w-6 h-6 text-red-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            <span className="text-[10px] font-black uppercase text-red-800 leading-tight">VËREJTJE: Lista do të zëvendësohet me të dhënat e reja.</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {Object.keys(mapping).map(key => (
              <div key={key} className="space-y-1">
                <label className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest block">{key}</label>
                <select 
                  className="w-full p-3 bg-gray-50 rounded-none text-[10px] md:text-[11px] font-black outline-none border-none ring-1 ring-gray-100 focus:ring-blue-500/20"
                  value={(mapping as any)[key]}
                  onChange={(e) => setMapping({...mapping, [key]: e.target.value})}
                >
                  <option value="">-- Mungon --</option>
                  {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>
          <button onClick={startImport} className="w-full bg-blue-700 text-white py-5 md:py-6 rounded-none font-black shadow-xl uppercase tracking-widest text-[10px] md:text-xs hover:bg-blue-800 transition">Fillo Importimin</button>
        </div>
      )}

      {step === 'IMPORTING' && (
        <div className="bg-white p-12 md:p-20 rounded-none shadow-sm border border-gray-100 text-center space-y-6">
          <div className="animate-spin h-10 w-10 md:h-12 md:w-12 border-4 border-blue-600 border-t-transparent rounded-none mx-auto"></div>
          <div className="text-lg md:text-xl font-black uppercase tracking-tighter text-blue-700">Duke procesuar...</div>
          <div className="text-3xl md:text-4xl font-black text-blue-700">{stats.current.toLocaleString()}</div>
        </div>
      )}

      {step === 'REPORT' && (
        <div className="bg-white p-10 md:p-16 rounded-none shadow-sm border border-gray-100 text-center space-y-8">
          <div className="bg-green-100 w-16 h-16 md:w-20 md:h-20 rounded-none flex items-center justify-center mx-auto text-green-600 font-black text-2xl">✓</div>
          <h2 className="text-2xl md:text-3xl font-black text-gray-900 uppercase tracking-tighter">U Krye!</h2>
          <p className="text-[11px] font-black uppercase text-gray-500">U importuan {stats.current.toLocaleString()} konsumatorë.</p>
          <button onClick={onFinish} className="w-full bg-gray-900 text-white py-5 md:py-6 rounded-none font-black uppercase text-[10px] md:text-xs tracking-widest hover:bg-black transition">Vazhdo te Lista</button>
        </div>
      )}
    </div>
  );
};