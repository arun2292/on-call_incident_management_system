// Escalation Queue Service using Bull
const Queue = require('bull');
const { query } = require('../config/database');
const { notifyEscalation } = require('./notificationService');
require('dotenv').config();

// Redis connection configuration
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
};

// Create escalation queue
const escalationQueue = new Queue('incident-escalation', {
  redis: redisConfig,
  defaultJobOptions: {
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500, // Keep last 500 failed jobs
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
});

/**
 * Schedule escalation job for an incident
 */
const scheduleEscalation = async (incidentId, delay) => {
  try {
    const job = await escalationQueue.add(
      { incidentId },
      {
        delay: delay, // Delay in milliseconds
        jobId: `escalation-${incidentId}`, // Unique job ID to prevent duplicates
      }
    );
    
    console.log(`✅ Escalation job scheduled for incident ${incidentId} in ${delay}ms (Job ID: ${job.id})`);
    return job;
  } catch (error) {
    console.error(`❌ Error scheduling escalation for incident ${incidentId}:`, error);
    throw error;
  }
};

/**
 * Cancel escalation job for an incident
 */
const cancelEscalation = async (incidentId) => {
  try {
    const job = await escalationQueue.getJob(`escalation-${incidentId}`);
    if (job) {
      await job.remove();
      console.log(`✅ Escalation job cancelled for incident ${incidentId}`);
      return true;
    }
    return false;
  } catch (error) {
    console.error(`❌ Error cancelling escalation for incident ${incidentId}:`, error);
    return false;
  }
};

/**
 * Process escalation jobs
 */
escalationQueue.process(async (job) => {
  const { incidentId } = job.data;
  console.log(`🔄 Processing escalation for incident ${incidentId}`);
  
  try {
    // Get incident from database
    const incidentResult = await query(
      `SELECT i.*, s.initial_timeout 
       FROM incidents i
       LEFT JOIN schedules s ON i.schedule_id = s.id
       WHERE i.id = $1`,
      [incidentId]
    );
    
    if (incidentResult.rows.length === 0) {
      console.log(`⚠️ Incident ${incidentId} not found, skipping escalation`);
      return;
    }
    
    const incident = incidentResult.rows[0];
    
    // Check if incident is still in triggered state
    if (incident.state !== 'triggered') {
      console.log(`ℹ️ Incident ${incidentId} is no longer in triggered state (${incident.state}), skipping escalation`);
      return;
    }
    
    // Get escalation levels for the schedule
    const escalationResult = await query(
      `SELECT el.*, u.name, u.email, u.phone, u.timezone
       FROM escalation_levels el
       JOIN users u ON el.user_id = u.id
       WHERE el.schedule_id = $1
       ORDER BY el.level ASC`,
      [incident.schedule_id]
    );
    
    const escalationLevels = escalationResult.rows;
    
    if (incident.escalation_level >= escalationLevels.length) {
      console.log(`⚠️ Incident ${incidentId} has reached maximum escalation level`);
      return;
    }
    
    // Get next escalation level
    const nextLevel = escalationLevels[incident.escalation_level];
    if (!nextLevel) {
      console.log(`⚠️ No next escalation level found for incident ${incidentId}`);
      return;
    }
    
    // Update incident escalation level
    await query(
      `UPDATE incidents 
       SET escalation_level = $1, assigned_to = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [incident.escalation_level + 1, nextLevel.user_id, incidentId]
    );
    
    // Record escalation in history
    await query(
      `INSERT INTO escalation_history (incident_id, level, user_id, timestamp, reason)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4)`,
      [incidentId, incident.escalation_level + 1, nextLevel.user_id, 'Timeout']
    );
    
    // Notify escalated user
    const user = {
      id: nextLevel.user_id,
      name: nextLevel.name,
      email: nextLevel.email,
      phone: nextLevel.phone,
      timezone: nextLevel.timezone
    };
    
    await notifyEscalation(user, incident, incident.escalation_level);
    
    // Schedule next escalation if there are more levels
    if (incident.escalation_level + 1 < escalationLevels.length) {
      const nextLevelData = escalationLevels[incident.escalation_level + 1];
      await scheduleEscalation(incidentId, nextLevelData.timeout);
    }
    
    console.log(`✅ Incident ${incidentId} escalated to level ${incident.escalation_level + 1}`);
  } catch (error) {
    console.error(`❌ Error processing escalation for incident ${incidentId}:`, error);
    throw error; // Re-throw to mark job as failed
  }
});

// Handle job events
escalationQueue.on('completed', (job, result) => {
  console.log(`✅ Escalation job ${job.id} completed`);
});

escalationQueue.on('failed', (job, error) => {
  console.error(`❌ Escalation job ${job.id} failed:`, error.message);
});

escalationQueue.on('error', (error) => {
  console.error('❌ Escalation queue error:', error);
});

module.exports = {
  escalationQueue,
  scheduleEscalation,
  cancelEscalation
};

