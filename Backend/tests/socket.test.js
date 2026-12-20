import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { io as connectClient } from 'socket.io-client';
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';

vi.hoisted(() => {
  Object.assign(process.env, {
    PORT: '5000', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', DB_HOST: 'localhost',
    DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'd', JWT_SECRET: 'test-secret-clinic',
    JWT_EXPIRES_IN: '8h', BCRYPT_ROUNDS: '4', APP_TIMEZONE: 'Africa/Addis_Ababa',
    CLINIC_NAME: 'Wollo Shine Dermatology Center',
    CLINIC_ADDRESS: 'Dessie, near the bus station and Total gas station',
    CLINIC_PHONE: '0943202300',
  });
});
vi.mock('../db/config.js', () => ({ pool: { query: vi.fn() }, withTransaction: vi.fn() }));

const { initSocket, emitEvent, closeSocket, EVENT_AUDIENCE } = await import('../src/realtime/socket.js');
const { signToken } = await import('../src/utils/token.js');

const ORIGIN = 'http://localhost:5173';
let server;
let url;
let io;
const clients = [];

const tokenFor = (role, id = role === 'doctor' ? 2 : 1) => signToken({ id, name: role, role });

function connect(token, options = {}) {
  const socket = connectClient(url, { auth: token === undefined ? {} : { token }, reconnection: false, forceNew: true, ...options });
  clients.push(socket);
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

const nextEvent = (socket, name) => new Promise((resolve) => socket.once(name, resolve));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(async () => {
  server = http.createServer();
  io = initSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

afterEach(() => {
  clients.splice(0).forEach((c) => c.disconnect());
});

afterAll(async () => {
  await closeSocket();
  await new Promise((resolve) => server.close(resolve));
});

describe('socket handshake', () => {
  it('connects with a valid token', async () => {
    const socket = await connect(tokenFor('reception'));
    expect(socket.connected).toBe(true);
  });

  it('refuses a missing token', async () => {
    await expect(connect(undefined)).rejects.toThrow('unauthorized');
  });

  it.each([
    ['garbage', 'not-a-token'],
    ['empty', ''],
    ['signed with another secret', jwt.sign({ sub: '1', role: 'reception', name: 'x' }, 'another-secret-entirely', { expiresIn: '1h' })],
    ['already expired', jwt.sign({ sub: '1', role: 'reception', name: 'x' }, 'test-secret-clinic', { expiresIn: -10 })],
    ['unknown role', jwt.sign({ sub: '1', role: 'admin', name: 'x' }, 'test-secret-clinic', { expiresIn: '1h' })],
    ['bad subject', jwt.sign({ sub: 'abc', role: 'doctor', name: 'x' }, 'test-secret-clinic', { expiresIn: '1h' })],
    ['alg none', `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":"1","role":"doctor"}').toString('base64url')}.`],
  ])('refuses a token that is %s', async (_label, token) => {
    await expect(connect(token)).rejects.toThrow('unauthorized');
  });

  it('refuses a token sent in the query string instead of auth', async () => {
    await expect(connect(undefined, { query: { token: tokenFor('doctor') } })).rejects.toThrow('unauthorized');
  });

  it('puts each socket in the room of its role', async () => {
    await connect(tokenFor('reception'));
    await connect(tokenFor('doctor'));
    expect((await io.in('role:reception').fetchSockets()).map((s) => s.data.user.role)).toEqual(['reception']);
    expect((await io.in('role:doctor').fetchSockets()).map((s) => s.data.user.role)).toEqual(['doctor']);
  });
});

describe('emitEvent', () => {
  it('reaches both a reception client and a doctor client', async () => {
    const reception = await connect(tokenFor('reception'));
    const doctor = await connect(tokenFor('doctor'));
    const a = nextEvent(reception, 'visit:updated');
    const b = nextEvent(doctor, 'visit:updated');
    emitEvent('visit:updated', { visit: { id: 7, status: 'called' } });
    expect(await a).toEqual({ visit: { id: 7, status: 'called' } });
    expect(await b).toEqual({ visit: { id: 7, status: 'called' } });
  });

  it.each(Object.keys(EVENT_AUDIENCE))('delivers %s', async (name) => {
    const socket = await connect(tokenFor('doctor'));
    const got = nextEvent(socket, name);
    emitEvent(name, { visit: { id: 1 } });
    expect(await got).toEqual({ visit: { id: 1 } });
  });

  it('throws for an unknown event', () => {
    expect(() => emitEvent('something:else', {})).toThrow('Unknown event');
  });

  it('does nothing when sockets were never started', async () => {
    vi.resetModules();
    const fresh = await import('../src/realtime/socket.js');
    expect(() => fresh.emitEvent('visit:updated', { visit: {} })).not.toThrow();
    expect(() => fresh.emitEvent('nope', {})).toThrow('Unknown event');
  });

  it('ignores events sent by a client', async () => {
    const sender = await connect(tokenFor('reception'));
    const listener = await connect(tokenFor('doctor'));
    const seen = vi.fn();
    ['visit:updated', 'visit:created', 'visit:called', 'visit:notified', 'anything'].forEach((n) => listener.on(n, seen));
    ['visit:updated', 'visit:created', 'anything'].forEach((n) => sender.emit(n, { visit: { id: 1 } }));
    await sleep(200);
    expect(seen).not.toHaveBeenCalled();
    expect(sender.connected).toBe(true);
  });
});

describe('token expiry', () => {
  it('disconnects a socket when its token expires', async () => {
    const short = jwt.sign({ sub: '1', role: 'reception', name: 'x' }, 'test-secret-clinic', { expiresIn: 2 });
    const socket = await connect(short);
    const closed = new Promise((resolve) => socket.on('disconnect', resolve));
    const started = Date.now();
    await closed;
    const took = Date.now() - started;
    expect(took).toBeGreaterThan(500);
    expect(took).toBeLessThan(4000);
  }, 8000);
});

describe('CORS', () => {
  const handshake = (origin) => fetch(`${url}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: origin } });

  it('allows CLIENT_ORIGIN', async () => {
    const res = await handshake(ORIGIN);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('does not allow another origin', async () => {
    const res = await handshake('http://evil.example');
    expect(res.headers.get('access-control-allow-origin')).not.toBe('http://evil.example');
    expect(res.headers.get('access-control-allow-origin')).not.toBe('*');
  });
});

describe('structure rules', () => {
  function filesUnder(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? filesUnder(full) : [full];
    });
  }

  it('no service file imports socket.js', () => {
    const services = filesUnder('src').filter((f) => /service[\\/]/.test(f) || /\.service\.js$/.test(f));
    expect(services.length).toBeGreaterThan(0);
    for (const file of services) {
      expect(fs.readFileSync(file, 'utf8'), file).not.toMatch(/realtime\/socket|socket\.js/);
    }
  });
});
