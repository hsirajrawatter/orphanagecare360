
import React, { useState } from 'react';
import { Staff, UserRole } from '../types';
import ImageUpload from '../components/ImageUpload';

interface StaffManagementProps {
  staff: Staff[];
  onAddStaff: (member: Staff) => void;
  onUpdateStaff: (member: Staff) => void;
  onDeleteStaff: (id: string) => void;
  userRole: UserRole;
}

const StaffManagement: React.FC<StaffManagementProps> = ({ staff, onAddStaff, onUpdateStaff, onDeleteStaff, userRole }) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasMedicalCondition, setHasMedicalCondition] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    dob: '',
    role: UserRole.TEACHER as Staff['role'],
    specialization: '',
    contact: '',
    medicalCondition: '',
    photo: '',
  });

  const isAdmin = userRole === UserRole.ADMIN;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const photoUrl = formData.photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.name)}&background=random&color=fff&size=200`;
    
    const commonData = {
      name: formData.name,
      dob: formData.dob,
      role: formData.role,
      specialization: formData.specialization,
      contact: formData.contact,
      medicalCondition: hasMedicalCondition ? formData.medicalCondition : undefined,
      photo: photoUrl,
    };

    if (editingId) {
      const existing = staff.find(s => s.id === editingId)!;
      onUpdateStaff({
        ...existing,
        ...commonData,
      });
    } else {
      onAddStaff({
        id: Math.random().toString(36).substr(2, 9),
        ...commonData,
        joinedDate: new Date().toISOString().split('T')[0],
      });
    }
    setIsFormOpen(false);
    setEditingId(null);
    setHasMedicalCondition(false);
    setFormData({ name: '', dob: '', role: UserRole.TEACHER, specialization: '', contact: '', medicalCondition: '', photo: '' });
  };

  const handleEdit = (member: Staff) => {
    setEditingId(member.id);
    setFormData({
      name: member.name,
      dob: member.dob || '',
      role: member.role,
      specialization: member.specialization,
      contact: member.contact,
      medicalCondition: member.medicalCondition || '',
      photo: member.photo,
    });
    setHasMedicalCondition(!!member.medicalCondition);
    setIsFormOpen(true);
  };

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-black">Staff Management</h1>
          <p className="text-gray-500 text-sm mt-1">Directory of administrators, teachers, and care personnel.</p>
        </div>
        {isAdmin && (
          <button 
            onClick={() => {
              setEditingId(null);
              setFormData({ name: '', dob: '', role: UserRole.TEACHER, specialization: '', contact: '', medicalCondition: '', photo: '' });
              setHasMedicalCondition(false);
              setIsFormOpen(!isFormOpen);
            }}
            className="bg-indigo-600 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center text-xs uppercase tracking-widest"
          >
            <i className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-user-plus'} mr-2`}></i>
            {isFormOpen ? 'Cancel' : 'Add Staff'}
          </button>
        )}
      </div>

      {isFormOpen && isAdmin && (
        <div className="bg-slate-900/30 border border-slate-800 rounded-3xl p-8 mb-10 animate-in slide-in-from-top-4">
          <h2 className="text-xl font-bold mb-6 text-white">{editingId ? 'Edit Profile' : 'Register Staff Member'}</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Full Name</label>
              <input required className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Date of Birth</label>
              <input required type="date" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none" value={formData.dob} onChange={e => setFormData({...formData, dob: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Role</label>
              <select className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none" value={formData.role} onChange={e => setFormData({...formData, role: e.target.value as Staff['role']})}>
                <option value={UserRole.ADMIN}>Administrator</option>
                <option value={UserRole.DOCTOR}>Doctor</option>
                <option value={UserRole.TEACHER}>Teacher</option>
                <option value={UserRole.CARETAKER}>Caretaker</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Specialization</label>
              <input required className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none" placeholder="e.g. Science, Nursing" value={formData.specialization} onChange={e => setFormData({...formData, specialization: e.target.value})} />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Contact</label>
              <input required className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none" placeholder="Phone or Email" value={formData.contact} onChange={e => setFormData({...formData, contact: e.target.value})} />
            </div>
            <div className="space-y-2 md:col-span-2 lg:col-span-1">
              <ImageUpload 
                label="Profile Picture" 
                currentImage={formData.photo} 
                onImageSelected={(base64) => setFormData({...formData, photo: base64})} 
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3 space-y-4 py-4 border-y border-slate-800/50">
               <div className="flex items-center space-x-4">
                  <label className="text-xs font-black uppercase tracking-widest text-slate-300">Does the staff have any medical conditions?</label>
                  <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                     <button type="button" onClick={() => setHasMedicalCondition(true)} className={`px-6 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${hasMedicalCondition ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Yes</button>
                     <button type="button" onClick={() => setHasMedicalCondition(false)} className={`px-6 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${!hasMedicalCondition ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>No</button>
                  </div>
               </div>
               {hasMedicalCondition && (
                 <div className="animate-in slide-in-from-left duration-300">
                    <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-2 block">Mention Medical Condition(s)</label>
                    <textarea 
                      required={hasMedicalCondition} 
                      className="w-full h-24 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-indigo-600 outline-none font-medium resize-none" 
                      placeholder="Explain the medical condition, medications, or allergies..." 
                      value={formData.medicalCondition} 
                      onChange={e => setFormData({...formData, medicalCondition: e.target.value})} 
                    />
                 </div>
               )}
            </div>

            <div className="md:col-span-2 lg:col-span-3 pt-4">
               <button type="submit" className="w-full bg-white text-slate-950 font-black py-4 rounded-xl hover:bg-gray-200 transition-all shadow-xl uppercase tracking-widest text-xs">
                 {editingId ? 'Save Update' : (hasMedicalCondition ? 'Enroll with Medical Flag' : 'Enroll Directly')}
               </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {staff.map(member => (
          <div key={member.id} className={`card-gradient border ${member.role === UserRole.ADMIN ? 'border-indigo-500/40 shadow-indigo-500/10' : 'border-white/5'} rounded-3xl overflow-hidden hover:border-indigo-500/30 transition-all relative group shadow-2xl`}>
            <div className="relative h-48 overflow-hidden">
               <img src={member.photo} alt={member.name} className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700" />
               <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
               
               {isAdmin && (
                  <div className="absolute top-4 right-4 flex space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                     <button onClick={() => handleEdit(member)} className="w-8 h-8 bg-black/50 text-white rounded-lg hover:bg-indigo-600 transition-colors flex items-center justify-center">
                        <i className="fa-solid fa-pen text-[10px]"></i>
                     </button>
                     <button onClick={() => onDeleteStaff(member.id)} className="w-8 h-8 bg-black/50 text-white rounded-lg hover:bg-rose-600 transition-colors flex items-center justify-center">
                        <i className="fa-solid fa-trash text-[10px]"></i>
                     </button>
                  </div>
               )}

               <div className="absolute bottom-4 left-4">
                  <h3 className="text-lg font-black text-white">{member.name}</h3>
                  <p className={`text-[10px] uppercase font-black tracking-[0.2em] ${member.role === UserRole.ADMIN ? 'text-indigo-400' : 'text-slate-500'}`}>
                    {member.role}
                  </p>
               </div>
            </div>
            
            <div className="p-6 space-y-4 bg-slate-900/40">
               {member.medicalCondition && (
                 <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl">
                   <p className="text-[8px] text-rose-500 font-black uppercase tracking-tighter mb-1">Health Flag</p>
                   <p className="text-[10px] text-slate-300 font-bold line-clamp-1">{member.medicalCondition}</p>
                 </div>
               )}
               <div className="space-y-2">
                  <div className="flex justify-between items-center text-[10px]">
                     <span className="text-slate-500 font-black uppercase">DOB</span>
                     <span className="text-slate-200 font-bold">{member.dob || '—'}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px]">
                     <span className="text-slate-500 font-black uppercase">Focus</span>
                     <span className="text-slate-200 font-bold">{member.specialization}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px]">
                     <span className="text-slate-500 font-black uppercase">Contact</span>
                     <span className="text-slate-200 font-bold truncate max-w-[100px] text-right">{member.contact}</span>
                  </div>
               </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default StaffManagement;
