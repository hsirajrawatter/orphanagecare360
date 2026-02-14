
import React, { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Child, Resource } from '../types';
import { generateStrategicReport } from '../services/aiModels';

interface InsightsProps {
  childrenData: Child[];
  resourcesData: Resource[];
}

const Insights: React.FC<InsightsProps> = ({ childrenData, resourcesData }) => {
  const [report, setReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resourceData = resourcesData.map(r => ({
    name: r.name,
    stock: r.stock,
    usage: r.usageRate * 7,
    remaining: r.prediction.daysRemaining
  }));

  const handleGenerateReport = async () => {
    setLoading(true);
    try {
      const result = await generateStrategicReport({ children: childrenData, resources: resourcesData });
      setReport(result || "Unable to synthesize report.");
    } catch (e) {
      setReport("Inference engine error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-black">AI Intelligence Center</h1>
        <button 
          onClick={handleGenerateReport}
          disabled={loading}
          className="bg-white text-black font-bold px-4 py-2 rounded-lg text-sm flex items-center space-x-2 hover:bg-gray-200 transition-colors disabled:opacity-50"
        >
          {loading ? (
            <><i className="fa-solid fa-circle-notch animate-spin"></i><span>Synthesizing...</span></>
          ) : (
            <><i className="fa-solid fa-file-invoice-dollar"></i><span>Generate Strategic Report</span></>
          )}
        </button>
      </div>
      
      {report && (
        <div className="bg-red-600/10 border border-red-600/30 rounded-3xl p-8 animate-in slide-in-from-top duration-500">
          <div className="flex items-center space-x-2 mb-4 text-red-500 font-bold uppercase tracking-widest text-xs">
            <i className="fa-solid fa-brain"></i>
            <span>Executive Synthesis</span>
          </div>
          <div className="text-gray-200 prose prose-invert max-w-none whitespace-pre-line leading-relaxed">
            {report}
          </div>
          <button onClick={() => setReport(null)} className="mt-4 text-xs text-gray-500 hover:text-white uppercase font-bold">Dismiss Report</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8">
        <div className="bg-white/5 p-8 rounded-[3rem] border border-white/10 shadow-2xl">
          <div className="flex justify-between items-center mb-10">
            <div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Predictive Resource Planning</h2>
              <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-1">Local Linear Regression Model v4.0</p>
            </div>
            <div className="text-[10px] text-indigo-400 font-black uppercase bg-indigo-500/10 px-5 py-2 rounded-full border border-indigo-500/20">
               Stock Stability Map
            </div>
          </div>
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resourceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis 
                  dataKey="name" 
                  stroke="#475569" 
                  fontSize={10} 
                  tickLine={false} 
                  axisLine={false}
                  tick={{fontWeight: '900', letterSpacing: '0.1em'}}
                />
                <YAxis 
                  stroke="#475569" 
                  fontSize={10} 
                  tickLine={false} 
                  axisLine={false}
                  tick={{fontWeight: '900'}}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{ backgroundColor: '#0a0f1d', border: '1px solid #1e293b', borderRadius: '16px', fontSize: '12px', fontWeight: 'bold' }}
                />
                <Bar dataKey="stock" fill="#4f46e5" radius={[8, 8, 0, 0]} barSize={32} />
                <Bar dataKey="usage" fill="#1e293b" radius={[8, 8, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-8 flex justify-center space-x-12 border-t border-white/5 pt-8">
             <div className="flex items-center space-x-3">
                <div className="w-3 h-3 bg-indigo-600 rounded-full"></div>
                <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Active Inventory</span>
             </div>
             <div className="flex items-center space-x-3">
                <div className="w-3 h-3 bg-slate-800 rounded-full"></div>
                <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Weekly Exhaustion Rate</span>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Insights;
