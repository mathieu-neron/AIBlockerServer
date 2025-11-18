import { Request, Response } from 'express';
import { DB } from '../utils/database';
import { hashVideoID, hashUserID, hashIP, generatePrefixedId } from '../utils/hash';

interface ReportRequest {
    videoID: string;
    userID: string;
    contentType: string;
    confidenceLevel?: number;
    notes?: string;
}

const VALID_CONTENT_TYPES = [
    'thumbnail',
    'narration',
    'script',
    'video',
    'background_music',
    'voice_clone',
    'deepfake',
    'effects'
];

class VersionMismatchError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'VERSION_MISMATCH';
    }
}

async function withOptimisticLock<T>(
    operation: () => T,
    maxRetries: number = 3
): Promise<T> {
    let retries = 0;

    while (retries < maxRetries) {
        try {
            return operation();
        } catch (error: any) {
            if (error.name === 'VERSION_MISMATCH' && retries < maxRetries - 1) {
                retries++;
                await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 100));
                continue;
            }
            throw error;
        }
    }

    throw new Error('Max retries exceeded for optimistic lock');
}

export function postReport(req: Request, res: Response, db: DB, salt: string) {
    const clientIP = req.ip || req.socket.remoteAddress || 'unknown';

    withOptimisticLock(() => {
        const { videoID, userID, contentType, confidenceLevel = 50, notes }: ReportRequest = req.body;

        // Validate
        if (!videoID || !userID) {
            res.status(400).json({ error: 'videoID and userID are required' });
            return;
        }

        if (userID.length < 30) {
            res.status(400).json({ error: 'userID must be at least 30 characters' });
            return;
        }

        if (!contentType || !VALID_CONTENT_TYPES.includes(contentType)) {
            res.status(400).json({
                error: 'Invalid contentType',
                validTypes: VALID_CONTENT_TYPES
            });
            return;
        }

        if (confidenceLevel < 0 || confidenceLevel > 100) {
            res.status(400).json({ error: 'confidenceLevel must be between 0 and 100' });
            return;
        }

        if (notes && notes.length > 255) {
            res.status(400).json({ error: 'notes must be 255 characters or less' });
            return;
        }

        // Hash IDs
        const userIDHash = hashUserID(userID, salt);
        const { fullHash: videoIDHash } = hashVideoID(videoID);
        const hashedIP = hashIP(clientIP);

        // Check if user is banned
        const banned = db.prepare('SELECT 1 FROM banned_user WHERE user_id = ?').get(userIDHash);
        if (banned) {
            res.status(403).json({ error: 'User is banned' });
            return;
        }

        // Begin transaction
        db.prepare('BEGIN IMMEDIATE').run();

        try {
            // 1. Insert the report
            const reportId = generatePrefixedId('air');
            const timeSubmitted = Date.now();

            db.prepare(`
                INSERT INTO ai_report
                (ai_report_id, video_id, video_id_hash, user_id, content_type,
                 confidence_level, notes, time_submitted, locked, hidden, shadow_hidden)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0)
            `).run(reportId, videoID, videoIDHash, userIDHash, contentType,
                   confidenceLevel, notes || null, timeSubmitted);

            // 2. Insert vote aggregate row
            db.prepare(`
                INSERT INTO ai_report_vote (ai_report_id, upvote_count, downvote_count, locked, removed, version)
                VALUES (?, 0, 0, 0, 0, 1)
            `).run(reportId);

            // 3. Update user stats with optimistic lock
            const userStat: any = db.prepare(`
                SELECT user_stat_id, total_report_count, version
                FROM user_stat
                WHERE user_id = ?
            `).get(userIDHash);

            if (!userStat) {
                // Create new user stat
                const userStatId = generatePrefixedId('usr');
                db.prepare(`
                    INSERT INTO user_stat (user_stat_id, user_id, user_name, total_report_count,
                                           total_vote_received_count, reputation, version)
                    VALUES (?, ?, NULL, 1, 0, 0, 1)
                `).run(userStatId, userIDHash);
            } else {
                const result = db.prepare(`
                    UPDATE user_stat
                    SET total_report_count = ?,
                        version = version + 1
                    WHERE user_stat_id = ? AND version = ?
                `).run(userStat.total_report_count + 1, userStat.user_stat_id, userStat.version);

                if (result.changes === 0) {
                    throw new VersionMismatchError('User stat was modified by another transaction');
                }
            }

            // 4. Upsert video_ai_status with optimistic lock
            const videoStatus: any = db.prepare(`
                SELECT video_ai_status_id, total_report_count, version
                FROM video_ai_status
                WHERE video_id = ?
            `).get(videoID);

            if (!videoStatus) {
                // Create new video status
                const statusId = generatePrefixedId('vid');
                db.prepare(`
                    INSERT INTO video_ai_status
                    (video_ai_status_id, video_id, video_id_hash, total_report_count,
                     ai_likelihood, content_type_summary, last_updated, version)
                    VALUES (?, ?, ?, 1, 'low', '{}', ?, 1)
                `).run(statusId, videoID, videoIDHash, timeSubmitted);
            } else {
                const result = db.prepare(`
                    UPDATE video_ai_status
                    SET total_report_count = ?,
                        last_updated = ?,
                        version = version + 1
                    WHERE video_ai_status_id = ? AND version = ?
                `).run(videoStatus.total_report_count + 1, timeSubmitted,
                       videoStatus.video_ai_status_id, videoStatus.version);

                if (result.changes === 0) {
                    throw new VersionMismatchError('Video status was modified by another transaction');
                }
            }

            db.prepare('COMMIT').run();

            // Trigger async recalculation (outside transaction)
            setImmediate(() => recalculateAILikelihood(db, videoID));

            res.status(200).json({
                reportId,
                videoID,
                contentType,
                confidenceLevel,
                timeSubmitted
            });

        } catch (error: any) {
            db.prepare('ROLLBACK').run();
            throw error;
        }
    }).catch((error) => {
        console.error('Error posting report:', error);
        res.status(500).json({ error: 'Internal server error' });
    });
}

// Recalculate AI likelihood for a video
function recalculateAILikelihood(db: DB, videoID: string) {
    withOptimisticLock(() => {
        const videoStatus: any = db.prepare(`
            SELECT video_ai_status_id, version
            FROM video_ai_status
            WHERE video_id = ?
        `).get(videoID);

        if (!videoStatus) return;

        // Get all reports and calculate
        const reports: any[] = db.prepare(`
            SELECT r.*, v.upvote_count, v.downvote_count, u.reputation,
                   (SELECT COUNT(*) FROM vip_user WHERE user_id = r.user_id) as is_vip
            FROM ai_report r
            JOIN ai_report_vote v ON r.ai_report_id = v.ai_report_id
            JOIN user_stat u ON r.user_id = u.user_id
            WHERE r.video_id = ? AND r.hidden = 0
        `).all(videoID);

        const { likelihood, contentTypeSummary } = calculateLikelihood(reports);

        db.prepare('BEGIN IMMEDIATE').run();
        try {
            const result = db.prepare(`
                UPDATE video_ai_status
                SET ai_likelihood = ?,
                    content_type_summary = ?,
                    last_updated = ?,
                    version = version + 1
                WHERE video_ai_status_id = ? AND version = ?
            `).run(likelihood, JSON.stringify(contentTypeSummary), Date.now(),
                   videoStatus.video_ai_status_id, videoStatus.version);

            if (result.changes === 0) {
                throw new VersionMismatchError('Video status was modified, recalculating...');
            }

            db.prepare('COMMIT').run();
        } catch (error) {
            db.prepare('ROLLBACK').run();
            throw error;
        }
    }).catch((error) => {
        console.error('Error recalculating AI likelihood:', error);
    });
}

function calculateLikelihood(reports: any[]): { likelihood: string; contentTypeSummary: any } {
    // Filter valid reports
    const validReports = reports.filter((r: any) => {
        const total = r.upvote_count + r.downvote_count;
        if (total === 0) return true;
        return (r.upvote_count / total) >= 0.3; // 30% threshold
    });

    if (validReports.length === 0) {
        return { likelihood: 'low', contentTypeSummary: {} };
    }

    // Calculate weighted score
    let totalScore = 0;
    for (const report of validReports) {
        const voteWeight = 1 + (report.upvote_count * 0.1);
        const vipWeight = report.is_vip ? 3 : 1;
        const repWeight = 1 + (report.reputation / 200);
        const confidenceWeight = report.confidence_level / 100;

        totalScore += voteWeight * vipWeight * repWeight * confidenceWeight;
    }

    const uniqueReporters = new Set(validReports.map((r: any) => r.user_id)).size;
    const avgScore = totalScore / validReports.length;

    // Determine likelihood
    let likelihood = 'low';
    if (uniqueReporters >= 10 || avgScore > 8) {
        likelihood = 'very_high';
    } else if (uniqueReporters >= 6 || avgScore > 5) {
        likelihood = 'high';
    } else if (uniqueReporters >= 3 || avgScore > 3) {
        likelihood = 'medium';
    }

    // Content type summary
    const contentTypeSummary: any = {};
    validReports.forEach((r: any) => {
        contentTypeSummary[r.content_type] = (contentTypeSummary[r.content_type] || 0) + 1;
    });

    return { likelihood, contentTypeSummary };
}
