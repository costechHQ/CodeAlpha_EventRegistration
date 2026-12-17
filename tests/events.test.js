import { test, expect, beforeAll, afterAll } from 'bun:test';

let server;
let base;
const ADMIN_KEY = 'test-admin-key';

beforeAll(async () => {
  // set before importing the app: db.js opens a throwaway in-memory database
  process.env.DB_PATH = ':memory:';
  process.env.ADMIN_KEY = ADMIN_KEY;
  const { default: app } = await import('../src/server.js');
  server = app.listen(0); // 0 = any free port
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
});

afterAll(() => server.close());

const send = (method, path, body, headers = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const validEvent = {
  title: 'Bun Meetup',
  description: 'Talks and pizza',
  location: 'Lagos',
  starts_at: '2027-01-10T10:00:00Z',
  capacity: 2,
};

// each test makes its own event, so tests don't depend on each other
async function createEvent(overrides = {}) {
  const res = await send('POST', '/api/events', { ...validEvent, ...overrides }, { 'x-admin-key': ADMIN_KEY });
  return res.json();
}

const register = (eventId, name, email) =>
  send('POST', `/api/events/${eventId}/register`, { name, email });

test('creating an event needs the admin key', async () => {
  const missing = await send('POST', '/api/events', validEvent);
  const wrong = await send('POST', '/api/events', validEvent, { 'x-admin-key': 'nope' });

  expect(missing.status).toBe(401);
  expect(wrong.status).toBe(401);
});

test('creates an event with all seats free', async () => {
  const res = await send('POST', '/api/events', validEvent, { 'x-admin-key': ADMIN_KEY });
  const event = await res.json();

  expect(res.status).toBe(201);
  expect(event).toMatchObject({ title: 'Bun Meetup', location: 'Lagos', capacity: 2, seats_left: 2 });
  expect(event.starts_at).toBe('2027-01-10T10:00:00.000Z');
});

test('rejects an invalid event with 400', async () => {
  const bad = [
    { title: '' },
    { location: undefined },
    { starts_at: '2027-02-30T10:00:00Z' },
    { starts_at: 'next friday' },
    { capacity: 0 },
    { capacity: 2.5 },
  ];

  for (const overrides of bad) {
    const res = await send('POST', '/api/events', { ...validEvent, ...overrides }, { 'x-admin-key': ADMIN_KEY });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeString();
  }
});

test('lists events and views one', async () => {
  const { id } = await createEvent({ title: 'Listed event' });

  const list = await (await fetch(`${base}/api/events`)).json();
  expect(list.some((event) => event.id === id && event.title === 'Listed event')).toBe(true);

  const res = await fetch(`${base}/api/events/${id}`);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id, title: 'Listed event', seats_left: 2 });
});

test('returns 404 for an unknown event and 400 for a bad id', async () => {
  expect((await fetch(`${base}/api/events/99999`)).status).toBe(404);
  expect((await fetch(`${base}/api/events/abc`)).status).toBe(400);
  expect((await register(99999, 'Ada', 'ada@example.com')).status).toBe(404);
});

test('registers for an event and uses up a seat', async () => {
  const { id } = await createEvent();
  const res = await register(id, 'Ada', 'Ada@Example.com');
  const registration = await res.json();

  expect(res.status).toBe(201);
  expect(registration.code).toBeString();
  expect(registration).toMatchObject({ event_id: id, name: 'Ada', email: 'ada@example.com' });

  const event = await (await fetch(`${base}/api/events/${id}`)).json();
  expect(event.seats_left).toBe(1);
});

test('rejects bad registration input with 400', async () => {
  const { id } = await createEvent();

  expect((await register(id, '', 'ada@example.com')).status).toBe(400);
  expect((await register(id, 'Ada', 'not-an-email')).status).toBe(400);
  expect((await send('POST', `/api/events/${id}/register`, {})).status).toBe(400);
});

test('rejects a duplicate email with 409', async () => {
  const { id } = await createEvent();
  await register(id, 'Ada', 'ada@example.com');
  const res = await register(id, 'Ada again', 'ADA@example.com');

  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain('already registered');
});

test('rejects registration for a full event with 409', async () => {
  const { id } = await createEvent({ capacity: 1 });
  await register(id, 'Ada', 'ada@example.com');
  const res = await register(id, 'Bo', 'bo@example.com');

  expect(res.status).toBe(409);
  expect((await res.json()).error).toContain('full');
});

test('views a registration by its code', async () => {
  const { id } = await createEvent();
  const { code } = await (await register(id, 'Ada', 'ada@example.com')).json();

  const res = await fetch(`${base}/api/registrations/${code}`);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ code, name: 'Ada', event_id: id, event_title: 'Bun Meetup' });
});

test('cancelling frees the seat', async () => {
  const { id } = await createEvent({ capacity: 1 });
  const { code } = await (await register(id, 'Ada', 'ada@example.com')).json();

  const cancel = await send('DELETE', `/api/registrations/${code}`);
  expect(cancel.status).toBe(204);

  expect((await fetch(`${base}/api/registrations/${code}`)).status).toBe(404);
  expect((await send('DELETE', `/api/registrations/${code}`)).status).toBe(404);

  const event = await (await fetch(`${base}/api/events/${id}`)).json();
  expect(event.seats_left).toBe(1);
  expect((await register(id, 'Bo', 'bo@example.com')).status).toBe(201);
});

test('returns 404 for an unknown registration code', async () => {
  expect((await fetch(`${base}/api/registrations/nope`)).status).toBe(404);
  expect((await send('DELETE', '/api/registrations/nope')).status).toBe(404);
});
