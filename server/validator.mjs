const VALID_MODES = new Set([
  "classic",
  "time_attack",
  "echo_challenge",
  "evolution_challenge",
  "boss_chase",
  "daily_challenge",
]);

const VALID_ENVS = new Set([
  "ancient_lost_world",
  "cyber_jungle",
  "volcanic_wasteland",
  "frozen_planet",
  "abandoned_future_city",
]);

export function sanitizePlayerName(name) {
  const clean = String(name ?? "Runner")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 16);
  return clean || "Runner";
}

export function validateRunPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return { valid: false, error: "Invalid request payload." };
  }

  const playerName = sanitizePlayerName(payload.playerName);
  const score = Math.floor(Number(payload.score));
  const distance = Math.floor(Number(payload.distance));
  const durationSec = Number(payload.durationSec);
  const mode = String(payload.mode ?? "classic");
  const environment = String(payload.environment ?? "ancient_lost_world");
  const skinId = String(payload.skinId ?? "rex").replace(/[^a-z0-9_]/gi, "").slice(0, 24) || "rex";
  const evolutionStage = Math.floor(Number(payload.evolutionStage ?? 1));

  if (!Number.isFinite(score) || score < 0 || score > 5_000_000) {
    return { valid: false, error: "Score out of valid bounds." };
  }
  if (!Number.isFinite(distance) || distance < 0 || distance > 1_000_000) {
    return { valid: false, error: "Distance out of valid bounds." };
  }
  if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 14_400) {
    return { valid: false, error: "Run duration must be between 1s and 4h." };
  }
  if (!VALID_MODES.has(mode)) {
    return { valid: false, error: "Unsupported game mode." };
  }
  if (!VALID_ENVS.has(environment)) {
    return { valid: false, error: "Unsupported environment." };
  }
  if (!Number.isFinite(evolutionStage) || evolutionStage < 1 || evolutionStage > 5) {
    return { valid: false, error: "Invalid evolution stage." };
  }

  // Plausibility check: max theoretical score rate + boss/combo burst allowance
  const maxPlausibleScore = Math.ceil(durationSec * 520 + 1800);
  if (score > maxPlausibleScore) {
    return {
      valid: false,
      error: `Score ${score} exceeds plausible rate for ${durationSec}s run.`,
    };
  }

  const maxPlausibleDistance = Math.ceil(durationSec * 90 + 120);
  if (distance > maxPlausibleDistance) {
    return {
      valid: false,
      error: `Distance ${distance}m exceeds plausible velocity bounds.`,
    };
  }

  return {
    valid: true,
    clean: {
      playerName,
      score,
      distance,
      durationSec: Math.round(durationSec * 10) / 10,
      mode,
      environment,
      skinId,
      evolutionStage,
    },
  };
}
