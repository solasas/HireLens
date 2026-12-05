/**
 * Mirrors the backend's scoring rules (app/services/evaluation_service.py
 * and app/domain/scoring/matcher.py). The backend is the source of truth:
 * fit_level always comes from the API. These constants only drive
 * explanatory UI (legends, gauges, weight labels).
 */
export const SCORE_MIN = 1;
export const SCORE_MAX = 10;
export const STRONG_FIT_THRESHOLD = 7.5;
export const MODERATE_FIT_THRESHOLD = 5.0;

export const FIT = {
  STRONG: "Strong Fit",
  MODERATE: "Moderate Fit",
  WEAK: "Weak Fit",
};

export const SCORE_COMPONENTS = [
  { key: "skill_score", label: "Skills", weight: 0.4 },
  { key: "experience_score", label: "Experience", weight: 0.2 },
  { key: "education_score", label: "Education", weight: 0.15 },
  { key: "semantic_score", label: "Semantic similarity", weight: 0.15 },
  { key: "project_score", label: "Project relevance", weight: 0.1 },
];

/** "strong" | "moderate" | "weak" | "neutral", used for CSS variants. */
export function fitTone(fitLevel) {
  if (fitLevel === FIT.STRONG) return "strong";
  if (fitLevel === FIT.MODERATE) return "moderate";
  if (fitLevel === FIT.WEAK) return "weak";
  return "neutral";
}

export function toneFromScore(score) {
  if (score >= STRONG_FIT_THRESHOLD) return "strong";
  if (score >= MODERATE_FIT_THRESHOLD) return "moderate";
  return "weak";
}

/** Position of a 1–10 score along a 0–100% track. */
export function scorePercent(score) {
  const clamped = Math.max(SCORE_MIN, Math.min(SCORE_MAX, score));
  return ((clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)) * 100;
}

export function fitExplanation(fitLevel) {
  if (fitLevel === FIT.STRONG) return "Scores of 7.5 and above are a strong fit for this role.";
  if (fitLevel === FIT.MODERATE)
    return "Scores from 5.0 to 7.4 are a moderate fit, worth a closer look.";
  if (fitLevel === FIT.WEAK) return "Scores under 5.0 are a weak fit for this role.";
  return "";
}
