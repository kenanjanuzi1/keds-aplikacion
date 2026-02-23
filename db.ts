
import { Dexie, type Table } from 'dexie';
import { Consumer, User, Complaint, FieldReport, Collaborator, PrivateThread, PrivateMessage } from './types';

export interface WorkerCacheEntry {
  id?: number;
  name: string;
  role: 'Lexues' | 'Inkasant';
  workerId: string;
  complaintCount: number;
  reportCount: number;
}

export interface ChatMessage {
  id?: number;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  status: 'sent' | 'pending';
}

export interface AdminNotification {
  id?: number;
  type: string;
  title: string;
  message: string;
  created_at: string;
  is_read: number; // 0 ose 1
}

export interface ActivityWorker {
  id: string;
  name: string;
  role: string;
}

export interface ActivityEntry {
  id?: number;
  created_at: number;
  activity_date: string; 
  consumer_id: string;
  consumer_name: string;
  meter_no: string;
  ts_code?: string;
  address?: string;
  activity_type: 'INKASIM' | 'NEGOCIM' | 'SHKYQJE' | 'RIKYQJE' | 'TJETER';
  disconnect_type?: 'SHTYLLE' | 'NJEHSOR' | 'SIGURESA'; 
  amount?: number;
  currency: string;
  reason?: string;
  comment?: string;
  created_by: string; // Emri i punëtorit kryesor (për backward compatibility)
  team_members?: ActivityWorker[]; // Lista e të gjithë pjesëmarrësve (Ekipi)
}

export interface GrupetMateseLog {
  id?: number;
  action_type: 'ASSIGN' | 'UNASSIGN' | 'COMPLETE_CONFIRMED' | 'UNDO_COMPLETE' | 'DELETE_COMPLETED_RECORD';
  trafo_id: number;
  trafo_name: string;
  ts_code: string;
  user_id: string;
  user_name: string;
  role: string;
  timestamp: number;
  activity_date: string; // YYYY-MM-DD
  details?: string;
}

export class KEDSDatabase extends Dexie {
  consumers!: Table<Consumer>;
  consumers_extra!: Table<Consumer>; 
  lista_shtese!: Table<any>; 
  lista_shtese_items!: Table<any>; 
  grupet_matese!: Table<any>;
  grupet_matese_logs!: Table<GrupetMateseLog>;
  users!: Table<User>;
  complaints!: Table<Complaint>;
  reports!: Table<FieldReport>;
  workers_cache!: Table<WorkerCacheEntry>;
  chat_messages!: Table<ChatMessage>;
  activities!: Table<ActivityEntry>; 
  admin_notifications!: Table<AdminNotification>;
  field_collaborators!: Table<Collaborator>;
  private_threads!: Table<PrivateThread>;
  private_messages!: Table<PrivateMessage>;

  constructor() {
    super('KEDSDatabase');
    
    (this as any).version(35).stores({
      consumers: 'dmi, emri, nrNjehsorit, tsCode, statusi, shtegu, lexuesi, adresa, inkasanti',
      consumers_extra: 'dmi, emri, nrNjehsorit, tsCode, statusi, shtegu, lexuesi, adresa, inkasanti',
      lista_shtese: '++id',
      lista_shtese_items: '++id, *keywords', 
      grupet_matese: '++id, njehsori, tsCode, emri, isCompleted, assignedToId, *keywords',
      grupet_matese_logs: '++id, action_type, trafo_id, user_id, timestamp, activity_date',
      users: '++id, &email, &workerId, role, status, createdAt',
      complaints: '++id, customer_code, status, complaint_type, created_at, ownerUserId',
      reports: '++id, customer_code, report_type, created_at, ownerUserId',
      workers_cache: '++id, name, role, workerId',
      chat_messages: '++id, session_id, role, timestamp, status',
      activities: '++id, consumer_id, meter_no, activity_type, activity_date, created_by, disconnect_type',
      admin_notifications: '++id, type, is_read, created_at',
      field_collaborators: '++id, inkasantId, coworkerId, status',
      private_threads: 'id, participant_user_id, last_message_at',
      private_messages: '++id, thread_id, timestamp'
    });
  }

  async resetDatabase() {
    try {
      await (this as any).delete();
      localStorage.clear();
      window.location.reload();
    } catch (err) {
      console.error("Could not delete database", err);
      const req = indexedDB.deleteDatabase('KEDSDatabase');
      req.onsuccess = () => window.location.reload();
    }
  }
}

export const db = new KEDSDatabase();
