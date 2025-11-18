"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getVideoBatch = getVideoBatch;
function getVideoBatch(req, res, db) {
    try {
        const { videoHashPrefixes } = req.body;
        if (!videoHashPrefixes || !Array.isArray(videoHashPrefixes)) {
            return res.status(400).json({ error: 'videoHashPrefixes must be an array' });
        }
        if (videoHashPrefixes.length === 0) {
            return res.status(400).json({ error: 'videoHashPrefixes cannot be empty' });
        }
        if (videoHashPrefixes.length > 100) {
            return res.status(400).json({ error: 'videoHashPrefixes cannot exceed 100 items' });
        }
        // Validate all prefixes
        for (const prefix of videoHashPrefixes) {
            if (!prefix || prefix.length < 4) {
                return res.status(400).json({ error: 'Each hash prefix must be at least 4 characters' });
            }
        }
        const results = [];
        for (const hashPrefix of videoHashPrefixes) {
            const statuses = db.prepare(`
                SELECT video_id, video_id_hash, ai_likelihood, total_report_count
                FROM video_ai_status
                WHERE video_id_hash LIKE ? || '%'
                LIMIT 10
            `).all(hashPrefix);
            for (const status of statuses) {
                results.push({
                    videoHashPrefix: hashPrefix,
                    videoId: status.video_id,
                    videoIdHash: status.video_id_hash,
                    aiLikelihood: status.ai_likelihood,
                    totalReports: status.total_report_count
                });
            }
        }
        res.status(200).json({
            videos: results
        });
    }
    catch (error) {
        console.error('Error getting batch videos:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
