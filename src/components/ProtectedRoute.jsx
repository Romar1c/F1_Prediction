import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children }) {
  const location = useLocation();
  const { loading, user } = useAuth();

  if (loading) {
    return (
      <section className="page-panel route-loader">
        <h1 className="section-title">Verification de session</h1>
        <p className="section-copy">Connexion en cours...</p>
      </section>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export default ProtectedRoute;
