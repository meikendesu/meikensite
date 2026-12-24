CREATE TABLE project_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE
);

ALTER TABLE projects ADD COLUMN category_id INTEGER REFERENCES project_categories(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN banner_subtitle TEXT NOT NULL DEFAULT '';

CREATE INDEX idx_projects_category_id ON projects(category_id);
