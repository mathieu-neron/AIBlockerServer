"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const database_1 = require("./utils/database");
const postReport_1 = require("./routes/postReport");
const voteOnReport_1 = require("./routes/voteOnReport");
const getVideoStatus_1 = require("./routes/getVideoStatus");
const getVideoReports_1 = require("./routes/getVideoReports");
const getVideoBatch_1 = require("./routes/getVideoBatch");
const path = __importStar(require("path"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 8080;
const SALT = process.env.SALT || 'default-salt-change-me-in-production';
// Database
const dbPath = path.join(__dirname, '../databases/aiblock.db');
const db = new database_1.DB(dbPath);
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json());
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
    (0, postReport_1.postReport)(req, res, db, SALT);
});
// Vote on a report
app.post('/api/reports/:reportId/vote', (req, res) => {
    (0, voteOnReport_1.voteOnReport)(req, res, db, SALT);
});
// Get video AI status
app.get('/api/videos/:hashPrefix/status', (req, res) => {
    (0, getVideoStatus_1.getVideoStatus)(req, res, db);
});
// Get detailed reports for a video
app.get('/api/videos/:hashPrefix/reports', (req, res) => {
    (0, getVideoReports_1.getVideoReports)(req, res, db);
});
// Get aggregated summary of reports by content type
app.get('/api/videos/:hashPrefix/reports/summary', (req, res) => {
    (0, getVideoReports_1.getVideoReportsSummary)(req, res, db);
});
// Batch get video statuses
app.post('/api/videos/batch', (req, res) => {
    (0, getVideoBatch_1.getVideoBatch)(req, res, db);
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
