/**
 * Kudula Learning Studio — Centralized Feature Flags
 *
 * Temporary product focus: Ensino Superior / Universitário, Profissionais e Autodidatas.
 *
 * How to re-enable Basic / General Education (7.ª à 13.ª Classe) in the future:
 *   Option A (Environment): Set `VITE_ENABLE_BASIC_EDUCATION=true` in `.env` / Render and rebuild.
 *   Option B (Code default): Change the fallback `'false'` below to `'true'`.
 *
 * IMPORTANT: Disabling this flag ONLY hides the UI entry points for new signups/selectors.
 * Existing database enums (`general_education`), columns, onboarding schemas, and accounts
 * remain 100% intact so legacy users continue logging in and using the platform seamlessly.
 */
export const ENABLE_BASIC_EDUCATION: boolean =
  (import.meta.env.VITE_ENABLE_BASIC_EDUCATION ?? 'false').toLowerCase() === 'true';
