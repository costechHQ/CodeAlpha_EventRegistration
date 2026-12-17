import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import db from '../db.js';
import { validateRegistration } from '../utils/validateRegistration.js';

const router = Router();

const findEvent = db.query('SELECT id, title, capacity FROM events WHERE id = ?');
const findDuplicate = db.query('SELECT id FROM registrations WHERE event_id = ? AND email = ?');
const countRegistrations = db.query('SELECT COUNT(*) AS taken FROM registrations WHERE event_id = ?');
const insertRegistration = db.query(`
  INSERT INTO registrations (event_id, code, name, email)
  VALUES (?, ?, ?, ?)
  RETURNING code, event_id, name, email, created_at
`);

// A transaction runs the checks and the insert as one unit, so two people
// can never take the last seat at the same time
const register = db.transaction((eventId, name, email) => {
  const event = findEvent.get(eventId);
  if (!event) return { status: 404, error: 'Event not found' };

  if (findDuplicate.get(eventId, email)) {
    return { status: 409, error: 'This email is already registered for the event' };
  }

  if (countRegistrations.get(eventId).taken >= event.capacity) {
    return { status: 409, error: 'This event is full' };
  }

  const registration = insertRegistration.get(eventId, randomUUID(), name, email);
  return { status: 201, body: { ...registration, event_title: event.title } };
});

router.post('/api/events/:id/register', (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({ error: 'Event id must be a whole number' });
  }

  const body = req.body ?? {};
  const error = validateRegistration(body);

  if (error) {
    return res.status(400).json({ error });
  }

  const result = register(Number(req.params.id), body.name.trim(), body.email.trim().toLowerCase());

  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }

  res.status(201).json(result.body);
});

export default router;
