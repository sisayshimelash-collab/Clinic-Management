import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute.jsx';
import Doctor from './pages/Doctor/Doctor.jsx';
import PatientProfile from './pages/PatientProfile/PatientProfile.jsx';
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
      {/* protected: doctor only */}
      <Route
        path="/doctor"
        element={
          <ProtectedRoute roles={['doctor']}>
            <Doctor />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/patients/:id"
        element={
          <ProtectedRoute roles={['doctor']}>
            <PatientProfile />
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
