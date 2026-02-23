
import { db, ActivityEntry } from '../db';

/**
 * RUAJTJA LOKALE E AKTIVITETIT
 * E hequr çdo thirrje Supabase/Edge për punë 100% Offline.
 */
export const insertActivity = async (payload: Omit<ActivityEntry, 'id' | 'created_at' | 'activity_date'>) => {
  try {
    const now = new Date();
    const entry: ActivityEntry = {
      ...payload,
      created_at: now.getTime(),
      activity_date: now.toISOString().split('T')[0]
    };
    
    // Ruajtja vetëm në Dexie (IndexedDB)
    await db.activities.add(entry);
    console.log("[OfflineMode] Aktiviteti u ruajt lokalisht.");
    
    return { success: true, mode: 'OFFLINE' };
  } catch (error: any) {
    console.error("Dexie Insert Error:", error);
    throw new Error("Gabim kritik në memorien lokale: " + error.message);
  }
};

/**
 * MARRJA E AKTIVITETEVE NGA MEMORIA LOKALE
 */
export const fetchActivities = async (filters: { query?: string; type?: string }) => {
  try {
    let collection;

    if (filters.type === 'SHKYQJE_NJEHSOR') {
      collection = db.activities.where('activity_type').equals('SHKYQJE').and(a => a.disconnect_type === 'NJEHSOR');
    } else if (filters.type && filters.type !== 'ALL') {
      collection = db.activities.where('activity_type').equals(filters.type);
    } else {
      collection = db.activities.toCollection();
    }

    let results = await collection.reverse().sortBy('created_at');

    if (filters.query) {
      const q = filters.query.toLowerCase();
      results = results.filter(a => 
        a.consumer_id.toLowerCase().includes(q) ||
        a.consumer_name.toLowerCase().includes(q) ||
        a.meter_no.toLowerCase().includes(q)
      );
    }

    return results;
  } catch (error) {
    console.error("Dexie Fetch Error:", error);
    return [];
  }
};

/**
 * TOTALI LOKAL I INKASIMIT SOT
 */
export const fetchDailyCollectionTotal = async (): Promise<number> => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const todaysActivities = await db.activities
      .where('activity_date')
      .equals(today)
      .toArray();
    
    return todaysActivities
      .filter(a => a.activity_type === 'INKASIM')
      .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  } catch {
    return 0;
  }
};
