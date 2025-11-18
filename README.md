# AIBlockerServer

✅ **SERVER IS RUNNING!**

Simple Node.js/TypeScript server for crowdsourcing AI content classifications on YouTube videos. Similar architecture to SponsorBlockServer with SQLite for easy MVP deployment.

## ✨ Current Status

**The server is UP and RUNNING on `http://localhost:8080`**

✅ Health check working
✅ Submit classifications
✅ Query by hash prefix
✅ Batch queries (N+1 prevention)
✅ Voting system
✅ SQLite database

## 🚀 Quick Start

```bash
# Install dependencies (already done)
npm install

# Start development server
npm run dev

# Server runs on http://localhost:8080
```

## 📡 API Endpoints

### Health Check
```bash
curl http://localhost:8080/api/health
# {"status":"ok","timestamp":1234567890}
```

### Submit Classification
```bash
curl -X POST http://localhost:8080/api/classifications \
  -H "Content-Type: application/json" \
  -d '{
    "videoID": "dQw4w9WgXcQ",
    "userID": "your-random-32-character-user-id-here",
    "isAIContent": true,
    "confidenceLevel": 90
  }'
```

### Query by Hash Prefix
```bash
# Hash the video ID locally first
VIDEO_HASH=$(echo -n "dQw4w9WgXcQ" | sha256sum | cut -c1-5)

# Query by prefix (privacy-preserving)
curl "http://localhost:8080/api/classifications/$VIDEO_HASH"
```

### Batch Query (Feed Filtering)
```bash
curl -X POST http://localhost:8080/api/classifications/batch \
  -H "Content-Type: application/json" \
  -d '{
    "videoIDHashes": [
      "5f6b0b4e201f2a7e66927abb5cadeec81624dcc8efe6644b78aa182213f653a2",
      "abc123...",
      "def456..."
    ]
  }'
```

**Single query for multiple videos - prevents N+1 problem!**

### Vote on Classification
```bash
curl -X POST http://localhost:8080/api/vote \
  -H "Content-Type: application/json" \
  -d '{
    "UUID": "classification-uuid-here",
    "userID": "your-user-id",
    "type": 1
  }'
# type: 1 = upvote, 0 = downvote
```

## 🗄️ Database

SQLite database at `./databases/aiblock.db`

Tables:
- `classifications` - User reports of AI/human content
- `votes` - Votes on classifications
- `userStats` - User statistics
- `vipUsers` - Trusted contributors
- `bannedUsers` - Blocked users

## 🔧 Project Structure

```
AIBlockerServer/
├── src/
│   ├── index.ts                    # Main server
│   ├── routes/
│   │   ├── postClassification.ts   # Submit classifications
│   │   ├── getClassifications.ts   # Query by hash prefix
│   │   ├── getClassificationsBatch.ts # Batch query (N+1 prevention)
│   │   └── voteOnClassification.ts # Voting system
│   └── utils/
│       ├── database.ts             # SQLite wrapper
│       └── hash.ts                 # SHA256 hashing
├── databases/
│   ├── _init.sql                   # Database schema
│   └── aiblock.db                  # SQLite database
└── package.json
```

## 🔐 Privacy

- Video IDs hashed with SHA256
- User IDs hashed with salt
- Only hash prefixes sent to server (5 chars)
- User IDs must be 30+ characters

## 🎯 Features

### N+1 Query Prevention
Batch endpoint fetches multiple videos in ONE query:
```typescript
// ❌ Bad: N queries for N videos
for (const video of videos) {
  const data = await getClassifications(video);
}

// ✅ Good: 1 query for N videos
const allData = await getClassificationsBatch(videos);
```

### VIP System
- VIP users get initial vote boost (+2)
- Add VIPs manually in database:
```sql
INSERT INTO vipUsers (userID) VALUES ('hashed-user-id');
```

### Ban System
```sql
INSERT INTO bannedUsers (userID, reason) VALUES ('hashed-user-id', 'spam');
```

## 📝 Scripts

```bash
npm run dev      # Development with hot reload
npm run build    # Compile TypeScript
npm start        # Run compiled code
```

## 🧪 Testing

Already tested and working:
- ✅ Health endpoint
- ✅ Submit classification for "dQw4w9WgXcQ" (Rick Astley)
- ✅ Query by hash prefix
- ✅ Batch query

## 🔜 Next Steps

1. **Build the Chrome extension** to use this API
2. Add rate limiting (simple in-memory counter)
3. Add aggregated/consensus endpoint
4. Add user stats endpoint
5. Deploy to production

## 🚢 Deployment

The server is ready to deploy! Just:
1. Set `SALT` environment variable
2. Run `npm start`
3. Configure reverse proxy (nginx) for HTTPS

## 📊 Example Data

Current database has 1 classification:
- Video: `dQw4w9WgXcQ` (Rick Astley - Never Gonna Give You Up)
- Classification: AI Content (90% confidence)
- Votes: 0

## License

ISC