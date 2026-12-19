import { useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon/Icon.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { login as loginRequest } from '../../services/auth/auth.service.js';
import { homePathFor } from '../../lib/roles.js';

const INPUT =
  'w-full rounded-xl border bg-white px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 disabled:bg-slate-50 disabled:text-slate-500';

const FEATURES = [
  ['bell', 'Live call alerts for reception'],
  ['stetho', 'Full patient history for the doctor'],
  ['card', 'Payments recorded at the desk'],
];

export default function Login() {
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const passwordRef = useRef(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) return <Navigate to={homePathFor(user?.role)} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    const name = username.trim();
    const found = {};
    if (!name) found.username = 'Enter your username.';
    if (!password) found.password = 'Enter your password.';
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const data = await loginRequest(name, password);
      login(data);
      navigate(homePathFor(data.user.role), { replace: true });
    } catch (err) {
      setServerError(err.message || 'Something went wrong.');
      setPassword('');
      setSubmitting(false);
      // Inputs are disabled while submitting, so focus once they are enabled again.
      setTimeout(() => passwordRef.current?.focus(), 0);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-600 to-violet-500 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/20 font-bold backdrop-blur">CQ</div>
          <span className="text-lg font-bold">Clinic Queue</span>
        </div>
        <div className="relative">
          <h2 className="text-4xl font-extrabold leading-tight">
            From the front desk
            <br />
            to the doctor,
            <br />
            without the walk.
          </h2>
          <ul className="mt-8 space-y-3 text-white/90">
            {FEATURES.map(([icon, text]) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">
                  <Icon name={icon} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/70">© 2026 Clinic Queue Management System</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-600 font-bold text-white shadow-lift">CQ</div>
            <span className="text-lg font-bold">Clinic Queue</span>
          </div>
          <h1 className="text-3xl font-extrabold text-title">Welcome back</h1>
          <p className="mb-6 mt-1 text-slate-500">Sign in to continue to your workspace.</p>

          <form onSubmit={handleSubmit} noValidate>
            {serverError ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
              >
                <Icon name="alert" className="mt-0.5 h-4 w-4" />
                {serverError}
              </div>
            ) : null}

            <label className="mb-1.5 block text-sm font-medium" htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              aria-invalid={errors.username ? 'true' : undefined}
              aria-describedby={errors.username ? 'username-error' : undefined}
              className={`${INPUT} ${errors.username ? 'border-red-400' : 'border-slate-300'}`}
            />
            {errors.username ? (
              <p id="username-error" className="mt-1 text-sm text-red-600">{errors.username}</p>
            ) : null}

            <label className="mb-1.5 mt-4 block text-sm font-medium" htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              ref={passwordRef}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              aria-invalid={errors.password ? 'true' : undefined}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className={`${INPUT} ${errors.password ? 'border-red-400' : 'border-slate-300'}`}
            />
            {errors.password ? (
              <p id="password-error" className="mt-1 text-sm text-red-600">{errors.password}</p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full rounded-xl bg-brand-600 py-3 font-semibold text-white shadow-lift transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="mt-5 text-center text-xs text-slate-400">
            Accounts are created by the developer. There is no sign-up.
          </p>
        </div>
      </div>
    </div>
  );
}
