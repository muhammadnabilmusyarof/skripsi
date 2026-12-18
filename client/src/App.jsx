import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout';
import AuthFamilyPage from './pages/AuthFamilyPage';
import DashboardPage from './pages/DashboardPage';
import TransactionFormPage from './pages/TransactionFormPage';
import ArchiveReportPage from './pages/ArchiveReportPage';
import CategoriesPage from './pages/CategoriesPage';
import MembersPage from './pages/MembersPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

function ProtectedApp({ children }) {
  const { token, user, family } = useApp();
  if (token && user?.role === 'super_admin') {
    return <Navigate to="/admin" replace />;
  }
  if (!token || !user || !family) {
    return <Navigate to="/masuk" replace />;
  }
  return <Layout>{children}</Layout>;
}

function SuperAdminRoute({ children }) {
  const { token, user } = useApp();
  if (!token || !user) {
    return <Navigate to="/masuk" replace />;
  }
  if (user.role !== 'super_admin') {
    return <Navigate to="/" replace />;
  }
  return children;
}

function AuthRoute() {
  const { token, user, family } = useApp();
  if (token && user?.role === 'super_admin') {
    return <Navigate to="/admin" replace />;
  }
  if (token && user && family) {
    return <Navigate to="/" replace />;
  }
  return <AuthFamilyPage />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/masuk" element={<AuthRoute />} />
          <Route
            path="/admin"
            element={
              <SuperAdminRoute>
                <AdminDashboardPage />
              </SuperAdminRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedApp>
                <DashboardPage />
              </ProtectedApp>
            }
          />
          <Route
            path="/transaksi/baru"
            element={
              <ProtectedApp>
                <TransactionFormPage />
              </ProtectedApp>
            }
          />
          <Route
            path="/transaksi/:id/ubah"
            element={
              <ProtectedApp>
                <TransactionFormPage />
              </ProtectedApp>
            }
          />
          <Route
            path="/arsip"
            element={
              <ProtectedApp>
                <ArchiveReportPage />
              </ProtectedApp>
            }
          />
          <Route
            path="/kategori"
            element={
              <ProtectedApp>
                <CategoriesPage />
              </ProtectedApp>
            }
          />
          <Route
            path="/anggota"
            element={
              <ProtectedApp>
                <MembersPage />
              </ProtectedApp>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
