import { Request, Response } from 'express';
import { DB } from '../utils/database';

export function getVideoReports(req: Request, res: Response, db: DB) {
    try {
        const { hashPrefix } = req.params;
        const { contentType, limit = '50', sortBy = 'votes' } = req.query;

        if (!hashPrefix || hashPrefix.length < 4) {
            return res.status(400).json({ error: 'Hash prefix must be at least 4 characters' });
        }

        const limitNum = Math.min(parseInt(limit as string) || 50, 200);

        let query = `
            SELECT r.ai_report_id, r.video_id, r.content_type, r.confidence_level,
                   r.notes, r.time_submitted, r.locked,
                   v.upvote_count, v.downvote_count,
                   (SELECT COUNT(*) FROM vip_user WHERE user_id = r.user_id) as is_vip
            FROM ai_report r
            JOIN ai_report_vote v ON r.ai_report_id = v.ai_report_id
            WHERE r.video_id_hash LIKE ? || '%'
            AND r.hidden = 0
        `;

        const params: any[] = [hashPrefix];

        if (contentType) {
            query += ` AND r.content_type = ?`;
            params.push(contentType);
        }

        if (sortBy === 'votes') {
            query += ` ORDER BY (v.upvote_count - v.downvote_count) DESC, r.time_submitted DESC`;
        } else {
            query += ` ORDER BY r.time_submitted DESC`;
        }

        query += ` LIMIT ?`;
        params.push(limitNum);

        const reports: any[] = db.prepare(query).all(...params);

        if (reports.length === 0) {
            return res.status(404).json({ reports: [] });
        }

        // Group by video ID
        const grouped: any = {};
        for (const r of reports) {
            if (!grouped[r.video_id]) {
                grouped[r.video_id] = {
                    videoId: r.video_id,
                    reports: []
                };
            }

            grouped[r.video_id].reports.push({
                reportId: r.ai_report_id,
                contentType: r.content_type,
                confidenceLevel: r.confidence_level,
                notes: r.notes,
                timeSubmitted: r.time_submitted,
                upvoteCount: r.upvote_count,
                downvoteCount: r.downvote_count,
                isVipUser: r.is_vip === 1,
                locked: r.locked === 1
            });
        }

        const result = Object.values(grouped);

        res.status(200).json(result.length === 1 ? result[0] : result);

    } catch (error) {
        console.error('Error getting video reports:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

export function getVideoReportsSummary(req: Request, res: Response, db: DB) {
    try {
        const { hashPrefix } = req.params;

        if (!hashPrefix || hashPrefix.length < 4) {
            return res.status(400).json({ error: 'Hash prefix must be at least 4 characters' });
        }

        // Get video status
        const status: any = db.prepare(`
            SELECT video_id, ai_likelihood, total_report_count, content_type_summary
            FROM video_ai_status
            WHERE video_id_hash LIKE ? || '%'
            LIMIT 1
        `).get(hashPrefix);

        if (!status) {
            return res.status(404).json({ error: 'Video not found' });
        }

        // Get aggregated stats per content type
        const contentTypeStats: any[] = db.prepare(`
            SELECT r.content_type,
                   COUNT(*) as report_count,
                   AVG(r.confidence_level) as avg_confidence,
                   SUM(v.upvote_count) as total_upvotes,
                   SUM(v.downvote_count) as total_downvotes
            FROM ai_report r
            JOIN ai_report_vote v ON r.ai_report_id = v.ai_report_id
            WHERE r.video_id = ? AND r.hidden = 0
            GROUP BY r.content_type
            ORDER BY report_count DESC
        `).all(status.video_id);

        const contentTypes = contentTypeStats.map(ct => ({
            type: ct.content_type,
            reportCount: ct.report_count,
            avgConfidence: Math.round(ct.avg_confidence),
            upvoteCount: ct.total_upvotes,
            downvoteCount: ct.total_downvotes
        }));

        res.status(200).json({
            videoId: status.video_id,
            aiLikelihood: status.ai_likelihood,
            totalReports: status.total_report_count,
            contentTypes
        });

    } catch (error) {
        console.error('Error getting video reports summary:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}
