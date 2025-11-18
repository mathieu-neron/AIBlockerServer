"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postClassification = postClassification;
const hash_1 = require("../utils/hash");
function postClassification(req, res, db, salt) {
    try {
        const { videoID, userID, isAIContent, confidenceLevel = 50 } = req.body;
        // Validate
        if (!videoID || !userID) {
            return res.status(400).json({ error: 'videoID and userID are required' });
        }
        if (userID.length < 30) {
            return res.status(400).json({ error: 'userID must be at least 30 characters' });
        }
        if (typeof isAIContent !== 'boolean') {
            return res.status(400).json({ error: 'isAIContent must be a boolean' });
        }
        // Hash IDs
        const userIDHash = (0, hash_1.hashUserID)(userID, salt);
        const { fullHash: videoIDHash } = (0, hash_1.hashVideoID)(videoID);
        // Check if user is banned
        const banned = db.prepare('SELECT 1 FROM bannedUsers WHERE userID = ?').get(userIDHash);
        if (banned) {
            return res.status(403).json({ error: 'User is banned' });
        }
        // Check if user is VIP (gets initial vote boost)
        const vip = db.prepare('SELECT 1 FROM vipUsers WHERE userID = ?').get(userIDHash);
        const initialVotes = vip ? 2 : 0;
        // Create classification
        const uuid = (0, hash_1.generateUUID)();
        const timeSubmitted = Date.now();
        db.prepare(`
            INSERT INTO classifications (UUID, videoID, videoIDHash, userID, isAIContent, confidenceLevel, timeSubmitted, votes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuid, videoID, videoIDHash, userIDHash, isAIContent ? 1 : 0, confidenceLevel, timeSubmitted, initialVotes);
        // Update user stats
        db.prepare(`
            INSERT INTO userStats (userID, totalSubmissions)
            VALUES (?, 1)
            ON CONFLICT(userID) DO UPDATE SET totalSubmissions = totalSubmissions + 1
        `).run(userIDHash);
        res.status(200).json({
            UUID: uuid,
            videoID,
            isAIContent,
            votes: initialVotes
        });
    }
    catch (error) {
        console.error('Error posting classification:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
