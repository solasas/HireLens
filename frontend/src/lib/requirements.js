/**
 * Turns a job's `structured_data` (the LLM extraction; every field may be
 * null or empty) into display-ready values.
 */
function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function summarizeRequirements(structuredData) {
  const data = structuredData ?? {};
  const years = data.required_experience_years;
  return {
    requiredSkills: data.required_skills ?? [],
    preferredSkills: data.preferred_skills ?? [],
    experience: typeof years === "number" && years > 0 ? `${formatYears(years)}+ years` : null,
    education: (data.education_requirements ?? []).join("; ") || null,
    domain: capitalize((data.domains ?? []).join(", ")) || null,
  };
}

function formatYears(years) {
  return Number.isInteger(years) ? String(years) : years.toFixed(1);
}

export function hasAnyRequirement(summary) {
  return (
    summary.requiredSkills.length > 0 ||
    summary.preferredSkills.length > 0 ||
    Boolean(summary.experience || summary.education || summary.domain)
  );
}
