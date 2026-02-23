
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../db';
import { Consumer } from '../types';
import { useLiveQuery } from 'dexie-react-hooks';
import { generateInvoice2026PDF } from '../utils/pdfExport';

const Invoice2026: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedConsumer, setSelectedConsumer] = useState<Consumer | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedTariff, setSelectedTariff] = useState<string>('4/02');

  // Gjendjet e A1 (Tarifa e Lartë / Dita)
  const [t1Curr, setT1Curr] = useState<number>(0);
  const [t1Prev, setT1Prev] = useState<number>(0);
  
  // Gjendjet e A2 (Tarifa e Ultë / Nata)
  const [t2Curr, setT2Curr] = useState<number>(0);
  const [t2Prev, setT2Prev] = useState<number>(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const searchResults = useLiveQuery(async () => {
    const termRaw = debouncedSearch.trim();
    if (termRaw.length < 2) return [];
    
    const term = termRaw.toUpperCase().replace(/\s+/g, '');

    // Kërkim në të dyja listat
    let resultsMain: Consumer[] = await db.consumers.where('dmi').startsWith(term).limit(10).toArray();
    if (resultsMain.length < 10) {
      const byName = await db.consumers.where('emri').startsWithIgnoreCase(termRaw).limit(10 - resultsMain.length).toArray();
      resultsMain = [...resultsMain, ...byName];
    }
    
    let finalResults: Consumer[] = Array.from(new Map(resultsMain.map((item: Consumer) => [item.dmi, item])).values());
    
    if (finalResults.length < 5) {
      const extraItems = await db.lista_shtese_items.where('keywords').startsWith(termRaw.toLowerCase()).limit(10).toArray();
      const mappedExtra: Consumer[] = extraItems.map((item: any) => {
        const data = item.data;
        const getVal = (targets: string[]) => {
          const keys = Object.keys(data);
          for (const t of targets) {
            const foundKey = keys.find(k => k.toLowerCase().trim() === t.toLowerCase().trim());
            if (foundKey) return data[foundKey];
          }
          return '';
        };
        return {
          dmi: String(getVal(['dmi', 'kodi', 'id', 'consumer code', 'kod']) || '').trim(),
          emri: getVal(['konsumatori', 'emri', 'klienti', 'name', 'emri i konsumatorit']),
          adresa: getVal(['adresa', 'address', 'vendi', 'vendndodhja']),
          grupiTarifor: getVal(['grupi tarifor', 'tarifa', 'kategoria']),
          nrNjehsorit: getVal(['njehsori', 'meter', 'meter_no', 'numri njehsorit']),
          t1Paraprake: getVal(['t1-paraprake', 'gjendja1', 't1 paraprake', 't1_p']),
          t1Tanishme: getVal(['t1-tanishme', 't1 tanishme', 'gjendja_re', 't1_t']),
          t2Paraprake: getVal(['t2-paraprake', 'gjendja2', 't2 paraprake', 't2_p']),
          t2Tanishme: getVal(['t2-tanishme', 't2 tanishme', 'gjendja_re2', 't2_t']),
          shtegu: getVal(['shtegu', 'route', 'route_id']),
          faturaFundit: getVal(['borgji total', 'borxhi', 'borxhi total']),
          extra_data: { ...data, source_list: 'LISTA_SHTESË' }
        } as Consumer;
      });
      
      const seenDmis = new Set(finalResults.map((r: Consumer) => r.dmi));
      mappedExtra.forEach((ext: Consumer) => {
        if (ext.dmi && !seenDmis.has(ext.dmi)) {
          finalResults.push(ext);
          seenDmis.add(ext.dmi);
        }
      });
    }
    return finalResults.slice(0, 10);
  }, [debouncedSearch]);

  const selectConsumer = (c: Consumer) => {
    setSelectedConsumer(c);
    setSearchTerm('');
    
    // Auto-select tarifën nëse njihet
    if (c.grupiTarifor?.includes('7/02')) {
      setSelectedTariff('7/02');
    } else {
      setSelectedTariff('4/02');
    }

    const lastReadingT1 = Number(c.t1Tanishme || c.t1Paraprake || 0);
    const lastReadingT2 = Number(c.t2Tanishme || c.t2Paraprake || 0);
    
    setT1Prev(lastReadingT1);
    setT1Curr(lastReadingT1);
    
    setT2Prev(lastReadingT2);
    setT2Curr(lastReadingT2);
  };

  const handlePrint = () => {
    document.body.classList.add("PRINT_MODE");
    window.print();
    const cleanup = () => document.body.classList.remove("PRINT_MODE");
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 1000); 
  };

  const calc = useMemo(() => {
    const diffT1 = Math.max(0, t1Curr - t1Prev);
    const diffT2 = Math.max(0, t2Curr - t2Prev);
    const totalCons = diffT1 + diffT2;

    let energyCharge = 0;
    let fixedFee = 2.51;
    let blocks: any[] = [];

    if (selectedTariff === '7/02') {
      const pA1 = 0.1392;
      const pA2 = 0.0690;
      fixedFee = 3.87; // Bazuar në faturën e dërguar

      const sumA1 = diffT1 * pA1;
      const sumA2 = diffT2 * pA2;
      energyCharge = sumA1 + sumA2;

      blocks = [
        { label: 'A1 (Lartë/Dita)', kwh: diffT1, price: pA1, sum: sumA1 },
        { label: 'A2 (Ulët/Nata)', kwh: diffT2, price: pA2, sum: sumA2 }
      ];
    } else {
      // Logjika 4/02 (Amvisni me Bllok 800)
      const shareT1 = totalCons > 0 ? diffT1 / totalCons : 0;
      const shareT2 = totalCons > 0 ? diffT2 / totalCons : 0;
      
      const b1T1 = totalCons > 800 ? (800 * shareT1) : diffT1;
      const b1T2 = totalCons > 800 ? (800 * shareT2) : diffT2;
      const b2T1 = Math.max(0, diffT1 - b1T1);
      const b2T2 = Math.max(0, diffT2 - b1T2);

      const prices = { 
        pB1H: 0.0905, 
        pB1L: 0.0388, 
        pB2H: 0.1543, 
        pB2L: 0.0728  
      };

      fixedFee = 2.51;
      energyCharge = (b1T1 * prices.pB1H) + (b1T2 * prices.pB1L) + (b2T1 * prices.pB2H) + (b2T2 * prices.pB2L);

      blocks = [
        { label: 'A1 / B1 (Lartë)', kwh: b1T1, price: prices.pB1H, sum: b1T1 * prices.pB1H },
        { label: 'A2 / B1 (Ulët)', kwh: b1T2, price: prices.pB1L, sum: b1T2 * prices.pB1L },
        { label: 'A1 / B2 (Lartë)', kwh: b2T1, price: prices.pB2H, sum: b2T1 * prices.pB2H },
        { label: 'A2 / B2 (Ulët)', kwh: b2T2, price: prices.pB2L, sum: b2T2 * prices.pB2L }
      ];
    }
    
    const neto = energyCharge + fixedFee;
    const vat = neto * 0.08;
    const total = neto + vat;

    return {
      readings: { t1Prev, t1Curr, t2Prev, t2Curr, diffT1, diffT2, totalCons },
      blocks,
      costs: { energyCharge, fixedFee, neto, vat, total }
    };
  }, [t1Curr, t1Prev, t2Curr, t2Prev, selectedTariff]);

  const handleDownloadPDF = async () => {
    const fileName = `Fatura_2026_${selectedConsumer?.dmi || 'Manual'}`;
    const mockConsumer = selectedConsumer || {
      dmi: '0000000',
      emri: 'KONSUMATOR MANUAL',
      adresa: 'ADRESA MANUALE',
      nrNjehsorit: '00000000',
      grupiTarifor: selectedTariff
    };
    await generateInvoice2026PDF(mockConsumer, calc, fileName);
    setIsGenerating(false);
  };

  const handleReset = () => {
    setSelectedConsumer(null);
    setT1Curr(0);
    setT1Prev(0);
    setT2Curr(0);
    setT2Prev(0);
    setSearchTerm('');
    setSelectedTariff('4/02');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-24 px-2 md:px-0 print-container">
      
      {/* SEARCH SECTION */}
      <div className="bg-white p-6 md:p-8 rounded-none shadow-sm border border-gray-100 space-y-4 no-print">
         <div className="flex justify-between items-center">
            <h2 className="text-sm font-black text-blue-700 uppercase tracking-widest">Kalkulatori 2 (Fatura 2026)</h2>
            <button onClick={handleReset} className="text-[10px] font-black text-red-500 uppercase hover:underline">Pastro gjithçka</button>
         </div>
         <div className="relative">
            <input 
              type="text" 
              className="w-full px-4 py-4 bg-gray-50 border-2 border-gray-100 rounded-none font-black text-sm outline-none focus:border-blue-700 transition shadow-inner" 
              placeholder="OPSIONALE: KËRKO KONSUMATORIN PËR T'I MBUSHUR TË DHËNAT..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            
            {searchResults && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 bg-white shadow-2xl z-[70] border border-gray-100 mt-1 max-h-72 overflow-y-auto">
                {searchResults.map((c: Consumer) => (
                  <button key={c.dmi} onClick={() => selectConsumer(c)} className="w-full text-left p-4 hover:bg-blue-50 border-b border-gray-50 flex justify-between items-center transition">
                    <div className="flex flex-col min-w-0">
                       <div className="flex items-center gap-2">
                         <span className="text-xs font-black uppercase text-gray-800 truncate">{c.emri}</span>
                         {c.extra_data?.source_list === 'LISTA_SHTESË' && <span className="bg-orange-100 text-orange-600 text-[7px] font-black px-1.5 py-0.5 uppercase">Shtesë</span>}
                       </div>
                       <span className="text-[10px] font-bold text-blue-600">DMI: {c.dmi} | Njehsori: {c.nrNjehsorit || '—'}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
         </div>
      </div>

      <div className="flex flex-col items-center gap-8 animate-slideUp">
           
           {/* INPUTET E GJENDJEVE */}
           <div className="w-full max-w-[650px] bg-white p-6 border-2 border-blue-100 shadow-xl no-print space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-center border-b pb-3 gap-3">
                 <div className="text-[11px] font-black text-blue-700 uppercase tracking-widest">Hyrja e të dhënave të reja</div>
                 <div className="flex bg-gray-100 p-1 rounded-none">
                    <button onClick={() => setSelectedTariff('4/02')} className={`px-4 py-1.5 text-[9px] font-black uppercase transition ${selectedTariff === '4/02' ? 'bg-blue-700 text-white shadow-md' : 'text-gray-400'}`}>4/02 (Amvisni)</button>
                    <button onClick={() => setSelectedTariff('7/02')} className={`px-4 py-1.5 text-[9px] font-black uppercase transition ${selectedTariff === '7/02' ? 'bg-blue-700 text-white shadow-md' : 'text-gray-400'}`}>7/02 (Biznes)</button>
                 </div>
              </div>
              
              <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                 <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase">A1 (Lartë) Tanishme</label>
                    <input type="number" className="w-full p-3 font-black text-base border bg-gray-50 focus:bg-white transition-all shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20" value={t1Curr || ''} onChange={e => setT1Curr(Number(e.target.value))} />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase">A1 (Lartë) Paraprake</label>
                    <input type="number" className="w-full p-3 font-black text-base border bg-gray-50 focus:bg-white transition-all shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20" value={t1Prev || ''} onChange={e => setT1Prev(Number(e.target.value))} />
                 </div>
                 
                 <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase">A2 (Ultë) Tanishme</label>
                    <input type="number" className="w-full p-3 font-black text-base border bg-gray-50 focus:bg-white transition-all shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20" value={t2Curr || ''} onChange={e => setT2Curr(Number(e.target.value))} />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase">A2 (Ultë) Paraprake</label>
                    <input type="number" className="w-full p-3 font-black text-base border bg-gray-50 focus:bg-white transition-all shadow-inner outline-none focus:ring-2 focus:ring-blue-500/20" value={t2Prev || ''} onChange={e => setT2Prev(Number(e.target.value))} />
                 </div>
              </div>

              <div className="bg-[#003399] p-5 text-center shadow-lg">
                 <div className="text-[10px] font-black text-blue-200 uppercase tracking-widest">Konsumi Total i Llogaritur ({selectedTariff})</div>
                 <div className="text-3xl font-black text-white italic">{calc.readings.totalCons.toFixed(2)} <span className="text-lg opacity-60">kWh</span></div>
              </div>
           </div>

           {/* ACTIONS */}
           <div className="flex flex-col sm:flex-row gap-3 no-print w-full max-w-[650px]">
              <button onClick={handleDownloadPDF} disabled={isGenerating} className="flex-1 px-6 py-4 bg-gray-100 border border-gray-200 font-black uppercase text-[11px] tracking-widest text-gray-700 hover:bg-gray-200 transition shadow-sm">
                {isGenerating ? 'DUKE GJENERUAR...' : 'SHKARKO PDF (A4)'}
              </button>
              <button onClick={handlePrint} className="flex-1 px-10 py-4 bg-[#003399] text-white font-black uppercase text-[11px] tracking-widest shadow-xl hover:bg-blue-900 transition active:scale-95 flex items-center justify-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                PRINTO FATURËN
              </button>
           </div>

           {/* VISUAL INVOICE */}
           <div id="print-area" className="w-full max-w-[650px] bg-white border border-gray-500 shadow-2xl p-8 md:p-12 font-mono text-[#000] leading-tight flex flex-col min-h-[850px]">
              
              {/* BRANDING */}
              <div className="flex justify-between items-start border-b-2 border-gray-900 pb-5 mb-6">
                 <div className="flex items-center gap-3">
                    <div className="bg-[#1a365d] p-1.5 rounded-sm shrink-0">
                       <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                    </div>
                    <div>
                       <div className="text-3xl font-black tracking-tighter uppercase text-[#1a365d]">KES<span className="text-blue-600">CO</span></div>
                       <div className="text-[10px] font-black text-gray-500 uppercase tracking-widest leading-none mt-1">Fatura - Bill - Račun</div>
                    </div>
                 </div>
                 <div className="text-right">
                    <div className="text-2xl font-black tracking-tighter leading-none text-gray-900">14532777</div>
                    <div className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-1">NU: 811288887</div>
                 </div>
              </div>

              {/* INFO BOX */}
              <div className="border-2 border-gray-900 mb-6 text-[12px] uppercase">
                 <div className="flex border-b-2 border-gray-900">
                    <div className="w-[35%] bg-[#f1f5f9] p-3 border-r-2 border-gray-900 font-black text-[10px] text-gray-500">DMI / KODI</div>
                    <div className="w-[65%] p-3 font-black text-[16px] text-blue-900">{selectedConsumer?.dmi || '0000000'}</div>
                 </div>
                 <div className="flex border-b-2 border-gray-900">
                    <div className="w-[35%] bg-[#f1f5f9] p-3 border-r-2 border-gray-900 font-black text-[10px] text-gray-500">Konsumatori</div>
                    <div className="w-[65%] p-3 font-black text-[15px] leading-none truncate text-gray-900">{selectedConsumer?.emri || 'KONSUMATOR MANUAL'}</div>
                 </div>
                 <div className="flex border-b-2 border-gray-900">
                    <div className="w-[35%] bg-[#f1f5f9] p-3 border-r-2 border-gray-900 font-black text-[10px] text-gray-500">Adresa</div>
                    <div className="w-[65%] p-3 font-black text-[12px] leading-tight truncate text-gray-700">{selectedConsumer?.adresa || 'ADRESA MANUALE'}</div>
                 </div>
                 <div className="flex">
                    <div className="flex-1 border-r-2 border-gray-900">
                       <div className="bg-[#f1f5f9] p-2 border-b-2 border-gray-900 font-black text-[9px] text-gray-500">Muaji / Month</div>
                       <div className="p-2.5 font-black text-center text-base text-gray-900">1-2026</div>
                    </div>
                    <div className="flex-1">
                       <div className="bg-[#f1f5f9] p-2 border-b-2 border-gray-900 font-black text-[9px] text-gray-500">Shtegu / Route</div>
                       <div className="p-2.5 font-black text-center text-base truncate text-gray-900">{selectedConsumer?.shtegu || '—'}</div>
                    </div>
                 </div>
              </div>

              {/* TECHNICAL GRID */}
              <div className="grid grid-cols-4 border-2 border-gray-900 text-[11px] mb-6 text-center">
                 <div className="p-2 border-r-2 border-gray-900">
                    <div className="text-[9px] font-black text-gray-400 mb-1 uppercase">Njehsori</div>
                    <div className="font-black text-[13px] text-gray-900 truncate">{selectedConsumer?.nrNjehsorit || '—'}</div>
                 </div>
                 <div className="p-2 border-r-2 border-gray-900">
                    <div className="text-[9px] font-black text-gray-400 mb-1 uppercase">Gr Tarifor</div>
                    <div className="font-black text-[13px] text-gray-900">{selectedConsumer?.grupiTarifor || selectedTariff}</div>
                 </div>
                 <div className="p-2 border-r-2 border-gray-900">
                    <div className="text-[9px] font-black text-gray-400 mb-1 uppercase">Konstanta</div>
                    <div className="font-black text-[13px] text-gray-900">1.0000</div>
                 </div>
                 <div className="p-2">
                    <div className="text-[9px] font-black text-gray-400 mb-1 uppercase">Data leximit</div>
                    <div className="font-black text-[13px] text-gray-900">{new Date().toISOString().split('T')[0]}</div>
                 </div>
              </div>

              {/* READINGS TABLE */}
              <table className="w-full border-collapse border-2 border-gray-900 text-[13px] mb-6">
                 <thead className="bg-[#f1f5f9] text-[10px] font-black uppercase text-gray-500">
                    <tr className="border-b-2 border-gray-900 text-center">
                       <th className="p-3 border-r-2 border-gray-900 w-16">KODI</th>
                       <th className="p-3 border-r-2 border-gray-900">TANISHME</th>
                       <th className="p-3 border-r-2 border-gray-900">PARAPRAKE</th>
                       <th className="p-3">DIFERENCA</th>
                    </tr>
                 </thead>
                 <tbody className="font-black text-center text-gray-900">
                    <tr className="border-b-2 border-gray-900">
                       <td className="p-3 border-r-2 border-gray-900 text-blue-800 bg-[#f8fafc]">A1 (H)</td>
                       <td className="p-3 border-r-2 border-gray-900">{calc.readings.t1Curr.toFixed(2)}</td>
                       <td className="p-3 border-r-2 border-gray-900 text-gray-400">{calc.readings.t1Prev.toFixed(2)}</td>
                       <td className="p-3">{calc.readings.diffT1.toFixed(2)}</td>
                    </tr>
                    <tr className="border-b-2 border-gray-900">
                       <td className="p-3 border-r-2 border-gray-900 text-blue-800 bg-[#f8fafc]">A2 (L)</td>
                       <td className="p-3 border-r-2 border-gray-900">{calc.readings.t2Curr.toFixed(2)}</td>
                       <td className="p-3 border-r-2 border-gray-900 text-gray-400">{calc.readings.t2Prev.toFixed(2)}</td>
                       <td className="p-3">{calc.readings.diffT2.toFixed(2)}</td>
                    </tr>
                 </tbody>
              </table>

              {/* CALCULATIONS TABLE */}
              <table className="w-full border-collapse border-2 border-gray-900 text-[13px] mb-6">
                 <thead className="bg-[#f1f5f9] text-[10px] font-black uppercase text-gray-500">
                    <tr className="border-b-2 border-gray-900 text-center">
                       <th className="p-3 border-r-2 border-gray-900 text-left">KOMPONENTI</th>
                       <th className="p-3 border-r-2 border-gray-900">KONSUMI</th>
                       <th className="p-3 border-r-2 border-gray-900">ÇMIMI (€)</th>
                       <th className="p-3 text-right">SHUMA (€)</th>
                    </tr>
                 </thead>
                 <tbody className="text-gray-900">
                    {calc.blocks.map((b, i) => (
                       <tr key={i} className="border-b-2 border-gray-900 last:border-b-0">
                          <td className="p-3 border-r-2 border-gray-900 font-black text-[12px] bg-[#f8fafc]">{b.label}</td>
                          <td className="p-3 border-r-2 border-gray-900 text-center font-black">{b.kwh.toFixed(2)}</td>
                          <td className="p-3 border-r-2 border-gray-900 text-center text-[11px] font-black">{b.price.toFixed(4)}</td>
                          <td className="p-3 text-right font-black">{b.sum.toFixed(2)}</td>
                       </tr>
                    ))}
                 </tbody>
              </table>

              {/* COST BREAKDOWN */}
              <div className="border-2 border-gray-900 text-[12px]">
                 <div className="bg-[#f1f5f9] p-2.5 border-b-2 border-gray-900 text-center text-[10px] font-black uppercase text-gray-500 tracking-widest">Ndarja e kostove sipas aktiviteteve</div>
                 
                 <div className="flex justify-between p-3 border-b-2 border-gray-200">
                    <span className="font-black text-gray-600 uppercase text-[11px]">Tarifa Fikse / Standing Charge</span>
                    <span className="font-black text-gray-900">{calc.costs.fixedFee.toFixed(2)}</span>
                 </div>

                 <div className="flex justify-between p-3 bg-[#f8fafc] border-b-2 border-gray-900 font-black text-blue-900">
                    <span className="text-[11px] uppercase">NETO / NET / NETO</span>
                    <span className="text-[14px]">{calc.costs.neto.toFixed(2)}</span>
                 </div>
                 <div className="flex justify-between p-3 border-b-2 border-gray-400">
                    <span className="font-black text-gray-500 uppercase text-[11px]">TVSH / VAT / PDV (8%)</span>
                    <span className="font-black text-gray-900">{calc.costs.vat.toFixed(2)}</span>
                 </div>
                 <div className="flex justify-between p-5 bg-[#003399] text-white italic items-center">
                    <div className="flex flex-col">
                       <span className="font-black text-[15px] tracking-tight uppercase leading-none">TOTALI I FATURËS</span>
                       <span className="text-[9px] opacity-80 uppercase font-black">Bill amount / Iznos računa</span>
                    </div>
                    <span className="text-4xl font-black tracking-tighter">€{calc.costs.total.toFixed(2)}</span>
                 </div>
                 <div className="flex justify-between p-3 text-red-600 bg-red-50 font-black italic items-center border-t-2 border-gray-900">
                    <span className="text-[11px] uppercase">BORXHI KESCO / KESCO DEBT</span>
                    <span className="text-xl font-black underline decoration-2">{selectedConsumer?.faturaFundit || '0.00'}</span>
                 </div>
              </div>

              {/* FOOTER BARCODE AREA */}
              <div className="mt-10 border-t-2 border-dashed border-gray-400 pt-6 flex flex-col items-center">
                 <div className="text-[9px] font-black text-gray-400 mb-4 uppercase tracking-tighter italic">Për detaje shikoni mbrapa / For details look back</div>
                 <div className="w-full h-16 bg-black flex items-center justify-center text-white text-[10px] tracking-[0.6em] overflow-hidden select-none border-x-8 border-white">
                    |||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||
                 </div>
                 <div className="flex justify-between w-full mt-5 text-[12px] font-black uppercase text-gray-900 border-t-2 border-gray-900 pt-4">
                    <div>
                       <div className="text-[8px] text-gray-400 font-black">Pagesa / Payment:</div>
                       <div className="text-base text-gray-900">2026-01-25</div>
                    </div>
                    <div className="text-center">
                       <div className="text-[8px] text-gray-400 font-black">Nr. Ref:</div>
                       <div className="text-[14px] text-blue-900">{selectedConsumer?.dmi || '0000000'}2026</div>
                    </div>
                    <div className="text-right">
                       <div className="text-[8px] text-gray-400 font-black">Afati:</div>
                       <div className="text-base text-gray-900">2026-02-10</div>
                    </div>
                 </div>
              </div>
           </div>
        </div>
    </div>
  );
};

export default Invoice2026;
