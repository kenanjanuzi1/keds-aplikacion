import React, { useMemo } from 'react';

interface ConsumerProfilePanelProps {
  consumer: any; 
  isPrintMode?: boolean;
}

/**
 * Funksion për formatimin e vlerave.
 * RREGULL: 0 dhe "0" janë vlera valide.
 */
function show(v: any, isCurrency = false) {
  if (v === 0 || v === "0") {
    return isCurrency ? "€0,00" : "0";
  }
  
  if (v === null || v === undefined || String(v).trim() === "" || v === "—" || v === "Nuk ka te dhena") {
    return "—";
  }
  
  const cleanVal = String(v).trim();
  
  if (isCurrency && !cleanVal.includes('€')) {
    const num = parseFloat(cleanVal.replace(/[^0-9.-]+/g, ""));
    return isNaN(num) ? cleanVal : `€${num.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return cleanVal;
}

/**
 * Normalizimi i saktë i header-ave (Çelësi Kanonik).
 */
const canonicalKey = (key: string) => {
  if (!key) return "";
  return key
    .toString()
    .replace(/\u00A0/g, ' ') 
    .replace(/[\r\n]+/g, ' ') 
    .replace(/\s+/g, ' ')    
    .trim()
    .toLowerCase();
};

const normalizeRowKeys = (row: any) => {
  if (!row) return {};
  const normalized: Record<string, any> = {};
  Object.keys(row).forEach(key => {
    normalized[canonicalKey(key)] = row[key];
  });
  return normalized;
};

const DataRow: React.FC<{ label: string; value: any; highlight?: boolean }> = ({ label, value, highlight = false }) => (
  <div className="flex justify-between items-baseline py-2 border-b border-gray-100 last:border-0">
    <span className="text-[10px] md:text-[11px] font-black text-gray-400 uppercase tracking-widest mr-4 whitespace-nowrap">
      {label}
    </span>
    <span className={`text-[12px] md:text-[13px] font-black uppercase text-right truncate ${highlight ? 'text-blue-700' : 'text-gray-800'}`}>
      {value}
    </span>
  </div>
);

const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="text-[11px] md:text-[12px] font-black text-blue-700 uppercase tracking-widest border-b-2 border-blue-50 pb-1 mb-3">
    {title}
  </h3>
);

const ConsumerProfilePanel: React.FC<ConsumerProfilePanelProps> = ({ consumer }) => {
  
  const d = useMemo(() => {
    if (!consumer) return {};
    const raw = { 
      ...consumer, 
      ...(consumer.extra_data || {}), 
      ...(consumer.data || {}) 
    };
    return normalizeRowKeys(raw);
  }, [consumer]);

  const getVal = (possibleNames: string[]) => {
    for (const name of possibleNames) {
      const target = canonicalKey(name);
      const val = d[target];
      if (val !== undefined && val !== null && (val === 0 || val === "0" || String(val).trim() !== "")) {
        return val;
      }
    }
    return null;
  };

  // Kalkulimi i koordinatave
  const lat = getVal(["latitude", "lat", "x_coordinate", "x coordinate", "Gps N"]);
  const lon = getVal(["longitude", "long", "y_coordinate", "y coordinate", "Gps E"]);
  const hasMapLink = lat !== null && lon !== null;

  return (
    <div className="bg-white font-sans antialiased">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
        
        {/* KOLONA 1 */}
        <div className="space-y-6">
          <section>
            <SectionTitle title="TË DHËNAT BAZË" />
            <DataRow label="DMI / KODI" value={show(getVal(["DMI", "Kodi", "ID", "Consumer Code", "Kod"]))} highlight />
            <DataRow label="EMRI I KONSUMATORIT" value={show(getVal(["Konsumatori", "Emri", "Klienti", "Name", "Emri i konsumatorit"]))} />
            <DataRow label="ADRESA" value={show(getVal(["Adresa", "Vendi", "Address", "Vendndodhja", "Location"]))} />
            <DataRow label="GRUPI TARIFOR" value={show(getVal(["Grupi tarifor", "Tarifa", "Kategoria", "Grupi", "Gr Tarifor"]))} />
            <DataRow label="STATUSI" value={show(getVal(["Rikthimi", "Statusi", "Status", "Statusi i konsumatorit"]))} />
          </section>

          <section>
            <SectionTitle title="PAJISJA & NJEHSORI" />
            <DataRow label="NUMRI I NJEHSORIT" value={show(getVal(["Njesori", "Njehsori", "Numri i Njesorit", "Meter No", "Nr Njehsorit", "Meter", "Njëhsori"]))} highlight />
            <DataRow label="TIPI I NJEHSORIT" value={show(getVal(["Tipi i njehsorit", "Tipi njesorit", "Type", "Meter Type", "Tipi"]))} />
            <DataRow label="MËNYRA E LEXIMIT" value={show(getVal(["Menyra e leximit", "Mënyra e leximit", "Method", "Menyra Leximit", "Mënyra Leximit"]))} />
            <DataRow label="DATA E LEXIMIT" value={show(getVal(["Data e leximit", "Data e Leximit", "Dita e leximit", "Read Date"]))} />
          </section>

          <section>
            <SectionTitle title="FINANCAT DHE BORXHI" />
            <DataRow label="BORXHI TOTAL" value={show(getVal(["Borgji total", "Borxhi Total", "Borgji", "Borxhi", "Debt", "Borgji_total", "BORXHI TOTAL"]), true)} highlight />
            <DataRow label="FATURA E FUNDIT" value={show(getVal(["Fatura e fundit", "Fatura e Fundit", "Fatura fundit", "Invoice"]), true)} />
            <DataRow label="PAGESA E FUNDIT" value={show(getVal(["Pagesa e fundit", "Pagesa fundit", "Payment"]), true)} />
            <DataRow label="DATA E PAGESËS" value={show(getVal(["Data e pageses", "Data e pagesës", "Data Pageses", "Payment Date"]))} />
          </section>
        </div>

        {/* KOLONA 2 */}
        <div className="space-y-6">
          <section>
            <SectionTitle title="GJENDJET E ENERGJISË" />
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div className="bg-gray-50 p-3 border border-gray-100">
                <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest">T1 Paraprake</div>
                <div className="text-sm font-black text-gray-700">{show(getVal(["t1Paraprake", "t1Previous", "T1 Paraprake", "T1_paraprake", "Gjendja 1"]))}</div>
              </div>
              <div className="bg-blue-50 p-3 border border-blue-100">
                <div className="text-[8px] font-black text-blue-400 uppercase tracking-widest">T1 Tanishme</div>
                <div className="text-sm font-black text-blue-700">{show(getVal(["t1Tanishme", "t1Current", "T1 Tanishme", "T1_tanishme", "Gjendja Re 1"]))}</div>
              </div>
              <div className="bg-gray-50 p-3 border border-gray-100">
                <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest">T2 Paraprake</div>
                <div className="text-sm font-black text-gray-700">{show(getVal(["t2Paraprake", "t2Previous", "T2 Paraprake", "T2_paraprake", "Gjendja 2"]))}</div>
              </div>
              <div className="bg-blue-50 p-3 border border-blue-100">
                <div className="text-[8px] font-black text-blue-400 uppercase tracking-widest">T2 Tanishme</div>
                <div className="text-sm font-black text-blue-700">{show(getVal(["t2Tanishme", "t2Current", "T2 Tanishme", "T2_tanishme", "Gjendja Re 2"]))}</div>
              </div>
            </div>
          </section>

          <section>
            <SectionTitle title="PERSONELI" />
            <DataRow label="LEXUESI" value={show(getVal(["Lexuesi", "Reader", "Lexuesi (Emri/ID)", "Lexuesi Emri"]))} />
            <DataRow label="INKASANTI" value={show(getVal(["Inkasanti", "Collector", "Inkasant", "Inkasanti Emri"]))} />
          </section>

          <section>
            <SectionTitle title="RRJETI & LOKACIONI" />
            <DataRow label="TS-CODE" value={show(getVal(["TS-Code", "TS Code", "Tscode", "Kod Trafo", "Trafokodi"]))} />
            <DataRow label="SHTEGU" value={show(getVal(["Shtegu", "Route", "Route ID", "Ruta"]))} />
            <DataRow label="KOORDINATAT" value={hasMapLink ? `${lat}, ${lon}` : "—"} />
            
            <div className="mt-4 no-print">
               <button 
                 disabled={!hasMapLink}
                 onClick={() => hasMapLink && window.open(`https://www.google.com/maps?q=${lat},${lon}`, '_blank')}
                 className={`w-full py-3 text-[10px] font-black uppercase tracking-[0.2em] border transition-all ${hasMapLink ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' : 'bg-gray-50 text-gray-300 border-gray-100 cursor-not-allowed'}`}
               >
                 Hap në Hartë
               </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default ConsumerProfilePanel;