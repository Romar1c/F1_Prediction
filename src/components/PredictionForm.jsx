import React, { useEffect, useState } from 'react';

import {
  formatRaceDate,
  getCircuitName,
  getDefaultPredictionSession,
  getDriversForSession,
  getRaceName,
  getRaceSessions,
} from '../lib/openf1';
import { useAuth } from '../context/AuthContext';
import { hasSupabaseConfig, supabase } from '../supabaseClient';

const EMPTY_PODIUM = { first: '', second: '', third: '' };

function getDriverLabel(driver) {
  if (!driver) {
    return '';
  }

  const driverName =
    driver.full_name || driver.broadcast_name || driver.name_acronym || 'Pilote';

  return `#${driver.driver_number} ${driverName}`;
}

function parseSessionValue(sessionValue) {
  const asNumber = Number(sessionValue);
  return Number.isFinite(asNumber) ? asNumber : sessionValue;
}

/**
 * Composant permettant à l'utilisateur de saisir une prédiction pour
 * la prochaine course. Le composant charge automatiquement la liste
 * des pilotes pour la session en cours via l'API OpenF1, puis
 * propose un formulaire où l'utilisateur choisit le podium, le
 * nombre d'abandons (DNF) et les pilotes qui abandonneront.
 */
function PredictionForm() {
  const { user } = useAuth();
  const [drivers, setDrivers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionKey, setSelectedSessionKey] = useState('');
  const [username, setUsername] = useState('');
  const [podium, setPodium] = useState(EMPTY_PODIUM);
  const [dnfCount, setDnfCount] = useState(0);
  const [dnfDrivers, setDnfDrivers] = useState([]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [driversLoading, setDriversLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!user) {
      return;
    }

    const fallbackPseudo =
      user.user_metadata?.display_name ||
      (user.email ? user.email.split('@')[0] : '');

    setUsername((previous) => previous || fallbackPseudo || '');
  }, [user]);

  // Charge la liste des pilotes pour la session courante à partir de
  // l'API OpenF1. Utilise session_key=latest pour obtenir la
  // prochaine session de type course. En cas d'échec de la requête
  // (souvent dû à des limitations CORS ou réseau), la liste sera
  // simplement vide et l'utilisateur devra saisir les numéros de
  // pilotes manuellement.
  useEffect(() => {
    async function loadRaceSessions() {
      setSessionLoading(true);
      setFeedback(null);

      try {
        const loadedSessions = await getRaceSessions();
        setSessions(loadedSessions);

        const defaultSession = getDefaultPredictionSession(loadedSessions);
        if (defaultSession) {
          setSelectedSessionKey(String(defaultSession.session_key));
        }
      } catch (error) {
        setFeedback({
          type: 'error',
          text: 'Impossible de charger le calendrier OpenF1 pour le moment.',
        });
      } finally {
        setSessionLoading(false);
      }
    }

    loadRaceSessions();
  }, []);

  useEffect(() => {
    async function loadDrivers() {
      if (!selectedSessionKey) {
        setDrivers([]);
        return;
      }

      setDriversLoading(true);
      try {
        const loadedDrivers = await getDriversForSession(selectedSessionKey);
        setDrivers(loadedDrivers);
        setPodium(EMPTY_PODIUM);
        setDnfCount(0);
        setDnfDrivers([]);
      } catch (error) {
        setDrivers([]);
        setFeedback({
          type: 'error',
          text: 'Impossible de charger la liste des pilotes pour cette course.',
        });
      } finally {
        setDriversLoading(false);
      }
    }

    loadDrivers();
  }, [selectedSessionKey]);

  const handlePodiumChange = (position) => (event) => {
    setPodium({ ...podium, [position]: event.target.value });
  };

  // Met à jour le nombre de DNF prédits et réinitialise les pilotes sélectionnés
  // si nécessaire. Lorsque le nombre diminue, on tronque le tableau.
  const handleDnfCountChange = (event) => {
    const count = parseInt(event.target.value, 10);
    setDnfCount(count);
    setDnfDrivers((previousDrivers) => previousDrivers.slice(0, count));
  };

  // Ajoute ou retire un pilote de la liste des abandons. Si le
  // nombre sélectionné dépasse la limite, on ignore la nouvelle
  // sélection.
  const toggleDnfDriver = (driverNumber) => {
    const exists = dnfDrivers.includes(driverNumber);
    if (exists) {
      setDnfDrivers(dnfDrivers.filter((n) => n !== driverNumber));
    } else if (dnfDrivers.length < dnfCount) {
      setDnfDrivers([...dnfDrivers, driverNumber]);
    }
  };

  // Enregistre la prédiction dans la base de données Supabase. Avant
  // l'enregistrement, quelques vérifications sont effectuées : tous
  // les champs doivent être remplis, les pilotes du podium doivent
  // être distincts et la liste des abandons doit comporter autant
  // d'entrées que le nombre de DNF prévu.
  const handleSubmit = async (event) => {
    event.preventDefault();
    setFeedback(null);

    if (!hasSupabaseConfig || !supabase) {
      setFeedback({
        type: 'error',
        text: 'Supabase n est pas configure. Complete ton fichier .env.local.',
      });
      return;
    }

    if (!selectedSessionKey) {
      setFeedback({
        type: 'error',
        text: 'Selectionne un Grand Prix pour envoyer ton pronostic.',
      });
      return;
    }

    // Validation
    if (!user) {
      setFeedback({
        type: 'error',
        text: 'Session invalide. Reconnecte-toi pour continuer.',
      });
      return;
    }

    if (!username.trim()) {
      setFeedback({ type: 'error', text: 'Veuillez renseigner votre pseudo.' });
      return;
    }

    const { first, second, third } = podium;
    if (!first || !second || !third) {
      setFeedback({
        type: 'error',
        text: 'Veuillez selectionner les trois pilotes du podium.',
      });
      return;
    }

    if (first === second || first === third || second === third) {
      setFeedback({
        type: 'error',
        text: 'Chaque pilote du podium doit etre different.',
      });
      return;
    }

    if (dnfDrivers.length !== dnfCount) {
      setFeedback({
        type: 'error',
        text: `Tu as selectionne ${dnfDrivers.length} pilote(s) DNF pour ${dnfCount} abandon(s) prevu(s).`,
      });
      return;
    }

    const podiumSet = new Set([Number(first), Number(second), Number(third)]);
    const hasPodiumDriverInDnf = dnfDrivers.some((driverNumber) =>
      podiumSet.has(Number(driverNumber))
    );

    if (hasPodiumDriverInDnf) {
      setFeedback({
        type: 'error',
        text: 'Un pilote du podium ne peut pas etre aussi predit en DNF.',
      });
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('predictions').insert({
        session_key: parseSessionValue(selectedSessionKey),
        username: username.trim(),
        first_driver: Number(first),
        second_driver: Number(second),
        third_driver: Number(third),
        predicted_dnf_count: dnfCount,
        predicted_dnf_drivers: dnfDrivers.map((n) => Number(n)),
      });

      if (error) {
        setFeedback({
          type: 'error',
          text: `Erreur Supabase: ${error.message}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'Pronostic enregistre avec succes.',
        });
        // Réinitialiser le formulaire
        setPodium(EMPTY_PODIUM);
        setDnfCount(0);
        setDnfDrivers([]);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: 'Une erreur est survenue lors de la sauvegarde du pronostic.',
      });
    } finally {
      setSaving(false);
    }
  };

  const selectedSession = sessions.find(
    (session) => String(session.session_key) === selectedSessionKey
  );

  const maxDnf = Math.max(0, drivers.length);
  const selectedDnfCount = Math.min(dnfCount, maxDnf);

  return (
    <section className="page-panel">
      <h1 className="section-title">Poster un pronostic</h1>
      <p className="section-copy">
        Selectionne le GP, choisis ton podium et anticipe les abandons pour marquer un maximum de points.
      </p>

      {!hasSupabaseConfig && (
        <p className="status-message error">
          Supabase est desactive. Configure `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans `.env.local`.
        </p>
      )}

      {feedback && (
        <p className={`status-message ${feedback.type}`}>{feedback.text}</p>
      )}

      <form className="prediction-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="form-field">
            <span>Pseudo joueur</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Ex: Romar77"
              maxLength={32}
              required
            />
          </label>

          <label className="form-field">
            <span>Grand Prix</span>
            <select
              value={selectedSessionKey}
              onChange={(event) => setSelectedSessionKey(event.target.value)}
              required
              disabled={sessionLoading}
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
            {getCircuitName(selectedSession) && (
              <p className="status-muted">
                Circuit: {getCircuitName(selectedSession)}
              </p>
            )}
          </div>
        )}

        <fieldset className="field-group">
          <legend>Podium predit</legend>
          <div className="podium-grid form">
            <label className="form-field">
              <span>1re place</span>
              <select
                value={podium.first}
                onChange={handlePodiumChange('first')}
                required
                disabled={driversLoading || drivers.length === 0}
              >
                <option value="">Choisir un pilote</option>
                {drivers.map((driver) => (
                  <option
                    key={`first-${driver.driver_number}`}
                    value={driver.driver_number}
                  >
                    {getDriverLabel(driver)}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>2e place</span>
              <select
                value={podium.second}
                onChange={handlePodiumChange('second')}
                required
                disabled={driversLoading || drivers.length === 0}
              >
                <option value="">Choisir un pilote</option>
                {drivers.map((driver) => (
                  <option
                    key={`second-${driver.driver_number}`}
                    value={driver.driver_number}
                  >
                    {getDriverLabel(driver)}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>3e place</span>
              <select
                value={podium.third}
                onChange={handlePodiumChange('third')}
                required
                disabled={driversLoading || drivers.length === 0}
              >
                <option value="">Choisir un pilote</option>
                {drivers.map((driver) => (
                  <option
                    key={`third-${driver.driver_number}`}
                    value={driver.driver_number}
                  >
                    {getDriverLabel(driver)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <fieldset className="field-group">
          <legend>Abandons (DNF)</legend>
          <div className="form-grid compact">
            <label className="form-field">
              <span>Nombre de DNF</span>
              <select
                value={selectedDnfCount}
                onChange={handleDnfCountChange}
                disabled={driversLoading || drivers.length === 0}
              >
                {Array.from({ length: maxDnf + 1 }, (_, index) => (
                  <option key={`dnf-count-${index}`} value={index}>
                    {index}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedDnfCount > 0 && (
            <>
              <p className="section-copy">
                Selectionne {selectedDnfCount} pilote(s) susceptible(s) d abandonner.
              </p>
              <div className="chip-grid">
                {drivers.map((driver) => {
                  const checked = dnfDrivers.includes(driver.driver_number);
                  const disabled =
                    !checked && dnfDrivers.length >= selectedDnfCount;

                  return (
                    <label
                      key={`dnf-${driver.driver_number}`}
                      className={`driver-chip${checked ? ' selected' : ''}${
                        disabled ? ' disabled' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleDnfDriver(driver.driver_number)}
                      />
                      <span>{getDriverLabel(driver)}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </fieldset>

        <div className="actions-row">
          <button
            type="submit"
            className="cta-button primary"
            disabled={saving || driversLoading || sessionLoading}
          >
            {saving ? 'Enregistrement...' : 'Enregistrer mon pronostic'}
          </button>
          {driversLoading && <p className="status-muted">Chargement des pilotes...</p>}
        </div>
      </form>
    </section>
  );
}

export default PredictionForm;
