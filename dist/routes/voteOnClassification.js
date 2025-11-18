"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.voteOnClassification = voteOnClassification;
const hash_1 = require("../utils/hash");
function voteOnClassification(req, res, db, salt) {
    try {
        const { UUID, userID, type } = req.body;
        // Validate
        if (!UUID || !userID) {
            return res.status(400).json({ error: 'UUID and userID are required' });
        }
        if (type !== 0 && type !== 1) {
            return res.status(400).json({ error: 'type must be 0 (downvote) or 1 (upvote)' });
        }
        const userIDHash = (0, hash_1.hashUserID)(userID, salt);
        // Check if user is banned
        const banned = db.prepare('SELECT 1 FROM bannedUsers WHERE userID = ?').get(userIDHash);
        if (banned) {
            return res.status(403).json({ error: 'User is banned' });
        }
        // Check if classification exists
        const classification = db.prepare('SELECT votes FROM classifications WHERE UUID = ?').get(UUID);
        if (!classification) {
            return res.status(404).json({ error: 'Classification not found' });
        }
        // Check if user already voted
        const existingVote = db.prepare('SELECT type FROM votes WHERE classificationUUID = ? AND userID = ?')
            .get(UUID, userIDHash);
        const voteUUID = (0, hash_1.generateUUID)();
        const timeSubmitted = Date.now();
        const voteChange = type === 1 ? 1 : -1;
        if (existingVote) {
            // Update existing vote
            const oldVoteChange = existingVote.type === 1 ? 1 : -1;
            const netChange = voteChange - oldVoteChange;
            db.prepare('UPDATE votes SET type = ?, timeSubmitted = ? WHERE classificationUUID = ? AND userID = ?')
                .run(type, timeSubmitted, UUID, userIDHash);
            db.prepare('UPDATE classifications SET votes = votes + ? WHERE UUID = ?')
                .run(netChange, UUID);
        }
        else {
            // New vote
            db.prepare('INSERT INTO votes (UUID, classificationUUID, userID, type, timeSubmitted) VALUES (?, ?, ?, ?, ?)')
                .run(voteUUID, UUID, userIDHash, type, timeSubmitted);
            db.prepare('UPDATE classifications SET votes = votes + ? WHERE UUID = ?')
                .run(voteChange, UUID);
        }
        // Get updated votes
        const updated = db.prepare('SELECT votes FROM classifications WHERE UUID = ?').get(UUID);
        res.status(200).json({
            success: true,
            votes: updated.votes
        });
    }
    catch (error) {
        console.error('Error voting on classification:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
