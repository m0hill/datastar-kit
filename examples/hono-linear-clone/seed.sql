-- Demo data. Running it resets the workspace: it deletes every project, issue, comment, guest and
-- session, then adds a small team with three projects. `db:seed:local` and `db:seed:remote` run it.

DELETE FROM comments;
DELETE FROM issues;
DELETE FROM projects;
DELETE FROM sessions;
DELETE FROM users;

INSERT INTO users (id, name, username) VALUES
  (1, 'Maya Chen', 'maya'),
  (2, 'Jonas Weber', 'jonas'),
  (3, 'Priya Raman', 'priya'),
  (4, 'Leo Martins', 'leo');

INSERT INTO projects (id, name, key, description, created_by_id) VALUES
  (1, 'Web App', 'WEB', 'The customer-facing app.', 1),
  (2, 'Platform', 'PLT', 'APIs, storage and the realtime layer.', 2),
  (3, 'Design System', 'DS', 'Tokens, components and docs.', 3);

-- updated_at counts back from now, in hours, so the board's newest-first order looks lived in.
INSERT INTO issues (id, project_id, number, title, description, status, priority, assignee_id, created_by_id, updated_at) VALUES
  (1, 1, 1, 'Keyboard shortcut to create an issue', 'Press C anywhere to open the new-issue dialog, like Linear.', 'in_progress', 'high', 1, 1, unixepoch('subsec') * 1000 - 1 * 3600000),
  (2, 1, 2, 'Board flickers when two tabs edit at once', 'Seen on Safari 18. Patches arrive in order, so this is likely a morph issue.', 'todo', 'urgent', 2, 4, unixepoch('subsec') * 1000 - 2 * 3600000),
  (3, 1, 3, 'Empty state for a project with no issues', '', 'backlog', 'low', NULL, 3, unixepoch('subsec') * 1000 - 30 * 3600000),
  (4, 1, 4, 'Filter the board by assignee', 'Should survive a reload, so keep it in the URL.', 'todo', 'medium', 4, 1, unixepoch('subsec') * 1000 - 5 * 3600000),
  (5, 1, 5, 'Show who else is viewing an issue', 'Small avatars in the issue header, live.', 'backlog', 'medium', NULL, 2, unixepoch('subsec') * 1000 - 48 * 3600000),
  (6, 1, 6, 'Mobile layout for issue detail', '', 'done', 'medium', 3, 3, unixepoch('subsec') * 1000 - 70 * 3600000),
  (7, 2, 1, 'Move live fan-out to a Durable Object', 'One room per workspace, so every isolate reaches every open tab.', 'done', 'high', 2, 2, unixepoch('subsec') * 1000 - 20 * 3600000),
  (8, 2, 2, 'Issue numbers can collide under load', 'Two creates in the same project read the same max(number). Add a unique index and retry.', 'todo', 'high', 2, 1, unixepoch('subsec') * 1000 - 3 * 3600000),
  (9, 2, 3, 'Rate-limit comment posting', '', 'backlog', 'low', NULL, 4, unixepoch('subsec') * 1000 - 90 * 3600000),
  (10, 2, 4, 'Heartbeat drops behind corporate proxies', 'Some proxies close idle SSE after 30s. Our heartbeat is 15s, so check buffering.', 'in_progress', 'urgent', 4, 2, unixepoch('subsec') * 1000 - 0.5 * 3600000),
  (11, 2, 5, 'Nightly D1 backup', '', 'canceled', 'none', NULL, 2, unixepoch('subsec') * 1000 - 120 * 3600000),
  (12, 3, 1, 'Dark mode contrast audit', 'Muted text fails AA on the inset surface.', 'in_progress', 'medium', 3, 3, unixepoch('subsec') * 1000 - 4 * 3600000),
  (13, 3, 2, 'Priority icons instead of letters', 'Bars like Linear, with an exclamation mark for urgent.', 'todo', 'low', 3, 1, unixepoch('subsec') * 1000 - 26 * 3600000),
  (14, 3, 3, 'Document the Field component', '', 'done', 'low', 1, 3, unixepoch('subsec') * 1000 - 100 * 3600000),
  (15, 3, 4, 'Focus ring on dialog buttons', 'Tabbing through the new-issue dialog loses the ring on Cancel.', 'todo', 'medium', NULL, 4, unixepoch('subsec') * 1000 - 8 * 3600000),
  (16, 1, 7, 'Drag issues between statuses', 'A kanban view. Big one, needs a design first.', 'backlog', 'none', NULL, 1, unixepoch('subsec') * 1000 - 150 * 3600000);

INSERT INTO comments (issue_id, author_id, body, created_at) VALUES
  (1, 3, 'Should C also work while the dialog is open? I would ignore it there.', unixepoch('subsec') * 1000 - 3 * 3600000),
  (1, 1, 'Agreed, ignore it inside inputs and the dialog.', unixepoch('subsec') * 1000 - 2 * 3600000),
  (2, 2, 'Reproduced. Only when both tabs patch the board in the same frame.', unixepoch('subsec') * 1000 - 2 * 3600000),
  (7, 4, 'Shipped. Tabs on different isolates now update together.', unixepoch('subsec') * 1000 - 20 * 3600000),
  (10, 4, 'Looks like the proxy buffers until 4KB. Trying a padded heartbeat.', unixepoch('subsec') * 1000 - 1 * 3600000),
  (10, 2, 'Nice find. Can we make the padding opt-in?', unixepoch('subsec') * 1000 - 0.5 * 3600000),
  (12, 1, 'The badge borders fail too, not just text.', unixepoch('subsec') * 1000 - 5 * 3600000);
