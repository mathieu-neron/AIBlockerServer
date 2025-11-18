import express from 'express';
import cors from 'cors';
import { DB } from './utils/database';
import { postReport } from './routes/postReport';
import { voteOnReport } from './routes/voteOnReport';
import { getVideoStatus } from './routes/getVideoStatus';
import { getVideoReports, getVideoReportsSummary } from './routes/getVideoReports';
import { getVideoBatch } from './routes/getVideoBatch';
import * as path from 'path';

const app = express();
const PORT = process.env.PORT || 8080;
const SALT = process.env.SALT || 'default-salt-change-me-in-production';

// Database
const dbPath = path.join(__dirname, '../databases/aiblock.db');
const db = new DB(dbPath);

// Middleware
app.use(cors());
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
});

// Routes
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
});

// Submit AI report
app.post('/api/reports', (req, res) => {
    postReport(req, res, db, SALT);
});

// Vote on a report
app.post('/api/reports/:reportId/vote', (req, res) => {
    voteOnReport(req, res, db, SALT);
});

// Get video AI status
app.get('/api/videos/:hashPrefix/status', (req, res) => {
    getVideoStatus(req, res, db);
});

// Get detailed reports for a video
app.get('/api/videos/:hashPrefix/reports', (req, res) => {
    getVideoReports(req, res, db);
});

// Get aggregated summary of reports by content type
app.get('/api/videos/:hashPrefix/reports/summary', (req, res) => {
    getVideoReportsSummary(req, res, db);
});

// Batch get video statuses
app.post('/api/videos/batch', (req, res) => {
    getVideoBatch(req, res, db);
});

// Start server
app.listen(PORT, () => {
    console.log(`AIBlockerServer running on http://localhost:${PORT}`);
    console.log(`Database: ${dbPath}`);
    console.log(`Salt configured: ${SALT !== 'default-salt-change-me-in-production' ? 'YES' : 'NO (using default!)'}`);
    console.log('\nAvailable endpoints:');
    console.log('  POST   /api/reports');
    console.log('  POST   /api/reports/:reportId/vote');
    console.log('  GET    /api/videos/:hashPrefix/status');
    console.log('  GET    /api/videos/:hashPrefix/reports');
    console.log('  GET    /api/videos/:hashPrefix/reports/summary');
    console.log('  POST   /api/videos/batch');
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down...');
    db.close();
    process.exit(0);
});