
import React, { useMemo, useState } from 'react';
import { Child, ChildRiskView, UserRole } from '../types';
import { analyzeHealth } from '../services/aiModels';
import ImageUpload from '../components/ImageUpload';

interface ChildManagementProps {
  children: Child[];
  childRisks: ChildRiskView[];
  onAddChild: (child: Child) => void;
  onUpdateChild: (child: Child) => void;
  onDeleteChild: (id: string) => void;
  userRole: UserRole;
}

const ChildManagement: React.FC<ChildManagementProps> = ({ children, childRisks, onAddChild, onUpdateChild, onDeleteChild, userRole }) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasMedicalCondition, setHasMedicalCondition] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    dob: '',
    gender: 'Male' as Child['gender'],
    height: '',
    weight: '',
    temp: '36.5',
    medicalCondition: '',
    photo: '',
  });

  const isDonor = userRole === UserRole.DONOR;
  const isStaff = userRole !== UserRole.DONOR;
  const riskMap = useMemo(() => new Map((childRisks || []).map(r => [r.childId, r])), [childRisks]);

  const calculateAge = (dob: string) => {
    if (!dob) return 0;
    const today = new Date();
    const birthDate = new Date(dob);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const normalizeHeightToCm = (raw: number) => {
    if (!Number.isFinite(raw)) return raw;
    // Common formats people enter:
    // - cm: 115
    // - meters: 1.15
    // - feet: 3.8
    if (raw > 0.5 && raw < 2.5) return raw * 100; // meters -> cm
    if (raw >= 2.5 && raw <= 8) return raw * 30.48; // feet -> cm
    return raw; // assume cm
  };

  const normalizeWeightToKg = (raw: number) => {
    if (!Number.isFinite(raw)) return raw;
    // Handle common "lb" input (e.g., 150) while keeping kg as default.
    if (raw >= 120) return raw / 2.20462; // lb -> kg
    return raw; // assume kg
  };

  const normalizeTempToC = (raw: number) => {
    if (!Number.isFinite(raw)) return raw;
    // If someone enters 98.6 (F), convert to C.
    if (raw >= 60 && raw <= 130) return (raw - 32) * (5 / 9);
    return raw; // assume C
  };

  const handleEdit = (child: Child) => {
    setEditingId(child.id);
    setFormData({
      name: child.name,
      dob: child.dob,
      gender: child.gender,
      height: child.health.height.toString(),
      weight: child.health.weight.toString(),
      temp: child.health.temp.toString(),
      medicalCondition: child.medicalCondition || '',
      photo: child.photo,
    });
    setHasMedicalCondition(!!child.medicalCondition);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const age = calculateAge(formData.dob);
    const height = normalizeHeightToCm(parseFloat(formData.height));
    const weight = normalizeWeightToKg(parseFloat(formData.weight));
    const temp = normalizeTempToC(parseFloat(formData.temp));

    if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(weight) || weight <= 0 || !Number.isFinite(temp) || temp <= 0) {
      window.alert('Please enter valid height/weight/temperature values.');
      return;
    }
    const healthMetrics = analyzeHealth(height, weight, temp, age);

    const commonData = {
      name: formData.name,
      dob: formData.dob,
      age: age,
      gender: formData.gender,
      medicalCondition: hasMedicalCondition ? formData.medicalCondition : undefined,
      photo: formData.photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.name)}&background=random&color=fff&size=400`,
    };

    if (editingId) {
      const existing = children.find(c => c.id === editingId)!;
      const updatedChild: Child = {
        ...existing,
        ...commonData,
        health: {
          ...existing.health,
          height,
          weight,
          temp,
          bmi: healthMetrics.bmi,
          status: healthMetrics.status,
        },
      };
      onUpdateChild(updatedChild);
    } else {
      const newChild: Child = {
        id: Math.random().toString(36).substr(2, 9),
        ...commonData,
        health: {
          height,
          weight,
          temp,
          symptoms: [],
          bmi: healthMetrics.bmi,
          status: healthMetrics.status,
        },
        education: {
          level: 'New Enrollment',
          marks: 0,
          attendance: 100,
          interests: [],
          recommendation: 'Pending Assessment',
        },
        behavior: {
          notes: 'Newly enrolled child.',
          sentiment: 'Normal',
          score: 0,
        },
      };
      onAddChild(newChild);
    }

    setIsFormOpen(false);
    setEditingId(null);
    setHasMedicalCondition(false);
    setFormData({ name: '', dob: '', gender: 'Male', height: '', weight: '', temp: '36.5', medicalCondition: '', photo: '' });
  };

  return (
    <div className="animate-in fade-in duration-700 pb-20">
      <div className="flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl font-black tracking-tighter">Children Profiles</h1>
          <p className="text-slate-500 text-sm mt-1 font-medium italic">
            {isDonor ? 'The children your contributions empower every day.' : 'Manage records, health details, and behavioral notes.'}
          </p>
        </div>
        {isStaff && (
          <button 
            onClick={() => {
              setEditingId(null);
              setFormData({ name: '', dob: '', gender: 'Male', height: '', weight: '', temp: '36.5', medicalCondition: '', photo: '' });
              setHasMedicalCondition(false);
              setIsFormOpen(!isFormOpen);
            }}
            className="bg-indigo-600 text-white font-black px-8 py-4 rounded-2xl shadow-xl shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center uppercase tracking-widest text-xs"
          >
            <i className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-plus'} mr-3 text-lg`}></i>
            {isFormOpen ? 'Cancel' : 'Add New Child'}
          </button>
        )}
      </div>

      {isFormOpen && isStaff && (
        <div className="bg-slate-900/30 border border-slate-800 rounded-[3rem] p-10 mb-12 animate-in slide-in-from-top-6 duration-400">
          <h2 className="text-2xl font-black mb-10 text-white uppercase tracking-tighter">{editingId ? 'Edit Profile' : 'Register New Child'}</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Full Name</label>
              <input required className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Date of Birth</label>
              <input required type="date" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium" value={formData.dob} onChange={e => setFormData({...formData, dob: e.target.value})} />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Gender</label>
              <select className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium" value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value as Child['gender']})}>
                <option value="Male" className="bg-slate-950">Male</option>
                <option value="Female" className="bg-slate-950">Female</option>
                <option value="Other" className="bg-slate-950">Other</option>
              </select>
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Height (cm / m / ft)</label>
              <input required type="number" step="0.01" placeholder="115 (cm) or 1.15 (m) or 3.8 (ft)" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium placeholder:text-slate-700" value={formData.height} onChange={e => setFormData({...formData, height: e.target.value})} />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Weight (kg / lb)</label>
              <input required type="number" step="0.1" placeholder="20 (kg) or 44 (lb)" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium placeholder:text-slate-700" value={formData.weight} onChange={e => setFormData({...formData, weight: e.target.value})} />
            </div>
            <div className="space-y-3">
              <label className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Temp (C or F)</label>
              <input required type="number" step="0.1" placeholder="36.7 (C) or 98.6 (F)" className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium placeholder:text-slate-700" value={formData.temp} onChange={e => setFormData({...formData, temp: e.target.value})} />
            </div>
            
            <div className="md:col-span-2 lg:col-span-3 space-y-4 py-4 border-y border-slate-800/50">
               <div className="flex items-center space-x-4">
                  <label className="text-xs font-black uppercase tracking-widest text-slate-300">Does the child have any medical conditions?</label>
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
                      className="w-full h-24 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-4 text-white focus:border-indigo-500 outline-none font-medium resize-none" 
                      placeholder="Explain the medical condition, medications, or allergies..." 
                      value={formData.medicalCondition} 
                      onChange={e => setFormData({...formData, medicalCondition: e.target.value})} 
                    />
                 </div>
               )}
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <ImageUpload 
                label="Profile Picture (Internal Registry)" 
                currentImage={formData.photo} 
                onImageSelected={(base64) => setFormData({...formData, photo: base64})} 
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3 pt-6">
               <button type="submit" className="w-full bg-white text-slate-950 font-black py-5 rounded-2xl hover:bg-slate-100 transition-all shadow-2xl uppercase tracking-[0.2em] text-xs">
                 {editingId ? 'Update & Authenticate' : (hasMedicalCondition ? 'Enroll with Medical Flag' : 'Enroll Directly')}
               </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {children.map(child => (
          <div key={child.id} className="bg-slate-900/40 border border-slate-800 rounded-[2.5rem] overflow-hidden hover:border-indigo-500/40 transition-all group shadow-2xl relative">
            <div className="p-8">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h3 className="text-2xl font-black text-white leading-none">{child.name}</h3>
                  <p className="text-[10px] text-indigo-400 uppercase tracking-[0.3em] font-black mt-2">Verified Resident</p>
                </div>
                {isStaff && (
                  <div className="flex space-x-2">
                    <button onClick={() => handleEdit(child)} className="w-8 h-8 bg-black/60 backdrop-blur-md text-white rounded-xl hover:bg-indigo-600 transition-all flex items-center justify-center">
                        <i className="fa-solid fa-user-pen text-[10px]"></i>
                    </button>
                    <button onClick={() => onDeleteChild(child.id)} className="w-8 h-8 bg-black/60 backdrop-blur-md text-white rounded-xl hover:bg-rose-600 transition-all flex items-center justify-center">
                        <i className="fa-solid fa-user-minus text-[10px]"></i>
                    </button>
                  </div>
                )}
              </div>
              
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-950/50 rounded-2xl border border-slate-800">
                    <p className="text-[10px] text-slate-600 uppercase font-black tracking-widest">Age</p>
                    <p className="text-xl font-black text-white mt-1">{child.age}</p>
                  </div>
                  <div className="p-4 bg-slate-950/50 rounded-2xl border border-slate-800">
                    <p className="text-[10px] text-slate-600 uppercase font-black tracking-widest">Gender</p>
                    <p className="text-xs font-black uppercase mt-2 text-indigo-400">{child.gender}</p>
                  </div>
                </div>

                {child.medicalCondition && (
                  <div className="p-4 bg-rose-500/5 rounded-2xl border border-rose-500/10">
                     <p className="text-[9px] text-rose-500 uppercase font-black tracking-widest mb-1 flex items-center">
                       <i className="fa-solid fa-triangle-exclamation mr-2"></i> Medical Condition
                     </p>
                     <p className="text-xs font-bold text-slate-300 line-clamp-2">{child.medicalCondition}</p>
                  </div>
                )}

                {isStaff && (
                  <>
                    <div className="p-4 bg-indigo-500/5 rounded-2xl border border-indigo-500/10">
                      <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mb-1">Health Status</p>
                      <p className={`text-xs font-black uppercase ${child.health.status === 'Critical' ? 'text-rose-500' : (child.health.status === 'At Risk' ? 'text-amber-400' : 'text-emerald-500')}`}>{child.health.status}</p>
                    </div>
                    {(() => {
                      const risk = riskMap.get(child.id);
                      if (!risk) return null;
                      const color = risk.riskLevel === 'HIGH'
                        ? 'text-rose-500 bg-rose-500/10 border-rose-500/20'
                        : (risk.riskLevel === 'MEDIUM'
                          ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                          : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20');
                      return (
                        <div className={`p-4 rounded-2xl border ${color}`}>
                          <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mb-1">Predicted Risk</p>
                          <p className="text-xs font-black uppercase">{risk.riskLevel} • {Math.round((risk.riskScore || 0) * 100)}%</p>
                          {risk.mainFactors?.[0] && (
                            <p className="text-[10px] text-slate-300 font-bold mt-2 line-clamp-2">{risk.mainFactors[0]}</p>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChildManagement;
