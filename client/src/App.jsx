import { useEffect, useState } from 'react';
import { addStudent } from './services/api';
import AppShell from './components/AppShell';
import { navigationItems } from './config/navigation';
import ActivityPage from './pages/ActivityPage';
import DashboardPage from './pages/DashboardPage';
import EnrollPage from './pages/EnrollPage';
import StudentsPage from './pages/StudentsPage';
import './App.css';

const pageIds = new Set(navigationItems.map((item) => item.id));

function pageFromHash() {
  const page = window.location.hash.replace(/^#\/?/, '');
  return pageIds.has(page) ? page : 'dashboard';
}

function App() {
  const [currentPage, setCurrentPage] = useState(pageFromHash);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);

  useEffect(() => {
    const handleHashChange = () => setCurrentPage(pageFromHash());
    window.addEventListener('hashchange', handleHashChange);
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#dashboard');
    }
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const page = navigationItems.find((item) => item.id === currentPage);
    document.title = `${page?.label || 'Dashboard'} | Sphinx Highschool`;
  }, [currentPage]);

  const handleAddStudent = async (studentData) => {
    return addStudent(studentData);
  };

  const pages = {
    dashboard: <DashboardPage />,
    students: <StudentsPage />,
    enroll: <EnrollPage onSubmit={handleAddStudent} />,
    activities: <ActivityPage />,
  };

  return (
    <AppShell
      currentPage={currentPage}
      mobileNavigationOpen={mobileNavigationOpen}
      setMobileNavigationOpen={setMobileNavigationOpen}
    >
      {pages[currentPage]}
    </AppShell>
  );
}

export default App;
