import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { supabase } from '../supabaseClient';

function getFallbackPseudo(email) {
  if (!email) {
    return '';
  }

  return email.split('@')[0] ?? '';
}

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasSupabaseConfig, loading, user } = useAuth();

  const redirectTarget = useMemo(
    () => location.state?.from ?? '/predire',
    [location.state]
  );

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!loading && user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [loading, navigate, redirectTarget, user]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFeedback(null);

    if (!hasSupabaseConfig || !supabase) {
      setFeedback({
        type: 'error',
        text: 'Supabase n est pas configure. Complete .env.local pour activer le login.',
      });
      return;
    }

    if (!email.trim() || !password) {
      setFeedback({
        type: 'error',
        text: 'Renseigne un email et un mot de passe.',
      });
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setFeedback({
          type: 'error',
          text: 'Le mot de passe doit contenir au moins 6 caracteres.',
        });
        return;
      }

      if (password !== confirmPassword) {
        setFeedback({
          type: 'error',
          text: 'La confirmation du mot de passe ne correspond pas.',
        });
        return;
      }
    }

    setBusy(true);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setFeedback({ type: 'error', text: error.message });
          return;
        }

        setFeedback({
          type: 'success',
          text: 'Connexion reussie, redirection en cours...',
        });
        navigate(redirectTarget, { replace: true });
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: getFallbackPseudo(email.trim()),
          },
        },
      });

      if (error) {
        setFeedback({ type: 'error', text: error.message });
        return;
      }

      if (data.session) {
        setFeedback({
          type: 'success',
          text: 'Compte cree et connecte automatiquement.',
        });
        navigate(redirectTarget, { replace: true });
        return;
      }

      setFeedback({
        type: 'info',
        text: 'Compte cree. Verifie ton email pour confirmer le compte puis connecte-toi.',
      });
      setMode('login');
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setFeedback({
        type: 'error',
        text: 'Erreur inattendue pendant l authentification.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="page-panel login-panel">
      <p className="hero-eyebrow">Compte joueur</p>
      <h1 className="section-title">Connexion Supabase</h1>
      <p className="section-copy">
        Connecte-toi pour poster tes pronostics F1 et sauvegarder tes participations.
      </p>

      {!hasSupabaseConfig && (
        <p className="status-message error">
          Variables Supabase manquantes: `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
        </p>
      )}

      {feedback && (
        <p className={`status-message ${feedback.type}`}>{feedback.text}</p>
      )}

      <div className="auth-tabs" role="tablist" aria-label="Mode de connexion">
        <button
          type="button"
          className={`auth-tab${mode === 'login' ? ' active' : ''}`}
          onClick={() => setMode('login')}
        >
          Connexion
        </button>
        <button
          type="button"
          className={`auth-tab${mode === 'signup' ? ' active' : ''}`}
          onClick={() => setMode('signup')}
        >
          Inscription
        </button>
      </div>

      <form className="prediction-form" onSubmit={handleSubmit}>
        <div className="form-grid auth-grid">
          <label className="form-field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="pilote@exemple.com"
              autoComplete="email"
              required
            />
          </label>

          <label className="form-field">
            <span>Mot de passe</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </label>

          {mode === 'signup' && (
            <label className="form-field">
              <span>Confirmer le mot de passe</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
          )}
        </div>

        <div className="actions-row">
          <button
            type="submit"
            className="cta-button primary"
            disabled={busy || loading || !hasSupabaseConfig}
          >
            {busy
              ? 'Traitement...'
              : mode === 'login'
                ? 'Se connecter'
                : 'Creer le compte'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default Login;
