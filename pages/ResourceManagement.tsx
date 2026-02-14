
import React, { useState } from 'react';
import { Resource, UserRole } from '../types';
import { predictResource } from '../services/aiModels';

interface ResourceManagementProps {
  resources: Resource[];
  onAddResource: (res: Resource) => void;
  onUpdateResource: (res: Resource) => void;
  onDeleteResource: (id: string) => void;
  userRole: UserRole;
}

const ResourceManagement: React.FC<ResourceManagementProps> = ({ 
  resources, 
  onAddResource, 
  onUpdateResource, 
  onDeleteResource, 
  userRole 
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Food' as Resource['category'],
    stock: '',
    unit: '',
    usageRate: '',
    threshold: '',
    manualCostEstimate: ''
  });

  const isStaff = userRole !== UserRole.DONOR;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stock = parseFloat(formData.stock);
    const usageRate = parseFloat(formData.usageRate);
    const threshold = parseFloat(formData.threshold);

    const existing = editingId ? resources.find(r => r.id === editingId) : undefined;
    const usageHistory = (existing?.usageHistory && existing.usageHistory.length > 0)
      ? existing.usageHistory
      : [];

    const tempRes: Resource = {
      id: editingId || '',
      name: formData.name,
      category: formData.category,
      stock,
      unit: formData.unit,
      usageRate,
      threshold,
      usageHistory,
      prediction: { daysRemaining: 0, nextRequirement: 0, costEstimate: 0 }
    };

    const prediction = predictResource(tempRes);
    
    if (formData.manualCostEstimate) {
      prediction.costEstimate = parseFloat(formData.manualCostEstimate);
    }
    
    const finalRes = { ...tempRes, prediction };

    if (editingId) {
      onUpdateResource(finalRes);
    } else {
      onAddResource({ ...finalRes, id: Math.random().toString(36).substr(2, 9) });
    }

    setIsFormOpen(false);
    setEditingId(null);
    setFormData({ name: '', category: 'Food', stock: '', unit: '', usageRate: '', threshold: '', manualCostEstimate: '' });
  };

  const handleEdit = (res: Resource) => {
    setEditingId(res.id);
    setFormData({
      name: res.name,
      category: res.category,
      stock: res.stock.toString(),
      unit: res.unit,
      usageRate: res.usageRate.toString(),
      threshold: res.threshold.toString(),
      manualCostEstimate: res.prediction.costEstimate.toString()
    });
    setIsFormOpen(true);
  };

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-black">Stock Management</h1>
          <p className="text-gray-500 text-sm mt-1">Track inventory levels and predict upcoming requirements.</p>
        </div>
        {isStaff && (
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                setEditingId(null);
                setFormData({ name: '', category: 'Food', stock: '', unit: '', usageRate: '', threshold: '', manualCostEstimate: '' });
                setIsFormOpen(!isFormOpen);
              }}
              className="bg-red-600 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-red-600/20 hover:bg-red-700 transition-all flex items-center"
            >
              <i className={`fa-solid ${isFormOpen ? 'fa-xmark' : 'fa-plus'} mr-2`}></i>
              {isFormOpen ? 'Cancel' : 'Add Stock Item'}
            </button>
          </div>
        )}
      </div>

      {isFormOpen && isStaff && (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 mb-10 animate-in slide-in-from-top-4">
          <h2 className="text-xl font-bold mb-6">{editingId ? 'Edit Stock Item' : 'New Stock Item'}</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Item Name</label>
              <input required className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Category</label>
              <select className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value as Resource['category']})}>
                <option value="Food">Food</option>
                <option value="Medicine">Medicine</option>
                <option value="Clothes">Clothing</option>
                <option value="Books">Education</option>
                <option value="Utilities">Utilities</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Current Stock</label>
              <input required type="number" className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.stock} onChange={e => setFormData({...formData, stock: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Unit</label>
              <input required className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Daily Usage</label>
              <input required type="number" step="0.1" className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.usageRate} onChange={e => setFormData({...formData, usageRate: e.target.value})} />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">Alert Threshold</label>
              <input required type="number" className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-red-600" value={formData.threshold} onChange={e => setFormData({...formData, threshold: e.target.value})} />
            </div>
            <div className="md:col-span-2 lg:col-span-3 pt-4">
               <button type="submit" className="w-full bg-white text-black font-black py-4 rounded-xl hover:bg-gray-200 transition-all uppercase tracking-widest">
                 {editingId ? 'Update Stock' : 'Add to Inventory'}
               </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {resources.map(res => {
          const isCritical = res.prediction.daysRemaining < 3;
          const dailyUsage = res.prediction.dailyUsageForecast ?? res.usageRate;
          return (
            <div key={res.id} className={`card-gradient border transition-all relative overflow-hidden rounded-[32px] p-8 shadow-xl ${isCritical ? 'border-red-600/30 bg-red-600/5' : 'border-white/5 hover:border-white/20'}`}>
              <div className="flex justify-between items-start mb-6">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl ${isCritical ? 'bg-red-600 text-white animate-pulse' : 'bg-white/10 text-gray-400'}`}>
                  <i className={`fa-solid ${res.category === 'Food' ? 'fa-bowl-rice' : res.category === 'Medicine' ? 'fa-kit-medical' : 'fa-box'}`}></i>
                </div>
                {isStaff && (
                  <div className="flex space-x-2">
                    <button onClick={() => handleEdit(res)} className="text-gray-500 hover:text-white transition-colors"><i className="fa-solid fa-pen-to-square"></i></button>
                    <button onClick={() => onDeleteResource(res.id)} className="text-gray-500 hover:text-red-500 transition-colors"><i className="fa-solid fa-trash-can"></i></button>
                  </div>
                )}
              </div>

              <div className="mb-6">
                <h3 className="text-xl font-black text-white">{res.name}</h3>
                <p className="text-[10px] text-gray-500 font-black uppercase tracking-widest">{res.category}</p>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-end">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase font-black">Current Stock</p>
                    <p className="text-2xl font-black text-white">{res.stock} <span className="text-xs font-normal text-gray-500">{res.unit}</span></p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-gray-500 uppercase font-black">Estimate</p>
                    <p className={`font-black ${isCritical ? 'text-red-500' : 'text-green-500'}`}>
                      {res.prediction.daysRemaining} days left
                    </p>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-black rounded-full overflow-hidden">
                   <div 
                    className={`h-full transition-all duration-1000 ${isCritical ? 'bg-red-600' : 'bg-blue-600'}`} 
                    style={{ width: `${dailyUsage > 0 ? Math.min(100, (res.stock / (dailyUsage * 15)) * 100) : 0}%` }}
                   ></div>
                </div>

                <div className="bg-black/40 rounded-2xl p-4 border border-white/5">
                  <p className="text-[10px] text-red-500 font-black uppercase mb-2">Restock Info</p>
                  <div className="flex justify-between text-xs font-bold text-gray-300">
                    <span>Monthly Need:</span>
                    <span>{res.prediction.nextRequirement} {res.unit}</span>
                  </div>
                  {res.prediction.method && (
                    <p className="text-[10px] text-gray-500 font-black uppercase tracking-widest mt-3">
                      Forecast: {res.prediction.method === 'linear_regression' ? 'Regression' : 'Usage Rate'}
                      {typeof res.prediction.historyDays === 'number' ? ` • ${res.prediction.historyDays}d` : ''}
                      {typeof res.prediction.dailyUsageForecast === 'number' ? ` • ~${res.prediction.dailyUsageForecast.toFixed(2)} ${res.unit}/day` : ''}
                    </p>
                  )}
                  <div className="flex justify-between text-xs font-bold text-gray-300 mt-1">
                    <span>Estimated Cost:</span>
                    <span>₹{res.prediction.costEstimate.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Fix: Add missing default export
export default ResourceManagement;
