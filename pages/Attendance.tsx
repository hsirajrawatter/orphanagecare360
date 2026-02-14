
import React, { useState } from 'react';
import { Child, AttendanceRecord, AttendanceStatus } from '../types';

interface AttendanceProps {
  childrenData: Child[];
  attendanceRecords: AttendanceRecord[];
  onAddAttendance: (record: AttendanceRecord) => void;
  onUpdateAttendance: (record: AttendanceRecord) => void;
  onDeleteAttendance: (id: string) => void;
}

const Attendance: React.FC<AttendanceProps> = ({ 
  childrenData, 
  attendanceRecords,
  onAddAttendance,
  onUpdateAttendance,
  onDeleteAttendance
}) => {
  const [isManualEntryOpen, setIsManualEntryOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [formData, setFormData] = useState({
    childId: '',
    status: AttendanceStatus.PRESENT,
    notes: '',
    date: new Date().toISOString().split('T')[0]
  });

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const child = childrenData.find(c => c.id === formData.childId);
    if (!child) return;

    const record: AttendanceRecord = {
      id: editingRecord?.id || Math.random().toString(36).substr(2, 9),
      childId: child.id,
      childName: child.name,
      date: formData.date,
      status: formData.status,
      notes: formData.notes
    };

    if (editingRecord) {
      onUpdateAttendance(record);
    } else {
      onAddAttendance(record);
    }

    resetForm();
  };

  const resetForm = () => {
    setIsManualEntryOpen(false);
    setEditingRecord(null);
    setFormData({
      childId: '',
      status: AttendanceStatus.PRESENT,
      notes: '',
      date: new Date().toISOString().split('T')[0]
    });
  };

  const handleEdit = (record: AttendanceRecord) => {
    setEditingRecord(record);
    setFormData({
      childId: record.childId,
      status: record.status,
      notes: record.notes || '',
      date: record.date
    });
    setIsManualEntryOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Stats
  const today = new Date().toISOString().split('T')[0];
  const todayRecords = attendanceRecords.filter(r => r.date === today);
  const presentToday = todayRecords.filter(r => r.status === AttendanceStatus.PRESENT).length;
  const absentToday = todayRecords.filter(r => r.status === AttendanceStatus.ABSENT).length;
  const pendingCount = Math.max(0, childrenData.length - todayRecords.length);

  return (
    <div className="max-w-7xl mx-auto animate-in slide-in-from-bottom-8 duration-700 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-12 gap-6">
        <div>
          <h1 className="text-4xl font-black tracking-tighter mb-2 text-white uppercase">Attendance Ledger</h1>
          <p className="text-slate-500 font-medium italic">Verified Manual Presence Management System v2.0</p>
        </div>
        <button 
          onClick={() => {
            if (isManualEntryOpen) resetForm();
            else setIsManualEntryOpen(true);
          }}
          className="bg-indigo-600 text-white font-black px-8 py-4 rounded-2xl shadow-xl shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center uppercase tracking-widest text-xs"
        >
          <i className={`fa-solid ${isManualEntryOpen ? 'fa-xmark' : 'fa-plus'} mr-3 text-lg`}></i>
          {isManualEntryOpen ? 'Discard Entry' : 'New Manual Entry'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
        <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 flex items-center space-x-6">
           <div className="w-14 h-14 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center text-xl border border-emerald-500/20">
             <i className="fa-solid fa-user-check"></i>
           </div>
           <div>
             <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Present Today</p>
             <h3 className="text-2xl font-black text-white">{presentToday}</h3>
           </div>
        </div>
        <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 flex items-center space-x-6">
           <div className="w-14 h-14 bg-rose-500/10 text-rose-500 rounded-2xl flex items-center justify-center text-xl border border-rose-500/20">
             <i className="fa-solid fa-user-xmark"></i>
           </div>
           <div>
             <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Absent Today</p>
             <h3 className="text-2xl font-black text-white">{absentToday}</h3>
           </div>
        </div>
        <div className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 flex items-center space-x-6">
           <div className="w-14 h-14 bg-indigo-500/10 text-indigo-500 rounded-2xl flex items-center justify-center text-xl border border-indigo-500/20">
             <i className="fa-solid fa-clock-rotate-left"></i>
           </div>
           <div>
             <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Pending Sync</p>
             <h3 className="text-2xl font-black text-white">{pendingCount}</h3>
           </div>
        </div>
      </div>

      {isManualEntryOpen && (
        <div className="bg-slate-900/30 border border-slate-800 rounded-[3rem] p-10 mb-12 animate-in slide-in-from-top-6 duration-400 shadow-2xl">
          <h2 className="text-2xl font-black mb-8 text-white uppercase tracking-tighter flex items-center">
            <i className={`fa-solid ${editingRecord ? 'fa-user-pen' : 'fa-plus-circle'} mr-4 text-indigo-500`}></i>
            {editingRecord ? 'Modify Existing File' : 'Initialize New Registry Entry'}
          </h2>
          <form onSubmit={handleManualSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Beneficiary Name</label>
              <select 
                required 
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-600 outline-none font-medium appearance-none" 
                value={formData.childId} 
                onChange={e => setFormData({...formData, childId: e.target.value})}
              >
                <option value="">Select Registry...</option>
                {childrenData.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Attendance Status</label>
              <select 
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-600 outline-none font-medium appearance-none" 
                value={formData.status} 
                onChange={e => setFormData({...formData, status: e.target.value as AttendanceStatus})}
              >
                <option value={AttendanceStatus.PRESENT}>Present</option>
                <option value={AttendanceStatus.ABSENT}>Absent</option>
                <option value={AttendanceStatus.LATE}>Late</option>
              </select>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Effective Date</label>
              <input 
                type="date" 
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-600 outline-none font-medium" 
                value={formData.date} 
                onChange={e => setFormData({...formData, date: e.target.value})} 
              />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Observation Notes</label>
              <input 
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-600 outline-none font-medium" 
                placeholder="Internal verification notes..."
                value={formData.notes} 
                onChange={e => setFormData({...formData, notes: e.target.value})} 
              />
            </div>
            <div className="lg:col-span-4 pt-4 flex space-x-4">
              <button type="submit" className="flex-1 bg-white text-slate-950 font-black py-4 rounded-2xl text-xs uppercase tracking-widest hover:bg-slate-100 transition-all shadow-xl">
                {editingRecord ? 'Authenticate Update' : 'Validate & Log Entry'}
              </button>
              {editingRecord && (
                <button type="button" onClick={resetForm} className="px-8 bg-slate-800 text-white font-black py-4 rounded-2xl text-xs uppercase tracking-widest hover:bg-slate-700 transition-all">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}
      
      <div className="bg-slate-900/30 border border-slate-800 rounded-[3rem] p-10 shadow-2xl overflow-hidden">
         <div className="flex justify-between items-center mb-10">
            <div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Operational History</h2>
              <p className="text-slate-500 text-[10px] uppercase font-black tracking-widest mt-1">Immutable registry of all historical presence logs</p>
            </div>
            <div className="text-[10px] text-indigo-400 font-black uppercase bg-indigo-500/10 px-5 py-2 rounded-full border border-indigo-500/20 shadow-lg">
               System Log Active
            </div>
         </div>
         
         <div className="overflow-x-auto">
            <table className="w-full text-left">
               <thead>
                  <tr className="border-b border-slate-800 text-[10px] text-slate-500 font-black uppercase tracking-widest">
                     <th className="pb-6 px-4">Registry Subject</th>
                     <th className="pb-6 px-4">Effective Date</th>
                     <th className="pb-6 px-4">Status Code</th>
                     <th className="pb-6 px-4">Verified Notes</th>
                     <th className="pb-6 px-4 text-right">Registry Controls</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-800/50">
                  {attendanceRecords.length === 0 ? (
                    <tr>
                       <td colSpan={5} className="py-20 text-center text-slate-600 font-black uppercase text-[11px] tracking-widest italic">
                          <i className="fa-solid fa-folder-open block text-4xl mb-4 opacity-20"></i>
                          No records archived in the current node.
                       </td>
                    </tr>
                  ) : (
                    attendanceRecords.map(record => (
                       <tr key={record.id} className="group hover:bg-white/5 transition-all duration-300">
                          <td className="py-6 px-4">
                             <div className="flex items-center space-x-3">
                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500/40"></div>
                                <p className="text-white font-black text-sm tracking-tight">{record.childName}</p>
                             </div>
                          </td>
                          <td className="py-6 px-4">
                             <p className="text-slate-400 text-xs font-bold font-mono tracking-tighter">{record.date}</p>
                          </td>
                          <td className="py-6 px-4">
                             <span className={`text-[9px] font-black uppercase px-3 py-1.5 rounded-full border ${
                               record.status === AttendanceStatus.PRESENT ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                               record.status === AttendanceStatus.ABSENT ? 'bg-rose-500/10 text-rose-500 border-rose-500/20' :
                               'bg-amber-500/10 text-amber-500 border-amber-500/20'
                             }`}>
                                {record.status}
                             </span>
                          </td>
                          <td className="py-6 px-4">
                             <p className="text-slate-500 text-xs font-medium italic line-clamp-1">{record.notes || '—'}</p>
                          </td>
                          <td className="py-6 px-4 text-right">
                             <div className="flex justify-end space-x-4 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-4 group-hover:translate-x-0">
                                <button 
                                  onClick={() => handleEdit(record)} 
                                  className="w-9 h-9 bg-slate-800 rounded-xl text-slate-400 hover:text-white hover:bg-indigo-600 transition-all flex items-center justify-center shadow-lg"
                                  title="Edit Record"
                                >
                                  <i className="fa-solid fa-pen-nib text-xs"></i>
                                </button>
                                <button 
                                  onClick={() => { if(window.confirm('Terminate this registry entry permanently?')) onDeleteAttendance(record.id); }} 
                                  className="w-9 h-9 bg-slate-800 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/20 transition-all flex items-center justify-center shadow-lg"
                                  title="Delete Record"
                                >
                                  <i className="fa-solid fa-trash-can text-xs"></i>
                                </button>
                             </div>
                          </td>
                       </tr>
                    ))
                  )}
               </tbody>
            </table>
         </div>
      </div>
    </div>
  );
};

export default Attendance;
