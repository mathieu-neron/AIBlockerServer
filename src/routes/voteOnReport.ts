import { Request, Response } from 'express';
import { DB } from '../utils/database';
import { hashUserID, hashIP, generatePrefixedId } from '../utils/hash';

interface VoteRequest {
    userID: string;
    type: number; // 1 = upvote, 0 = downvote
}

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

export function voteOnReport(req: Request, res: Response, db: DB, salt: string) {
    const { reportId } = req.params;
    const clientIP = req.ip || req.socket.remoteAddress || 'unknown';

    withOptimisticLock(() => {
        const { userID, type }: VoteRequest = req.body;

        // Validate
        if (!reportId || !userID) {
            res.status(400).json({ error: 'reportId and userID are required' });
            return;
        }

        if (type !== 0 && type !== 1) {
            res.status(400).json({ error: 'type must be 0 (downvote) or 1 (upvote)' });
            return;
        }

        const userIDHash = hashUserID(userID, salt);
        const hashedIP = hashIP(clientIP);

        // Check if user is banned
        const banned = db.prepare('SELECT 1 FROM banned_user WHERE user_id = ?').get(userIDHash);
        if (banned) {
            res.status(403).json({ error: 'User is banned' });
            return;
        }

        // Check if report exists
        const report: any = db.prepare('SELECT user_id, video_id FROM ai_report WHERE ai_report_id = ?').get(reportId);
        if (!report) {
            res.status(404).json({ error: 'Report not found' });
            return;
        }

        // Check if user already voted
        const existingVote: any = db.prepare('SELECT type FROM vote WHERE ai_report_id = ? AND user_id = ?')
            .get(reportId, userIDHash);

        db.prepare('BEGIN IMMEDIATE').run();

        try {
            const voteId = generatePrefixedId('vot');
            const timeSubmitted = Date.now();

            if (existingVote) {
                // User is changing their vote
                if (existingVote.type === type) {
                    db.prepare('ROLLBACK').run();
                    res.status(400).json({ error: 'You already voted this way' });
                    return;
                }

                // Update existing vote
                db.prepare('UPDATE vote SET type = ?, time_submitted = ? WHERE ai_report_id = ? AND user_id = ?')
                    .run(type, timeSubmitted, reportId, userIDHash);

                // Update vote counts with optimistic lock
                const voteAggregate: any = db.prepare(`
                    SELECT upvote_count, downvote_count, version
                    FROM ai_report_vote
                    WHERE ai_report_id = ?
                `).get(reportId);

                if (!voteAggregate) {
                    throw new Error('Vote aggregate not found');
                }

                let newUpvotes = voteAggregate.upvote_count;
                let newDownvotes = voteAggregate.downvote_count;

                // Remove old vote, add new vote
                if (existingVote.type === 1) {
                    newUpvotes--;
                    newDownvotes++;
                } else {
                    newDownvotes--;
                    newUpvotes++;
                }

                const result = db.prepare(`
                    UPDATE ai_report_vote
                    SET upvote_count = ?,
                        downvote_count = ?,
                        version = version + 1
                    WHERE ai_report_id = ? AND version = ?
                `).run(newUpvotes, newDownvotes, reportId, voteAggregate.version);

                if (result.changes === 0) {
                    throw new VersionMismatchError('Vote aggregate was modified by another transaction');
                }

            } else {
                // New vote
                db.prepare(`
                    INSERT INTO vote (vote_id, ai_report_id, user_id, hashed_ip, type, time_submitted)
                    VALUES (?, ?, ?, ?, ?, ?)
                `).run(voteId, reportId, userIDHash, hashedIP, type, timeSubmitted);

                // Update vote counts with optimistic lock
                const voteAggregate: any = db.prepare(`
                    SELECT upvote_count, downvote_count, version
                    FROM ai_report_vote
                    WHERE ai_report_id = ?
                `).get(reportId);

                if (!voteAggregate) {
                    throw new Error('Vote aggregate not found');
                }

                const newUpvotes = type === 1 ? voteAggregate.upvote_count + 1 : voteAggregate.upvote_count;
                const newDownvotes = type === 0 ? voteAggregate.downvote_count + 1 : voteAggregate.downvote_count;

                const result = db.prepare(`
                    UPDATE ai_report_vote
                    SET upvote_count = ?,
                        downvote_count = ?,
                        version = version + 1
                    WHERE ai_report_id = ? AND version = ?
                `).run(newUpvotes, newDownvotes, reportId, voteAggregate.version);

                if (result.changes === 0) {
                    throw new VersionMismatchError('Vote aggregate was modified by another transaction');
                }
            }

            // Update reporter's reputation with optimistic lock
            const reporterStat: any = db.prepare(`
                SELECT user_stat_id, reputation, total_vote_received_count, version
                FROM user_stat
                WHERE user_id = ?
            `).get(report.user_id);

            if (reporterStat) {
                const repChange = type === 1 ? 1 : -0.5;
                const result = db.prepare(`
                    UPDATE user_stat
                    SET reputation = ?,
                        total_vote_received_count = ?,
                        version = version + 1
                    WHERE user_stat_id = ? AND version = ?
                `).run(
                    reporterStat.reputation + repChange,
                    reporterStat.total_vote_received_count + 1,
                    reporterStat.user_stat_id,
                    reporterStat.version
                );

                if (result.changes === 0) {
                    throw new VersionMismatchError('Reporter stats were modified by another transaction');
                }

                // Check if user should be promoted to VIP (reputation >= 100)
                const newReputation = reporterStat.reputation + repChange;
                if (newReputation >= 100) {
                    db.prepare(`
                        INSERT OR IGNORE INTO vip_user (user_id)
                        VALUES (?)
                    `).run(report.user_id);
                }
            }

            db.prepare('COMMIT').run();

            // Get updated counts
            const updated: any = db.prepare('SELECT upvote_count, downvote_count FROM ai_report_vote WHERE ai_report_id = ?')
                .get(reportId);

            // Trigger async recalculation
            setImmediate(() => recalculateAILikelihood(db, report.video_id));

            res.status(200).json({
                success: true,
                upvoteCount: updated.upvote_count,
                downvoteCount: updated.downvote_count
            });

        } catch (error: any) {
            db.prepare('ROLLBACK').run();

            if (error.message?.includes('UNIQUE constraint')) {
                res.status(400).json({ error: 'You already voted on this report' });
                return;
            }

            throw error;
        }
    }).catch((error) => {
        console.error('Error voting on report:', error);
        res.status(500).json({ error: 'Internal server error' });
    });
}

// Recalculate AI likelihood for a video
function recalculateAILikelihood(db: DB, videoID: string) {
    try {
        const videoStatus: any = db.prepare(`
            SELECT video_ai_status_id, version
            FROM video_ai_status
            WHERE video_id = ?
        `).get(videoID);

        if (!videoStatus) return;

        // Get all reports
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
                // Version mismatch, will retry on next vote
                db.prepare('ROLLBACK').run();
                return;
            }

            db.prepare('COMMIT').run();
        } catch (error) {
            db.prepare('ROLLBACK').run();
            throw error;
        }
    } catch (error) {
        console.error('Error recalculating AI likelihood:', error);
    }
}

function calculateLikelihood(reports: any[]): { likelihood: string; contentTypeSummary: any } {
    const validReports = reports.filter((r: any) => {
        const total = r.upvote_count + r.downvote_count;
        if (total === 0) return true;
        return (r.upvote_count / total) >= 0.3;
    });

    if (validReports.length === 0) {
        return { likelihood: 'low', contentTypeSummary: {} };
    }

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

    let likelihood = 'low';
    if (uniqueReporters >= 10 || avgScore > 8) {
        likelihood = 'very_high';
    } else if (uniqueReporters >= 6 || avgScore > 5) {
        likelihood = 'high';
    } else if (uniqueReporters >= 3 || avgScore > 3) {
        likelihood = 'medium';
    }

    const contentTypeSummary: any = {};
    validReports.forEach((r: any) => {
        contentTypeSummary[r.content_type] = (contentTypeSummary[r.content_type] || 0) + 1;
    });

    return { likelihood, contentTypeSummary };
}
