export const SCORING_RULES = Object.freeze({
  exactPodiumPosition: 3,
  podiumDriverMisplaced: 1,
  exactDnfCount: 2,
  correctDnfDriver: 1,
});

function normalizeDriverNumber(value) {
  const asNumber = Number(value);
  return Number.isFinite(asNumber) ? asNumber : null;
}

function normalizeNumberArray(list) {
  if (!Array.isArray(list)) {
    return [];
  }

  return list
    .map((item) => normalizeDriverNumber(item))
    .filter((item) => item !== null);
}

export function calculatePredictionScore(prediction, officialResult) {
  if (!prediction || !officialResult) {
    return {
      total: 0,
      breakdown: {
        podium: 0,
        dnfCount: 0,
        dnfDrivers: 0,
      },
    };
  }

  const predictedPodium = [
    normalizeDriverNumber(prediction.first_driver),
    normalizeDriverNumber(prediction.second_driver),
    normalizeDriverNumber(prediction.third_driver),
  ];

  const officialPodium = normalizeNumberArray(officialResult.podium);

  let podiumScore = 0;
  predictedPodium.forEach((driverNumber, index) => {
    if (driverNumber === null) {
      return;
    }

    if (driverNumber === officialPodium[index]) {
      podiumScore += SCORING_RULES.exactPodiumPosition;
      return;
    }

    if (officialPodium.includes(driverNumber)) {
      podiumScore += SCORING_RULES.podiumDriverMisplaced;
    }
  });

  const officialDnfDrivers = normalizeNumberArray(officialResult.dnfDrivers);
  const predictedDnfCount = Number(prediction.predicted_dnf_count) || 0;

  const dnfCountScore =
    predictedDnfCount === officialDnfDrivers.length
      ? SCORING_RULES.exactDnfCount
      : 0;

  const predictedDnfDrivers = new Set(
    normalizeNumberArray(prediction.predicted_dnf_drivers)
  );

  let dnfDriverScore = 0;
  officialDnfDrivers.forEach((driverNumber) => {
    if (predictedDnfDrivers.has(driverNumber)) {
      dnfDriverScore += SCORING_RULES.correctDnfDriver;
    }
  });

  return {
    total: podiumScore + dnfCountScore + dnfDriverScore,
    breakdown: {
      podium: podiumScore,
      dnfCount: dnfCountScore,
      dnfDrivers: dnfDriverScore,
    },
  };
}
