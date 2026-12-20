import axios from 'axios';
import { loadAuth, clearAuth } from '../../lib/storage.js';

export class ApiError extends Error {
  constructor({ status, message, errors }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
});

api.interceptors.request.use((config) => {
  const auth = loadAuth();
  if (auth?.token) config.headers.Authorization = `Bearer ${auth.token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A request the page cancelled on purpose (for example a search that was replaced) is not a failure.
    if (axios.isCancel(error)) throw error;
    if (!error.response) {
      throw new ApiError({ status: 0, message: 'Cannot reach the server.' });
    }
    const { status, data } = error.response;
    if (status === 401 && error.config?.url !== '/auth/login') {
      clearAuth();
      window.location.assign('/login');
    }
    throw new ApiError({
      status,
      message: data?.message || 'Something went wrong.',
      errors: data?.errors,
    });
  },
);
