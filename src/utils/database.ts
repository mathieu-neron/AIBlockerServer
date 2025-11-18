import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';

export class DB {
    private db: Database.Database;

    constructor(dbPath: string) {
        const dbDir = path.dirname(dbPath);
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
        }

        this.db = new Database(dbPath);
        this.db.pragma('journal_mode = WAL');
        this.initDatabase();
    }

    private initDatabase() {
        const schemaPath = path.join(__dirname, '../../databases/_init.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        this.db.exec(schema);
    }

    prepare(query: string) {
        return this.db.prepare(query);
    }

    close() {
        this.db.close();
    }
}