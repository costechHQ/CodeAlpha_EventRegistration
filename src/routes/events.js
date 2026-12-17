import { Router } from 'express';
import db from '../db.js';
import { requireAdmin } from '../utils/requireAdmin.js';
import { validateEvent } from '../utils/validateEvent.js';

const router = Router();

const insertEvent = db.query(`
  INSERT INTO events (title, description, location, starts_at, capacity)
  VALUES (?, ?, ?, ?, ?)
  RETURNING *
`);

// LEFT JOIN keeps events with no registrations; COUNT(r.id) counts only real ones
const EVENTS_WITH_SEATS = `
  SELECT e.*, e.capacity - COUNT(r.id) AS seats_left
  FROM events e
  LEFT JOIN registrations r ON r.event_id = e.id
`;
const listEvents = db.query(`${EVENTS_WITH_SEATS} GROUP BY e.id ORDER BY e.starts_at, e.id`);
const findEvent = db.query(`${EVENTS_WITH_SEATS} WHERE e.id = ? GROUP BY e.id`);

router.post('/api/events', requireAdmin, (req, res) => {
  const body = req.body ?? {};
  const error = validateEvent(body);

  if (error) {
    return res.status(400).json({ error });
  }

  const { title, description = '', location, starts_at, capacity } = body;
  const event = insertEvent.get(
    title.trim(),
    description.trim(),
    location.trim(),
    new Date(starts_at).toISOString(), // store every time in UTC
    capacity,
  );

  res.status(201).json({ ...event, seats_left: event.capacity });
});

router.get('/api/events', (req, res) => {
  res.json(listEvents.all());
});

router.get('/api/events/:id', (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({ error: 'Event id must be a whole number' });
  }

  const event = findEvent.get(Number(req.params.id));

  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }

  res.json(event);
});

export default router;
