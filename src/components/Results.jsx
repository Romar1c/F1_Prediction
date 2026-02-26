import React, { useEffect, useState } from 'react';

import {
  formatRaceDate,
  getDefaultResultsSession,
  getDriversForSession,
  getRaceName,
  getRaceSessions,
  getSessionResults,
} from '../lib/openf1';
import { calculatePredictionScore } from '../lib/scoring';
import { hasSupabaseConfig, supabase } from '../supabaseClient';

function parseSessionValue(sessionValue) {
  const asNumber = Number(sessionValue);
  return Number.isFinite(asNumber) ? asNumber : sessionValue;
}

function getDriverLabel(driverMap, driverNumber) {
  const normalized = Number(driverNumber);
  const driver = driverMap.get(normalized);

  if (!driver) {
    return `#${driverNumber}`;
  }

  const driverName =
    driver.full_name || driver.broadcast_name || driver.name_acronym || '';

  return `#${normalized} ${driverName}`.trim();
}

/**
 * Ce composant récupère les résultats de la dernière course via
 * l'endpoint `session_result` de l'API OpenF1. Il interroge ensuite
 * la table `predictions` de Supabase pour afficher les pronostics
 * enregistrés pour cette session et calcule un score simple pour
 * chaque participant. Les scores sont calculés de la manière suivante :
 *   – 3 points pour chaque pilote à la bonne place dans le podium;
 *   – 1 point pour chaque pilote présent dans le podium mais pas à
 *     la bonne position;
 *   – 2 points si le nombre d'abandons (DNF) est correct;
 *   – 1 point pour chaque pilote correctement prédit parmi les DNF.
 */
function Results() {
  const [sessions, setSessions] = useState([]);
  const [selectedSessionKey, setSelectedSessionKey] = useState('');
  const [result, setResult] = useState(null);
  const [driverMap, setDriverMap] = useState(new Map());
  const [scores, setScores] = useState([]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [resultLoading, setResultLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    async function loadSessions() {
      setSessionLoading(true);
      try {
        const loadedSessions = await getRaceSessions();
        const ordered = [...loadedSessions].reverse();
        setSessions(ordered);

        const defaultSession = getDefaultResultsSession(loadedSessions);
        if (defaultSession) {
          setSelectedSessionKey(String(defaultSession.session_key));
        }
      } catch (error) {
        setMessage('Impossible de charger la liste des Grands Prix.');
      } finally {
        setSessionLoading(false);
      }
    }

    loadSessions();
  }, []);

  useEffect(() => {
    async function loadResultData() {
      if (!selectedSessionKey) {
        setResult(null);
        setScores([]);
        setMessage('');
        setResultLoading(false);
        return;
      }

      setResultLoading(true);
      setMessage('');
      setScores([]);

      try {
        const officialResult = await getSessionResults(selectedSessionKey);
        if (!officialResult) {
          setResult(null);
          setMessage(
            'Les resultats officiels ne sont pas encore disponibles pour ce GP.'
          );
          return;
        }

        setResult(officialResult);

        const drivers = await getDriversForSession(selectedSessionKey);
        const map = new Map();
        drivers.forEach((driver) => {
          map.set(Number(driver.driver_number), driver);
        });
        setDriverMap(map);

        if (!hasSupabaseConfig || !supabase) {
          setScores([]);
          setMessage(
            'Supabase n est pas configure. Les resultats officiels sont affiches sans classement joueurs.'
          );
          return;
        }

        const normalizedSessionKey = parseSessionValue(selectedSessionKey);
        let predictions = [];

        const firstQuery = await supabase
          .from('predictions')
          .select('*')
          .eq('session_key', normalizedSessionKey);

        if (firstQuery.error) {
          throw firstQuery.error;
        }

        predictions = firstQuery.data ?? [];

        if (predictions.length === 0 && typeof normalizedSessionKey === 'number') {
          const fallbackQuery = await supabase
            .from('predictions')
            .select('*')
            .eq('session_key', String(normalizedSessionKey));

          if (fallbackQuery.error) {
            throw fallbackQuery.error;
          }

          predictions = fallbackQuery.data ?? [];
        }

        const computedScores = predictions
          .map((prediction) => {
            const score = calculatePredictionScore(prediction, officialResult);
            return {
              prediction,
              ...score,
            };
          })
          .sort((a, b) => b.total - a.total);

        setScores(computedScores);
      } catch (error) {
        setResult(null);
        setMessage('Une erreur est survenue lors du chargement des resultats.');
      } finally {
        setResultLoading(false);
      }
    }

    loadResultData();
  }, [selectedSessionKey]);

  const selectedSession = sessions.find(
    (session) => String(session.session_key) === selectedSessionKey
  );

  if (sessionLoading) {
    return (
      <section className="page-panel">
        <h1 className="section-title">Classement des pronostics</h1>
        <p>Chargement des Grands Prix...</p>
      </section>
    );
  }

  return (
    <section className="page-panel">
      <h1 className="section-title">Classement des pronostics</h1>
      <p className="section-copy">
        Compare les scores des joueurs pour chaque Grand Prix termine.
      </p>

      <div className="form-grid compact">
        <label className="form-field">
          <span>Selection du GP</span>
          <select
            value={selectedSessionKey}
            onChange={(event) => setSelectedSessionKey(event.target.value)}
          >
            <option value="">Selectionner une course</option>
            {sessions.map((session) => (
              <option key={session.session_key} value={session.session_key}>
                {getRaceName(session)} - {formatRaceDate(session.date_start)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedSession && (
        <div className="session-banner">
          <p className="session-banner-title">{getRaceName(selectedSession)}</p>
          <p>{formatRaceDate(selectedSession.date_start)}</p>
        </div>
      )}

      {resultLoading && <p>Chargement des resultats de course...</p>}
      {!resultLoading && message && (
        <p className="status-message info">{message}</p>
      )}

      {!resultLoading && result && (
        <>
          <div className="split-grid">
            <article className="status-card">
              <h2>Podium officiel</h2>
              <div className="podium-grid">
                {result.podium.map((driverNumber, index) => (
                  <div key={`official-p${index + 1}`} className="podium-card">
                    <p className="podium-position">{index + 1}</p>
                    <p>{getDriverLabel(driverMap, driverNumber)}</p>
                  </div>
                ))}
              </div>
            </article>

            <article className="status-card">
              <h2>DNF officiels</h2>
              {result.dnfDrivers.length > 0 ? (
                <ul className="race-list">
                  {result.dnfDrivers.map((driverNumber) => (
                    <li key={`dnf-${driverNumber}`} className="race-pill">
                      {getDriverLabel(driverMap, driverNumber)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Aucun abandon sur ce GP.</p>
              )}
            </article>
          </div>

          <article className="status-card">
            <h2>Leaderboard</h2>
            {scores.length === 0 ? (
              <p>Aucun pronostic enregistre pour cette course.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Rang</th>
                      <th>Joueur</th>
                      <th>Podium predit</th>
                      <th>DNF predit</th>
                      <th>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scores.map(({ prediction, total, breakdown }, index) => (
                      <tr key={prediction.id ?? `${prediction.username}-${index}`}>
                        <td>{index + 1}</td>
                        <td>{prediction.username}</td>
                        <td>
                          1) {getDriverLabel(driverMap, prediction.first_driver)}
                          <br />
                          2) {getDriverLabel(driverMap, prediction.second_driver)}
                          <br />
                          3) {getDriverLabel(driverMap, prediction.third_driver)}
                        </td>
                        <td>
                          {prediction.predicted_dnf_count} abandon(s)
                          <br />
                          {Array.isArray(prediction.predicted_dnf_drivers) &&
                          prediction.predicted_dnf_drivers.length > 0
                            ? prediction.predicted_dnf_drivers
                                .map((driverNumber) =>
                                  getDriverLabel(driverMap, driverNumber)
                                )
                                .join(', ')
                            : 'Aucun pilote specifie'}
                        </td>
                        <td>
                          <strong>{total} pts</strong>
                          <br />
                          <span className="status-muted">
                            Podium {breakdown.podium} | DNF {breakdown.dnfCount + breakdown.dnfDrivers}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </>
      )}
    </section>
  );
}

export default Results;
