
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../db';
import { Consumer } from '../types';
import { useLiveQuery } from 'dexie-react-hooks';

type TariffGroup = '4/01' | '4/02' | '7/02';

interface CalcPrices {
  p26: number; p27: number; p28: number; p29: number;
  fixed401: number; fixed402: number;
  pA1: number; pA2: number; fixed702: number;
}

const DEFAULT_PRICES: CalcPrices = {
  p26: 9.05, p27: 3.88, p28: 15.43, p29: 7.28, 
  fixed401: 2.51, fixed402: 2.51,
  pA1: 13.92, pA2: 6.90, fixed702: 3.87
};

const FullCalculator: React.FC = () => {
  const [activeTariff, setActiveTariff] = useState<TariffGroup>('4/02');
  const [prices, setPrices] = useState<CalcPrices>(DEFAULT_PRICES);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedConsumer, setSelectedConsumer] = useState<Consumer | null>(null);

  const [a1_curr, setA1Curr] = useState(0);
  const [a1_prev, setA1Prev] = useState(0);
  const [b1_curr, setB1Curr] = useState(0);
  const [b1_prev, setB1Prev] = useState(0);

  const [ka1_curr, setKa1Curr] = useState(0);
  const [ka1_prev, setKa1Prev] = useState(0);
  const [ka2_curr, setKa2Curr] = useState(0);
  const [ka2_prev, setKa2Prev] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const searchResults = useLiveQuery(async () => {
    const term = debouncedSearch.trim();
    if (term.length < 2) return [];
    let results = await db.consumers.where('dmi').startsWith(term).limit(10).toArray();
    if (results.length < 10) {
      const byName = await db.consumers.where('emri').startsWithIgnoreCase(term).limit(10 - results.length).toArray();
      results = [...results, ...byName];
    }
    return results;
  }, [debouncedSearch]);

  const selectConsumer = (c: Consumer) => {
    setSelectedConsumer(c);
    setSearchTerm('');
    
    const t1C = Number(c.t1Tanishme || 0);
    const t1P = Number(c.t1Paraprake || 0);
    const t2C = Number(c.t2Tanishme || 0);
    const t2P = Number(c.t2Paraprake || 0);

    if (activeTariff === '4/01' || activeTariff === '4/02') {
      setA1Curr(t1C);
      setA1Prev(t1P);
      setB1Curr(t2C);
      setB1Prev(t2P);
    } else {
      setKa1Curr(t1C);
      setKa1Prev(t1P);
      setKa2Curr(t2C);
      setKa2Prev(t2P);
    }
  };

  const calc402 = useMemo(() => {
    const consA1 = Math.max(0, a1_curr - a1_prev);
    const consB1 = Math.max(0, b1_curr - b1_prev);
    const totalCons = consA1 + consB1;
    
    const shareA1 = totalCons > 0 ? consA1 / totalCons : 0;
    const shareB1 = totalCons > 0 ? consB1 / totalCons : 0;
    
    const g26 = totalCons > 800 ? (800 * shareA1) : consA1;
    const g27 = totalCons > 800 ? (800 * shareB1) : consB1;
    const g28 = Math.max(0, consA1 - g26);
    const g29 = Math.max(0, consB1 - g27);
    
    const i26 = g26 * (prices.p26 / 100);
    const i27 = g27 * (prices.p27 / 100);
    const i28 = g28 * (prices.p28 / 100);
    const i29 = g29 * (prices.p29 / 100);
    
    const currentFixed = activeTariff === '4/01' ? prices.fixed401 : prices.fixed402;
    const energyCharge = i26 + i27 + i28 + i29;
    const neto = energyCharge + currentFixed;
    const tvsh = neto * 0.08;
    
    return { consA1, consB1, totalCons, blocks: [
        { label: 'A1 / B1 (Lartë)', kwh: g26, value: i26 },
        { label: 'A2 / B1 (Ulët)', kwh: g27, value: i27 },
        { label: 'A1 / B2 (Lartë)', kwh: g28, value: i28 },
        { label: 'A2 / B2 (Ulët)', kwh: g29, value: i29 }
      ], neto, tvsh, totali: neto + tvsh, fixed: currentFixed };
  }, [a1_curr, a1_prev, b1_curr, b1_prev, prices, activeTariff]);

  const calc702 = useMemo(() => {
    const consA1 = Math.max(0, ka1_curr - ka1_prev);
    const consA2 = Math.max(0, ka2_curr - ka2_prev);
    const totalCons = consA1 + consA2;

    const valA1 = consA1 * (prices.pA1 / 100);
    const valA2 = consA2 * (prices.pA2 / 100);
    
    const energyCharge = valA1 + valA2;
    const neto = energyCharge + prices.fixed702;
    const tvsh = neto * 0.08;
    
    return { 
      a1: { cons: consA1, val: valA1 }, 
      a2: { cons: consA2, val: valA2 }, 
      totalCons,
      neto, 
      tvsh, 
      totali: neto + tvsh, 
      fixed: prices.fixed702 
    };
  }, [ka1_curr, ka1_prev, ka2_curr, ka2_prev, prices]);

  const handleClear = () => {
    setSelectedConsumer(null);
    setA1Curr(0); setA1Prev(0); setB1Curr(0); setB1Prev(0);
    setKa1Curr(0); setKa1Prev(0); setKa2Curr(0); setKa2Prev(0);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 md:space-y-6 animate-fadeIn pb-20 px-4">
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 md:p-6 rounded-none shadow-sm border border-gray-100">
        <h1 className="text-xl md:text-2xl font-black text-gray-800 uppercase tracking-tight">Kalkulatori 1</h1>
        <div className="flex bg-gray-100 p-1 rounded-none shadow-inner w-full md:w-auto overflow-x-auto scrollbar-hide">
          {(['4/01', '4/02', '7/02'] as TariffGroup[]).map(t => (
            <button key={t} onClick={() => { setActiveTariff(t); handleClear(); }} className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-none text-[9px] md:text-[10px] font-black uppercase transition whitespace-nowrap ${activeTariff === t ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}>{t}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white p-6 rounded-none shadow-sm border border-gray-100 space-y-4">
             <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Kërko Konsumatorin</label>
             <div className="relative">
                <input type="text" placeholder="DMI, Emër..." className="w-full p-4 bg-gray-50 rounded-none border-none font-bold text-xs outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                {searchResults && searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 bg-white shadow-2xl rounded-none mt-2 z-50 border overflow-hidden max-h-60 overflow-y-auto">
                    {searchResults.map(c => (
                      <button key={c.dmi} onClick={() => selectConsumer(c)} className="w-full text-left p-4 hover:bg-blue-50 flex justify-between items-center transition border-b border-gray-50">
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-black uppercase text-gray-800 truncate">{c.emri}</span>
                          <span className="text-[9px] font-bold text-blue-600">DMI: {c.dmi}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
             </div>
             {selectedConsumer && (
               <div className="bg-blue-50 p-4 rounded-none border-l-4 border-blue-600">
                 <div className="text-[10px] font-black text-blue-800 uppercase truncate">{selectedConsumer.emri}</div>
               </div>
             )}
          </div>

          <div className="bg-white p-6 rounded-none shadow-sm border border-gray-100 space-y-4">
            <h2 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Gjendjet e njehsorit</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {activeTariff === '7/02' ? (
                <>
                  <InputGroup label="A1 (Lartë) Tanishme" value={ka1_curr} onChange={setKa1Curr} />
                  <InputGroup label="A1 (Lartë) Paraprake" value={ka1_prev} onChange={setKa1Prev} />
                  <InputGroup label="A2 (Ulët) Tanishme" value={ka2_curr} onChange={setKa2Curr} />
                  <InputGroup label="A2 (Ulët) Paraprake" value={ka2_prev} onChange={setKa2Prev} />
                </>
              ) : (
                <>
                  <InputGroup label="A1 (Lartë) Tanishme" value={a1_curr} onChange={setA1Curr} />
                  <InputGroup label="A1 (Lartë) Paraprake" value={a1_prev} onChange={setA1Prev} />
                  <InputGroup label="A2 (Ulët) Tanishme" value={b1_curr} onChange={setB1Curr} />
                  <InputGroup label="A2 (Ulët) Paraprake" value={b1_prev} onChange={setB1Prev} />
                </>
              )}
            </div>
            <button onClick={handleClear} className="w-full bg-gray-100 text-gray-500 py-3.5 rounded-none text-[9px] font-black uppercase tracking-widest hover:bg-gray-200 transition">Pastro fushën</button>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white p-6 md:p-10 rounded-none shadow-sm border border-gray-100 h-full">
            <div className="space-y-6 md:space-y-8">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Pasqyra e llogaritjes</h3>
              
              {activeTariff === '7/02' ? (
                <div className="space-y-4">
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="bg-blue-50 p-5 border border-blue-100">
                         <div className="text-[9px] font-black text-blue-400 uppercase mb-1">Konsum Total</div>
                         <div className="text-2xl font-black text-blue-700">{calc702.totalCons.toFixed(2)} kWh</div>
                      </div>
                      <div className="bg-gray-50 p-5 border border-gray-100">
                         <div className="text-[9px] font-black text-gray-400 uppercase mb-1">Tarifa Fikse</div>
                         <div className="text-2xl font-black text-gray-800">€{calc702.fixed.toFixed(2)}</div>
                      </div>
                   </div>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <DetailCard label="A1 (Lartë/Dita)" kwh={calc702.a1.cons} value={calc702.a1.val} price={prices.pA1/100} />
                      <DetailCard label="A2 (Ulët/Nata)" kwh={calc702.a2.cons} value={calc702.a2.val} price={prices.pA2/100} />
                   </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div className="bg-blue-50 p-5 border border-blue-100">
                        <div className="text-[9px] font-black text-blue-400 uppercase mb-1">Konsum Total</div>
                        <div className="text-2xl font-black text-blue-700">{calc402.totalCons.toFixed(2)} kWh</div>
                     </div>
                     <div className="bg-gray-50 p-5 border border-gray-100">
                        <div className="text-[9px] font-black text-gray-400 uppercase mb-1">Tarifa Fikse</div>
                        <div className="text-2xl font-black text-gray-800">€{calc402.fixed.toFixed(2)}</div>
                     </div>
                  </div>
                  <div className="overflow-x-auto border border-gray-100 scrollbar-hide">
                    <table className="w-full text-left min-w-[300px]">
                      <thead className="bg-gray-50 text-[9px] font-black text-gray-400 uppercase tracking-widest">
                        <tr><th className="px-4 py-3">Blloku</th><th className="px-4 py-3 text-right">kWh</th><th className="px-4 py-3 text-right">Vlera (€)</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {calc402.blocks.map((b, idx) => (
                          <tr key={idx} className="text-xs">
                            <td className="px-4 py-3.5 font-black uppercase text-gray-600">{b.label}</td>
                            <td className="px-4 py-3.5 text-right font-bold text-gray-400">{b.kwh.toFixed(2)}</td>
                            <td className="px-4 py-3.5 text-right font-black text-gray-800">€{b.value.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="border-t pt-8 space-y-3">
                <div className="flex justify-between text-gray-400 text-[10px] font-black uppercase">
                   <span>Neto / Net</span>
                   <span>€{(activeTariff === '7/02' ? calc702.neto : calc402.neto).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-400 text-[10px] font-black uppercase">
                   <span>TVSH / VAT (8%)</span>
                   <span>€{(activeTariff === '7/02' ? calc702.tvsh : calc402.tvsh).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center bg-blue-700 p-6 md:p-8 rounded-none text-white shadow-xl mt-6">
                   <div className="flex flex-col">
                      <span className="text-[11px] font-black uppercase tracking-widest opacity-70">Totali i faturës</span>
                      <span className="text-[8px] font-black uppercase opacity-50">Bill amount</span>
                   </div>
                   <span className="text-3xl md:text-4xl font-black italic tracking-tighter">€{(activeTariff === '7/02' ? calc702.totali : calc402.totali).toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const InputGroup: React.FC<{ label: string, value: number, onChange: (v: number) => void }> = ({ label, value, onChange }) => (
  <div className="space-y-1">
    <label className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">{label}</label>
    <input type="number" className="w-full p-4 bg-gray-50 border-none rounded-none text-xs font-black outline-none focus:ring-2 focus:ring-blue-500/20 shadow-inner" value={value || ''} onChange={(e) => onChange(Number(e.target.value))} />
  </div>
);

const DetailCard: React.FC<{ label: string, kwh: number, value: number, price?: number }> = ({ label, kwh, value, price }) => (
  <div className="bg-gray-50 p-5 rounded-none border border-gray-100 space-y-2">
    <div className="flex justify-between items-center mb-1">
       <div className="text-[9px] font-black text-blue-700 uppercase tracking-widest">{label}</div>
       {price && <div className="text-[8px] font-black text-gray-400 uppercase">€{price.toFixed(4)}/kWh</div>}
    </div>
    <div className="flex justify-between text-[10px]"><span className="text-gray-400 font-bold">KWH</span><span className="font-black">{kwh.toFixed(2)}</span></div>
    <div className="flex justify-between text-[10px]"><span className="text-gray-400 font-bold">VLERA</span><span className="font-black text-gray-800">€{value.toFixed(2)}</span></div>
  </div>
);

export default FullCalculator;
