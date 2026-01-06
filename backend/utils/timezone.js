// Timezone utility functions using moment-timezone
const moment = require('moment-timezone');

/**
 * Convert a timestamp to a specific timezone
 */
const toTimezone = (timestamp, timezone = 'UTC') => {
  return moment(timestamp).tz(timezone);
};

/**
 * Get current time in a specific timezone
 */
const nowInTimezone = (timezone = 'UTC') => {
  return moment().tz(timezone);
};

/**
 * Check if current time falls within a time range (considering timezones)
 */
const isWithinTimeRange = (startTime, endTime, timezone = 'UTC') => {
  const now = nowInTimezone(timezone);
  const start = moment(startTime).tz(timezone);
  const end = moment(endTime).tz(timezone);
  
  return now.isSameOrAfter(start) && now.isBefore(end);
};

/**
 * Format timestamp for display in a specific timezone
 */
const formatInTimezone = (timestamp, timezone, format = 'YYYY-MM-DD HH:mm:ss z') => {
  return moment(timestamp).tz(timezone).format(format);
};

/**
 * Convert timezone-aware datetime to UTC for database storage
 */
const toUTC = (datetime, sourceTimezone) => {
  return moment.tz(datetime, sourceTimezone).utc().toISOString();
};

/**
 * Convert UTC datetime from database to a specific timezone
 */
const fromUTC = (utcDatetime, targetTimezone) => {
  return moment.utc(utcDatetime).tz(targetTimezone);
};

/**
 * Get user's timezone or default to UTC
 */
const getUserTimezone = (user) => {
  return user?.timezone || 'UTC';
};

/**
 * Validate timezone string
 */
const isValidTimezone = (timezone) => {
  return moment.tz.zone(timezone) !== null;
};

module.exports = {
  toTimezone,
  nowInTimezone,
  isWithinTimeRange,
  formatInTimezone,
  toUTC,
  fromUTC,
  getUserTimezone,
  isValidTimezone
};

