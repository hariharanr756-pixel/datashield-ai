import React, { useState } from 'react';
import { BrandLogo } from './components/BrandLogo';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { WorkspacePage } from './pages/WorkspacePage';

function AppRouter() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<'landing' | 'auth' | 'workspace'>('landing');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050a14] flex flex-col items-center justify-center gap-4">
        <BrandLogo size="lg" />
        <p className="text-xs text-slate-400">Initializing DATASHIELD AI session...</p>
      </div>
    );
  }

  if (view === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(user)}
        onEnterPlatform={() => setView(user ? 'workspace' : 'auth')}
      />
    );
  }

  if (!user) {
    return <AuthPage onBackToLanding={() => setView('landing')} />;
  }

  return <WorkspacePage onGoToLanding={() => setView('landing')} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
