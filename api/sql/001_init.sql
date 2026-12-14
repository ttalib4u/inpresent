-- Users: admins answer and upload; members can be used if everyone gets an account
CREATE TABLE users (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username       text NOT NULL,
  display_name   text NOT NULL,
  password_hash  text NOT NULL,
  role           text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_lower_idx ON users (lower(username));

-- Images: file lives in R2, we store the key + details
CREATE TABLE images (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  r2_key         text NOT NULL UNIQUE,
  title          text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description    text NOT NULL DEFAULT '',
  content_type   text NOT NULL,
  size_bytes     bigint NOT NULL,
  width          integer,
  height         integer,
  sort_order     integer NOT NULL DEFAULT 0,
  is_published   boolean NOT NULL DEFAULT true,
  created_by     integer REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX images_order_idx ON images (sort_order, id);

-- Questions: one feed per image
CREATE TABLE questions (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  image_id       integer NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  author_name    text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 60),
  user_id        integer REFERENCES users(id) ON DELETE SET NULL,
  body           text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  is_hidden      boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_image_idx ON questions (image_id, created_at);

-- Answers: admins reply to a question
CREATE TABLE answers (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  question_id    integer NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  body           text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  answered_by    integer REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX answers_question_idx ON answers (question_id, created_at);

-- Site-wide settings (e.g. the "close comments" switch)
CREATE TABLE settings (
  key            text PRIMARY KEY,
  value          jsonb NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now()
);
INSERT INTO settings (key, value) VALUES ('comments_open', 'true');