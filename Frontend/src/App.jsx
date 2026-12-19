import { Navigate, Route, Routes } from 'react-router-dom';
import PagePlaceholder from './components/PagePlaceholder/PagePlaceholder.jsx';

export default function App() {
  return (
    <Routes>
      {/* public */}
      <Route path="/login" element={<PagePlaceholder title="Login (T-09)" />} />
      {/* protected (route guard arrives with the login page) */}
      <Route path="/reception" element={<PagePlaceholder title="Reception (T-22)" />} />
      {/* protected */}
      <Route path="/doctor" element={<PagePlaceholder title="Doctor (T-24)" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
