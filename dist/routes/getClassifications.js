"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getClassificationsByHash = getClassificationsByHash;
function getClassificationsByHash(req, res, db) {
    try {
        const { hashPrefix } = req.params;
        if (!hashPrefix || hashPrefix.length < 4) {
            return res.status(400).json({ error: 'Hash prefix must be at least 4 characters' });
        }
        const classifications = db.prepare(`
            SELECT UUID, videoID, videoIDHash, isAIContent, confidenceLevel, votes, views, timeSubmitted, locked, hidden
            FROM classifications
            WHERE videoIDHash LIKE ? || '%'
            AND hidden = 0
            ORDER BY votes DESC, timeSubmitted DESC
            LIMIT 100
        `).all(hashPrefix);
        if (classifications.length === 0) {
            return res.status(404).json([]);
        }
        const grouped = {};
        for (const c of classifications) {
            if (!grouped[c.videoID]) {
                grouped[c.videoID] = [];
            }
            grouped[c.videoID].push({
                UUID: c.UUID,
                videoIDHash: c.videoIDHash,
                isAIContent: c.isAIContent === 1,
                confidenceLevel: c.confidenceLevel,
                votes: c.votes,
                views: c.views,
                timeSubmitted: c.timeSubmitted,
                locked: c.locked === 1
            });
        }
        const result = Object.entries(grouped).map(([videoID, classifs]) => ({
            videoID,
            classifications: classifs
        }));
        res.status(200).json(result);
    }
    catch (error) {
        console.error('Error getting classifications:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
