import React, { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';

import Home from './components/Home';
import Login from './components/Login';
import PredictionForm from './components/PredictionForm';
import ProtectedRoute from './components/ProtectedRoute';
import Results from './components/Results';
import { useAuth } from './context/AuthContext';

// The main application component defines the navigation bar and the
// routing structure. Each route renders a different page component.
function App() {
  const { loading, user, signOut } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { to: '/', label: 'Accueil' },
    { to: '/predire', label: 'Pronostiquer' },
    { to: '/resultats', label: 'Classement' },
  ];

  const handleSignOut = async () => {
    setLoggingOut(true);
    await signOut();
    setLoggingOut(false);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            F1
          </span>
          <div>
            <p className="brand-title">Grid Oracle</p>
            <p className="brand-subtitle">Pronostics Grand Prix</p>
          </div>
        </div>
        <nav className="topbar-nav" aria-label="Navigation principale">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `topbar-link${isActive ? ' active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="auth-block">
          {loading ? (
            <p className="auth-loading">Session...</p>
          ) : user ? (
            <>
              <p className="auth-email">{user.email}</p>
              <button
                type="button"
                className="auth-button"
                onClick={handleSignOut}
                disabled={loggingOut}
              >
                {loggingOut ? 'Deconnexion...' : 'Se deconnecter'}
              </button>
            </>
          ) : (
            <NavLink
              to="/login"
              className={({ isActive }) =>
                `topbar-link login-link${isActive ? ' active' : ''}`
              }
            >
              Login
            </NavLink>
          )}
        </div>
      </header>
      <main className="page-container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/predire"
            element={
              <ProtectedRoute>
                <PredictionForm />
              </ProtectedRoute>
            }
          />
          <Route path="/resultats" element={<Results />} />
          <Route path="/login" element={<Login />} />
        </Routes>
      </main>
      <footer className="app-footer">
        <p>
          Donnees en direct OpenF1. Stockage des pronostics avec Supabase.
        </p>
      </footer>
    </div>
  );
}

export default App;
