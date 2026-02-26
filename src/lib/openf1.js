const OPENF1_BASE_URL = 'https://api.openf1.org/v1';

async function fetchFromOpenF1(path) {
  const response = await fetch(`${OPENF1_BASE_URL}${path}`);
  if (!response.ok) {
    throw new Error(`OpenF1 HTTP ${response.status}`);
  }
  return response.json();
}

function sortByStartDateAsc(a, b) {
  const aTime = new Date(a.date_start).getTime();
  const bTime = new Date(b.date_start).getTime();
  return aTime - bTime;
}

function normalizeSessions(rawSessions) {
  if (!Array.isArray(rawSessions)) {
    return [];
  }

  return rawSessions
    .filter((session) => session?.session_key && session?.date_start)
    .sort(sortByStartDateAsc);
}

function uniqueDriverList(rawDrivers) {
  if (!Array.isArray(rawDrivers)) {
    return [];
  }

  const byNumber = new Map();
  rawDrivers.forEach((driver) => {
    if (!driver?.driver_number) {
      return;
    }
    byNumber.set(driver.driver_number, driver);
  });

  return Array.from(byNumber.values()).sort(
    (a, b) => a.driver_number - b.driver_number
  );
}

export async function getRaceSessions() {
  const currentYear = new Date().getUTCFullYear();
  const yearsToTry = [currentYear, currentYear - 1];
  let lastError = null;

  for (const year of yearsToTry) {
    try {
      const sessions = await fetchFromOpenF1(
        `/sessions?session_name=Race&year=${year}`
      );
      const normalized = normalizeSessions(sessions);
      if (normalized.length > 0) {
        return normalized;
      }
    } catch (error) {
      lastError = error;
    }
  }

  try {
    const fallback = await fetchFromOpenF1('/sessions?session_name=Race');
    return normalizeSessions(fallback).slice(-50);
  } catch (error) {
    throw error ?? lastError ?? new Error('Impossible de charger les sessions');
  }
}

export async function getDriversForSession(sessionKey) {
  const keysToTry = [sessionKey, 'latest'];

  for (const key of keysToTry) {
    if (!key) {
      continue;
    }

    try {
      const drivers = await fetchFromOpenF1(`/drivers?session_key=${key}`);
      const normalizedDrivers = uniqueDriverList(drivers);
      if (normalizedDrivers.length > 0) {
        return normalizedDrivers;
      }
    } catch (error) {
      // Try the next key.
    }
  }

  return [];
}

export async function getSessionResults(sessionKey) {
  const rows = await fetchFromOpenF1(`/session_result?session_key=${sessionKey}`);

  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }

  const podiumByPosition = {
    1: null,
    2: null,
    3: null,
  };
  const dnfSet = new Set();

  rows.forEach((row) => {
    const position = Number(row.position);
    const driverNumber = Number(row.driver_number);

    if (position >= 1 && position <= 3) {
      podiumByPosition[position] = driverNumber;
    }

    if (row.dnf) {
      dnfSet.add(driverNumber);
    }
  });

  return {
    sessionKey: rows[0].session_key,
    podium: [podiumByPosition[1], podiumByPosition[2], podiumByPosition[3]],
    dnfDrivers: Array.from(dnfSet),
    rows,
  };
}

export function formatRaceDate(dateIsoString) {
  if (!dateIsoString) {
    return 'Date non disponible';
  }

  const date = new Date(dateIsoString);
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(date);
}

export function getRaceName(session) {
  if (!session) {
    return 'Grand Prix';
  }

  return (
    session.meeting_name ||
    session.location ||
    session.country_name ||
    `Session ${session.session_key}`
  );
}

export function getCircuitName(session) {
  if (!session) {
    return '';
  }

  return session.circuit_short_name || session.circuit_name || '';
}

export function getDefaultPredictionSession(sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return null;
  }

  const now = Date.now();
  const upcomingSession = sessions.find(
    (session) => new Date(session.date_start).getTime() > now
  );

  return upcomingSession ?? sessions[sessions.length - 1];
}

export function getDefaultResultsSession(sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return null;
  }

  const now = Date.now();
  const startedSessions = sessions.filter(
    (session) => new Date(session.date_start).getTime() <= now
  );

  if (startedSessions.length === 0) {
    return sessions[sessions.length - 1];
  }

  return startedSessions[startedSessions.length - 1];
}
