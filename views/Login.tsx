
import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User, UserPermission } from '../types';
import Register from './Register';
import KedsLogo from '../components/KedsLogo';

interface LoginProps {
  onLoginSuccess: (user: User) => void;
  onResetCache?: () => void;
}

const ADMIN_EMAIL = "kenanjanuzi1@gmail.com";
const ADMIN_ID = "12576";
const ALL_PERMISSIONS: UserPermission[] = ['CAN_IMPORT', 'CAN_EXPORT', 'CAN_EDIT_COMPLAINTS', 'CAN_EDIT_REPORTS'];

const Login: React.FC<LoginProps> = ({ onLoginSuccess, onResetCache }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isResettingPass, setIsResettingPass] = useState(false);
  const [userToReset, setUserToReset] = useState<User | null>(null);

  const [workerIdInput, setWorkerIdInput] = useState(''); 
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState('');

  useEffect(() => {
    let deviceId = localStorage.getItem('keds_device_uuid');
    if (!deviceId) {
      deviceId = 'DEV-' + Math.random().toString(36).substring(2, 15).toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
      localStorage.setItem('keds_device_uuid', deviceId);
    }
    setCurrentDeviceId(deviceId);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const identifier = workerIdInput.trim().toUpperCase();
      let { user, error: loginError } = await api.auth.login(identifier);

      if (loginError) {
        setError('Gabim gjatë identifikimit: ' + loginError);
        setLoading(false);
        return;
      }

      if (!user && identifier === ADMIN_ID) {
        // Create Admin if not exists
        const newAdmin: User = { 
          email: ADMIN_EMAIL, 
          password, 
          firstName: 'Admin', 
          lastName: 'Global', 
          workerId: ADMIN_ID, 
          role: 'ADMIN', 
          status: 'APPROVED', 
          permissions: ALL_PERMISSIONS, 
          createdAt: new Date().toISOString(), 
          deviceId: currentDeviceId,
          isDisabled: false
        };
        const created = await api.auth.createAdmin(newAdmin);
        if (created) {
            user = created;
        } else {
            setError('Gabim gjatë krijimit të administratorit.');
            setLoading(false);
            return;
        }
      }

      if (user) {
        if (user.isDisabled === true) {
          setError('Llogaria është çaktivizuar nga administratori.');
          setLoading(false);
          return;
        }

        const isTokenMatch = user.inviteToken && user.inviteToken === password;
        const isPasswordMatch = user.password && user.password === password;

        if (isTokenMatch || isPasswordMatch) {
          if (user.workerId === ADMIN_ID || user.email === ADMIN_EMAIL) {
             user.status = 'APPROVED';
             user.role = 'ADMIN';
             user.permissions = ALL_PERMISSIONS;
             onLoginSuccess(user);
             return;
          }

          if (user.status === 'REJECTED') {
            setError('Qasja juaj është refuzuar.');
            setLoading(false);
            return;
          }

          if (user.status === 'PENDING' && !isTokenMatch && !user.needsPasswordReset) {
            setError('Llogaria juaj është në pritje të aprovimit nga Admini.');
            setLoading(false);
            return;
          }

          if (isTokenMatch || user.needsPasswordReset) {
            setUserToReset(user);
            setIsResettingPass(true);
            setLoading(false);
            return;
          }

          if (!user.deviceId) {
            await api.auth.updateUser(user.id!, { deviceId: currentDeviceId });
            user.deviceId = currentDeviceId;
            onLoginSuccess(user);
          } else if (user.deviceId !== currentDeviceId) {
            setError('Kjo llogari është e lidhur me një pajisje tjetër. Kontaktoni Adminin.');
          } else {
            onLoginSuccess(user);
          }
        } else {
          setError('Fjalëkalimi është i pasaktë.');
        }
      } else {
        setError('Nuk u gjet përdorues me këtë numër pune.');
      }
    } catch (err: any) { 
      setError('Gabim gjatë identifikimit: ' + err.message); 
    } finally { 
      setLoading(false); 
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToReset || !userToReset.id) return;
    if (newPassword.length < 6) return setError('Fjalëkalimi i ri duhet të jetë së paku 6 karaktere.');
    if (newPassword !== confirmPassword) return setError('Fjalëkalimet nuk përputhen.');

    setLoading(true);
    try {
      await api.auth.updateUser(userToReset.id, {
        password: newPassword,
        inviteToken: undefined, // Clear token
        needsPasswordReset: false,
        status: 'APPROVED',
        deviceId: currentDeviceId
      });
      // Re-fetch user to get updated state
      const { user: updatedUser } = await api.auth.login(userToReset.workerId || '');
      if (updatedUser) onLoginSuccess(updatedUser);
    } catch (err) {
      setError('Gabim gjatë ruajtjes së fjalëkalimit të ri.');
    } finally {
      setLoading(false);
    }
  };

  if (isRegistering) return <Register onBack={() => setIsRegistering(false)} />;

  if (isResettingPass) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
        <div className="bg-white p-8 rounded-none shadow-2xl w-full max-w-md animate-slideUp space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-black text-gray-800 uppercase tracking-tighter">Aktivizimi i Llogarisë</h2>
            <p className="text-gray-500 mt-2 font-bold text-[10px] uppercase tracking-widest leading-relaxed">Ju lutem vendosni një fjalëkalim personal për të vazhduar.</p>
          </div>
          {error && <div className="bg-red-50 text-red-700 p-3 text-[10px] font-black uppercase border border-red-200 text-center">{error}</div>}
          <form onSubmit={handlePasswordReset} className="space-y-4">
            <div>
              <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Fjalëkalimi i ri</label>
              <input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none text-xs font-bold outline-none shadow-inner" placeholder="••••••••" />
            </div>
            <div>
              <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Konfirmo Fjalëkalimin</label>
              <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none text-xs font-bold outline-none shadow-inner" placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loading} className="w-full bg-green-600 text-white py-4 font-black uppercase tracking-widest text-xs hover:bg-green-700 transition shadow-lg">Ruaj & Kyçu</button>
            <button type="button" onClick={() => setIsResettingPass(false)} className="w-full text-[10px] font-black text-gray-300 uppercase tracking-widest">Anulo</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white p-10 md:p-12 rounded-none shadow-2xl w-full max-w-md animate-slideUp border border-gray-100">
        <div className="text-center mb-10">
          <div className="flex justify-center mb-8">
            <KedsLogo className="h-14" />
          </div>
          <h2 className="text-xl font-bold text-gray-800 uppercase tracking-tight">Work App</h2>
          <p className="text-gray-400 mt-1 font-medium text-[11px] uppercase tracking-widest">Sistemi i Menaxhimit në Terren</p>
        </div>

        {error && <div className="bg-red-50 text-red-700 p-3 text-[10px] font-black uppercase mb-4 border border-red-200 text-center">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Numri i Punës (ID)</label>
            <input 
              type="text" 
              required 
              value={workerIdInput} 
              onChange={(e) => setWorkerIdInput(e.target.value)} 
              className="w-full px-4 py-3.5 bg-gray-50 border border-gray-100 text-sm font-bold outline-none focus:border-blue-500 transition shadow-sm" 
              placeholder="P.sh. 12576" 
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Fjalëkalimi</label>
            <input 
              type="password" 
              required 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              className="w-full px-4 py-3.5 bg-gray-50 border border-gray-100 text-sm font-bold outline-none focus:border-blue-500 transition shadow-sm" 
              placeholder="••••••••" 
            />
          </div>
          <button type="submit" disabled={loading} className="w-full bg-[#003399] text-white py-4 font-bold uppercase tracking-widest text-[12px] hover:bg-blue-900 transition shadow-lg">
            {loading ? 'Duke u lidhur...' : 'Kyçuni në Sistem'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <button onClick={() => setIsRegistering(true)} className="text-[11px] font-bold text-blue-700 uppercase tracking-widest hover:underline">Krijoni Llogari të re</button>
        </div>
        
        <div className="mt-10 pt-6 border-t border-gray-50 flex justify-center">
           <button onClick={onResetCache} className="text-[10px] font-bold text-gray-300 hover:text-red-500 uppercase tracking-widest">Reset Database</button>
        </div>
      </div>
    </div>
  );
};

export default Login;
