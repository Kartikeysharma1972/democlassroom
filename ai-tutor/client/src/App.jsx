import { Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { useAuth } from './contexts/AuthContext';
import PortalSessionNotice from './components/PortalSessionNotice';
import Dashboard from './pages/Dashboard';
import ConceptExplainer from './pages/ConceptExplainer';
import DocumentSummarizer from './pages/DocumentSummarizer';
import ProjectGenerator from './pages/ProjectGenerator';
import ExamPrep from './pages/ExamPrep';
import MockTest from './pages/MockTest';
import FocusArea from './pages/FocusArea';
import TestResult from './pages/TestResult';

function ProtectedRoute({ children }) {
  // Login/portal gate bypassed — but wait for the transparent auto sign-in to
  // finish so pages don't fire API calls before the token exists.
  const { loading, user, signInError } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-400"></div></div>;
  if (!user && signInError) {
    return (
      <div className="flex items-center justify-center h-screen px-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold mb-2">AI Tutor</h1>
          <p className="text-gray-600">{signInError}</p>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <AnimatePresence mode="wait">
      <Routes>
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/concept-explainer" element={<ProtectedRoute><ConceptExplainer /></ProtectedRoute>} />
        <Route path="/concept-explainer/:sessionId" element={<ProtectedRoute><ConceptExplainer /></ProtectedRoute>} />
        <Route path="/document-summarizer" element={<ProtectedRoute><DocumentSummarizer /></ProtectedRoute>} />
        <Route path="/project-generator" element={<ProtectedRoute><ProjectGenerator /></ProtectedRoute>} />
        <Route path="/exam-prep" element={<ProtectedRoute><ExamPrep /></ProtectedRoute>} />
        <Route path="/mock-test" element={<ProtectedRoute><MockTest /></ProtectedRoute>} />
        <Route path="/focus-area" element={<ProtectedRoute><FocusArea /></ProtectedRoute>} />
        <Route path="/test-result/:testId" element={<ProtectedRoute><TestResult /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AnimatePresence>
  );
}
