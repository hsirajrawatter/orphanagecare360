
import React, { useState } from 'react';
import { StaffRequest, UserRole } from '../types';

interface RequestsPageProps {
  requests: StaffRequest[];
  onAddRequest: (req: StaffRequest) => void;
  onUpdateStatus: (id: string, status: StaffRequest['status']) => void;
  onDeleteRequest: (id: string) => void;
  userRole: UserRole;
}

const RequestsPage: React.FC<RequestsPageProps> = ({ requests, onAddRequest, onUpdateStatus, onDeleteRequest, userRole }) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState({
    type: 'Resource' as StaffRequest['type'],
    subject: '',
    description: '',
  });

  const isAdmin = userRole === UserRole.ADMIN;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newReq: StaffRequest = {
      id: Math.random().toString(36).substr(2, 9),
      staffId: 'current-user', // In a real app, this would be the actual logged in user's ID
      staffName: userRole === UserRole.ADMIN ? 'Administrator' : userRole,
      type: formData.type,
      subject: formData.subject,
      description: formData.description,
      status: 'Pending',
      date: new Date().toISOString().split('T')[0],
    };

    onAddRequest(newReq);
    setIsFormOpen(false);
    setFormData({ type: 'Resource', subject: '', description: '' });
  };

  return (
    <div className="animate-in fade-in duration-700 pb-20">
      <div className="flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl font-black tracking-tighter">Personnel Requests</h1>
          <p className="text-slate-500 text-sm mt-1 font-medium italic">
            {isAdmin ? 'Review and manage internal resource & maintenance tickets.' : 'Communicate directly with administration for orphanage needs.'}
          </p>
        </div>
        {!isAdmin && (
          <button 
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="bg-indigo-600 text-white font-black px-8 py-4 rounded-2xl shadow-xl shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center uppercase tracking-widest text-xs"
          >
            <i className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-paper-plane'} mr-3 text-lg`}></i>
            {isFormOpen ? 'Cancel' : 'Submit Request'}
          </button>
        )}
      </div>

      {isFormOpen && !isAdmin && (
        <div className="bg-slate-900/30 border border-slate-800 rounded-[3rem] p-10 mb-12 animate-in slide-in-from-top-6 duration-400">
          <h2 className="text-2xl font-black mb-10 text-white uppercase tracking-tighter">New Request Ticket</h2>
          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Request Category</label>
                <select 
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium" 
                  value={formData.type} 
                  onChange={e => setFormData({...formData, type: e.target.value as StaffRequest['type']})}
                >
                  <option value="Resource">Inventory / Resource</option>
                  <option value="Maintenance">Maintenance / Facilities</option>
                  <option value="Medical">Medical Support</option>
                  <option value="Personal">Personal Leave / Support</option>
                  <option value="Other">Miscellaneous</option>
                </select>
              </div>
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Subject</label>
                <input 
                  required 
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium" 
                  placeholder="Short summary of request"
                  value={formData.subject} 
                  onChange={e => setFormData({...formData, subject: e.target.value})} 
                />
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Detailed Description</label>
              <textarea 
                required 
                className="w-full h-32 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium resize-none" 
                placeholder="Please explain the necessity and specifics of your request..."
                value={formData.description} 
                onChange={e => setFormData({...formData, description: e.target.value})} 
              />
            </div>
            <div className="pt-6">
               <button type="submit" className="w-full bg-indigo-600 text-white font-black py-5 rounded-2xl hover:bg-indigo-700 transition-all shadow-2xl uppercase tracking-[0.2em] text-xs">
                 Transmit Ticket to Admin
               </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6">
        {requests.length === 0 ? (
          <div className="text-center py-20 bg-slate-900/20 rounded-[3rem] border border-slate-800 border-dashed">
            <i className="fa-solid fa-inbox text-5xl text-slate-700 mb-4"></i>
            <p className="text-slate-500 font-bold uppercase tracking-widest">No Active Requests Found</p>
          </div>
        ) : (
          requests.map(req => (
            <div key={req.id} className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] p-8 hover:border-indigo-500/30 transition-all group flex flex-col md:flex-row md:items-center justify-between gap-8">
              <div className="flex-1 space-y-4">
                <div className="flex items-center space-x-4">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl ${
                    req.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-400' :
                    req.status === 'Rejected' ? 'bg-rose-500/20 text-rose-400' :
                    'bg-indigo-500/20 text-indigo-400'
                  }`}>
                    <i className={`fa-solid ${
                      req.type === 'Resource' ? 'fa-box' :
                      req.type === 'Medical' ? 'fa-stethoscope' :
                      req.type === 'Maintenance' ? 'fa-screwdriver-wrench' : 'fa-envelope'
                    }`}></i>
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">{req.subject}</h3>
                    <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">
                      From: <span className="text-indigo-400">{req.staffName}</span> • Type: {req.type} • {req.date}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-slate-300 font-medium leading-relaxed max-w-2xl">
                  {req.description}
                </p>
              </div>

              <div className="flex flex-col items-end space-y-4">
                <div className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                  req.status === 'Approved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                  req.status === 'Rejected' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                  'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 animate-pulse'
                }`}>
                  {req.status}
                </div>

                {isAdmin && req.status === 'Pending' && (
                  <div className="flex space-x-3">
                    <button 
                      onClick={() => onUpdateStatus(req.id, 'Approved')}
                      className="bg-emerald-600 text-white font-black px-6 py-3 rounded-xl hover:bg-emerald-700 transition-all text-xs uppercase"
                    >
                      Approve
                    </button>
                    <button 
                      onClick={() => onUpdateStatus(req.id, 'Rejected')}
                      className="bg-rose-600 text-white font-black px-6 py-3 rounded-xl hover:bg-rose-700 transition-all text-xs uppercase"
                    >
                      Reject
                    </button>
                  </div>
                )}
                
                {isAdmin && (
                  <button 
                    onClick={() => onDeleteRequest(req.id)}
                    className="text-slate-600 hover:text-rose-500 transition-colors"
                  >
                    <i className="fa-solid fa-trash-can"></i>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default RequestsPage;
