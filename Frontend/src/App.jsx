import { Navigate, Route, Routes } from 'react-router-dom';
import PagePlaceholder from './components/PagePlaceholder/PagePlaceholder.jsx';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute.jsx';
import Login from './pages/Login/Login.jsx';
import Reception from './pages/Reception/Reception.jsx';
import { useAuth } from './contexts/AuthContext.jsx';
import { homePathFor } from './lib/roles.js';

function Home() {
  const { isAuthenticated, user } = useAuth();
  return <Navigate to={isAuthenticated ? homePathFor(user?.role) : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      {/* public */}
      <Route path="/login" element={<Login />} />
      {/* protected: reception only */}
      <Route
        path="/reception"
        element={
          <ProtectedRoute roles={['reception']}>
            <Reception />
          </ProtectedRoute>
        }
      />
      {/* protected: doctor only (placeholder until T-24) */}
      <Route
        path="/doctor"
        element={
          <ProtectedRoute roles={['doctor']}>
            <PagePlaceholder title="Doctor (T-24)" />
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
