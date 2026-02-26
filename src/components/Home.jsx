import React from 'react';
import { Link } from 'react-router-dom';

import {
  formatRaceDate,
  getCircuitName,
  getDefaultPredictionSession,
  getRaceName,
  getRaceSessions,
} from '../lib/openf1';
import { useAuth } from '../context/AuthContext';

/**
 * Page d'accueil de l'application.
 * Cette page explique le but de l'application et fournit des liens vers
 * les différentes fonctionnalités. Le texte est volontairement bref
 * afin que l'utilisateur comprenne rapidement comment interagir avec
 * l'application.
 */
function Home() {
  const { user } = useAuth();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [nextRace, setNextRace] = React.useState(null);
  const [recentRaces, setRecentRaces] = React.useState([]);

  React.useEffect(() => {
    async function loadSessions() {
      setLoading(true);
      setError('');

      try {
        const sessions = await getRaceSessions();
        const defaultSession = getDefaultPredictionSession(sessions);
        setNextRace(defaultSession);

        const now = Date.now();
        const pastRaces = sessions
          .filter((session) => new Date(session.date_start).getTime() <= now)
          .slice(-4)
          .reverse();

        setRecentRaces(pastRaces);
      } catch (loadError) {
        setError(
          'Impossible de recuperer le calendrier OpenF1 pour le moment.'
        );
      } finally {
        setLoading(false);
      }
    }

    loadSessions();
  }, []);

  return (
    <section className="page-panel">
      <div className="hero">
        <p className="hero-eyebrow">Fantasy F1 community</p>
        <h1 className="hero-title">Pronostique chaque Grand Prix et monte au classement</h1>
        <p className="hero-copy">
          Choisis ton podium, prevois les abandons et compare ton score avec les
          autres joueurs apres la course.
        </p>
        <div className="hero-actions">
          <Link to="/predire" className="cta-button primary">
            Faire mon pronostic
          </Link>
          {!user && (
            <Link to="/login" className="cta-button ghost">
              Se connecter
            </Link>
          )}
          <Link to="/resultats" className="cta-button ghost">
            Voir le classement
          </Link>
        </div>
      </div>

      <div className="split-grid">
        <article className="status-card">
          <h2>Prochain GP cible</h2>
          {loading && <p>Chargement du calendrier...</p>}
          {!loading && error && <p className="status-message error">{error}</p>}
          {!loading && !error && nextRace && (
            <>
              <p className="status-race-name">{getRaceName(nextRace)}</p>
              <p>{formatRaceDate(nextRace.date_start)}</p>
              {getCircuitName(nextRace) && (
                <p className="status-muted">Circuit: {getCircuitName(nextRace)}</p>
              )}
              {nextRace.country_name && (
                <p className="status-muted">Pays: {nextRace.country_name}</p>
              )}
            </>
          )}
        </article>

        <article className="status-card">
          <h2>Regles de points</h2>
          <ul className="rule-list">
            <li>3 pts par pilote a la bonne place sur le podium</li>
            <li>1 pt par pilote du podium present mais mal classe</li>
            <li>2 pts si le nombre exact de DNF est correct</li>
            <li>1 pt par abandon correctement predit</li>
          </ul>
        </article>
      </div>

      <article className="status-card">
        <h2>Derniers GP</h2>
        {recentRaces.length === 0 ? (
          <p>Les derniers Grands Prix apparaitront ici des que disponibles.</p>
        ) : (
          <ul className="race-list">
            {recentRaces.map((session) => (
              <li key={session.session_key} className="race-pill">
                <span>{getRaceName(session)}</span>
                <span>{formatRaceDate(session.date_start)}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

export default Home;
