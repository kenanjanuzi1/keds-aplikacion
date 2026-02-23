
import * as XLSX from 'xlsx';

/**
 * Gjeneron një skedar Excel nga JSON dhe e shkarkon në shfletues.
 */
export const exportToExcelMobile = async (data: any[], fileName: string) => {
  try {
    if (data.length === 0) {
      alert('Nuk ka të dhëna për të eksportuar.');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Aktivitetet");

    XLSX.writeFile(wb, `${fileName}.xlsx`);
  } catch (error) {
    console.error("Export Error:", error);
    alert('Dështoi gjenerimi i skedarit Excel.');
  }
};
