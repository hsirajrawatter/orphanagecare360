
import React from 'react';
import StatCard from '../components/StatCard';
import NetflixRow from '../components/NetflixRow';
import { Child, Resource, UserRole } from '../types';

interface DashboardProps {
  childrenData: Child[];
  resourcesData: Resource[];
  userRole: UserRole;
}

const Dashboard: React.FC<DashboardProps> = ({ childrenData, resourcesData, userRole }) => {
  const isDonor = userRole === UserRole.DONOR;
  const criticalHealth = childrenData.filter(c => c.health.status === 'Critical');
  const lowStock = resourcesData.filter(r => r.prediction.daysRemaining < 3);
  const totalRequirement = resourcesData.reduce((acc, r) => acc + (r.prediction.nextRequirement * 1.5), 0);

  return (
    <div className="space-y-10 animate-in fade-in duration-700">
      <section className="relative rounded-[3rem] overflow-hidden h-64 md:h-80 bg-gradient-to-br from-indigo-700 via-indigo-900 to-slate-950 p-8 md:p-16 flex flex-col justify-center shadow-2xl trust-shadow border border-indigo-500/20">
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center space-x-3 mb-6">
             <span className="bg-white/10 backdrop-blur-md text-indigo-100 text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-[0.2em] border border-white/5">
               {isDonor ? 'Community Dashboard' : 'System Active'}
             </span>
             {!isDonor && (
               <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-[0.2em] border border-emerald-500/10">
                 Monitoring Active
               </span>
             )}
          </div>
          <h1 className="text-4xl md:text-5xl font-black mb-5 tracking-tighter text-white leading-[1.1]">
            {isDonor ? 'Impact Overview' : 'Operational Status'}
          </h1>
          <p className="text-indigo-200/70 text-lg leading-relaxed font-medium max-w-xl">
            {isDonor 
              ? `Providing care for ${childrenData.length} children. Track how every contribution helps our mission.`
              : `Current Status: ${criticalHealth.length} urgent cases and ${lowStock.length} items needing attention.`}
          </p>
        </div>
        <div className="absolute right-[-10%] top-[-10%] w-[500px] h-[500px] bg-indigo-500/10 rounded-full blur-[100px]"></div>
      </section>

      {/* Primary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="relative group">
          <div className="absolute inset-0 bg-indigo-500/5 blur-2xl group-hover:bg-indigo-500/10 transition-all rounded-full"></div>
          <StatCard 
            label="Total Children" 
            value={childrenData.length} 
            icon="fa-users" 
            color="bg-indigo-500" 
            trend="Active Registry"
          />
        </div>
        
        <div className="relative group">
          <div className={`absolute inset-0 ${isDonor ? 'bg-emerald-500/5' : 'bg-rose-500/5'} blur-2xl group-hover:opacity-100 transition-all rounded-full`}></div>
          {isDonor ? (
            <StatCard 
              label="Funding Goal" 
              value={`₹${Math.round(totalRequirement).toLocaleString()}`} 
              trend="Next 30 Days" 
              icon="fa-sack-dollar" 
              color="bg-emerald-500" 
            />
          ) : (
            <StatCard 
              label="Urgent Alerts" 
              value={criticalHealth.length} 
              trend="High Priority" 
              icon="fa-heart-pulse" 
              color="bg-rose-500" 
            />
          )}
        </div>

        <div className="relative group">
          <div className="absolute inset-0 bg-amber-500/5 blur-2xl group-hover:bg-amber-500/10 transition-all rounded-full"></div>
          <StatCard 
            label="Stock Status" 
            value={resourcesData.length - lowStock.length} 
            trend={isDonor ? "Project Stability" : "Check Inventory"} 
            icon="fa-boxes-stacked" 
            color="bg-amber-500" 
          />
        </div>
      </div>

      <NetflixRow title={isDonor ? "Children Profiles" : "Requires Attention"}>
        {(isDonor ? childrenData : childrenData.filter(c => c.health.status !== 'Normal' || c.behavior.sentiment !== 'Normal')).map(child => (
          <div key={child.id} className="min-w-[250px] bg-slate-900/40 rounded-[2rem] overflow-hidden border border-slate-800 group hover:border-indigo-500/50 transition-all cursor-pointer shadow-xl p-8">
            <div className="mb-6">
                <h3 className="text-xl font-black text-white">{child.name}</h3>
                <p className="text-[10px] text-indigo-400 uppercase font-black tracking-widest mt-1">Age: {child.age} • {child.gender}</p>
            </div>
            {!isDonor && (
              <div className="space-y-3">
                <div className="flex justify-between items-center text-[10px]">
                  <span className="text-slate-500 font-black uppercase tracking-wider">Health:</span>
                  <span className={`${child.health.status === 'Critical' ? 'text-rose-500' : 'text-amber-500'} font-black px-2 py-0.5 rounded bg-slate-900`}>{child.health.status}</span>
                </div>
                <div className="flex justify-between items-center text-[10px]">
                  <span className="text-slate-500 font-black uppercase tracking-wider">Mood:</span>
                  <span className={`${child.behavior.sentiment === 'Normal' ? 'text-emerald-500' : 'text-rose-500'} font-black px-2 py-0.5 rounded bg-slate-900`}>{child.behavior.sentiment}</span>
                </div>
              </div>
            )}
            {isDonor && (
              <div className="text-center">
                 <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Enrolled Member</p>
              </div>
            )}
          </div>
        ))}
      </NetflixRow>

      <div className="grid grid-cols-1 gap-8">
        <div className="bg-slate-900/30 rounded-[3rem] p-10 border border-slate-800 shadow-2xl">
          <div className="flex justify-between items-center mb-10">
            <h2 className="text-2xl font-black tracking-tight text-white">{isDonor ? 'Impact Metrics' : 'Stock Forecast'}</h2>
            {isDonor && (
              <span className="text-[10px] bg-emerald-500/10 text-emerald-500 font-black px-4 py-2 rounded-full uppercase tracking-widest border border-emerald-500/10">30-Day Goal</span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {resourcesData.map(res => (
              <div key={res.id} className="p-5 bg-slate-900/50 border border-slate-800/50 rounded-3xl flex items-center justify-between group hover:border-indigo-500/30 transition-all">
                <div className="flex items-center space-x-5">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${res.prediction.daysRemaining < 3 && !isDonor ? 'bg-rose-500/20 text-rose-500' : 'bg-slate-800 text-slate-500'}`}>
                    <i className={`fa-solid ${res.category === 'Food' ? 'fa-bowl-food' : res.category === 'Medicine' ? 'fa-kit-medical' : 'fa-box-open'} text-xl`}></i>
                  </div>
                  <div>
                    <p className="font-black text-white">{res.name}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mt-0.5">{isDonor ? `Current: ${res.stock} ${res.unit}` : `${res.stock} ${res.unit} Available`}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-lg font-black ${res.prediction.daysRemaining < 3 && !isDonor ? 'text-rose-500 animate-pulse' : 'text-slate-300'}`}>
                    {isDonor ? `₹${res.prediction.costEstimate}` : (res.prediction.daysRemaining === 0 ? 'Out' : `${res.prediction.daysRemaining}d`)}
                  </p>
                  <p className="text-[10px] text-slate-600 font-black uppercase tracking-tighter">{isDonor ? 'Needed' : 'Est. Remaining'}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;