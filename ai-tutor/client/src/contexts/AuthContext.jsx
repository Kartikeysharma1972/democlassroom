import { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../utils/api';

const AuthContext = createContext(null);

// Read ?token= (an LMS sign-in) the moment the app loads, before the router
// redirects / to /dashboard and drops the query string with it.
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
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Set when this student cannot be signed in as themselves. Shown instead of
  // quietly falling back to the shared demo account.
  const [signInError, setSignInError] = useState('');

  // Launched from the Codevidhya portal — transparently authenticate against the
  // backend (log in, or sign up on first run) to obtain a real JWT so every API
  // call succeeds. No login/signup screen is shown, and no 401 reload loop.
  useEffect(() => {
    let cancelled = false;
    const DEMO = { email: 'demo@codevidhya.com', password: 'Codevidhya@123' };
    (async () => {
      try {
        // Arriving from the LMS: the link carries ?token=, which the server
        // opens to sign this student in as themselves. It replaces whoever
        // was signed in before on this browser.
        const lmsToken = LMS_TOKEN;
        if (lmsToken) {
          try {
            const res = await authAPI.lmsToken(lmsToken);
            if (cancelled) return;
            localStorage.setItem('token', res.data.token);
            localStorage.setItem('user', JSON.stringify(res.data.user));
            setUser(res.data.user);
            return;
          } catch (e) {
            if (cancelled) return;
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            setSignInError(e.response?.data?.error || 'We could not sign you in. Please open AI Tutor from the LMS again.');
            return;
          }
        }

        const existing = localStorage.getItem('token');
        if (existing) {
          try {
            const me = await authAPI.getMe();
            if (!cancelled) { setUser(me.data.user); localStorage.setItem('user', JSON.stringify(me.data.user)); }
            return;
          } catch (_) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
          }
        }
        // Deployed behind the LMS, every student arrives with a token; anyone
        // without one is sent back rather than given the shared demo account.
        if (import.meta.env.VITE_LMS_ONLY === 'true') {
          if (!cancelled) setSignInError('Please open AI Tutor from your school LMS.');
          return;
        }

        let res;
        try { res = await authAPI.login(DEMO); }
        catch (_) { res = await authAPI.signup({ name: 'Student', grade: 6, ...DEMO }); }
        if (cancelled) return;
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        setUser(res.data.user);
      } catch (e) {
        console.error('AI Tutor auto sign-in failed:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const login = async (email, password) => {
    const res = await authAPI.login({ email, password });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };

  const signup = async (name, email, password, grade) => {
    const res = await authAPI.signup({ name, email, password, grade });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const updateGrade = async (grade) => {
    const res = await authAPI.updateGrade(grade);
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  const updateLanguage = async (language) => {
    const res = await authAPI.updateLanguage(language);
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signInError, login, signup, logout, updateGrade, updateLanguage }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
