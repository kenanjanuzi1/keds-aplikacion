
import React, { useState, useEffect } from 'react';

interface CalcProps {
  type: 'AMVISNI' | 'KOM_7.02';
  onSave?: (data: any) => void;
}

const Calculators: React.FC<CalcProps> = ({ type, onSave }) => {
  // Inputs
  const [currA1, setCurrA1] = useState(0);
  const [prevA1, setPrevA1] = useState(0);
  const [currB1, setCurrB1] = useState(0);
  const [prevB1, setPrevB1] = useState(0);
  const [konstanta, setKonstanta] = useState(1);
  
  // Results
  const [res, setRes] = useState<any>(null);

  const calculate = () => {
    if (type === 'KOM_7.02') {
      const kwh = (currA1 - prevA1) * konstanta;
      const base = kwh * 0.12; // Shembull çmimi %
      const fixed = 2.50;
      const vat = (base + fixed) * 0.08;
      const total = base + fixed + vat;
      
      setRes({ kwh, base, fixed, vat, total });
    } else {
      const kwhA1 = (currA1 - prevA1) * konstanta;
      const kwhB1 = (currB1 - prevB1) * konstanta;
      const totalKwh = kwhA1 + kwhB1;
      
      let base = 0;
      let blocks: any = { low: 0, high: 0 };
      
      if (totalKwh <= 800) {
        base = kwhA1 * 0.07 + kwhB1 * 0.03;
      } else {
        const ratioA1 = kwhA1 / totalKwh;
        const ratioB1 = kwhB1 / totalKwh;
        
        const first800A1 = 800 * ratioA1;
        const first800B1 = 800 * ratioB1;
        
        const over800A1 = kwhA1 - first800A1;
        const over800B1 = kwhB1 - first800B1;
        
        base = (first800A1 * 0.07 + first800B1 * 0.03) + (over800A1 * 0.14 + over800B1 * 0.06);
        blocks = { low: 800, high: totalKwh - 800 };
      }
      
      const fixed = 1.74;
      const vat = (base + fixed) * 0.08;
      const total = base + fixed + vat;
      
      setRes({ totalKwh, base, fixed, vat, total, blocks });
    }
  };

  useEffect(() => { calculate(); }, [currA1, prevA1, currB1, prevB1, konstanta]);

  return (
    <div className="bg-gray-50 p-6 rounded-[32px] border border-gray-100 space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xs font-black uppercase tracking-widest text-blue-700">Kalkulatori: {type}</h3>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase">Gjendja e Re (A1)</label>
          <input type="number" className="w-full p-3 bg-white border-none rounded-xl text-xs font-bold shadow-sm" value={currA1} onChange={(e) => setCurrA1(Number(e.target.value))} />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase">Gjendja e Vjetër (A1)</label>
          <input type="number" className="w-full p-3 bg-white border-none rounded-xl text-xs font-bold shadow-sm" value={prevA1} onChange={(e) => setPrevA1(Number(e.target.value))} />
        </div>
        {type === 'AMVISNI' && (
          <>
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase">Gjendja e Re (B1)</label>
              <input type="number" className="w-full p-3 bg-white border-none rounded-xl text-xs font-bold shadow-sm" value={currB1} onChange={(e) => setCurrB1(Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-black text-gray-400 uppercase">Gjendja e Vjetër (B1)</label>
              <input type="number" className="w-full p-3 bg-white border-none rounded-xl text-xs font-bold shadow-sm" value={prevB1} onChange={(e) => setPrevB1(Number(e.target.value))} />
            </div>
          </>
        )}
        <div className="col-span-2 space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase">Konstanta</label>
          <input type="number" className="w-full p-3 bg-white border-none rounded-xl text-xs font-bold shadow-sm" value={konstanta} onChange={(e) => setKonstanta(Number(e.target.value))} />
        </div>
      </div>

      {res && (
        <div className="bg-blue-700 p-6 rounded-2xl text-white shadow-xl space-y-3">
          <div className="flex justify-between border-b border-white/10 pb-2">
            <span className="text-[10px] font-bold uppercase opacity-60 tracking-widest">Konsumi Total</span>
            <span className="text-sm font-black">{type === 'KOM_7.02' ? res.kwh : res.totalKwh} kWh</span>
          </div>
          <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
            <span className="opacity-60">Shuma Neto</span>
            <span>€{res.base.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
            <span className="opacity-60">Tarifa Fikse</span>
            <span>€{res.fixed.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
            <span className="opacity-60">TVSH (8%)</span>
            <span>€{res.vat.toFixed(2)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-white/20">
            <span className="text-xs font-black uppercase tracking-widest">Total për Pagesë</span>
            <span className="text-xl font-black italic">€{res.total.toFixed(2)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default Calculators;
