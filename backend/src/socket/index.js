const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../utils/logger');

let io = null;

function initSocket(httpServer) {
  const { resolveUser } = require('../middleware/auth');
  io = new Server(httpServer, { cors: { origin: env.clientUrls, credentials: true } });

  // Each authenticated user joins a private room: `user:<id>`
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      socket.user = await resolveUser(token);
      return next();
    } catch (err) {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user._id}`);
    logger.info(`socket connected: ${socket.user.email}`);
  });

  return io;
}

function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initSocket, emitToUser };
