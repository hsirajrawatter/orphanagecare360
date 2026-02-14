
import React, { useState } from 'react';
import { Child, MedicalRecord, UserRole, Staff } from '../types';

interface MedicalManagementProps {
  children: Child[];
  staff: Staff[];
  medicalRecords: MedicalRecord[];
  onAddRecord: (record: MedicalRecord) => void;
  onUpdateRecord: (record: MedicalRecord) => void;
  onDeleteRecord: (id: string) => void;
  userRole: UserRole;
}

const MedicalManagement: React.FC<MedicalManagementProps> = ({
  children,
  staff,
  medicalRecords,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  userRole
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchPatient, setSearchPatient] = useState('');
  
  const [formData, setFormData] = useState({
    personType: 'Child' as MedicalRecord['personType'],
    personId: '',
    diagnosis: '',
    treatment: '',
    prescriptions: [] as string[],
    date: new Date().toISOString().split('T')[0],
    nextCheckup: '',
    severity: 'Low' as MedicalRecord['severity'],
    cost: '0'
  });

  const [currentMedicine, setCurrentMedicine] = useState('');

  const canEdit = userRole === UserRole.ADMIN || userRole === UserRole.DOCTOR;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    let personName = '';
    if (formData.personType === 'Child') {
      personName = children.find(c => c.id === formData.personId)?.name || 'Unknown';
    } else {
      personName = staff.find(s => s.id === formData.personId)?.name || 'Unknown';
    }

    const newRecord: MedicalRecord = {
      id: editingId || Math.random().toString(36).substr(2, 9),
      personId: formData.personId,
      personName,
      personType: formData.personType,
      diagnosis: formData.diagnosis,
      treatment: formData.treatment,
      prescriptions: formData.prescriptions,
      date: formData.date,
      nextCheckup: formData.nextCheckup,
      severity: formData.severity,
      cost: parseFloat(formData.cost)
    };

    if (editingId) {
      onUpdateRecord(newRecord);
    } else {
      onAddRecord(newRecord);
    }

    setIsFormOpen(false);
    setEditingId(null);
    resetForm();
  };

  const resetForm = () => {
    setFormData({
      personType: 'Child',
      personId: '',
      diagnosis: '',
      treatment: '',
      prescriptions: [],
      date: new Date().toISOString().split('T')[0],
      nextCheckup: '',
      severity: 'Low',
      cost: '0'
    });
    setCurrentMedicine('');
  };

  const handleEdit = (record: MedicalRecord) => {
    setEditingId(record.id);
    setFormData({
      personType: record.personType,
      personId: record.personId,
      diagnosis: record.diagnosis,
      treatment: record.treatment,
      prescriptions: record.prescriptions || [],
      date: record.date,
      nextCheckup: record.nextCheckup || '',
      severity: record.severity,
      cost: record.cost.toString()
    });
    setIsFormOpen(true);
  };

  const addMedicine = () => {
    if (currentMedicine.trim()) {
      setFormData({
        ...formData,
        prescriptions: [...formData.prescriptions, currentMedicine.trim()]
      });
      setCurrentMedicine('');
    }
  };

  const removeMedicine = (index: number) => {
    setFormData({
      ...formData,
      prescriptions: formData.prescriptions.filter((_, i) => i !== index)
    });
  };

  const patientsList = formData.personType === 'Child' ? children : staff;
  const filteredPatients = patientsList.filter(p => p.name.toLowerCase().includes(searchPatient.toLowerCase()));

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <div className="flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl font-black tracking-tighter">Medical Center</h1>
          <p className="text-slate-500 text-sm mt-1 font-medium italic">Track health records and medical checkups.</p>
        </div>
        {canEdit && (
          <button 
            onClick={() => {
              if (isFormOpen) resetForm();
              setIsFormOpen(!isFormOpen);
            }}
            className="bg-blue-600 text-white font-black px-8 py-4 rounded-2xl shadow-xl shadow-blue-600/20 hover:bg-blue-700 transition-all flex items-center uppercase tracking-widest text-xs"
          >
            <i className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-hand-holding-medical'} mr-3 text-lg`}></i>
            {isFormOpen ? 'Cancel' : 'New Medical Entry'}
          </button>
        )}
      </div>

      {isFormOpen && canEdit && (
        <div className="bg-slate-900/30 border border-slate-800 rounded-[3rem] p-10 mb-12 animate-in slide-in-from-top-6 duration-400">
          <h2 className="text-2xl font-black mb-10 text-white uppercase tracking-tighter">{editingId ? 'Edit Record' : 'Add Medical Checkup'}</h2>
          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Type</label>
                <div className="flex space-x-2">
                  <button 
                    type="button"
                    onClick={() => setFormData({...formData, personType: 'Child', personId: ''})}
                    className={`flex-1 py-3 rounded-xl font-black text-xs uppercase tracking-widest border transition-all ${formData.personType === 'Child' ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/20' : 'bg-slate-950 border-slate-800 text-slate-500'}`}
                  >
                    Child
                  </button>
                  <button 
                    type="button"
                    onClick={() => setFormData({...formData, personType: 'Staff', personId: ''})}
                    className={`flex-1 py-3 rounded-xl font-black text-xs uppercase tracking-widest border transition-all ${formData.personType === 'Staff' ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/20' : 'bg-slate-950 border-slate-800 text-slate-500'}`}
                  >
                    Staff
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Select Patient</label>
                <div className="relative">
                  <select 
                    required 
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium appearance-none" 
                    value={formData.personId} 
                    onChange={e => setFormData({...formData, personId: e.target.value})}
                  >
                    <option value="">Select...</option>
                    {filteredPatients.map(p => (
                      <option key={p.id} value={p.id} className="bg-slate-950">{p.name}</option>
                    ))}
                  </select>
                  <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
                    <i className="fa-solid fa-chevron-down text-xs"></i>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Severity</label>
                <select className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium" value={formData.severity} onChange={e => setFormData({...formData, severity: e.target.value as MedicalRecord['severity']})}>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Emergency">Emergency</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Diagnosis</label>
                <textarea required className="w-full h-24 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium resize-none" placeholder="Primary diagnosis..." value={formData.diagnosis} onChange={e => setFormData({...formData, diagnosis: e.target.value})} />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Treatment</label>
                <textarea required className="w-full h-24 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium resize-none" placeholder="Recommended treatment..." value={formData.treatment} onChange={e => setFormData({...formData, treatment: e.target.value})} />
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Medications</label>
              <div className="flex space-x-4">
                <input 
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium" 
                  placeholder="Medicine and dosage..."
                  value={currentMedicine}
                  onChange={e => setCurrentMedicine(e.target.value)}
                />
                <button 
                  type="button" 
                  onClick={addMedicine}
                  className="px-8 bg-blue-600 text-white font-black rounded-2xl hover:bg-blue-700 transition-all uppercase text-[10px] tracking-widest"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {formData.prescriptions.map((med, idx) => (
                  <div key={idx} className="bg-blue-600/10 border border-blue-500/30 text-blue-400 px-4 py-2 rounded-xl flex items-center space-x-3 group">
                    <span className="text-xs font-bold">{med}</span>
                    <button type="button" onClick={() => removeMedicine(idx)} className="text-slate-500 hover:text-rose-500 transition-colors">
                      <i className="fa-solid fa-xmark text-[10px]"></i>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6">
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Cost (INR)</label>
                <input required type="number" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-black text-xl" value={formData.cost} onChange={e => setFormData({...formData, cost: e.target.value})} />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Date</label>
                <input required type="date" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Next Checkup</label>
                <input type="date" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-blue-600 outline-none font-medium" value={formData.nextCheckup} onChange={e => setFormData({...formData, nextCheckup: e.target.value})} />
              </div>
            </div>

            <div className="pt-8">
               <button type="submit" className="w-full bg-white text-slate-950 font-black py-5 rounded-2xl hover:bg-slate-100 transition-all shadow-2xl uppercase tracking-[0.2em] text-xs">
                 {editingId ? 'Update Record' : 'Save Record'}
               </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {medicalRecords.length === 0 ? (
          <div className="lg:col-span-3 py-32 text-center bg-slate-900/10 rounded-[4rem] border border-slate-800 border-dashed">
             <i className="fa-solid fa-notes-medical text-6xl text-slate-800 mb-6"></i>
             <p className="text-slate-500 font-black uppercase tracking-widest">No medical records found.</p>
          </div>
        ) : (
          medicalRecords.map(record => (
            <div key={record.id} className="bg-slate-900/40 border border-slate-800 rounded-[3rem] p-8 hover:border-blue-600/30 transition-all group relative overflow-hidden">
              <div className="flex justify-between items-start mb-8">
                 <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                   record.severity === 'Emergency' ? 'bg-rose-500 text-white animate-pulse shadow-lg shadow-rose-500/20' :
                   record.severity === 'High' ? 'bg-orange-500 text-white' :
                   record.severity === 'Medium' ? 'bg-amber-500 text-black' : 'bg-emerald-500/20 text-emerald-500'
                 }`}>
                   {record.severity} Severity
                 </div>
                 {canEdit && (
                   <div className="flex space-x-3 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEdit(record)} className="text-slate-500 hover:text-white transition-colors"><i className="fa-solid fa-pen-to-square"></i></button>
                      <button onClick={() => onDeleteRecord(record.id)} className="text-slate-500 hover:text-rose-500 transition-colors"><i className="fa-solid fa-trash"></i></button>
                   </div>
                 )}
              </div>

              <div className="mb-6">
                 <h3 className="text-2xl font-black text-white leading-tight">{record.personName}</h3>
                 <p className="text-blue-500 font-black text-[10px] uppercase tracking-widest mt-1">{record.personType}</p>
              </div>

              <div className="space-y-6">
                 <div>
                    <p className="text-[10px] text-slate-500 font-black uppercase mb-2">Diagnosis</p>
                    <p className="text-sm font-bold text-slate-200 leading-snug">{record.diagnosis}</p>
                 </div>
                 
                 {record.prescriptions && record.prescriptions.length > 0 && (
                   <div>
                      <p className="text-[10px] text-slate-500 font-black uppercase mb-3">Medications</p>
                      <div className="flex flex-wrap gap-2">
                         {record.prescriptions.map((med, i) => (
                           <span key={i} className="bg-slate-950 border border-slate-800 text-slate-400 text-[10px] px-3 py-1 rounded-lg font-bold">{med}</span>
                         ))}
                      </div>
                   </div>
                 )}

                 <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-800">
                    <div>
                       <p className="text-[10px] text-slate-500 font-black uppercase">Cost</p>
                       <p className="text-lg font-black text-white">₹{record.cost.toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                       <p className="text-[10px] text-slate-500 font-black uppercase">Date</p>
                       <p className="text-sm font-bold text-slate-300">{record.date}</p>
                    </div>
                 </div>
              </div>

              <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                 <i className="fa-solid fa-file-medical text-8xl text-blue-500"></i>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// Fix: Add missing default export
export default MedicalManagement;
