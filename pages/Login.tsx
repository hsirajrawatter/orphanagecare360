import React, { useState, useEffect } from 'react';
import { UserRole } from '../types';
import { getDailyInspirationalQuote } from '../services/aiModels';

interface LoginProps {
  onLogin: (role: UserRole) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [staffRole, setStaffRole] = useState<UserRole>(UserRole.ADMIN);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [quote, setQuote] = useState<string>('Loading humanitarian reflection...');

  useEffect(() => {
    const fetchQuote = async () => {
      const dailyQuote = await getDailyInspirationalQuote();
      setQuote(dailyQuote);
    };
    fetchQuote();
  }, []);

  const handleStaffLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const restrictedRoles = [UserRole.ADMIN, UserRole.TEACHER, UserRole.DOCTOR, UserRole.CARETAKER];
    
    if (restrictedRoles.includes(staffRole)) {
      if (password === '1234') {
        onLogin(staffRole);
      } else {
        setError('Verification failed. Invalid password.');
      }
    } else {
       onLogin(staffRole);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-indigo-600/10 rounded-full blur-[140px]"></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-sky-600/5 rounded-full blur-[140px]"></div>

      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 bg-[#0a0f1d] border border-slate-800 rounded-[3rem] shadow-2xl overflow-hidden relative z-10">
        
        <div className="p-12 md:p-20 flex flex-col justify-center border-b md:border-b-0 md:border-r border-slate-800 bg-gradient-to-br from-indigo-900/20 to-transparent">
          <div className="mb-12">
            <div className="flex items-center space-x-3 mb-3">
              <div className="w-10 h-10 bg-indigo-600/20 rounded-xl flex items-center justify-center text-indigo-500 border border-indigo-500/30">
                <i className="fa-solid fa-hand-holding-heart text-lg"></i>
              </div>
              <h1 className="text-indigo-500 font-black text-3xl tracking-tighter uppercase">OrphanageCare360</h1>
            </div>
            <p className="text-slate-400 text-sm font-medium">Smart management for social care organizations.</p>
          </div>
          
          <div className="mb-10 p-6 bg-slate-900/40 rounded-3xl border border-slate-800/50 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-3 opacity-10">
              <i className="fa-solid fa-quote-right text-4xl text-indigo-400"></i>
            </div>
            <p className="text-indigo-100/90 text-lg font-medium italic leading-relaxed relative z-10">
              "{quote}"
            </p>
            <div className="mt-4 flex items-center space-x-2">
              <span className="w-4 h-px bg-indigo-500/50"></span>
              <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Daily Inspiration</span>
            </div>
          </div>
          
          <h2 className="text-2xl font-black mb-6 text-white leading-tight">Empowering care, together.</h2>
          <p className="text-slate-400 text-sm mb-10 leading-relaxed">
            Welcome to the public portal. View our progress, resource utilization, and donation impact reports.
          </p>
          
          <button 
            onClick={() => onLogin(UserRole.DONOR)}
            className="w-full bg-slate-50 text-slate-950 font-black py-4 rounded-2xl hover:bg-white transition-all flex items-center justify-center space-x-3 shadow-xl hover:scale-[1.02] active:scale-95"
          >
            <i className="fa-solid fa-hand-holding-heart"></i>
            <span>Guest Access</span>
          </button>
        </div>

        <div className="p-12 md:p-20 flex flex-col justify-center bg-[#020617]/50">
          <h2 className="text-2xl font-black mb-8 text-white tracking-tight">Staff Login</h2>
          <form onSubmit={handleStaffLogin} className="space-y-8">
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em]">Select Role</label>
              <select 
                value={staffRole}
                onChange={(e) => {
                  setStaffRole(e.target.value as UserRole);
                  setError('');
                }}
                className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 transition-all font-bold"
              >
                <option value={UserRole.ADMIN} className="bg-slate-900">Administrator</option>
                <option value={UserRole.CARETAKER} className="bg-slate-900">Caretaker</option>
                <option value={UserRole.DOCTOR} className="bg-slate-900">Doctor</option>
                <option value={UserRole.TEACHER} className="bg-slate-900">Teacher</option>
              </select>
            </div>
            
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-[0.2em]">Password</label>
              <input 
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Enter password"
                className={`w-full bg-slate-900/50 border ${error ? 'border-rose-500' : 'border-slate-800'} rounded-2xl px-5 py-4 text-white outline-none focus:border-indigo-500 transition-all font-medium`}
                required
              />
              {error && <p className="text-rose-500 text-[10px] font-black mt-2 uppercase tracking-wider">{error}</p>}
            </div>

            <button 
              type="submit"
              className="w-full bg-indigo-600 text-white font-black py-4 rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-600/20 hover:scale-[1.02] active:scale-95 uppercase tracking-widest text-xs"
            >
              Login
            </button>
          </form>
          
          <div className="flex items-center justify-center space-x-2 mt-10">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
            <span className="text-[10px] text-slate-600 uppercase tracking-widest font-black">System Online</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
