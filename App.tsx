
import React, { useState, useEffect } from 'react';
import { api } from './services/api';
import { User, ViewMode } from './types';
import Login from './views/Login';
import Dashboard from './views/Dashboard';
import ConsumerList from './views/ConsumerList';
import ConsumerDetail from './views/ConsumerDetail';
import { ImportData } from './views/ImportData';
import { ImportExtraData } from './views/ImportExtraData';
import ExtraConsumerList from './views/ExtraConsumerList';
import ExtraConsumerDetail from './views/ExtraConsumerDetail';
import ExtraListActivities from './views/ExtraListActivities';
import ActivitiesHistory from './views/ActivitiesHistory';
import ComplaintsManager from './views/ComplaintsManager';
import ReportsManager from './views/ReportsManager';
import FullCalculator from './views/FullCalculator';
import Invoice2026 from './views/Invoice2026';
import ComplaintAnalytics from './views/ComplaintAnalytics';
import AllComplaints from './views/AllComplaints';
import AllReports from './views/AllReports';
import StaffManager from './views/StaffManager';
import AdminUsers from './views/AdminUsers';
import GrupetMateseList from './views/GrupetMateseList';
import GrupetMateseDetail from './views/GrupetMateseDetail';
import ImportGrupetMatese from './views/ImportGrupetMatese';
import CollaboratorsManager from './views/CollaboratorsManager';
import TeamDashboard from './views/TeamDashboard';
import Navbar from './components/Navbar';
import FloatingChatButton from './components/FloatingChatButton';
import PrivateChatPanel from './components/PrivateChatPanel';

const ADMIN_EMAIL = "kenanjanuzi1@gmail.com";
const ADMIN_ID = "12576";

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<ViewMode>(ViewMode.DASHBOARD);
  const [previousView, setPreviousView] = useState<ViewMode>(ViewMode.DASHBOARD);
  const [selectedConsumerDmi, setSelectedConsumerDmi] = useState<string | null>(null);
  const [selectedExtraId, setSelectedExtraId] = useState<number | null>(null);
  const [selectedGrupetId, setSelectedGrupetId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  
  const [isPrivateChatOpen, setIsPrivateChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchUnread = async () => {
        if (!currentUser) return;
        const count = await api.threads.getUnreadCount(currentUser);
        setUnreadCount(count);
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 30000); // Poll every 30s
    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    const initApp = async () => {
      try {
        const storedUserEmail = localStorage.getItem('keds_session_email');
        if (storedUserEmail) {
          let user = await api.auth.getUser(storedUserEmail);
          if (user) {
            if (user.isDisabled === true && user.workerId !== ADMIN_ID && user.email !== ADMIN_EMAIL) {
                localStorage.removeItem('keds_session_email');
                setCurrentUser(null);
                return;
            }
            if (user.email === ADMIN_EMAIL || user.workerId === ADMIN_ID) {
              user.status = 'APPROVED';
              user.role = 'ADMIN';
              user.isDisabled = false; 
              setCurrentUser(user);
            } else if (user.status === 'APPROVED') {
              setCurrentUser(user);
            } else {
              localStorage.removeItem('keds_session_email');
              setCurrentUser(null);
            }
          }
        }
      } catch (e: any) {
        setDbError(e.message || "Gabim lokal.");
      } finally {
        setIsLoading(false);
      }
    };
    initApp();
  }, []);

  useEffect(() => {
    if (!currentUser || !currentUser.id) return;
    const syncCheck = async () => {
      try {
        await api.auth.updateLastSeen(currentUser.id!);
      } catch (err) {}
    };
    syncCheck();
    const interval = setInterval(syncCheck, 30000);
    return () => clearInterval(interval);
  }, [currentUser]);

  const handleResetCache = async () => {
    if (window.confirm("Pastro të dhënat lokale?")) {
      localStorage.clear();
      window.location.reload();
    }
  };

  const handleLogout = async () => {
    if (currentUser?.id) await api.auth.updateLastSeen(currentUser.id);
    setCurrentUser(null);
    localStorage.removeItem('keds_session_email');
    setCurrentView(ViewMode.DASHBOARD);
  };

  const navigateToView = (view: ViewMode) => {
    if (!currentUser) return;
    const isAdmin = currentUser.role === 'ADMIN';

    if (view === ViewMode.ADMIN_USERS && !isAdmin) {
      alert("Nuk keni qasje.");
      setCurrentView(ViewMode.LIST);
      return;
    }

    if (currentView !== ViewMode.DETAIL && currentView !== ViewMode.EXTRA_LIST_DETAIL && currentView !== ViewMode.GRUPET_MATESE_DETAIL) {
      setPreviousView(currentView);
    }
    setCurrentView(view);
  };

  const navigateToDetail = (dmi: string) => { setSelectedConsumerDmi(dmi); setCurrentView(ViewMode.DETAIL); };
  const navigateToExtraDetail = (id: number) => { setSelectedExtraId(id); setCurrentView(ViewMode.EXTRA_LIST_DETAIL); };
  const navigateToGrupetDetail = (id: number) => { setSelectedGrupetId(id); setCurrentView(ViewMode.GRUPET_MATESE_DETAIL); };

  if (dbError) return <div className="min-h-screen flex items-center justify-center p-6"><button onClick={handleResetCache} className="bg-blue-700 text-white p-4">Reset DB</button></div>;
  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>;
  if (!currentUser) return <Login onLoginSuccess={u => { setCurrentUser(u); localStorage.setItem('keds_session_email', u.email); }} onResetCache={handleResetCache} />;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar activeView={currentView} onNavigate={navigateToView} onLogout={handleLogout} user={currentUser} />
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 md:px-8 py-6 pb-24">
        {currentView === ViewMode.DASHBOARD && <Dashboard onNavigate={navigateToView} currentUser={currentUser} />}
        {currentView === ViewMode.LIST && <ConsumerList onSelect={navigateToDetail} currentUser={currentUser} onNavigate={navigateToView} />}
        {currentView === ViewMode.EXTRA_LIST && <ExtraConsumerList currentUser={currentUser} onImport={() => navigateToView(ViewMode.IMPORT_EXTRA)} onSelect={navigateToExtraDetail} onNavigate={navigateToView} />}
        {currentView === ViewMode.EXTRA_LIST_ACTIVITIES && <ExtraListActivities currentUser={currentUser} onBack={() => navigateToView(ViewMode.EXTRA_LIST)} onNavigate={navigateToView} />}
        {currentView === ViewMode.ACTIVITIES_HISTORY && <ActivitiesHistory onBack={() => navigateToView(ViewMode.EXTRA_LIST_ACTIVITIES)} />}
        {currentView === ViewMode.TEAM_DASHBOARD && <TeamDashboard currentUser={currentUser} />}
        {currentView === ViewMode.GRUPET_MATESE && <GrupetMateseList currentUser={currentUser} onImport={() => navigateToView(ViewMode.IMPORT_GRUPET_MATESE)} onSelect={navigateToGrupetDetail} />}
        {currentView === ViewMode.GRUPET_MATESE_DETAIL && selectedGrupetId && <GrupetMateseDetail id={selectedGrupetId} onBack={() => navigateToView(ViewMode.GRUPET_MATESE)} currentUser={currentUser} />}
        {currentView === ViewMode.IMPORT_GRUPET_MATESE && <ImportGrupetMatese onFinish={() => navigateToView(ViewMode.GRUPET_MATESE)} />}
        {currentView === ViewMode.IMPORT_EXTRA && <ImportExtraData onFinish={() => navigateToView(ViewMode.EXTRA_LIST)} />}
        {currentView === ViewMode.CALCULATOR && <FullCalculator />}
        {currentView === ViewMode.INVOICE_2026 && <Invoice2026 />}
        {currentView === ViewMode.IMPORT && <ImportData onFinish={() => navigateToView(ViewMode.LIST)} />}
        {currentView === ViewMode.DETAIL && selectedConsumerDmi && <ConsumerDetail dmi={selectedConsumerDmi} onBack={() => navigateToView(previousView)} currentUser={currentUser} />}
        {currentView === ViewMode.EXTRA_LIST_DETAIL && selectedExtraId && <ExtraConsumerDetail id={selectedExtraId} onBack={() => navigateToView(ViewMode.EXTRA_LIST)} currentUser={currentUser} />}
        {currentView === ViewMode.COMPLAINTS && <ComplaintsManager currentUser={currentUser} onSelectConsumer={navigateToDetail} />}
        {currentView === ViewMode.REPORTS && <ReportsManager currentUser={currentUser} onSelectConsumer={navigateToDetail} />}
        {currentView === ViewMode.ANALYTICS && <ComplaintAnalytics />}
        {currentView === ViewMode.ALL_COMPLAINTS && <AllComplaints currentUser={currentUser} />}
        {currentView === ViewMode.ALL_REPORTS && <AllReports onSelectConsumer={navigateToDetail} currentUser={currentUser} />}
        {currentView === ViewMode.STAFF_MANAGER && <StaffManager onSelectConsumer={navigateToDetail} />}
        {currentView === ViewMode.COLLABORATORS && <CollaboratorsManager currentUser={currentUser} />}
        {currentView === ViewMode.ADMIN_USERS && <AdminUsers />}
      </main>
      <FloatingChatButton user={currentUser} />
      <button onClick={() => setIsPrivateChatOpen(true)} className={`fixed bottom-24 left-6 md:bottom-10 md:left-10 z-[1000] w-16 h-16 bg-gray-900 text-white rounded-full shadow-2xl flex items-center justify-center transition-all ${isPrivateChatOpen ? 'opacity-0' : 'opacity-100'}`}>
        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" /></svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center border-2 border-gray-900">
            {unreadCount}
          </span>
        )}
      </button>
      {isPrivateChatOpen && <PrivateChatPanel user={currentUser} onClose={() => setIsPrivateChatOpen(false)} />}
    </div>
  );
};

export default App;
