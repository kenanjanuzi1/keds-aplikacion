
import React, { useState } from 'react';
import { api } from '../services/api';
import { User } from '../types';

interface RegisterProps {
  onBack: () => void;
}

const Register: React.FC<RegisterProps> = ({ onBack }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanWorkerId = workerId.trim().toUpperCase();
    const virtualEmail = `${cleanWorkerId.toLowerCase()}@keds.local`;

    if (firstName.trim().length < 2 || lastName.trim().length < 2) return setError('Emri/Mbiemri duhet të ketë së paku 2 shkronja.');
    if (!cleanWorkerId || cleanWorkerId.length < 3) return setError('Numri i punës duhet të ketë së paku 3 karaktere.');
    if (password.length < 6) return setError('Fjalëkalimi duhet të jetë së paku 6 karaktere.');

    setLoading(true);
    
    try {
      // Kontrolli i unikësisë: workerId
      const { user: existingUser } = await api.auth.login(cleanWorkerId);
      if (existingUser) {
        setError('Ky numër pune është i regjistruar paraprakisht.');
        setLoading(false);
        return;
      }

      const newUser: User = {
        email: virtualEmail,
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        workerId: cleanWorkerId,
        role: 'VIEWER',
        status: 'PENDING', 
        createdAt: new Date().toISOString(),
        permissions: []
      };

      const { success, error: regError } = await api.auth.register(newUser);

      if (!success) {
        setError('Gabim gjatë regjistrimit: ' + regError);
        setLoading(false);
        return;
      }

      // Krijimi i njoftimit për admin
      await api.notifications.create({
        type: "new_worker_registered",
        title: "Regjistrim i ri",
        message: `Punëtori i ri u regjistrua: ${firstName.trim()} ${lastName.trim()} (Nr. Pune: ${cleanWorkerId})`,
        created_at: new Date().toISOString(),
        is_read: 0
      });
      
      setSuccess(true);
    } catch (err: any) {
      setError('Gabim gjatë regjistrimit: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
        <div className="bg-white p-10 rounded-none shadow-2xl w-full max-w-md text-center space-y-6 animate-fadeIn">
          <div className="w-24 h-24 bg-orange-50 text-orange-600 rounded-none flex flex-col items-center justify-center mx-auto border border-orange-100">
             <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 8v4l3 3" /></svg>
          </div>
          <h2 className="text-2xl font-black text-gray-800 uppercase tracking-tighter">Llogaria në Pritje!</h2>
          <p className="text-gray-500 text-[11px] font-bold uppercase leading-relaxed px-4">
            Llogaria juaj u krijua me sukses, por është në pritje të aprovimit nga Administratori. Do të mund të kyçeni pasi kërkesa juaj të pranohet.
          </p>
          <button onClick={onBack} className="w-full bg-gray-900 text-white py-4 rounded-none font-black uppercase tracking-widest text-[10px]">Kthehu te Kyçja</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="bg-white p-8 rounded-none shadow-2xl w-full max-w-md animate-slideUp">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-black text-gray-800 uppercase tracking-tighter">Regjistrimi</h2>
          <p className="text-gray-500 mt-1 font-bold text-[9px] uppercase tracking-[0.2em]">Krijoni profilin zyrtar</p>
        </div>

        {error && <div className="bg-red-50 text-red-700 p-3 rounded-none text-[10px] font-black uppercase mb-4 border border-red-200">{error}</div>}

        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Emri</label>
              <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-xs font-bold outline-none shadow-inner" placeholder="Emri" />
            </div>
            <div>
              <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Mbiemri</label>
              <input type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-xs font-bold outline-none shadow-inner" placeholder="Mbiemri" />
            </div>
          </div>
          <div>
            <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Numër Pune (ID)</label>
            <input type="text" required value={workerId} onChange={(e) => setWorkerId(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-xs font-bold outline-none shadow-inner" placeholder="Psh. 12576" />
          </div>
          <div>
            <label className="block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Fjalëkalimi</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-4 py-3 bg-gray-50 border-none rounded-none text-xs font-bold outline-none shadow-inner" placeholder="Min. 6 karaktere" />
          </div>
          
          <button type="submit" disabled={loading} className="w-full py-4 bg-blue-700 text-white rounded-none font-black shadow-lg uppercase tracking-widest text-xs hover:bg-blue-800 transition">
            {loading ? 'Duke u dërguar...' : 'Regjistrohuni'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button onClick={onBack} className="text-[10px] font-black text-blue-700 uppercase tracking-widest hover:underline">Kthehu te Kyçja</button>
        </div>
      </div>
    </div>
  );
};

export default Register;
