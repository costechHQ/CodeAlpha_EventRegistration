// date, time and timezone, e.g. 2027-01-10T10:00:00Z or 2027-01-10T11:00+01:00
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/;

const isText = (value) => typeof value === 'string' && value.trim() !== '';

function isDateTime(value) {
  const match = typeof value === 'string' && value.match(DATE_TIME);
  if (!match || Number.isNaN(Date.parse(value))) return false;

  // Date.parse turns 30 February into 2 March, so check the day really exists
  const [year, month, day] = match.slice(1, 4).map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day;
}

// Returns an error message, or null when the event is valid
export function validateEvent({ title, description, location, starts_at, capacity }) {
  if (!isText(title)) return 'title is required';
  if (!isText(location)) return 'location is required';
  if (description !== undefined && typeof description !== 'string') return 'description must be text';
  if (!isDateTime(starts_at)) return 'starts_at must be a real date and time, e.g. 2027-01-10T10:00:00Z';
  if (!Number.isInteger(capacity) || capacity < 1) return 'capacity must be a whole number of 1 or more';
  return null;
}
