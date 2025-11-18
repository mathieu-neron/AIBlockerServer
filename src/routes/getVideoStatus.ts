import { Request, Response } from 'express';
import { DB } from '../utils/database';

export function getVideoStatus(req: Request, res: Response, db: DB) {
    try {
        const { hashPrefix } = req.params;

        if (!hashPrefix || hashPrefix.length < 4) {
            return res.status(400).json({ error: 'Hash prefix must be at least 4 characters' });
        }

        const statuses: any[] = db.prepare(`
            SELECT video_id, ai_likelihood, total_report_count, content_type_summary, last_updated
            FROM video_ai_status
            WHERE video_id_hash LIKE ? || '%'
            LIMIT 100
        `).all(hashPrefix);

        if (statuses.length === 0) {
            return res.status(404).json([]);
        }

        const result = statuses.map(s => ({
            videoId: s.video_id,
            aiLikelihood: s.ai_likelihood,
            totalReports: s.total_report_count,
            contentTypeSummary: s.content_type_summary ? JSON.parse(s.content_type_summary) : {},
            lastUpdated: s.last_updated
        }));

        res.status(200).json(result);

    } catch (error) {
        console.error('Error getting video status:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
