import http from 'node:http';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './src/utils/env.js';
import { pool } from './db/config.js';
import routes from './src/api/routes.js';
import { notFound, errorHandler } from './src/middleware/error-handler.js';
import { initSocket } from './src/realtime/socket.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ success: true, message: 'OK', data: { status: 'ok', database: 'up' } });
  } catch {
    res.status(503).json({ success: false, message: 'Database unavailable' });
  }
});

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

// http.createServer (not app.listen) so Socket.IO attaches to the same server.
const server = http.createServer(app);

async function start() {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    // Error code only (for example ECONNREFUSED): never print credentials.
    console.error(`Database connection failed (${err.code ?? 'unknown'})`);
    process.exit(1);
  }
  initSocket(server);
  server.listen(env.PORT, () => {
    console.log(`API listening on port ${env.PORT}`);
  });
}

if (env.NODE_ENV !== 'test') {
  start();
}

export { app, server };
