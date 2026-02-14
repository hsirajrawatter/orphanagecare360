import React from 'react';
import { UserRole } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  userRole: UserRole;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
}

const Layout: React.FC<LayoutProps> = ({ children, userRole, activeTab, setActiveTab, onLogout }) => {
  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: 'fa-house', roles: [UserRole.ADMIN, UserRole.CARETAKER, UserRole.DOCTOR, UserRole.TEACHER, UserRole.DONOR] },
    { id: 'children', name: 'Children', icon: 'fa-children', roles: [UserRole.ADMIN, UserRole.CARETAKER, UserRole.DOCTOR, UserRole.TEACHER, UserRole.DONOR] },
    { id: 'medical', name: 'Medical', icon: 'fa-hand-holding-medical', roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.CARETAKER] },
    { id: 'staff', name: 'Staff', icon: 'fa-users-gear', roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.TEACHER] },
    { id: 'requests', name: 'Requests', icon: 'fa-envelope-open-text', roles: [UserRole.ADMIN, UserRole.CARETAKER, UserRole.DOCTOR, UserRole.TEACHER] },
    { id: 'attendance', name: 'Attendance', icon: 'fa-id-card', roles: [UserRole.ADMIN, UserRole.CARETAKER, UserRole.DOCTOR, UserRole.TEACHER] },
    { id: 'resources', name: 'Inventory', icon: 'fa-warehouse', roles: [UserRole.ADMIN, UserRole.CARETAKER] },
    { id: 'risk', name: 'Risk', icon: 'fa-triangle-exclamation', roles: [UserRole.ADMIN, UserRole.CARETAKER, UserRole.DOCTOR, UserRole.TEACHER] },
    { id: 'insights', name: 'Reports', icon: 'fa-brain', roles: [UserRole.ADMIN, UserRole.DOCTOR, UserRole.TEACHER] },
    { id: 'donations', name: 'Sponsorship', icon: 'fa-hand-holding-heart', roles: [UserRole.ADMIN, UserRole.DONOR] },
  ];

  const visibleTabs = tabs.filter(t => t.roles.includes(userRole));

  return (
    <div className="flex h-screen bg-[#020617] overflow-hidden">
      {/* Sidebar - Left Side */}
      <div className="w-20 md:w-64 bg-[#0a0f1d] border-r border-slate-800 flex flex-col items-center py-8 overflow-y-auto">
        <div className="mb-12 text-center px-4 flex-shrink-0">
          <h1 className="text-indigo-500 font-black text-xl hidden md:block tracking-tighter uppercase">OrphanageCare360</h1>
          <h1 className="text-indigo-500 font-black text-2xl md:hidden">OC360</h1>
          <span className="text-[10px] text-slate-500 uppercase tracking-[0.25em] mt-1 font-bold block">
            {userRole === UserRole.DONOR ? 'Guest Access' : 'Admin Panel'}
          </span>
        </div>

        <nav className="w-full px-3 space-y-1">
          {visibleTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center px-4 py-3 rounded-xl transition-all duration-300 group ${
                activeTab === tab.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <div className="w-8 flex justify-center">
                <i className={`fa-solid ${tab.icon} text-lg`}></i>
              </div>
              <span className="hidden md:block font-bold text-sm ml-2 tracking-tight">{tab.name}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto px-4 w-full flex-shrink-0 pt-10">
          <div className="p-4 bg-slate-900/50 rounded-2xl border border-slate-800 mb-4 text-center">
            <p className="text-[10px] text-slate-500 uppercase font-black mb-1 hidden md:block">Session</p>
            <p className="text-xs font-black text-indigo-400 truncate uppercase">{userRole}</p>
          </div>
          <button 
            onClick={onLogout}
            className="w-full flex items-center justify-center space-x-2 text-slate-600 hover:text-rose-400 py-3 transition-colors mb-4"
          >
            <i className="fa-solid fa-right-from-bracket"></i>
            <span className="hidden md:block text-xs font-black uppercase tracking-widest">Logout</span>
          </button>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto bg-gradient-to-b from-[#0a0f1d] to-[#020617] p-4 md:p-10 relative">
        {userRole === UserRole.DONOR && activeTab === 'dashboard' && (
          <div className="mb-8 p-5 bg-indigo-600/10 border border-indigo-500/30 text-indigo-100 rounded-[2rem] flex items-center space-x-5 trust-shadow">
            <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-xl shadow-lg shadow-indigo-600/20">
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <div>
              <p className="font-black text-lg">Guest Session Active</p>
              <p className="text-sm text-indigo-300/80 font-medium">You are viewing verified impact metrics for our organization.</p>
            </div>
          </div>
        )}
        {children}
      </main>
    </div>
  );
};

export default Layout;
