
export interface Consumer {
  dmi: string; // Primary Key
  emri?: string;
  adresa?: string;
  grupiTarifor?: string;
  tsCode?: string;
  shtegu?: string;
  t1Paraprake?: string;
  t1Tanishme?: string;
  t2Paraprake?: string;
  t2Tanishme?: string;
  latitude?: string;
  longitude?: string;
  faturaFundit?: string;
  caseCode?: string;
  dataLeximit?: string;
  statusi?: string;
  nrNjehsorit?: string;
  tipiNjehsorit?: string;
  menyraLeximit?: string;
  lexuesi?: string;
  inkasanti?: string;
  borxhiTotal?: string;
  pagesaFundit?: string;
  dataPageses?: string;
  rikthimi?: string;
  extra_data?: any;
}

export type UserRole = 'ADMIN' | 'SUPERVIZOR' | 'LEXUES' | 'INKASANT' | 'VIEWER';
export type UserStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type UserPermission = 
  | 'CAN_IMPORT'
  | 'CAN_EXPORT'
  | 'CAN_EDIT_COMPLAINTS'
  | 'CAN_EDIT_REPORTS';

export interface User {
  id?: number;
  email: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  workerId?: string; // Lidhja me emrin e punëtorit në listën e konsumatorëve
  rejectionReason?: string;
  permissions?: UserPermission[];
  deviceId?: string; // ID unike e pajisjes (për bllokim qasjeje)
  inviteToken?: string; // Kod unik ftese për login-in e parë
  needsPasswordReset?: boolean; // Tregon nëse useri duhet të ndërrojë fjalëkalimin
  lastSeen?: number; // Timestamp për "Presence"
  // Permissions Flags
  canAccessLeximi?: boolean;
  canAccessGrupetMatese?: boolean;
  canAccessAktivitete?: boolean;
  canViewTeamActivity?: boolean; // Leja për të parë panelin e ekipeve
  // Soft Delete / Disable fields
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  isDisabled?: boolean;
  disabledAt?: string;
  disabledBy?: string;
}

export interface Collaborator {
  id?: number;
  inkasantId: string; // ID e inkasantit (workerId ose email)
  coworkerId: string; // ID e bashkëpunëtorit
  coworkerName: string;
  createdAt: string;
  status: 'aktiv' | 'joaktiv';
}

export interface PrivateThread {
  id: string; // UUID
  participant_user_id: string; // Worker Email/ID
  participant_name: string;
  participant_work_no: string;
  last_message_at: number;
  last_message_preview: string;
  unread_count_admin: number;
  unread_count_worker: number;
}

export interface PrivateMessage {
  id?: string;
  thread_id: string;
  sender_id: string;
  sender_role: 'ADMIN' | 'WORKER';
  content: string;
  timestamp: number;
}

export interface CalculatorSnapshot {
  type: 'AMVISNI' | 'KOM_7.02';
  results: {
    baseAmount: number;
    vatAmount: number;
    fixedFee: number;
    totalAmount: number;
    blocks?: any;
  };
  inputs: any;
}

export interface Complaint {
  id?: number;
  ownerUserId: string; 
  assigned_reader_id: string; 
  assigned_reader_name: string;
  customer_code: string; 
  consumer_name: string;
  meter_number: string;
  route_id: string;
  complaint_type: string;
  comment: string;
  priority: "Ulët" | "Mesëm" | "Lartë";
  status: "E hapur" | "Në proces" | "E mbyllur" | "E refuzuar";
  created_at: string; 
  updated_at: string;
  calculator_snapshot?: CalculatorSnapshot; 
  consumerSnapshot: Record<string, any>; 
  source_list?: 'LISTA_SHTESË' | 'LISTA_SHTESË';
  // Meta Info
  createdByName?: string;
  createdByEmail?: string;
  createdAt?: string;
  updatedByName?: string;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface FieldReport {
  id?: number;
  ownerUserId: string;
  customer_code: string;
  consumer_name: string;
  meter_number: string;
  report_type: string;
  comment: string;
  created_at: string;
  assigned_reader_id: string;
  assigned_reader_name: string;
  consumerSnapshot: Record<string, any>;
  source_list?: 'LISTA_KRYESORE' | 'LISTA_SHTESË';
  // Meta Info
  createdByName?: string;
  createdByEmail?: string;
  createdAt?: string;
  updatedByName?: string;
  updatedByEmail?: string;
  updatedAt?: string;
}

export enum ViewMode {
  DASHBOARD = 'DASHBOARD',
  LIST = 'LIST',
  IMPORT = 'IMPORT',
  DETAIL = 'DETAIL',
  COMPLAINTS = 'COMPLAINTS',
  REPORTS = 'REPORTS',
  CALCULATOR = 'CALCULATOR',
  INVOICE_2026 = 'INVOICE_2026',
  PRINT_PREVIEW = 'PRINT_PREVIEW',
  ANALYTICS = 'ANALYTICS',
  ALL_COMPLAINTS = 'ALL_COMPLAINTS',
  ALL_REPORTS = 'ALL_REPORTS',
  STAFF_MANAGER = 'STAFF_MANAGER',
  ADMIN_USERS = 'ADMIN_USERS',
  EXTRA_LIST = 'EXTRA_LIST',
  EXTRA_LIST_DETAIL = 'EXTRA_LIST_DETAIL',
  IMPORT_EXTRA = 'IMPORT_EXTRA',
  GRUPET_MATESE = 'GRUPET_MATESE',
  GRUPET_MATESE_DETAIL = 'GRUPET_MATESE_DETAIL',
  IMPORT_GRUPET_MATESE = 'IMPORT_GRUPET_MATESE',
  CHAT = 'CHAT',
  EXTRA_LIST_ACTIVITIES = 'EXTRA_LIST_ACTIVITIES',
  ACTIVITIES_HISTORY = 'ACTIVITIES_HISTORY',
  COLLABORATORS = 'COLLABORATORS',
  TEAM_DASHBOARD = 'TEAM_DASHBOARD',
  MONITORIMI = 'MONITORIMI'
}
