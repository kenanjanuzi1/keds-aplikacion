
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

// Inicializimi i fonteve për pdfmake me kontroll për default exports (esm.sh wrapper)
const P = (pdfMake as any).default || pdfMake;
const F = (pdfFonts as any).default || pdfFonts;

// Sigurohemi që vfs të jetë i qasshëm pavarësisht strukturës së paketimit
if (F && F.pdfMake && F.pdfMake.vfs) {
  P.vfs = F.pdfMake.vfs;
} else if (F && F.vfs) {
  P.vfs = F.vfs;
} else if (F) {
  P.vfs = F;
}

/**
 * Gjeneron një skedar PDF profesional me korniza të plota për të dhënat e konsumatorit.
 */
export const generateConsumerPDF = async (
  title: string, 
  data: Record<string, any>, 
  comment: string, 
  fileName: string,
  typeLabel?: string,
  typeValue?: string
) => {
  try {
    const fieldMapping = [
      { key: 'dmi', label: 'DMI / KODI' },
      { key: 'emri', label: 'Emri i Konsumatorit' },
      { key: 'adresa', label: 'Adresa e plotë' },
      { key: 'tsCode', label: 'TS-CODE' },
      { key: 'shtegu', label: 'SHTEGU / ROUTE' },
      { key: 'grupiTarifor', label: 'Grupi Tarifor' },
      { key: 'nrNjehsorit', label: 'Numri i Njehsorit' },
      { key: 'tipiNjehsorit', label: 'Tipi i Njehsorit' },
      { key: 'lexuesi', label: 'Lexuesi (Emri/ID)' },
      { key: 'inkasanti', label: 'Inkasanti' },
      { key: 't1Paraprake', label: 'T1 Paraprake' },
      { key: 't1Tanishme', label: 'T1 Tanishme' },
      { key: 't2Paraprake', label: 'T2 Paraprake' },
      { key: 't2Tanishme', label: 'T2 Tanishme' },
      { key: 'menyraLeximit', label: 'Mënyra e Leximit' },
      { key: 'dataLeximit', label: 'Data e Leximit' },
      { key: 'statusi', label: 'Statusi' },
      { key: 'faturaFundit', label: 'Fatura Fundit / Borxhi' }
    ];

    const getValue = (key: string, label: string) => {
      if (data[key] !== undefined && data[key] !== null && data[key] !== '') return data[key];
      if (data[label] !== undefined && data[label] !== null && data[label] !== '') return data[label];
      const normLabel = label.toLowerCase().trim();
      const normKey = key.toLowerCase().trim();
      const foundKey = Object.keys(data).find(k => {
        const kLow = k.toLowerCase().trim();
        return kLow === normLabel || kLow === normKey || kLow === normLabel.replace(' e plotë', '');
      });
      return foundKey ? data[foundKey] : undefined;
    };

    const tableRows = [];
    fieldMapping.forEach(field => {
      let val = getValue(field.key, field.label);
      if (val && typeof val === 'object') return;
      if (val === null || val === undefined || String(val).trim() === '' || val === '—') return;
      if ((field.key === 'faturaFundit' || field.label.includes('Fatura')) && !String(val).includes('€')) {
        val = `€${val}`;
      }
      tableRows.push([
        { text: field.label.toUpperCase(), fontSize: 8, bold: true, fillColor: '#f3f4f6', margin: [10, 6, 10, 6], border: [true, true, true, true] },
        { text: String(val).toUpperCase(), fontSize: 9, bold: true, margin: [10, 6, 10, 6], border: [true, true, true, true] }
      ]);
    });

    const docContent: any[] = [
      { columns: [
        { stack: [{ text: 'KEDS', fontSize: 22, bold: true }, { text: 'SISTEMI I RAPORTIMIT NË TERREN', fontSize: 8, bold: true }], width: '60%' },
        { stack: [{ text: title.toUpperCase(), fontSize: 10, bold: true, alignment: 'right' }, { text: `Data: ${new Date().toLocaleString('sq-AL')}`, fontSize: 7, alignment: 'right', color: '#6b7280' }], width: '40%' }
      ]},
      { canvas: [{ type: 'line', x1: 0, y1: 10, x2: 515, y2: 10, lineWidth: 1.5 }] },
      { table: { widths: ['100%'], body: [[{ text: 'TË DHËNAT E PLOTA TË KONSUMATORIT', fontSize: 9, bold: true, color: '#ffffff', fillColor: '#000000', alignment: 'center', margin: [0, 4, 0, 4] }]] }, margin: [0, 20, 0, 0], layout: 'noBorders' },
      { table: { widths: ['35%', '65%'], body: tableRows }, layout: { hLineWidth: () => 1.2, vLineWidth: () => 1.2 } }
    ];

    // SHTESA: Seksioni i Llojit/Arsyes nëse ofrohet (Për Ankesat)
    if (typeLabel && typeValue) {
      docContent.push(
        { table: { widths: ['100%'], body: [[{ text: typeLabel.toUpperCase(), fontSize: 9, bold: true, color: '#ffffff', fillColor: '#000000', alignment: 'center', margin: [0, 4, 0, 4] }]] }, margin: [0, 20, 0, 0], layout: 'noBorders' },
        { table: { widths: ['100%'], body: [[{ text: (typeValue || 'NUK ËSHTË ZGJEDHUR').toUpperCase(), fontSize: 11, bold: true, margin: [15, 10, 15, 10], alignment: 'center' }]] }, layout: { hLineWidth: () => 1.2, vLineWidth: () => 1.2 } }
      );
    }

    // Seksioni i Komenteve
    docContent.push(
      { table: { widths: ['100%'], body: [[{ text: 'PËRSHKRIMI DHE SHËNIMET E TERRENIT', fontSize: 9, bold: true, color: '#ffffff', fillColor: '#000000', alignment: 'center', margin: [0, 4, 0, 4] }]] }, margin: [0, 20, 0, 0], layout: 'noBorders' },
      { table: { widths: ['100%'], body: [[{ text: comment || 'Nuk ka shënime shtesë.', fontSize: 10, italic: true, margin: [15, 15, 15, 15] }]] }, layout: { hLineWidth: () => 1.2, vLineWidth: () => 1.2 } }
    );

    const docDefinition: any = {
      pageSize: 'A4',
      pageMargins: [40, 40, 40, 40],
      content: docContent
    };
    P.createPdf(docDefinition).download(`${fileName}.pdf`);
  } catch (error) {
    console.error("PDF Error:", error);
  }
};

/**
 * Gjeneron PDF-in specifik për Faturën 2026 (KESCO Style)
 */
export const generateInvoice2026PDF = async (consumer: any, calc: any, fileName: string) => {
  try {
    const docDefinition: any = {
      pageSize: 'A4',
      pageMargins: [30, 30, 30, 30],
      content: [
        // Header
        {
          columns: [
            {
              stack: [
                { text: 'KESCO', fontSize: 24, bold: true, color: '#1a365d' },
                { text: 'Fatura - Bill - Račun', fontSize: 8, color: '#666' }
              ],
              width: '50%'
            },
            {
              stack: [
                { text: '14454460', fontSize: 18, bold: true, alignment: 'right' },
                { text: 'NU: 811288887', fontSize: 7, color: '#999', alignment: 'right' }
              ],
              width: '50%'
            }
          ]
        },
        { canvas: [{ type: 'line', x1: 0, y1: 10, x2: 535, y2: 10, lineWidth: 2, lineColor: '#000' }], margin: [0, 0, 0, 15] },

        // Info Box
        {
          table: {
            widths: ['30%', '70%'],
            body: [
              [{ text: 'DMI / KODI', fontSize: 8, bold: true, fillColor: '#f9fafb' }, { text: String(consumer.dmi), fontSize: 12, bold: true }],
              [{ text: 'KONSUMATORI', fontSize: 8, bold: true, fillColor: '#f9fafb' }, { text: String(consumer.emri).toUpperCase(), fontSize: 11, bold: true }],
              [{ text: 'ADRESA', fontSize: 8, bold: true, fillColor: '#f9fafb' }, { text: String(consumer.adresa || '—'), fontSize: 10 }],
              [{ text: 'SHTEGU / ROUTE', fontSize: 8, bold: true, fillColor: '#f9fafb' }, { text: String(consumer.shtegu || '—'), fontSize: 10, bold: true }]
            ]
          },
          layout: { hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 15]
        },

        // Technical Grid
        {
          table: {
            widths: ['25%', '25%', '25%', '25%'],
            body: [
              [
                { text: 'NJEHSORI', fontSize: 7, color: '#666', alignment: 'center' },
                { text: 'GR TARIFOR', fontSize: 7, color: '#666', alignment: 'center' },
                { text: 'KONSTANTA', fontSize: 7, color: '#666', alignment: 'center' },
                { text: 'DATA LEXIMIT', fontSize: 7, color: '#666', alignment: 'center' }
              ],
              [
                { text: String(consumer.nrNjehsorit), fontSize: 10, bold: true, alignment: 'center' },
                { text: String(consumer.grupiTarifor || '4/02'), fontSize: 10, bold: true, alignment: 'center' },
                { text: '1.0000', fontSize: 10, bold: true, alignment: 'center' },
                { text: new Date().toISOString().split('T')[0], fontSize: 10, bold: true, alignment: 'center' }
              ]
            ]
          },
          layout: { hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 15]
        },

        // Readings Table
        {
          table: {
            widths: ['20%', '30%', '30%', '20%'],
            body: [
              [
                { text: 'KODI', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' },
                { text: 'TANISHME', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' },
                { text: 'PARAPRAKE', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' },
                { text: 'DIFERENCA', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' }
              ],
              ['A1 (H)', calc.readings.t1Curr.toFixed(2), calc.readings.t1Prev.toFixed(2), { text: calc.readings.diffT1.toFixed(2), bold: true }],
              ['A2 (L)', calc.readings.t2Curr.toFixed(2), calc.readings.t2Prev.toFixed(2), { text: calc.readings.diffT2.toFixed(2), bold: true }]
            ]
          },
          layout: { hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 15]
        },

        // Totals & Blocks
        {
          table: {
            widths: ['40%', '20%', '20%', '20%'],
            body: [
              [
                { text: 'KOMPONENTI', fontSize: 8, bold: true, fillColor: '#f9fafb' },
                { text: 'KONSUMI', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' },
                { text: 'ÇMIMI (€)', fontSize: 8, bold: true, alignment: 'center', fillColor: '#f9fafb' },
                { text: 'SHUMA (€)', fontSize: 8, bold: true, alignment: 'right', fillColor: '#f9fafb' }
              ],
              ...calc.blocks.map((b: any) => [
                b.label, 
                { text: b.kwh.toFixed(2), alignment: 'center' },
                { text: b.price.toFixed(4), alignment: 'center' },
                { text: b.sum.toFixed(2), alignment: 'right', bold: true }
              ]),
              [
                { text: 'TARIFA FIKSE', colSpan: 3, bold: true }, '', '',
                { text: calc.costs.fixedFee.toFixed(2), alignment: 'right', bold: true }
              ],
              [
                { text: 'TVSH (8%)', colSpan: 3, bold: true }, '', '',
                { text: calc.costs.vat.toFixed(2), alignment: 'right', bold: true }
              ],
              [
                { text: 'TOTALI I FATURËS', colSpan: 3, bold: true, color: '#ffffff', fillColor: '#1d4ed8', fontSize: 14 }, '', '',
                { text: `€${calc.costs.total.toFixed(2)}`, alignment: 'right', bold: true, color: '#ffffff', fillColor: '#1d4ed8', fontSize: 16 }
              ]
            ]
          },
          layout: { hLineColor: () => '#000', vLineColor: () => '#000' },
          margin: [0, 0, 0, 20]
        },

        // Footer Barcode area
        { text: '|||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||||', alignment: 'center', fontSize: 14, margin: [0, 20, 0, 5] },
        {
          columns: [
            { text: 'Pagesa: 2026-01-25', fontSize: 9, bold: true },
            { text: `Ref: ${consumer.dmi}2026`, fontSize: 9, bold: true, alignment: 'center' },
            { text: 'Afati: 2026-02-10', fontSize: 9, bold: true, alignment: 'right' }
          ]
        }
      ]
    };
    P.createPdf(docDefinition).download(`${fileName}.pdf`);
  } catch (error) {
    console.error("Invoice PDF Error:", error);
    alert("Gabim gjatë gjenerimit të faturës PDF.");
  }
};
