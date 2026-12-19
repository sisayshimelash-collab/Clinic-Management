import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { homePathFor } from '../../lib/roles.js';

// Convenience only: the backend enforces roles (FR-03).
export default function ProtectedRoute({ roles, children }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to={homePathFor(user?.role)} replace />;
  return children;
}
