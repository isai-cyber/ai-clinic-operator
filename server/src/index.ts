import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';
import { patientsRouter } from './routes/patients.js';
import { appointmentsRouter } from './routes/appointments.js';
import { dashboardRouter } from './routes/dashboard.js';
import { checkoutRouter } from './routes/checkout.js';
import { analyticsRouter } from './routes/analytics.js';
import { agentChatRouter } from './routes/agent-chat.js';
import { notificationsRouter } from './routes/notifications.js';

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/checkout', checkoutRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/agent-chat', agentChatRouter);
app.use('/api/notifications', notificationsRouter);

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
