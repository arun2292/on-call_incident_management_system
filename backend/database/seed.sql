-- Seed data for development/testing
-- Note: Passwords are hashed using bcrypt with salt rounds 10
-- Default password for all users: "password123"

-- Insert sample users
INSERT INTO users (id, name, email, phone, password_hash, role, timezone) VALUES
('user-1', 'Arun Kumar', 'arun@gmail.com', '+917493795235', '$2b$10$rOzJqJqJqJqJqJqJqJqJqOqJqJqJqJqJqJqJqJqJqJqJqJqJqJqJq', 'manager', 'Asia/Kolkata'),
('user-2', 'Samarth Agrawal', 'samarth@gmail.com', '+919436428647', '$2b$10$rOzJqJqJqJqJqJqJqJqJqOqJqJqJqJqJqJqJqJqJqJqJqJqJqJqJq', 'user', 'Asia/Kolkata'),
('user-3', 'Pranjal Jain', 'pranjal@gmail.com', '+918743572154', '$2b$10$rOzJqJqJqJqJqJqJqJqJqOqJqJqJqJqJqJqJqJqJqJqJqJqJqJqJq', 'admin', 'Asia/Kolkata');

-- Insert sample service
INSERT INTO services (id, name, description) VALUES
('service-1', 'Payment API', 'Main payment processing service');

-- Insert sample schedule
INSERT INTO schedules (id, name, service_id, initial_timeout) VALUES
('schedule-1', 'Primary On-Call Rotation', 'service-1', 300000);

-- Insert sample rotations (using current week)
-- Note: These will be populated dynamically in the application

-- Insert sample escalation levels
INSERT INTO escalation_levels (schedule_id, level, user_id, timeout) VALUES
('schedule-1', 1, 'user-2', 300000),
('schedule-1', 2, 'user-3', 600000);




-- -- Enable UUID extension (IMPORTANT)
-- CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -- Insert sample users
-- INSERT INTO users (name, email, phone, password_hash, role, timezone) VALUES
-- ('Arun Kumar', 'arun@gmail.com', '+917493795235',
--  '$2b$10$Z9h2n8pGzJ2jZp1oQzR5Uu2pJ2yQ6W8QyYpYx6m6QpZQnXc0i', 'manager', 'Asia/Kolkata'),

-- ('Samarth Agrawal', 'samarth@gmail.com', '+919436428647',
--  '$2b$10$Z9h2n8pGzJ2jZp1oQzR5Uu2pJ2yQ6W8QyYpYx6m6QpZQnXc0i', 'user', 'Asia/Kolkata'),

-- ('Pranjal Jain', 'pranjal@gmail.com', '+918743572154',
--  '$2b$10$Z9h2n8pGzJ2jZp1oQzR5Uu2pJ2yQ6W8QyYpYx6m6QpZQnXc0i', 'admin', 'Asia/Kolkata');

-- -- Insert service
-- INSERT INTO services (name, description)
-- VALUES ('Payment API', 'Main payment processing service');

-- -- Insert schedule (use subquery to get service_id)
-- INSERT INTO schedules (name, service_id, initial_timeout)
-- VALUES (
--   'Primary On-Call Rotation',
--   (SELECT id FROM services WHERE name = 'Payment API'),
--   300000
-- );

-- -- Insert escalation levels (use subqueries)
-- INSERT INTO escalation_levels (schedule_id, level, user_id, timeout)
-- VALUES
-- (
--   (SELECT id FROM schedules WHERE name = 'Primary On-Call Rotation'),
--   1,
--   (SELECT id FROM users WHERE email = 'samarth@gmail.com'),
--   300000
-- ),
-- (
--   (SELECT id FROM schedules WHERE name = 'Primary On-Call Rotation'),
--   2,
--   (SELECT id FROM users WHERE email = 'pranjal@gmail.com'),
--   600000
-- );


