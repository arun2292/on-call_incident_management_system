// On-Call Incident Management System - Main Server
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

// Import services and utilities
const { query } = require('./config/database');
const { authenticate, authorize, optionalAuth, JWT_SECRET } = require('./middleware/auth');
const { notifyUser } = require('./services/notificationService');
const { scheduleEscalation, cancelEscalation } = require('./services/escalationQueue');
const { 
  isWithinTimeRange, 
  getUserTimezone, 
  toUTC, 
  fromUTC,
  isValidTimezone 
} = require('./utils/timezone');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// ========== AUTHENTICATION ENDPOINTS ==========

/**
 * Register a new user
 * POST /api/auth/register
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone, timezone, role } = req.body;
    
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    
    // Validate timezone if provided
    if (timezone && !isValidTimezone(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }
    
    // Check if user already exists
    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }
    
    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Default role is 'user', only allow 'admin' or 'manager' if explicitly set (or restrict to admin-only)
    const userRole = role === 'admin' || role === 'manager' ? role : 'user';
    
    // Insert user
    const result = await query(
      `INSERT INTO users (name, email, password_hash, phone, role, timezone)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, phone, role, timezone, created_at`,
      [name, email, passwordHash, phone || null, userRole, timezone || 'UTC']
    );
    
    const user = result.rows[0];
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        timezone: user.timezone
      },
      token
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

/**
 * Login user
 * POST /api/auth/login
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    // Find user
    const result = await query(
      'SELECT id, name, email, phone, password_hash, role, timezone FROM users WHERE email = $1',
      [email]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    const user = result.rows[0];
    
    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        timezone: user.timezone
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

/**
 * Get current user profile
 * GET /api/auth/me
 */
app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    phone: req.user.phone,
    role: req.user.role,
    timezone: req.user.timezone
  });
});

// ========== USER ENDPOINTS ==========

/**
 * Get all users (requires authentication)
 * GET /api/users
 */
app.get('/api/users', authenticate, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, name, email, phone, role, timezone, created_at FROM users ORDER BY name'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

/**
 * Create a new user (admin/manager only)
 * POST /api/users
 */
app.post('/api/users', authenticate, authorize('admin', 'manager'), async (req, res) => {
  try {
    const { name, email, password, phone, timezone, role } = req.body;
    
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    
    if (timezone && !isValidTimezone(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }
    
    // Check if user already exists
    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }
    
    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Insert user
    const result = await query(
      `INSERT INTO users (name, email, password_hash, phone, role, timezone)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, phone, role, timezone, created_at`,
      [name, email, passwordHash, phone || null, role || 'user', timezone || 'UTC']
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

/**
 * Get a specific user
 * GET /api/users/:id
 */
app.get('/api/users/:id', authenticate, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, name, email, phone, role, timezone, created_at FROM users WHERE id = $1',
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * Update a user (users can update themselves, admins can update anyone)
 * PUT /api/users/:id
 */
app.put('/api/users/:id', authenticate, async (req, res) => {
  try {
    const { name, email, phone, timezone } = req.body;
    const userId = req.params.id;
    
    // Check if user is updating themselves or is admin
    if (req.user.id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only update your own profile' });
    }
    
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required' });
    }
    
    if (timezone && !isValidTimezone(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }
    
    const result = await query(
      `UPDATE users 
       SET name = $1, email = $2, phone = $3, timezone = COALESCE($4, timezone)
       WHERE id = $5
       RETURNING id, name, email, phone, role, timezone, updated_at`,
      [name, email, phone || null, timezone || null, userId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// ========== SERVICE ENDPOINTS ==========

/**
 * Get all services
 * GET /api/services
 */
app.get('/api/services', optionalAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM services ORDER BY name');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching services:', error);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
});

/**
 * Create a new service (requires authentication)
 * POST /api/services
 */
app.post('/api/services', authenticate, async (req, res) => {
  try {
    const { name, description } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Service name is required' });
    }
    
    const result = await query(
      `INSERT INTO services (name, description)
       VALUES ($1, $2)
       RETURNING *`,
      [name, description || null]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating service:', error);
    res.status(500).json({ error: 'Failed to create service' });
  }
});

// ========== SCHEDULE ENDPOINTS ==========

/**
 * Helper function to get current on-call user for a schedule (with timezone support)
 */
async function getCurrentOnCall(scheduleId, userTimezone = 'UTC') {
  try {
    const result = await query(
      `SELECT sr.*, u.id as user_id, u.name, u.email, u.phone, u.timezone as user_timezone
       FROM schedule_rotations sr
       JOIN users u ON sr.user_id = u.id
       WHERE sr.schedule_id = $1
       ORDER BY sr.start_time`,
      [scheduleId]
    );
    
    for (const rotation of result.rows) {
      const rotationTimezone = rotation.timezone || 'UTC';
      if (isWithinTimeRange(rotation.start_time, rotation.end_time, rotationTimezone)) {
        return {
          id: rotation.user_id,
          name: rotation.name,
          email: rotation.email,
          phone: rotation.phone,
          timezone: rotation.user_timezone || 'UTC'
        };
      }
    }
    
    return null;
  } catch (error) {
    console.error('Error getting current on-call:', error);
    return null;
  }
}

/**
 * Get all schedules with current on-call info
 * GET /api/schedules
 */
app.get('/api/schedules', optionalAuth, async (req, res) => {
  try {
    const userTimezone = getUserTimezone(req.user);
    
    const schedulesResult = await query(
      `SELECT s.*, sv.name as service_name
       FROM schedules s
       LEFT JOIN services sv ON s.service_id = sv.id
       ORDER BY s.name`
    );
    
    const schedules = [];
    for (const schedule of schedulesResult.rows) {
      // Get rotations
      const rotationsResult = await query(
        `SELECT sr.*, u.name as user_name, u.email as user_email
         FROM schedule_rotations sr
         JOIN users u ON sr.user_id = u.id
         WHERE sr.schedule_id = $1
         ORDER BY sr.start_time`,
        [schedule.id]
      );
      
      // Get escalation levels
      const escalationResult = await query(
        `SELECT el.*, u.name as user_name, u.email as user_email
         FROM escalation_levels el
         JOIN users u ON el.user_id = u.id
         WHERE el.schedule_id = $1
         ORDER BY el.level`,
        [schedule.id]
      );
      
      const currentOnCall = await getCurrentOnCall(schedule.id, userTimezone);
      
      schedules.push({
        id: schedule.id,
        name: schedule.name,
        serviceId: schedule.service_id,
        serviceName: schedule.service_name,
        initialTimeout: schedule.initial_timeout,
        rotation: rotationsResult.rows.map(r => ({
          userId: r.user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          startTime: r.start_time,
          endTime: r.end_time,
          timezone: r.timezone || 'UTC'
        })),
        escalationPolicy: {
          initialTimeout: schedule.initial_timeout,
          escalationLevels: escalationResult.rows.map(el => ({
            level: el.level,
            userId: el.user_id,
            userName: el.user_name,
            userEmail: el.user_email,
            timeout: el.timeout
          }))
        },
        currentOnCall
      });
    }
    
    res.json(schedules);
  } catch (error) {
    console.error('Error fetching schedules:', error);
    res.status(500).json({ error: 'Failed to fetch schedules' });
  }
});

/**
 * Get a specific schedule
 * GET /api/schedules/:id
 */
app.get('/api/schedules/:id', optionalAuth, async (req, res) => {
  try {
    const userTimezone = getUserTimezone(req.user);
    
    const scheduleResult = await query(
      `SELECT s.*, sv.name as service_name
       FROM schedules s
       LEFT JOIN services sv ON s.service_id = sv.id
       WHERE s.id = $1`,
      [req.params.id]
    );
    
    if (scheduleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Schedule not found' });
    }
    
    const schedule = scheduleResult.rows[0];
    
    // Get rotations
    const rotationsResult = await query(
      `SELECT sr.*, u.name as user_name, u.email as user_email
       FROM schedule_rotations sr
       JOIN users u ON sr.user_id = u.id
       WHERE sr.schedule_id = $1
       ORDER BY sr.start_time`,
      [schedule.id]
    );
    
    // Get escalation levels
    const escalationResult = await query(
      `SELECT el.*, u.name as user_name, u.email as user_email
       FROM escalation_levels el
       JOIN users u ON el.user_id = u.id
       WHERE el.schedule_id = $1
       ORDER BY el.level`,
      [schedule.id]
    );
    
    const currentOnCall = await getCurrentOnCall(schedule.id, userTimezone);
    
    res.json({
      id: schedule.id,
      name: schedule.name,
      serviceId: schedule.service_id,
      serviceName: schedule.service_name,
      initialTimeout: schedule.initial_timeout,
      rotation: rotationsResult.rows.map(r => ({
        userId: r.user_id,
        userName: r.user_name,
        userEmail: r.user_email,
        startTime: r.start_time,
        endTime: r.end_time,
        timezone: r.timezone || 'UTC'
      })),
      escalationPolicy: {
        initialTimeout: schedule.initial_timeout,
        escalationLevels: escalationResult.rows.map(el => ({
          level: el.level,
          userId: el.user_id,
          userName: el.user_name,
          userEmail: el.user_email,
          timeout: el.timeout
        }))
      },
      currentOnCall
    });
  } catch (error) {
    console.error('Error fetching schedule:', error);
    res.status(500).json({ error: 'Failed to fetch schedule' });
  }
});

/**
 * Create a new schedule (requires authentication)
 * POST /api/schedules
 */
app.post('/api/schedules', authenticate, async (req, res) => {
  try {
    const { name, serviceId, rotation, escalationPolicy, timezone } = req.body;
    
    if (!name || !serviceId || !rotation || !Array.isArray(rotation)) {
      return res.status(400).json({ error: 'Name, serviceId, and rotation array are required' });
    }
    
    const scheduleTimezone = timezone || 'UTC';
    if (!isValidTimezone(scheduleTimezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }
    
    const client = await require('./config/database').getClient();
    
    try {
      await client.query('BEGIN');
      
      // Create schedule
      const scheduleResult = await client.query(
        `INSERT INTO schedules (name, service_id, initial_timeout)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [name, serviceId, escalationPolicy?.initialTimeout || 300000]
      );
      
      const schedule = scheduleResult.rows[0];
      
      // Insert rotations
      for (const rot of rotation) {
        if (!rot.userId || !rot.startTime || !rot.endTime) {
          throw new Error('Each rotation must have userId, startTime, and endTime');
        }
        
        // Convert times to UTC for storage
        const startTimeUTC = toUTC(rot.startTime, rot.timezone || scheduleTimezone);
        const endTimeUTC = toUTC(rot.endTime, rot.timezone || scheduleTimezone);
        
        await client.query(
          `INSERT INTO schedule_rotations (schedule_id, user_id, start_time, end_time, timezone)
           VALUES ($1, $2, $3, $4, $5)`,
          [schedule.id, rot.userId, startTimeUTC, endTimeUTC, rot.timezone || scheduleTimezone]
        );
      }
      
      // Insert escalation levels
      if (escalationPolicy?.escalationLevels && Array.isArray(escalationPolicy.escalationLevels)) {
        for (const level of escalationPolicy.escalationLevels) {
          await client.query(
            `INSERT INTO escalation_levels (schedule_id, level, user_id, timeout)
             VALUES ($1, $2, $3, $4)`,
            [schedule.id, level.level, level.userId, level.timeout]
          );
        }
      }
      
      await client.query('COMMIT');
      
      // Fetch complete schedule to return
      const completeSchedule = await query(
        `SELECT * FROM schedules WHERE id = $1`,
        [schedule.id]
      );
      
      res.status(201).json(completeSchedule.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error creating schedule:', error);
    res.status(500).json({ error: 'Failed to create schedule: ' + error.message });
  }
});

/**
 * Get current on-call user for a schedule
 * GET /api/schedules/:id/oncall
 */
app.get('/api/schedules/:id/oncall', optionalAuth, async (req, res) => {
  try {
    const userTimezone = getUserTimezone(req.user);
    const onCallUser = await getCurrentOnCall(req.params.id, userTimezone);
    
    if (!onCallUser) {
      return res.status(404).json({ error: 'No one is currently on-call for this schedule' });
    }
    
    res.json(onCallUser);
  } catch (error) {
    console.error('Error getting on-call user:', error);
    res.status(500).json({ error: 'Failed to get on-call user' });
  }
});

// ========== INCIDENT ENDPOINTS ==========

/**
 * Get all incidents
 * GET /api/incidents
 */
app.get('/api/incidents', optionalAuth, async (req, res) => {
  try {
    const result = await query(
      `SELECT i.*, 
              u.name as assigned_to_name, u.email as assigned_to_email,
              s.name as schedule_name, sv.name as service_name
       FROM incidents i
       LEFT JOIN users u ON i.assigned_to = u.id
       LEFT JOIN schedules s ON i.schedule_id = s.id
       LEFT JOIN services sv ON i.service_id = sv.id
       ORDER BY i.triggered_at DESC`
    );
    
    // Get escalation history and notifications for each incident
    const incidents = [];
    for (const incident of result.rows) {
      const escalationHistoryResult = await query(
        `SELECT eh.*, u.name as user_name
         FROM escalation_history eh
         LEFT JOIN users u ON eh.user_id = u.id
         WHERE eh.incident_id = $1
         ORDER BY eh.timestamp`,
        [incident.id]
      );
      
      const notificationsResult = await query(
        `SELECT * FROM notifications WHERE incident_id = $1 ORDER BY sent_at`,
        [incident.id]
      );
      
      // Get escalation levels for the schedule
      const escalationLevelsResult = await query(
        `SELECT el.*, u.name as user_name
         FROM escalation_levels el
         JOIN users u ON el.user_id = u.id
         WHERE el.schedule_id = $1
         ORDER BY el.level`,
        [incident.schedule_id]
      );
      
      incidents.push({
        id: incident.id,
        title: incident.title,
        description: incident.description,
        serviceId: incident.service_id,
        serviceName: incident.service_name,
        scheduleId: incident.schedule_id,
        scheduleName: incident.schedule_name,
        severity: incident.severity,
        state: incident.state,
        triggeredAt: incident.triggered_at,
        acknowledgedAt: incident.acknowledged_at,
        resolvedAt: incident.resolved_at,
        assignedTo: incident.assigned_to,
        assignedToName: incident.assigned_to_name,
        assignedToEmail: incident.assigned_to_email,
        escalationLevel: incident.escalation_level,
        timezone: incident.timezone,
        escalationHistory: escalationHistoryResult.rows,
        notifications: notificationsResult.rows,
        escalationPolicy: {
          initialTimeout: incident.initial_timeout,
          escalationLevels: escalationLevelsResult.rows.map(el => ({
            level: el.level,
            userId: el.user_id,
            userName: el.user_name,
            timeout: el.timeout
          }))
        }
      });
    }
    
    res.json(incidents);
  } catch (error) {
    console.error('Error fetching incidents:', error);
    res.status(500).json({ error: 'Failed to fetch incidents' });
  }
});

/**
 * Get a specific incident
 * GET /api/incidents/:id
 */
app.get('/api/incidents/:id', optionalAuth, async (req, res) => {
  try {
    const result = await query(
      `SELECT i.*, 
              u.name as assigned_to_name, u.email as assigned_to_email,
              s.name as schedule_name, sv.name as service_name
       FROM incidents i
       LEFT JOIN users u ON i.assigned_to = u.id
       LEFT JOIN schedules s ON i.schedule_id = s.id
       LEFT JOIN services sv ON i.service_id = sv.id
       WHERE i.id = $1`,
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const incident = result.rows[0];
    
    // Get escalation history
    const escalationHistoryResult = await query(
      `SELECT eh.*, u.name as user_name
       FROM escalation_history eh
       LEFT JOIN users u ON eh.user_id = u.id
       WHERE eh.incident_id = $1
       ORDER BY eh.timestamp`,
      [incident.id]
    );
    
    // Get notifications
    const notificationsResult = await query(
      `SELECT * FROM notifications WHERE incident_id = $1 ORDER BY sent_at`,
      [incident.id]
    );
    
    // Get escalation levels
    const escalationLevelsResult = await query(
      `SELECT el.*, u.name as user_name
       FROM escalation_levels el
       JOIN users u ON el.user_id = u.id
       WHERE el.schedule_id = $1
       ORDER BY el.level`,
      [incident.schedule_id]
    );
    
    res.json({
      id: incident.id,
      title: incident.title,
      description: incident.description,
      serviceId: incident.service_id,
      serviceName: incident.service_name,
      scheduleId: incident.schedule_id,
      scheduleName: incident.schedule_name,
      severity: incident.severity,
      state: incident.state,
      triggeredAt: incident.triggered_at,
      acknowledgedAt: incident.acknowledged_at,
      resolvedAt: incident.resolved_at,
      assignedTo: incident.assigned_to,
      assignedToName: incident.assigned_to_name,
      assignedToEmail: incident.assigned_to_email,
      escalationLevel: incident.escalation_level,
      timezone: incident.timezone,
      escalationHistory: escalationHistoryResult.rows,
      notifications: notificationsResult.rows,
      escalationPolicy: {
        initialTimeout: incident.initial_timeout,
        escalationLevels: escalationLevelsResult.rows.map(el => ({
          level: el.level,
          userId: el.user_id,
          userName: el.user_name,
          timeout: el.timeout
        }))
      }
    });
  } catch (error) {
    console.error('Error fetching incident:', error);
    res.status(500).json({ error: 'Failed to fetch incident' });
  }
});

/**
 * Create/trigger a new incident (requires authentication)
 * POST /api/incidents
 */
app.post('/api/incidents', authenticate, async (req, res) => {
  try {
    const { title, description, serviceId, scheduleId, severity, timezone } = req.body;
    
    if (!title || !scheduleId) {
      return res.status(400).json({ error: 'Title and scheduleId are required' });
    }
    
    const incidentTimezone = timezone || getUserTimezone(req.user) || 'UTC';
    if (!isValidTimezone(incidentTimezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }
    
    // Get schedule
    const scheduleResult = await query(
      `SELECT s.*, sv.id as service_id
       FROM schedules s
       LEFT JOIN services sv ON s.service_id = sv.id
       WHERE s.id = $1`,
      [scheduleId]
    );
    
    if (scheduleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Schedule not found' });
    }
    
    const schedule = scheduleResult.rows[0];
    
    // Get current on-call user
    const onCallUser = await getCurrentOnCall(scheduleId, incidentTimezone);
    if (!onCallUser) {
      return res.status(400).json({ error: 'No one is currently on-call for this schedule' });
    }
    
    // Create incident
    const incidentResult = await query(
      `INSERT INTO incidents (
        title, description, service_id, schedule_id, severity, 
        state, assigned_to, escalation_level, initial_timeout, timezone
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        title,
        description || null,
        serviceId || schedule.service_id,
        scheduleId,
        severity || 'medium',
        'triggered',
        onCallUser.id,
        0,
        schedule.initial_timeout,
        incidentTimezone
      ]
    );
    
    const incident = incidentResult.rows[0];
    
    // Notify on-call user
    await notifyUser(onCallUser, {
      id: incident.id,
      title: incident.title,
      description: incident.description,
      severity: incident.severity
    });
    
    // Schedule first escalation if escalation levels exist
    const escalationLevelsResult = await query(
      `SELECT * FROM escalation_levels 
       WHERE schedule_id = $1 
       ORDER BY level ASC 
       LIMIT 1`,
      [scheduleId]
    );
    
    if (escalationLevelsResult.rows.length > 0) {
      const firstLevel = escalationLevelsResult.rows[0];
      await scheduleEscalation(incident.id, firstLevel.timeout);
    }
    
    // Fetch complete incident to return
    const completeIncidentResult = await query(
      `SELECT i.*, 
              u.name as assigned_to_name, u.email as assigned_to_email,
              s.name as schedule_name, sv.name as service_name
       FROM incidents i
       LEFT JOIN users u ON i.assigned_to = u.id
       LEFT JOIN schedules s ON i.schedule_id = s.id
       LEFT JOIN services sv ON i.service_id = sv.id
       WHERE i.id = $1`,
      [incident.id]
    );
    
    res.status(201).json(completeIncidentResult.rows[0]);
  } catch (error) {
    console.error('Error creating incident:', error);
    res.status(500).json({ error: 'Failed to create incident: ' + error.message });
  }
});

/**
 * Acknowledge an incident (requires authentication)
 * PATCH /api/incidents/:id/acknowledge
 */
app.patch('/api/incidents/:id/acknowledge', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM incidents WHERE id = $1`,
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const incident = result.rows[0];
    
    if (incident.state === 'resolved') {
      return res.status(400).json({ error: 'Cannot acknowledge a resolved incident' });
    }
    
    // Cancel any pending escalations
    await cancelEscalation(req.params.id);
    
    // Update incident
    const updateResult = await query(
      `UPDATE incidents 
       SET state = $1, acknowledged_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      ['acknowledged', req.params.id]
    );
    
    res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Error acknowledging incident:', error);
    res.status(500).json({ error: 'Failed to acknowledge incident' });
  }
});

/**
 * Resolve an incident (requires authentication)
 * PATCH /api/incidents/:id/resolve
 */
app.patch('/api/incidents/:id/resolve', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM incidents WHERE id = $1`,
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    // Cancel any pending escalations
    await cancelEscalation(req.params.id);
    
    // Update incident
    const updateResult = await query(
      `UPDATE incidents 
       SET state = $1, resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      ['resolved', req.params.id]
    );
    
    res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Error resolving incident:', error);
    res.status(500).json({ error: 'Failed to resolve incident' });
  }
});

/**
 * Manually escalate an incident (requires authentication)
 * POST /api/incidents/:id/escalate
 */
app.post('/api/incidents/:id/escalate', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT i.*, s.id as schedule_id
       FROM incidents i
       LEFT JOIN schedules s ON i.schedule_id = s.id
       WHERE i.id = $1`,
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    
    const incident = result.rows[0];
    
    if (incident.state === 'resolved') {
      return res.status(400).json({ error: 'Cannot escalate a resolved incident' });
    }
    
    // Get escalation levels
    const escalationLevelsResult = await query(
      `SELECT el.*, u.name, u.email, u.phone, u.timezone
       FROM escalation_levels el
       JOIN users u ON el.user_id = u.id
       WHERE el.schedule_id = $1
       ORDER BY el.level ASC`,
      [incident.schedule_id]
    );
    
    if (incident.escalation_level >= escalationLevelsResult.rows.length) {
      return res.status(400).json({ error: 'No more escalation levels available' });
    }
    
    // Cancel current escalation job
    await cancelEscalation(req.params.id);
    
    // Get next escalation level
    const nextLevel = escalationLevelsResult.rows[incident.escalation_level];
    
    // Update incident
    await query(
      `UPDATE incidents 
       SET escalation_level = $1, assigned_to = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [incident.escalation_level + 1, nextLevel.user_id, req.params.id]
    );
    
    // Record escalation in history
    await query(
      `INSERT INTO escalation_history (incident_id, level, user_id, timestamp, reason)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4)`,
      [req.params.id, incident.escalation_level + 1, nextLevel.user_id, 'Manual escalation']
    );
    
    // Notify escalated user
    const escalatedUser = {
      id: nextLevel.user_id,
      name: nextLevel.name,
      email: nextLevel.email,
      phone: nextLevel.phone,
      timezone: nextLevel.timezone
    };
    
    await notifyEscalation(escalatedUser, incident, incident.escalation_level);
    
    // Schedule next escalation if there are more levels
    if (incident.escalation_level + 1 < escalationLevelsResult.rows.length) {
      const nextLevelData = escalationLevelsResult.rows[incident.escalation_level + 1];
      await scheduleEscalation(req.params.id, nextLevelData.timeout);
    }
    
    // Fetch updated incident
    const updatedResult = await query(
      `SELECT * FROM incidents WHERE id = $1`,
      [req.params.id]
    );
    
    res.json(updatedResult.rows[0]);
  } catch (error) {
    console.error('Error escalating incident:', error);
    res.status(500).json({ error: 'Failed to escalate incident: ' + error.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    database: 'connected',
    queue: 'connected'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🔐 Authentication endpoints available`);
  console.log(`📧 Email notifications: ${process.env.SENDGRID_API_KEY ? 'Enabled' : 'Mock mode'}`);
  console.log(`📱 SMS notifications: ${process.env.TWILIO_ACCOUNT_SID ? 'Enabled' : 'Mock mode'}`);
});
