
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { User, UserRole, UserPermission, UserStatus } from '../types';
import { api } from '../services/api';

const ADMIN_EMAIL = "kenanjanuzi1@gmail.com";
const ADMIN_ID = "12576";

const AdminUsers: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ONLINE'>('PENDING');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('VIEWER');
  const [workerName, setWorkerName] = useState('');

  // States për Modal-in e ri të shtimit të përdoruesit
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formEmri, setFormEmri] = useState('');
  const [formMbiemri, setFormMbiemri] = useState('');
  const [formNrPune, setFormNrPune] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('LEXUES');
  const [formStatus, setFormStatus] = useState<UserStatus>('APPROVED');
  const [formPass, setFormPass] = useState('');
  const [formConfirmPass, setFormConfirmPass] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [canLeximi, setCanLeximi] = useState(false);
  const [canGrupet, setCanGrupet] = useState(false);
  const [userPermissions, setUserPermissions] = useState<UserPermission[]>([]);

  const users = useLiveQuery(() => db.users.toArray(), []);

  // Sync users from Supabase on mount
  React.useEffect(() => {
    const fetchUsers = async () => {
      try {
        const remoteUsers = await api.auth.getAllUsers();
        if (remoteUsers.length > 0) {
          await db.users.clear();
          await db.users.bulkAdd(remoteUsers);
        }
      } catch (err) {
        console.error("Failed to sync users from Supabase", err);
      }
    };
    fetchUsers();
  }, []);

  const onlineUsers = useMemo(() => {
    if (!users) return [];
    const now = Date.now();
    return users.filter(u => !u.isDisabled && !u.isDeleted && u.lastSeen && (now - u.lastSeen < 60000));
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (activeTab === 'ONLINE') return onlineUsers;
    return users?.filter(u =>
      !u.isDisabled &&
      !u.isDeleted &&
      u.status === activeTab &&
      u.email !== ADMIN_EMAIL &&
      u.workerId !== ADMIN_ID
    ) || [];
  }, [users, activeTab, onlineUsers]);

  const togglePermission = (perm: UserPermission) => {
    if (userPermissions.includes(perm)) {
      setUserPermissions(userPermissions.filter(p => p !== perm));
    } else {
      setUserPermissions([...userPermissions, perm]);
    }
  };

  const handleApprove = async () => {
    if (!editingUser || !editingUser.id) return;
    try {
      const updates = {
        status: 'APPROVED' as UserStatus,
        role: selectedRole,
        permissions: userPermissions,
        canAccessLeximi: canLeximi,
        canAccessGrupetMatese: canGrupet,
        workerId: workerName
      };

      // Përditëso në Supabase
      await api.auth.updateUser(editingUser.id, updates);

      // Përditëso lokalisht
      await db.users.update(editingUser.id, updates);

      setEditingUser(null);
      setWorkerName('');
      setUserPermissions([]);
      alert("Përdoruesi u përditësua me sukses!");
    } catch (err) {
      console.error(err);
      alert("Gabim gjatë procesimit.");
    }
  };

  const handleDisableUser = async (user: User) => {
    if (user.workerId === ADMIN_ID || user.email === ADMIN_EMAIL) {
      alert("Admini kryesor nuk mund të çaktivizohet.");
      return;
    }
    if (!user.id) return;
    if (!window.confirm(`ÇAKTIVIZO USERIN: ${user.firstName} ${user.lastName}?`)) return;

    try {
      const updates = {
        isDisabled: true,
        disabledAt: new Date().toISOString(),
        disabledBy: ADMIN_ID,
        status: 'REJECTED' as const,
        lastSeen: 0
      };

      // Përditëso në Supabase
      await api.auth.updateUser(user.id, updates);

      // Përditëso lokalisht
      await db.users.update(user.id, updates);
      alert("Përdoruesi u çaktivizua.");
    } catch (err) {
      console.error(err);
      alert("Gabim gjatë çaktivizimit.");
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    // Validime
    if (!formEmri || !formMbiemri || !formNrPune || !formPass || !formConfirmPass) {
      setFormError('Të gjitha fushat janë të detyrueshme.');
      return;
    }
    if (formPass.length < 6) {
      setFormError('Fjalëkalimi duhet të ketë së paku 6 karaktere.');
      return;
    }
    if (formPass !== formConfirmPass) {
      setFormError('Fjalëkalimet nuk përputhen.');
      return;
    }

    setIsSaving(true);
    try {
      const cleanWorkerId = formNrPune.trim().toUpperCase();

      // Kontrollo unikalitetin
      const existing = await db.users.where('workerId').equals(cleanWorkerId).first();
      if (existing) {
        setFormError('Ky Nr Pune ekziston.');
        setIsSaving(false);
        return;
      }

      // Krijo virtual email për të kënaqur indexin unik në DB
      const virtualEmail = `${cleanWorkerId.toLowerCase()}@keds.local`;

      const newUser: User = {
        firstName: formEmri.trim(),
        lastName: formMbiemri.trim(),
        workerId: cleanWorkerId,
        email: virtualEmail,
        password: formPass,
        role: formRole,
        status: formStatus,
        createdAt: new Date().toISOString(),
        permissions: [],
        isDisabled: false,
        needsPasswordReset: false
      };

      // Ruaj në Supabase
      const { success, error: apiError } = await api.auth.register(newUser);

      if (!success) {
        setFormError('Gabim nga serveri: ' + (apiError || ''));
        setIsSaving(false);
        return;
      }

      // Sync të gjithë userat nga supabase përsëri që të marrin ID-në e saktë nga serveri
      const remoteUsers = await api.auth.getAllUsers();
      if (remoteUsers.length > 0) {
        await db.users.clear();
        await db.users.bulkAdd(remoteUsers);
      } else {
        await db.users.add(newUser);
      }

      // Reset form dhe mbyll modal
      setIsAddModalOpen(false);
      setFormEmri('');
      setFormMbiemri('');
      setFormNrPune('');
      setFormPass('');
      setFormConfirmPass('');
      setFormRole('LEXUES');
      setFormStatus('APPROVED');
      alert("Përdoruesi u shtua me sukses në Supabase.");
    } catch (err) {
      console.error(err);
      setFormError('Gabim gjatë ruajtjes së përdoruesit.');
    } finally {
      setIsSaving(false);
    }
  };

  const PERMISSION_LABELS: Record<UserPermission, string> = {
    CAN_IMPORT: "Lejo Importin",
    CAN_EXPORT: "Lejo Exportin/Printimin",
    CAN_EDIT_COMPLAINTS: "Lejo Menaxhimin e Ankesave",
    CAN_EDIT_REPORTS: "Lejo Menaxhimin e Raporteve"
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-24">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-gray-800 uppercase tracking-tight">Administrimi i Përdoruesve</h1>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest italic">Kontrolli i qasjeve</p>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="bg-blue-700 text-white px-6 py-3 rounded-none text-[10px] font-black uppercase tracking-widest hover:bg-blue-800 transition shadow-lg"
        >
          Shto Përdorues
        </button>
      </div>

      <div className="flex bg-white p-1 rounded-none shadow-inner border border-gray-100 w-full md:max-w-fit">
        {(['PENDING', 'APPROVED', 'REJECTED', 'ONLINE'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`flex-1 md:flex-none px-6 py-2 text-[10px] font-black uppercase transition-all ${activeTab === tab ? 'bg-blue-700 text-white shadow-lg' : 'text-gray-400'}`}>
            {tab === 'PENDING' ? 'Kërkesat' : tab === 'APPROVED' ? 'Aprovuar' : tab === 'REJECTED' ? 'Refuzuar' : 'Aktivë Tani'}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-none shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[800px]">
            <thead className="bg-gray-50/50 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b">
              <tr>
                <th className="px-6 py-4">Përdoruesi</th>
                <th className="px-6 py-4">ID Pune</th>
                <th className="px-6 py-4">Aktiviteti</th>
                <th className="px-6 py-4">Roli</th>
                <th className="px-6 py-4 text-right">Veprime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-[11px]">
              {filteredUsers.map(user => (
                <tr key={user.id} className="hover:bg-blue-50/20 transition">
                  <td className="px-6 py-4">
                    <div className="font-black text-gray-800 uppercase">{user.firstName} {user.lastName}</div>
                    <div className="text-[9px] font-bold text-gray-400">Pajisja: {user.deviceId ? 'E lidhur' : 'Jo'}</div>
                  </td>
                  <td className="px-6 py-4 font-black text-blue-600">{user.workerId}</td>
                  <td className="px-6 py-4 uppercase text-[8px] font-bold">{user.lastSeen ? 'Aktiv' : 'Joaktiv'}</td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 text-[9px] font-black uppercase bg-green-50 text-green-700">{user.role}</span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button onClick={() => {
                      setEditingUser(user);
                      setSelectedRole(user.role);
                      setWorkerName(user.workerId || '');
                      setUserPermissions(user.permissions || []);
                      setCanLeximi(user.canAccessLeximi || false);
                      setCanGrupet(user.canAccessGrupetMatese || false);
                    }} className="bg-blue-700 text-white px-3 py-1.5 text-[9px] font-black uppercase">Edito</button>
                    <button onClick={() => handleDisableUser(user)} className="bg-red-50 text-red-600 px-3 py-1.5 text-[9px] font-black uppercase">Blloko</button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-400 uppercase font-bold text-[10px] tracking-widest italic">Nuk ka përdorues në këtë kategori</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL PER SHTIMIN E PERDORUESIT TE RI */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-gray-900/90 z-[150] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white p-8 max-w-2xl w-full rounded-none shadow-2xl space-y-6 my-8">
            <div className="flex justify-between items-center border-b pb-4">
              <h2 className="text-xl font-black text-gray-800 uppercase tracking-tight">Shto Përdorues të Ri</h2>
              <button onClick={() => setIsAddModalOpen(false)} className="text-gray-400 hover:text-black transition text-2xl font-black">&times;</button>
            </div>

            {formError && (
              <div className="bg-red-50 text-red-700 p-3 text-[10px] font-black uppercase border border-red-200 text-center animate-shake">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Emri</label>
                  <input type="text" value={formEmri} onChange={e => setFormEmri(e.target.value)} className="w-full p-3 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-100" placeholder="Emri" required />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Mbiemri</label>
                  <input type="text" value={formMbiemri} onChange={e => setFormMbiemri(e.target.value)} className="w-full p-3 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-100" placeholder="Mbiemri" required />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Nr Pune / ID Pune (Unik)</label>
                  <input type="text" value={formNrPune} onChange={e => setFormNrPune(e.target.value)} className="w-full p-3 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-100" placeholder="Psh: 12576" required />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Roli</label>
                  <select value={formRole} onChange={e => setFormRole(e.target.value as UserRole)} className="w-full p-3 bg-gray-50 border-none font-black text-sm outline-none">
                    <option value="LEXUES">PUNËTOR (LEXUES)</option>
                    <option value="INKASANT">INKASANT</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Statusi</label>
                  <select value={formStatus} onChange={e => setFormStatus(e.target.value as UserStatus)} className="w-full p-3 bg-gray-50 border-none font-black text-sm outline-none">
                    <option value="APPROVED">AKTIV</option>
                    <option value="PENDING">JO AKTIV (NË PRITJE)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Fjalëkalimi (Min. 6)</label>
                  <input type="password" value={formPass} onChange={e => setFormPass(e.target.value)} className="w-full p-3 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-100" placeholder="••••••••" required />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block">Konfirmo Fjalëkalimin</label>
                  <input type="password" value={formConfirmPass} onChange={e => setFormConfirmPass(e.target.value)} className="w-full p-3 bg-gray-50 border-none font-bold text-sm outline-none focus:ring-2 focus:ring-blue-100" placeholder="••••••••" required />
                </div>
              </div>

              <div className="flex gap-2 pt-6">
                <button type="submit" disabled={isSaving} className="flex-1 bg-blue-700 text-white py-4 font-black uppercase text-xs tracking-widest shadow-xl hover:bg-blue-800 active:scale-95 transition disabled:opacity-50">
                  {isSaving ? 'Duke u ruajtur...' : 'KRIJO PËRDORUESIN'}
                </button>
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-6 bg-gray-100 text-gray-400 font-black uppercase text-xs tracking-widest">Anulo</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PER EDITIMIN E PERDORUESIT */}
      {editingUser && (
        <div className="fixed inset-0 bg-gray-900/90 z-[120] flex items-center justify-center p-4">
          <div className="bg-white p-8 max-w-lg w-full rounded-none shadow-2xl space-y-6">
            <h2 className="text-xl font-black text-gray-800 uppercase tracking-tight border-b pb-4">Detajet e Qasjes</h2>

            <div className="grid grid-cols-1 gap-6">
              <div className="space-y-1">
                <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Roli në Sistem</label>
                <select className="w-full p-3 bg-gray-50 border-none font-black text-xs" value={selectedRole} onChange={(e) => setSelectedRole(e.target.value as UserRole)}>
                  <option value="VIEWER">VIEWER</option>
                  <option value="LEXUES">LEXUES</option>
                  <option value="INKASANT">INKASANT</option>
                  <option value="SUPERVIZOR">SUPERVIZOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-blue-50 p-4 border border-blue-100">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={canLeximi} onChange={(e) => setCanLeximi(e.target.checked)} className="w-5 h-5 accent-blue-700" />
                  <span className="text-[10px] font-black uppercase text-blue-900">Lejo Leximin</span>
                </label>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={canGrupet} onChange={(e) => setCanGrupet(e.target.checked)} className="w-5 h-5 accent-blue-700" />
                  <span className="text-[10px] font-black uppercase text-blue-900">Lejo Grupet</span>
                </label>
              </div>

              <div className="space-y-3 pt-4 border-t">
                <label className="text-[9px] font-black text-gray-400 uppercase block">Lejet e Veçanta</label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(PERMISSION_LABELS) as UserPermission[]).map(perm => (
                    <label key={perm} className="flex items-center gap-2 p-2 bg-gray-50 text-[9px] font-black uppercase cursor-pointer">
                      <input type="checkbox" checked={userPermissions.includes(perm)} onChange={() => togglePermission(perm)} />
                      {PERMISSION_LABELS[perm]}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <button onClick={handleApprove} className="flex-1 bg-blue-700 text-white py-4 font-black uppercase text-[10px]">Ruaj Ndryshimet</button>
              <button onClick={() => setEditingUser(null)} className="px-6 bg-gray-100 text-gray-400 font-black uppercase text-[10px]">Anulo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsers;
