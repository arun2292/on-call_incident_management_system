// Notification Service - Handles Email and SMS notifications
const sgMail = require('@sendgrid/mail');
const twilio = require('twilio');
const { query } = require('../config/database');
require('dotenv').config();

// Initialize SendGrid
if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

// Initialize Twilio
let twilioClient = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

/**
 * Send email notification using SendGrid
 */
const sendEmail = async (to, subject, htmlContent, incidentId, userId) => {
  try {
    if (!process.env.SENDGRID_API_KEY) {
      console.log('[EMAIL MOCK] To:', to);
      console.log('[EMAIL MOCK] Subject:', subject);
      console.log('[EMAIL MOCK] Body:', htmlContent);
      
      // Store in database as console/mock
      await query(
        `INSERT INTO notifications (incident_id, user_id, type, status, message, sent_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
        [incidentId, userId, 'email', 'sent', `[MOCK] ${subject}: ${htmlContent}`]
      );
      
      return { success: true, method: 'mock', message: 'Email notification logged (SendGrid not configured)' };
    }
    
    const msg = {
      to: to,
      from: process.env.SENDGRID_FROM_EMAIL || 'noreply@oncall-system.com',
      subject: subject,
      html: htmlContent,
    };
    
    await sgMail.send(msg);
    
    // Store notification in database
    await query(
      `INSERT INTO notifications (incident_id, user_id, type, status, message, sent_at)
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
      [incidentId, userId, 'email', 'sent', `${subject}: ${htmlContent}`]
    );
    
    console.log(`✅ Email sent to ${to}`);
    return { success: true, method: 'email', message: 'Email notification sent' };
  } catch (error) {
    console.error('Email sending error:', error);
    
    // Store failed notification
    await query(
      `INSERT INTO notifications (incident_id, user_id, type, status, message, error_message, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)`,
      [incidentId, userId, 'email', 'failed', `${subject}: ${htmlContent}`, error.message]
    );
    
    return { success: false, method: 'email', error: error.message };
  }
};

/**
 * Send SMS notification using Twilio
 */
const sendSMS = async (to, message, incidentId, userId) => {
  try {
    if (!twilioClient || !process.env.TWILIO_PHONE_NUMBER) {
      console.log('[SMS MOCK] To:', to);
      console.log('[SMS MOCK] Message:', message);
      
      // Store in database as console/mock
      await query(
        `INSERT INTO notifications (incident_id, user_id, type, status, message, sent_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
        [incidentId, userId, 'sms', 'sent', `[MOCK] ${message}`]
      );
      
      return { success: true, method: 'mock', message: 'SMS notification logged (Twilio not configured)' };
    }
    
    const result = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: to
    });
    
    // Store notification in database
    await query(
      `INSERT INTO notifications (incident_id, user_id, type, status, message, sent_at)
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
      [incidentId, userId, 'sms', 'sent', message]
    );
    
    console.log(`✅ SMS sent to ${to} (SID: ${result.sid})`);
    return { success: true, method: 'sms', message: 'SMS notification sent', sid: result.sid };
  } catch (error) {
    console.error('SMS sending error:', error);
    
    // Store failed notification
    await query(
      `INSERT INTO notifications (incident_id, user_id, type, status, message, error_message, sent_at)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)`,
      [incidentId, userId, 'sms', 'failed', message, error.message]
    );
    
    return { success: false, method: 'sms', error: error.message };
  }
};

/**
 * Notify user via multiple channels (email and SMS)
 */
const notifyUser = async (user, incident, notificationType = 'both') => {
  const { id: userId, email, phone, name } = user;
  const { id: incidentId, title, description, severity } = incident;
  
  const emailSubject = `🚨 Incident Alert: ${title}`;
  const emailBody = `
    <h2>Incident Alert</h2>
    <p><strong>Title:</strong> ${title}</p>
    <p><strong>Description:</strong> ${description || 'No description'}</p>
    <p><strong>Severity:</strong> ${severity}</p>
    <p><strong>Incident ID:</strong> ${incidentId}</p>
    <p>Please check the incident management system for details.</p>
  `;
  
  const smsMessage = `🚨 Incident: ${title} (${severity}). ${description || 'No description'}. ID: ${incidentId.substring(0, 8)}`;
  
  const results = {
    email: null,
    sms: null
  };
  
  // Send email if requested and email is available
  if ((notificationType === 'email' || notificationType === 'both') && email) {
    results.email = await sendEmail(email, emailSubject, emailBody, incidentId, userId);
  }
  
  // Send SMS if requested and phone is available
  if ((notificationType === 'sms' || notificationType === 'both') && phone) {
    results.sms = await sendSMS(phone, smsMessage, incidentId, userId);
  }
  
  return results;
};

/**
 * Notify user about escalation
 */
const notifyEscalation = async (user, incident, previousLevel) => {
  const { id: userId, email, phone, name } = user;
  const { id: incidentId, title, description } = incident;
  
  const emailSubject = `⚠️ Escalated Incident: ${title}`;
  const emailBody = `
    <h2>Incident Escalated</h2>
    <p>The following incident has been escalated to you:</p>
    <p><strong>Title:</strong> ${title}</p>
    <p><strong>Description:</strong> ${description || 'No description'}</p>
    <p><strong>Previous Level:</strong> ${previousLevel}</p>
    <p><strong>Incident ID:</strong> ${incidentId}</p>
    <p>Please acknowledge or resolve this incident.</p>
  `;
  
  const smsMessage = `⚠️ ESCALATED: ${title}. Previous level: ${previousLevel}. ID: ${incidentId.substring(0, 8)}`;
  
  const results = {
    email: null,
    sms: null
  };
  
  if (email) {
    results.email = await sendEmail(email, emailSubject, emailBody, incidentId, userId);
  }
  
  if (phone) {
    results.sms = await sendSMS(phone, smsMessage, incidentId, userId);
  }
  
  return results;
};

module.exports = {
  sendEmail,
  sendSMS,
  notifyUser,
  notifyEscalation
};

