
import { supabase } from './supabase';
import { User, Consumer, Complaint, FieldReport, Collaborator } from '../types';

const ADMIN_EMAIL = "kenanjanuzi1@gmail.com";
const ADMIN_ID = "12576";

export const api = {
  auth: {
    async login(identifier: string): Promise<{ user: User | null, error: string | null }> {
      try {
        let user: User | null = null;
        const id = identifier.trim().toUpperCase();

        if (id === ADMIN_ID) {
          const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', ADMIN_EMAIL)
            .single();

          if (error && error.code !== 'PGRST116') throw error; // PGRST116 is 'not found'
          user = data;
        } else {
          const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('workerId', id)
            .single();

          if (error && error.code !== 'PGRST116') throw error;
          user = data;
        }

        return { user, error: null };
      } catch (err: any) {
        console.error("Login error:", err);
        return { user: null, error: err.message };
      }
    },

    async createAdmin(user: User): Promise<User | null> {
      const { data, error } = await supabase
        .from('users')
        .insert([user])
        .select()
        .single();

      if (error) {
        console.error("Error creating admin:", error);
        return null;
      }
      return data;
    },

    async updateUser(id: number, updates: Partial<User>): Promise<void> {
      const { error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
    },

    async getUser(email: string): Promise<User | null> {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error("Error fetching user:", error);
        return null;
      }
      return data;
    },

    async updateLastSeen(id: number): Promise<void> {
      await supabase.from('users').update({ lastSeen: Date.now() }).eq('id', id);
    },

    async register(user: User): Promise<{ success: boolean, error: string | null }> {
      const { error } = await supabase.from('users').insert([user]);
      if (error) return { success: false, error: error.message };
      return { success: true, error: null };
    },

    async getAllUsers(): Promise<User[]> {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('createdAt', { ascending: false });

      if (error) {
        console.error("Error fetching all users:", error);
        return [];
      }
      return data || [];
    }
  },

  notifications: {
    async create(notification: any): Promise<void> {
      await supabase.from('admin_notifications').insert([notification]);
    }
  },

  consumers: {
    async get(dmi: string): Promise<Consumer | null> {
      const { data, error } = await supabase
        .from('consumers')
        .select('*')
        .eq('dmi', dmi)
        .single();

      if (error) {
        console.error("Error fetching consumer:", error);
        return null;
      }
      return data;
    },

    async search(term: string, page: number, pageSize: number): Promise<Consumer[]> {
      const from = page * pageSize;
      const to = from + pageSize - 1;

      if (!term) {
        const { data } = await supabase
          .from('consumers')
          .select('*')
          .order('dmi', { ascending: true })
          .range(from, to);
        return data || [];
      }

      // Search by DMI
      let { data: dmiData } = await supabase
        .from('consumers')
        .select('*')
        .ilike('dmi', `${term}%`)
        .range(0, pageSize); // Limit search results for performance

      if (dmiData && dmiData.length >= pageSize) return dmiData;

      // Search by Name
      let { data: nameData } = await supabase
        .from('consumers')
        .select('*')
        .ilike('emri', `${term}%`)
        .range(0, pageSize);

      // Search by Meter
      let { data: meterData } = await supabase
        .from('consumers')
        .select('*')
        .ilike('nrNjehsorit', `${term}%`)
        .range(0, pageSize);

      // Combine and deduplicate
      const combined = [...(dmiData || []), ...(nameData || []), ...(meterData || [])];
      const unique = Array.from(new Map(combined.map(item => [item.dmi, item])).values());

      return unique.slice(0, pageSize);
    },

    async count(): Promise<number> {
      const { count } = await supabase
        .from('consumers')
        .select('*', { count: 'exact', head: true });
      return count || 0;
    },

    async clear(): Promise<void> {
      // Supabase doesn't have a simple "truncate" for clients usually, 
      // but we can delete all rows. 
      // WARNING: This might timeout for large tables. 
      // Better approach is to use a stored procedure or just delete in batches if needed.
      // For now, we will assume the user has permissions to delete all.
      const { error } = await supabase.from('consumers').delete().neq('dmi', '000000'); // Hack to delete all
      if (error) throw error;
    },

    async bulkImport(consumers: Consumer[]): Promise<void> {
      const { error } = await supabase.from('consumers').upsert(consumers);
      if (error) throw error;
    }
  },

  extraList: {
    async clear(): Promise<void> {
      const { error } = await supabase.from('lista_shtese_items').delete().neq('id', -1);
      if (error) throw error;
    },

    async bulkImport(items: any[]): Promise<void> {
      const { error } = await supabase.from('lista_shtese_items').insert(items);
      if (error) throw error;
    },

    async getAll(page: number, pageSize: number): Promise<any[]> {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data } = await supabase
        .from('lista_shtese_items')
        .select('*')
        .range(from, to);
      return data || [];
    },

    async search(term: string, page: number = 0, pageSize: number = 20): Promise<any[]> {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data } = await supabase
        .from('lista_shtese_items')
        .select('*')
        .contains('keywords', [term.toLowerCase()])
        .range(from, to);
      return data || [];
    },

    async count(term?: string): Promise<number> {
      let query = supabase.from('lista_shtese_items').select('*', { count: 'exact', head: true });
      if (term) {
        query = query.contains('keywords', [term.toLowerCase()]);
      }
      const { count } = await query;
      return count || 0;
    }
  },

  complaints: {
    async getByConsumer(dmi: string): Promise<Complaint[]> {
      const { data } = await supabase
        .from('complaints')
        .select('*')
        .eq('customer_code', dmi)
        .order('created_at', { ascending: false });
      return data || [];
    },

    async getAll(): Promise<Complaint[]> {
      const { data } = await supabase
        .from('complaints')
        .select('*')
        .order('created_at', { ascending: false });
      return data || [];
    },

    async create(complaint: Complaint): Promise<void> {
      const { error } = await supabase.from('complaints').insert([complaint]);
      if (error) throw error;
    }
  },

  reports: {
    async getByConsumer(dmi: string): Promise<FieldReport[]> {
      const { data } = await supabase
        .from('reports')
        .select('*')
        .eq('customer_code', dmi)
        .order('created_at', { ascending: false });
      return data || [];
    },

    async getAll(): Promise<FieldReport[]> {
      const { data } = await supabase
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false });
      return data || [];
    },

    async create(report: FieldReport): Promise<void> {
      const { error } = await supabase.from('reports').insert([report]);
      if (error) throw error;
    }
  },

  grupetMatese: {
    async update(id: number, updates: any): Promise<void> {
      const { error } = await supabase.from('grupet_matese').update(updates).eq('id', id);
      if (error) throw error;
    },
    async logAction(log: any): Promise<void> {
      const { error } = await supabase.from('grupet_matese_logs').insert([log]);
      if (error) throw error;
    }
  },

  collaborators: {
    async add(collab: Collaborator): Promise<void> {
      const { error } = await supabase.from('field_collaborators').insert([collab]);
      if (error) throw error;
    },
    async remove(inkasantId: string, coworkerId: string): Promise<void> {
      const { error } = await supabase.from('field_collaborators')
        .update({ status: 'joaktiv' })
        .eq('inkasantId', inkasantId)
        .eq('coworkerId', coworkerId)
        .eq('status', 'aktiv');
      if (error) throw error;
    }
  },

  activities: {
    async create(activity: any): Promise<void> {
      // Ensure created_at and activity_date are set if not present
      const now = new Date();
      const payload = {
        ...activity,
        created_at: activity.created_at || now.getTime(),
        activity_date: activity.activity_date || now.toISOString().split('T')[0]
      };

      const { error } = await supabase.from('activities').insert([payload]);
      if (error) throw error;
    },

    async getDailyTotal(): Promise<number> {
      const today = new Date().toISOString().split('T')[0];
      const { data } = await supabase
        .from('activities')
        .select('amount')
        .eq('activity_type', 'INKASIM')
        .eq('activity_date', today);

      if (!data) return 0;
      return data.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    },

    async getAll(filters?: { query?: string; type?: string }): Promise<any[]> {
      let query = supabase
        .from('activities')
        .select('*')
        .order('created_at', { ascending: false });

      if (filters?.type && filters.type !== 'ALL') {
        if (filters.type === 'SHKYQJE_NJEHSOR') {
          query = query.eq('activity_type', 'SHKYQJE').eq('disconnect_type', 'NJEHSOR');
        } else {
          query = query.eq('activity_type', filters.type);
        }
      }

      if (filters?.query) {
        const q = filters.query;
        query = query.or(`consumer_id.ilike.%${q}%,consumer_name.ilike.%${q}%,meter_no.ilike.%${q}%`);
      }

      const { data } = await query;
      return data || [];
    }
  },

  dashboard: {
    async getStats(): Promise<{ total: number, activeComplaints: number, extraCount: number }> {
      const { count: total } = await supabase
        .from('consumers')
        .select('*', { count: 'exact', head: true });

      const { count: activeComplaints } = await supabase
        .from('complaints')
        .select('*', { count: 'exact', head: true })
        .neq('status', 'E mbyllur');

      const { count: extraCount } = await supabase
        .from('lista_shtese_items')
        .select('*', { count: 'exact', head: true });

      return {
        total: total || 0,
        activeComplaints: activeComplaints || 0,
        extraCount: extraCount || 0
      };
    }
  },

  threads: {
    async getUnreadCount(user: User): Promise<number> {
      const isAdmin = user.role === 'ADMIN' || user.role === 'SUPERVIZOR';
      const { data } = await supabase
        .from('private_threads')
        .select(isAdmin ? 'unread_count_admin' : 'unread_count_worker');

      if (!data) return 0;
      return data.reduce((sum, t: any) => sum + (isAdmin ? (t.unread_count_admin || 0) : (t.unread_count_worker || 0)), 0);
    },
    async getAll(): Promise<any[]> {
      const { data } = await supabase.from('private_threads').select('*').order('last_message_at', { ascending: false });
      return data || [];
    },
    async upsert(thread: any): Promise<void> {
      const { error } = await supabase.from('private_threads').upsert([thread]);
      if (error) throw error;
    }
  },

  messages: {
    async add(message: any): Promise<void> {
      const { error } = await supabase.from('private_messages').insert([message]);
      if (error) throw error;
    },
    async getByThread(threadId: string): Promise<any[]> {
      const { data } = await supabase
        .from('private_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('timestamp', { ascending: true });
      return data || [];
    }
  }
};
