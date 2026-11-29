-- Kudula Sprint S10 — SCR-35 Flashcards, SCR-36 Multiple Choice Quiz,
-- SCR-37 Justified Answers & Socratic Feedback, Lesson Progress & Telemetry
-- Reference PostgreSQL Migration compatible with 001_courses_schema.sql.

CREATE TABLE IF NOT EXISTS learning_exercises (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  workspace_id TEXT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  source_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  origin_type TEXT NOT NULL CHECK (origin_type IN ('lesson', 'module', 'course', 'document')),
  origin_title TEXT NOT NULL DEFAULT '',
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('flashcards', 'multiple_choice_quiz')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  difficulty_level TEXT NOT NULL CHECK (difficulty_level IN ('beginner', 'intermediate', 'advanced')),
  locale TEXT NOT NULL DEFAULT 'pt-AO' CHECK (locale IN ('pt-AO', 'pt-PT', 'en-US', 'fr-FR')),
  knowledge_focus TEXT NULL,
  required_for_completion BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'archived')),
  model_used TEXT NULL,
  source_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_coverage_warning TEXT NULL,
  validation_summary JSONB NULL,
  content_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_owner_updated
  ON learning_exercises (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_lesson
  ON learning_exercises (owner_id, lesson_id, exercise_type);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_course
  ON learning_exercises (owner_id, course_id);

CREATE TABLE IF NOT EXISTS learning_exercise_attempts (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES learning_exercises(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('flashcards', 'multiple_choice_quiz')),
  attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  answered_items INTEGER NOT NULL DEFAULT 0 CHECK (answered_items >= 0),
  correct_items INTEGER NOT NULL DEFAULT 0 CHECK (correct_items >= 0),
  score_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score_percent >= 0 AND score_percent <= 100),
  needs_review_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  quiz_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  flashcard_reviews JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exercise_id, owner_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_exercise_attempts_owner_exercise
  ON learning_exercise_attempts (owner_id, exercise_id, attempt_number DESC);

CREATE INDEX IF NOT EXISTS idx_exercise_attempts_owner_lesson
  ON learning_exercise_attempts (owner_id, lesson_id);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  completed_required_exercise_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_exercises_completed INTEGER NOT NULL DEFAULT 0 CHECK (required_exercises_completed >= 0),
  total_required_exercises INTEGER NOT NULL DEFAULT 0 CHECK (total_required_exercises >= 0),
  progress_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  status TEXT NOT NULL DEFAULT 'no_activities' CHECK (status IN ('no_activities', 'not_started', 'in_progress', 'completed')),
  best_quiz_score_percent NUMERIC(5,2) NULL,
  flashcard_mastery_percent NUMERIC(5,2) NULL,
  completed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_owner_course
  ON lesson_progress (owner_id, course_id);

CREATE TABLE IF NOT EXISTS learning_telemetry_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE SET NULL,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE SET NULL,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE SET NULL,
  exercise_id TEXT NULL REFERENCES learning_exercises(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'exercise_opened',
    'exercise_started',
    'question_presented',
    'answer_selected',
    'answer_submitted',
    'answer_correct',
    'answer_incorrect',
    'feedback_viewed',
    'flashcard_revealed',
    'flashcard_known',
    'flashcard_needs_review',
    'exercise_completed',
    'lesson_progress_updated'
  )),
  result TEXT NULL,
  duration_ms INTEGER NULL CHECK (duration_ms IS NULL OR duration_ms >= 0),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_telemetry_user_time
  ON learning_telemetry_events (user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_learning_telemetry_exercise
  ON learning_telemetry_events (exercise_id, timestamp DESC);
