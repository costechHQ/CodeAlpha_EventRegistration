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

  res.status(201).json(event);
});

export default router;
