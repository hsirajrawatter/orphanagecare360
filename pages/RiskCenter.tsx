import React, { useMemo } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Child, ChildRiskView, RiskAlert, RiskMeta, UserRole } from '../types';

interface RiskCenterProps {
  childrenData: Child[];
  risks: ChildRiskView[];
  alerts: RiskAlert[];
  riskMeta: RiskMeta | null;
  userRole: UserRole;
  isBackendOnline: boolean;
}

const levelColor = (level: ChildRiskView['riskLevel']) => {
  switch (level) {
    case 'HIGH':
      return 'text-rose-500 bg-rose-500/10 border-rose-500/20';
    case 'MEDIUM':
      return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    default:
      return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
  }
};

const matchesAny = (text: string, needles: string[]) => {
  const lowered = (text || '').toLowerCase();
  return needles.some(n => lowered.includes(n));
};

const RiskCenter: React.FC<RiskCenterProps> = ({ childrenData, risks, alerts, riskMeta, userRole, isBackendOnline }) => {
  const childMap = useMemo(() => {
    const m = new Map<string, Child>();
    for (const c of childrenData) m.set(c.id, c);
    return m;
  }, [childrenData]);

  const visibleRisks = useMemo(() => {
    const base = [...(risks || [])].filter(r => !!r?.childId);

    if (userRole === UserRole.CARETAKER) {
      return base.filter(r => r.riskLevel !== 'LOW');
    }

    if (userRole === UserRole.DOCTOR) {
      return base.filter(r => {
        const hs = (r.healthStatus || childMap.get(r.childId)?.health?.status || '').toString();
        if (hs && hs.toLowerCase() !== 'normal') return true;
        const factors = (r.mainFactors || []).join(' | ');
        const actions = (r.recommendedActions || []).join(' | ');
        return matchesAny(factors + ' ' + actions, ['health', 'bmi', 'fever', 'malnutrition', 'medical']);
      });
    }

    if (userRole === UserRole.TEACHER) {
      return base.filter(r => {
        const factors = (r.mainFactors || []).join(' | ');
        const actions = (r.recommendedActions || []).join(' | ');
        return matchesAny(factors + ' ' + actions, ['attendance', 'test score', 'academic', 'learning']);
      });
    }

    return base; // ADMIN (and any other staff roles)
  }, [risks, userRole, childMap]);

  const riskStats = useMemo(() => {
    const counts = { LOW: 0, MEDIUM: 0, HIGH: 0 };
    for (const r of visibleRisks) {
      if (r.riskLevel === 'HIGH') counts.HIGH += 1;
      else if (r.riskLevel === 'MEDIUM') counts.MEDIUM += 1;
      else counts.LOW += 1;
    }
    return counts;
  }, [visibleRisks]);

  const chartData = useMemo(
    () => [
      { level: 'LOW', count: riskStats.LOW },
      { level: 'MEDIUM', count: riskStats.MEDIUM },
      { level: 'HIGH', count: riskStats.HIGH },
    ],
    [riskStats]
  );

  const topHighRisk = useMemo(
    () => [...visibleRisks].filter(r => r.riskLevel === 'HIGH').sort((a, b) => (b.riskScore || 0) - (a.riskScore || 0)).slice(0, 12),
    [visibleRisks]
  );

  return (
    <div className="space-y-8 pb-10">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black">Child Risk & Well-Being</h1>
          <p className="text-slate-500 text-sm mt-1 font-medium italic">
            Advisory predictions (not diagnostic). Computed offline on the backend from saved records.
          </p>
        </div>
        <div className={`text-[10px] font-black uppercase px-3 py-1 rounded-full border ${isBackendOnline ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
          {isBackendOnline ? 'Live Risk Feed' : 'Backend Offline'}
        </div>
      </div>

      {!isBackendOnline && (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/30 p-6 text-slate-300 text-xs">
          Risk predictions require the backend to be online (computed server-side only).
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900/30 rounded-[2.5rem] p-7 border border-slate-800 shadow-2xl">
          <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">High Risk</p>
          <p className="text-4xl font-black text-rose-500 mt-2">{riskStats.HIGH}</p>
          <p className="text-xs text-slate-500 font-bold mt-2">Requires urgent attention</p>
        </div>
        <div className="bg-slate-900/30 rounded-[2.5rem] p-7 border border-slate-800 shadow-2xl">
          <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Medium Risk</p>
          <p className="text-4xl font-black text-amber-400 mt-2">{riskStats.MEDIUM}</p>
          <p className="text-xs text-slate-500 font-bold mt-2">Monitor and intervene</p>
        </div>
        <div className="bg-slate-900/30 rounded-[2.5rem] p-7 border border-slate-800 shadow-2xl">
          <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Low Risk</p>
          <p className="text-4xl font-black text-emerald-400 mt-2">{riskStats.LOW}</p>
          <p className="text-xs text-slate-500 font-bold mt-2">Stable at present</p>
        </div>
      </div>

      <div className="bg-slate-900/30 rounded-[3rem] p-10 border border-slate-800 shadow-2xl">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white">Risk Distribution</h2>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-1">Offline RandomForest + explainable factors</p>
          </div>
        </div>

        {riskMeta && (
          <div className="mb-8 rounded-3xl border border-slate-800 bg-slate-950/40 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Model</p>
                <p className="text-sm text-slate-200 font-black">
                  {riskMeta.modelVersion || '—'}{riskMeta.labelSource ? ` • ${riskMeta.labelSource}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Last Run</p>
                <p className="text-sm text-slate-200 font-black">{riskMeta.lastRun ? new Date(riskMeta.lastRun).toLocaleString() : '—'}</p>
              </div>
            </div>

            {riskMeta.featureImportance && riskMeta.featureImportance.length > 0 && (
              <div className="mt-5">
                <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-2">Top Feature Importance</p>
                <div className="flex flex-wrap gap-2">
                  {riskMeta.featureImportance.slice(0, 10).map((f, idx) => (
                    <span key={idx} className="text-[10px] px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 font-black uppercase tracking-widest">
                      {f.feature}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis dataKey="level" stroke="#475569" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                contentStyle={{ backgroundColor: '#0a0f1d', border: '1px solid #1e293b', borderRadius: '16px', fontSize: '12px', fontWeight: 'bold' }}
              />
              <Bar dataKey="count" fill="#4f46e5" radius={[10, 10, 0, 0]} barSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-slate-900/30 rounded-[3rem] p-10 border border-slate-800 shadow-2xl">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-black tracking-tight text-white">High-Risk Children</h2>
            <span className="text-[10px] bg-rose-500/10 text-rose-500 font-black px-4 py-2 rounded-full uppercase tracking-widest border border-rose-500/10">
              Priority Queue
            </span>
          </div>

          {topHighRisk.length === 0 ? (
            <div className="text-slate-500 text-sm font-bold">No high-risk predictions available.</div>
          ) : (
            <div className="space-y-4">
              {topHighRisk.map(r => {
                const child = childMap.get(r.childId);
                const name = r.childName || child?.name || 'Unknown';
                const hs = r.healthStatus || child?.health?.status;
                const bs = r.behaviorSentiment || child?.behavior?.sentiment;
                return (
                  <div key={r.childId} className="p-5 bg-slate-900/50 border border-slate-800/50 rounded-3xl hover:border-rose-500/30 transition-all">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-black text-white text-lg">{name}</p>
                        <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mt-1">
                          {hs ? `Health: ${hs}` : 'Health: —'} {bs ? ` • Behavior: ${bs}` : ''}
                        </p>
                      </div>
                      <span className={`shrink-0 text-[10px] font-black uppercase px-3 py-1.5 rounded-full border ${levelColor(r.riskLevel)}`}>
                        {r.riskLevel} • {Math.round((r.riskScore || 0) * 100)}%
                      </span>
                    </div>

                    {r.mainFactors?.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-2">Main Factors</p>
                        <div className="flex flex-wrap gap-2">
                          {r.mainFactors.slice(0, 5).map((f, i) => (
                            <span key={i} className="text-[10px] px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-200 font-black uppercase tracking-widest">
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {r.recommendedActions?.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-2">Recommended Actions</p>
                        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300 font-bold">
                          {r.recommendedActions.slice(0, 4).map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-slate-900/30 rounded-[3rem] p-10 border border-slate-800 shadow-2xl">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-black tracking-tight text-white">Alerts</h2>
            <span className="text-[10px] bg-indigo-500/10 text-indigo-400 font-black px-4 py-2 rounded-full uppercase tracking-widest border border-indigo-500/20">
              Auto-Generated
            </span>
          </div>

          {(!alerts || alerts.length === 0) ? (
            <div className="text-slate-500 text-sm font-bold">No alerts yet.</div>
          ) : (
            <div className="space-y-4">
              {alerts.slice(0, 12).map(a => (
                <div key={a.id} className="p-5 bg-slate-900/50 border border-slate-800/50 rounded-3xl">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-black text-white">{a.childName}</p>
                      <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mt-1">
                        {a.previousRiskLevel ? `${a.previousRiskLevel} → ` : ''}{a.newRiskLevel} • {new Date(a.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[10px] font-black uppercase px-3 py-1.5 rounded-full border ${levelColor(a.newRiskLevel)}`}>
                      {a.newRiskLevel}
                    </span>
                  </div>
                  {a.mainFactors?.length > 0 && (
                    <div className="mt-3 text-xs text-slate-300 font-bold">
                      {a.mainFactors.slice(0, 3).join(' • ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RiskCenter;
