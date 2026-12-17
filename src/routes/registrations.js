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

const findByCode = db.query(`
  SELECT r.code, r.name, r.email, r.created_at,
         e.id AS event_id, e.title AS event_title, e.location AS event_location, e.starts_at AS event_starts_at
  FROM registrations r
  JOIN events e ON e.id = r.event_id
  WHERE r.code = ?
`);
const deleteByCode = db.query('DELETE FROM registrations WHERE code = ?');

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

router.get('/api/registrations/:code', (req, res) => {
  const registration = findByCode.get(req.params.code);

  if (!registration) {
    return res.status(404).json({ error: 'Registration not found' });
  }

  res.json(registration);
});

// deleting the row frees the seat, because seats_left is counted from the rows
router.delete('/api/registrations/:code', (req, res) => {
  const { changes } = deleteByCode.run(req.params.code);

  if (changes === 0) {
    return res.status(404).json({ error: 'Registration not found' });
  }

  res.status(204).end();
});

export default router;
