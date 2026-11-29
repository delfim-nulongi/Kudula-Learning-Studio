import type { AppLocale } from '@/src/lib/i18n';

/**
 * The 12 Canonical Behavioural States of KUDU — Kudula's Official Intelligent Learning Companion.
 * Single source of truth used across the Behaviour Controller, Event Adapter, Renderer, and Telemetry.
 */
export type KuduStateId =
  | 'WELCOME'
  | 'ACTIVE_LISTENING'
  | 'SOCRATIC_REFLECTION'
  | 'CELEBRATION'
  | 'GENTLE_GUIDANCE'
  | 'COGNITIVE_ALERT'
  | 'RESTING_ZEN'
  | 'DIALECTICAL_CHALLENGE'
  | 'DISCOVERY'
  | 'EPISTEMIC_RIGOUR'
  | 'SILENT_MENTOR'
  | 'CERTIFIED_PRIDE';

export type KuduBehaviouralGroup =
  | 'greeting'
  | 'attention'
  | 'pedagogy'
  | 'achievement'
  | 'support'
  | 'epistemic'
  | 'recovery'
  | 'insight'
  | 'companion'
  | 'credential';

export type KuduAnimationMode = 'full' | 'reduced' | 'static';

export type KuduRendererKind = 'gltf_3d' | 'video_cached' | 'motion_25d_fallback' | 'static_image';

export interface KuduPreferences {
  visible: boolean;
  animationMode: KuduAnimationMode;
  soundEffects: boolean;
}

export interface KuduVisualExpression {
  /** Head/body inclination in degrees (compositor rotate) */
  tiltDeg: number;
  /** Subtle vertical lift/settle in pixels (compositor translateY) */
  liftPx: number;
  /** Subtle breathing/attention scale factor */
  scale: number;
  /** Breathing cycle duration in seconds (0 = still) */
  breathCycleSec: number;
  /** Breathing amplitude (scale delta) */
  breathAmplitude: number;
  /** Eye-blink interval in milliseconds (0 = no auto-blink) */
  blinkIntervalMs: number;
  /** Semantic halo color token (CSS variable or calibrated rgba) */
  haloColor: string;
  /** Semantic ring border token */
  ringToken: string;
  /** Subtle luminance/contrast filter profile */
  filterProfile: string;
  /** Restrained particle accent (only used for CELEBRATION, DISCOVERY, CERTIFIED_PRIDE) */
  particleAccent: 'none' | 'gold_subtle' | 'amber_insight' | 'gold_crest';
  /** Motion transition spring/easing curve duration in seconds */
  enterDurationSec: number;
  /** Descriptive gesture metadata (preserved for future 3D rig animation clip binding) */
  gestureClipName: string;
  /** Future 3D rig blendshape preset name */
  blendShapePreset: string;
}

export interface KuduCanonicalStateDefinition {
  order: number;
  id: KuduStateId;
  internalName: KuduStateId;
  group: KuduBehaviouralGroup;
  displayName: Record<AppLocale, string>;
  shortCaption: Record<AppLocale, string>;
  purpose: string;
  gestureSummary: string;
  /** Priority tier: 1 = highest (cannot be preempted by lower priorities), 10 = lowest */
  priority: number;
  /** Default active duration in ms before reverting to contextual/resting state (null = persistent until exited) */
  defaultDurationMs: number | null;
  /** Cooldown window in ms to prevent duplicate reaction loops */
  cooldownMs: number;
  /** Whether temporary completion reverts automatically to resting/previous state */
  revertToResting: boolean;
  /** Optional subtle tone frequency (Hz) when user explicitly enables mascot sound cues */
  optionalToneHz?: number;
  entryTriggers: string[];
  exitConditions: string[];
  visual: KuduVisualExpression;
  ariaAnnouncement: Record<AppLocale, string>;
}

/**
 * Typed real application domain events consumed by the KUDU Event Adapter.
 * Events must only be emitted for genuine user actions and confirmed results.
 */
export type KuduDomainEventType =
  // Lifecycle & Onboarding
  | 'onboarding_started'
  | 'workspace_entered'
  | 'welcome_explicit'
  // Tutor Kudu
  | 'tutor_interaction_started'
  | 'tutor_question_submitted'
  | 'tutor_explanation_requested'
  | 'tutor_hint_requested'
  | 'tutor_socratic_activated'
  | 'tutor_dialectical_challenge'
  | 'tutor_synthesis_completed'
  | 'tutor_response_completed'
  // Smart Library & Reading Workspace
  | 'document_opened'
  | 'document_analysis_started'
  | 'document_analysis_completed'
  | 'source_verification_started'
  | 'source_verification_completed'
  | 'citation_issue_detected'
  | 'citation_issue_resolved'
  // Learning Studio
  | 'studio_activity_started'
  | 'concept_connection_identified'
  | 'exercise_completed'
  | 'learning_milestone_reached'
  // Quizzes & Flashcards
  | 'quiz_question_presented'
  | 'quiz_answer_validated'
  | 'quiz_completed'
  | 'flashcard_reviewed'
  | 'flashcard_deck_mastered'
  // Learning Voice (strictly bound to real mic / pipeline activity)
  | 'voice_mic_activated'
  | 'voice_learner_speaking'
  | 'voice_listening_completed'
  | 'voice_response_started'
  | 'voice_response_completed'
  | 'voice_session_ended'
  // Courses & Credentials
  | 'course_started'
  | 'lesson_completed'
  | 'course_completed'
  | 'certificate_issued'
  // Cognitive Rest & Focus
  | 'cognitive_rest_started'
  | 'cognitive_rest_ended'
  // Error Recovery
  | 'operation_failed';

export interface KuduDomainEvent {
  type: KuduDomainEventType;
  source: string;
  timestamp?: number;
  /** Contextual label shown cleanly in diagnostics or optional subtle status text */
  contextNote?: string;
  /** Confirmation / outcome flags for truthful achievement gating */
  confirmed?: boolean;
  isCorrect?: boolean;
  scorePercent?: number;
  hasCitationGap?: boolean;
  isSocratic?: boolean;
  isDialectical?: boolean;
  needsGuidance?: boolean;
}

export type KuduTelemetryEventName =
  | 'kudu_state_requested'
  | 'kudu_state_changed'
  | 'kudu_animation_started'
  | 'kudu_animation_completed'
  | 'kudu_animation_interrupted'
  | 'kudu_animation_failed'
  | 'kudu_asset_loaded'
  | 'kudu_asset_load_failed'
  | 'kudu_fallback_activated'
  | 'kudu_preference_changed';

export interface KuduTelemetryRecord {
  id: string;
  event: KuduTelemetryEventName;
  timestamp: string;
  state?: KuduStateId;
  previousState?: KuduStateId;
  source?: string;
  durationMs?: number;
  reason?: string;
  renderer?: KuduRendererKind;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface KuduAssetStatus {
  official3DModelPath: string;
  official3DModelAvailable: boolean;
  hasWorkingRig: boolean;
  fallbackImagePath: string;
  fallbackImageLoaded: boolean;
  fallbackImageError: boolean;
  assetLoadTimeMs: number | null;
  activeRenderer: KuduRendererKind;
  fallbackReason: string;
}

export interface KuduDiagnosticsSnapshot {
  activeState: KuduStateId;
  previousState: KuduStateId;
  restingState: KuduStateId;
  activeRenderer: KuduRendererKind;
  assetStatus: KuduAssetStatus;
  preferences: KuduPreferences;
  osReducedMotion: boolean;
  effectiveAnimationMode: KuduAnimationMode;
  totalTransitions: number;
  suppressedByCooldown: number;
  suppressedByPriority: number;
  suppressedByDuplicate: number;
  interruptedAnimations: number;
  animationFailures: number;
  lastTransitionMs: number | null;
  avgTransitionMs: number | null;
  measuredFps: number | null;
  recentEvents: KuduTelemetryRecord[];
}

export interface KuduControllerSnapshot {
  currentState: KuduStateId;
  previousState: KuduStateId;
  restingState: KuduStateId;
  contextNote: string | null;
  source: string;
  stateEnteredAt: number;
  transitionSequence: number;
  animationIntensity: number;
  durationOverrideMs: number | null;
  isTemporary: boolean;
  preferences: KuduPreferences;
  osReducedMotion: boolean;
  effectiveAnimationMode: KuduAnimationMode;
}
