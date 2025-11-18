"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getClassificationsBatch = getClassificationsBatch;
function getClassificationsBatch(req, res, db) {
    try {
        const { videoIDHashes } = req.body;
        if (!videoIDHashes || !Array.isArray(videoIDHashes) || videoIDHashes.length === 0) {
            return res.status(400).json({ error: 'videoIDHashes array is required' });
        }
        if (videoIDHashes.length > 50) {
            return res.status(400).json({ error: 'Maximum 50 video hashes per batch' });
        }
        const placeholders = videoIDHashes.map(() => '?').join(',');
        const classifications = db.prepare(`
            SELECT UUID, videoID, videoIDHash, isAIContent, confidenceLevel, votes, views, timeSubmitted, locked, hidden
            FROM classifications
            WHERE videoIDHash IN (${placeholders})
            AND hidden = 0
            ORDER BY videoIDHash, votes DESC, timeSubmitted DESC
        `).all(...videoIDHashes);
        const grouped = {};
        for (const c of classifications) {
            if (!grouped[c.videoIDHash]) {
                grouped[c.videoIDHash] = [];
            }
            grouped[c.videoIDHash].push({
                UUID: c.UUID,
                videoID: c.videoID,
                isAIContent: c.isAIContent === 1,
                confidenceLevel: c.confidenceLevel,
                votes: c.votes,
                views: c.views,
                timeSubmitted: c.timeSubmitted,
                locked: c.locked === 1
            });
        }
        const result = Object.entries(grouped).map(([videoIDHash, classifs]) => ({
            videoIDHash,
            videoID: classifs[0]?.videoID,
            classifications: classifs
        }));
        res.status(200).json(result);
    }
    catch (error) {
        console.error('Error getting batch classifications:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
