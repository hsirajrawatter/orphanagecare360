
import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Attendance from './pages/Attendance';
import Insights from './pages/Insights';
import ChildManagement from './pages/ChildManagement';
import StaffManagement from './pages/StaffManagement';
import RequestsPage from './pages/RequestsPage';
import ResourceManagement from './pages/ResourceManagement';
import MedicalManagement from './pages/MedicalManagement';
import DonationManagement from './pages/DonationManagement';
import RiskCenter from './pages/RiskCenter';
import Login from './pages/Login';
import Chatbot from './components/Chatbot';
import { UserRole, Child, Donation, Resource, Staff, MedicalRecord, StaffRequest, AttendanceRecord, ChildRiskView, RiskAlert, RiskMeta } from './types';
import { api } from './services/api';

const App: React.FC = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const [isBackendOnline, setIsBackendOnline] = useState(false);
  
  // App state is a UI cache only; backend database is the source of truth.
  const [children, setChildren] = useState<Child[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [childRisks, setChildRisks] = useState<ChildRiskView[]>([]);
  const [riskAlerts, setRiskAlerts] = useState<RiskAlert[]>([]);
  const [riskMeta, setRiskMeta] = useState<RiskMeta | null>(null);

  // Sync data from Python Backend if available
  const refreshData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.getDashboard();
      if (!data) {
        setIsBackendOnline(false);
        setChildren([]);
        setStaff([]);
        setMedicalRecords([]);
        setResources([]);
        setRequests([]);
        setAttendanceRecords([]);
        setDonations([]);
        setChildRisks([]);
        setRiskAlerts([]);
        setRiskMeta(null);
        return;
      }

      setChildren(Array.isArray(data.children) ? data.children : []);
      setStaff(Array.isArray(data.staff) ? data.staff : []);
      setMedicalRecords(Array.isArray(data.medicalRecords) ? data.medicalRecords : []);
      setResources(Array.isArray(data.resources) ? data.resources : []);
      setRequests(Array.isArray(data.requests) ? data.requests : []);
      setAttendanceRecords(Array.isArray(data.attendance) ? data.attendance : []);
      setDonations(Array.isArray(data.donations) ? data.donations : []);

      const risks = await api.getChildRisks();
      setChildRisks(Array.isArray(risks) ? risks : []);
      const alerts = await api.getRiskAlerts();
      setRiskAlerts(Array.isArray(alerts) ? alerts : []);
      const meta = await api.getRiskMeta();
      setRiskMeta(meta && typeof meta === 'object' ? meta : null);

      setIsBackendOnline(true);
    } catch (e) {
      console.warn("Backend Sync Skipped: Operating in Local/Offline Mode.");
      setIsBackendOnline(false);
      setChildren([]);
      setStaff([]);
      setMedicalRecords([]);
      setResources([]);
      setRequests([]);
      setAttendanceRecords([]);
      setDonations([]);
      setChildRisks([]);
      setRiskAlerts([]);
      setRiskMeta(null);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn) {
      refreshData();
    }
  }, [isLoggedIn]);

  const handleLogin = (role: UserRole) => {
    setUserRole(role);
    setIsLoggedIn(true);
    if (role === UserRole.DONOR) setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUserRole(null);
    setActiveTab('dashboard');
    setChildren([]);
    setStaff([]);
    setMedicalRecords([]);
    setResources([]);
    setRequests([]);
    setAttendanceRecords([]);
    setDonations([]);
    setChildRisks([]);
    setRiskAlerts([]);
    setRiskMeta(null);
  };

  const errorMessage = (err: unknown) => err instanceof Error ? err.message : 'Request failed.';
  const runMutation = async (fn: () => Promise<any>) => {
    try {
      await fn();
      await refreshData(true);
    } catch (e) {
      window.alert(errorMessage(e));
      await refreshData(true);
    }
  };

  // --- Persistent Handlers (Backend is source of truth) ---
  const addChild = async (child: Child) => {
    await runMutation(() => api.addChild(child));
  };

  const updateChild = async (updated: Child) => {
    await runMutation(() => api.updateChild(updated));
  };
  
  const deleteChild = async (id: string) => {
    if (window.confirm('Remove record permanently?')) {
      await runMutation(() => api.deleteChild(id));
    }
  };

  const addAttendance = async (record: AttendanceRecord) => {
    await runMutation(() => api.addAttendance(record));
  };

  const updateAttendance = async (record: AttendanceRecord) => {
    await runMutation(() => api.updateAttendance(record));
  };

  const deleteAttendance = async (id: string) => {
    await runMutation(() => api.deleteAttendance(id));
  };

  const addStaff = async (member: Staff) => {
    await runMutation(() => api.addStaff(member));
  };

  const updateStaff = async (member: Staff) => {
    await runMutation(() => api.updateStaff(member));
  };

  const deleteStaff = async (id: string) => {
    await runMutation(() => api.deleteStaff(id));
  };

  const addResource = async (res: Resource) => {
    await runMutation(() => api.addResource(res));
  };

  const updateResource = async (res: Resource) => {
    await runMutation(() => api.updateResource(res));
  };

  const deleteResource = async (id: string) => {
    await runMutation(() => api.deleteResource(id));
  };

  const addMedicalRecord = async (record: MedicalRecord) => {
    await runMutation(() => api.addMedical(record));
  };

  const updateMedicalRecord = async (record: MedicalRecord) => {
    await runMutation(() => api.updateMedical(record));
  };

  const deleteMedicalRecord = async (id: string) => {
    await runMutation(() => api.deleteMedical(id));
  };

  const addDonation = async (donation: Donation) => {
    await runMutation(() => api.addDonation(donation));
  };

  const addRequest = async (req: StaffRequest) => {
    await runMutation(() => api.addRequest(req));
  };

  const updateRequestStatus = async (id: string, status: StaffRequest['status']) => {
    await runMutation(() => api.updateRequest(id, status));
  };

  const deleteRequest = async (id: string) => {
    await runMutation(() => api.deleteRequest(id));
  };

  if (!isLoggedIn) return <Login onLogin={handleLogin} />;

  const renderContent = () => {
    if (loading) return (
      <div className="h-full flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 font-black uppercase tracking-widest text-xs">Syncing Neural Core...</p>
      </div>
    );

    switch (activeTab) {
      case 'dashboard': 
        return <Dashboard childrenData={children} resourcesData={resources} userRole={userRole!} />;
      case 'attendance': 
        return <Attendance 
          childrenData={children} 
          attendanceRecords={attendanceRecords}
          onAddAttendance={addAttendance}
          onUpdateAttendance={updateAttendance}
          onDeleteAttendance={deleteAttendance}
        />;
      case 'children': 
        return <ChildManagement children={children} childRisks={childRisks} onAddChild={addChild} onUpdateChild={updateChild} onDeleteChild={deleteChild} userRole={userRole!} />;
      case 'medical':
        return <MedicalManagement 
          children={children} 
          staff={staff}
          medicalRecords={medicalRecords} 
          onAddRecord={addMedicalRecord} 
          onUpdateRecord={updateMedicalRecord} 
          onDeleteRecord={deleteMedicalRecord} 
          userRole={userRole!} 
        />;
      case 'staff':
        return <StaffManagement staff={staff} onAddStaff={addStaff} onUpdateStaff={updateStaff} onDeleteStaff={deleteStaff} userRole={userRole!} />;
      case 'requests':
        return <RequestsPage requests={requests} onAddRequest={addRequest} onUpdateStatus={updateRequestStatus} onDeleteRequest={deleteRequest} userRole={userRole!} />;
      case 'resources': 
        return <ResourceManagement resources={resources} onAddResource={addResource} onUpdateResource={updateResource} onDeleteResource={deleteResource} userRole={userRole!} />;
      case 'risk':
        return <RiskCenter childrenData={children} risks={childRisks} alerts={riskAlerts} riskMeta={riskMeta} userRole={userRole!} isBackendOnline={isBackendOnline} />;
      case 'insights': 
        return <Insights childrenData={children} resourcesData={resources} />;
      case 'donations': 
        return <DonationManagement donations={donations} medicalRecords={medicalRecords} children={children} onAddDonation={addDonation} userRole={userRole!} />;
      default: 
        return <Dashboard childrenData={children} resourcesData={resources} userRole={userRole!} />;
    }
  };

  return (
    <div className="min-h-screen">
      <Layout 
        userRole={userRole!} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
      >
        <div className="flex justify-end mb-4">
          <div className={`text-[9px] font-black uppercase px-3 py-1 rounded-full border flex items-center space-x-2 ${isBackendOnline ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isBackendOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`}></span>
            <span>{isBackendOnline ? 'Backend Online' : 'Local Mode'}</span>
          </div>
        </div>
        {!isBackendOnline && (
          <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/30 px-5 py-4 text-slate-300 text-xs flex items-center justify-between gap-4">
            <span>
              Backend offline — set <code className="font-mono">VITE_API_BASE_URL</code> (deployed) or start the API with <code className="font-mono">python server.py</code>.
            </span>
            <button
              onClick={() => refreshData()}
              className="shrink-0 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-200 hover:border-indigo-500/50 hover:text-white transition-all"
            >
              Retry Sync
            </button>
          </div>
        )}
        {renderContent()}
      </Layout>
      <Chatbot childrenData={children} resourcesData={resources} />
    </div>
  );
};

export default App;
