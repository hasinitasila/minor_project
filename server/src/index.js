import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import adminRoutes from './routes/admin.routes.js';
import passRoutes from './routes/pass.routes.js';
import gateRoutes from './routes/gate.routes.js';
import residentRoutes from './routes/resident.routes.js';
import visitRoutes from './routes/visit.routes.js';
import noticeRoutes from './routes/notice.routes.js';
import complaintRoutes from './routes/complaint.routes.js';
import pushRoutes from './routes/push.routes.js';
import chatRoutes from './routes/chat.routes.js';
import testRolesRoutes from './routes/testRoles.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { initSocket } from './socket.js';
import { startExpirySweeper } from './services/expirySweeper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({
  origin: CLIENT_URL,
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/passes', passRoutes);
app.use('/api/gate', gateRoutes);
app.use('/api/resident', residentRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api', testRolesRoutes);

// Root route
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to SocietyHub API',
    healthCheck: '/api/health',
  });
});

// Error handling middleware
app.use(errorHandler);

// HTTP and Socket.io Server Setup
const httpServer = http.createServer(app);
const io = initSocket(httpServer);

// Start 10s background expiry sweeper
startExpirySweeper(io, 10000);

httpServer.listen(PORT, () => {
  console.log(`[Server] SocietyHub API running on http://localhost:${PORT}`);
});

export { app, httpServer, io };
export default app;
