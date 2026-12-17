import { createContext, useContext, useState, useEffect } from 'react';
import api from '../utils/api';

const AuthContext = createContext(null);

// Read ?token= (an LMS sign-in) as the app loads, before any route change
// can drop the query string.
const LMS_TOKEN = (() => {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      params.delete('token');
      const qs = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
    }
    return token;
  } catch { return null; }
})();

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    // Arriving from the LMS: the server opens the token and signs this admin
    // in as themselves, replacing whoever was signed in on this browser.
    if (LMS_TOKEN) {
      try {
        const res = await api.post('/auth/lms-token', { token: LMS_TOKEN });
        localStorage.setItem('admin_token', res.data.token);
        localStorage.setItem('admin_data', JSON.stringify(res.data.admin));
        setAdmin(res.data.admin);
        setLoading(false);
        return;
      } catch (err) {
        console.error('LMS sign-in failed:', err.response?.data?.error || err.message);
      }
    }

    const token = localStorage.getItem('admin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setAdmin(res.data.admin);
    } catch {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_data');
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, admin: adminData } = res.data;
    localStorage.setItem('admin_token', token);
    localStorage.setItem('admin_data', JSON.stringify(adminData));
    setAdmin(adminData);
    return adminData;
  };

  const setup = async (name, email, password, school, setupKey) => {
    const res = await api.post('/auth/setup', {
      name,
      email,
      password,
      school,
      setupKey,
    });
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_data');
    setAdmin(null);
  };

  return (
    <AuthContext.Provider value={{ admin, loading, login, setup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
