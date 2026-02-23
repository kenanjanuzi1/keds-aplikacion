
/**
 * Sanitizon header-at duke hequr hapësirat, karakteret e padukshme 
 * dhe duke normalizuar whitespace-in.
 */
export const sanitizeHeaders = (headers: string[]): string[] => {
  return headers.map(h => {
    if (!h) return '';
    // Hiq BOM, Zero-width space, trim, dhe zëvendëso whitespace të shumta me 1 space
    return h.replace(/[\u200B-\u200D\uFEFF]/g, '')
            .trim()
            .replace(/\s+/g, ' ');
  });
};

/**
 * Zbulon duplikata në mënyrë case-insensitive.
 */
export const getDuplicateHeaders = (headers: string[]): string[] => {
  const normalized = headers.map(h => h.toLowerCase().trim());
  const duplicates = normalized.filter((item, index) => normalized.indexOf(item) !== index);
  // Kthejmë emrat origjinalë që janë duplikuar
  return Array.from(new Set(headers.filter(h => duplicates.includes(h.toLowerCase().trim()))));
};

/**
 * Siguron që çdo header të jetë unik duke shtuar një sufiks nëse nevojitet.
 * Përdoret kryesisht për eksporte.
 */
export const ensureUniqueHeaders = (headers: string[]): string[] => {
  const seen = new Map<string, number>();
  return headers.map(h => {
    const norm = h.toLowerCase().trim();
    if (seen.has(norm)) {
      const count = seen.get(norm)! + 1;
      seen.set(norm, count);
      return `${h}_${count}`;
    }
    seen.set(norm, 1);
    return h;
  });
};
