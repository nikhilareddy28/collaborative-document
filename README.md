# Collaborative Document Store

Production-ready collaborative wiki backend using Express and MongoDB.

This project demonstrates:
- Optimistic Concurrency Control (OCC) for conflict-safe edits.
- Schema evolution with lazy read-time transformation and background migration.
- Full-text search with relevance scoring.
- Aggregation pipelines for analytics.
- Dockerized runtime with persistent MongoDB storage.

## Features

- Collaborative-safe editing with Optimistic Concurrency Control and `409 Conflict` protection.
- Revision tracking with capped history (latest 20 revisions per document).
- Rich document model including metadata, tags, revision events, and computed word count.
- Slug-based document identity for URL-friendly and unique lookups.
- Full-text search over title/content with MongoDB text scores for relevance sorting.
- Combined search filters (`q` + all required tags) for targeted discovery.
- Analytics endpoints for most-edited documents and tag co-occurrence insights.
- First-run bootstrap seeding from XML source with large sample dataset generation.
- Built-in schema evolution strategy:
  - Lazy transform on reads for backward compatibility.
  - Batch `bulkWrite` migration script for gradual background upgrades.
- Production-friendly containerized deployment with health checks and persistent Mongo volume.
- Automated contract verification script covering data, API, OCC, search, analytics, and migration behavior.

## Tech Stack

- Node.js 20
- Express 5
- MongoDB 7
- Docker + Docker Compose

## Project Structure

```text
.
├─ data/
│  └─ wikipedia_stub.xml
├─ scripts/
│  ├─ migrate_author_schema.js
│  └─ verify_contracts.js
├─ src/
│  ├─ app.js
│  ├─ index.js
│  ├─ config/
│  │  └─ env.js
│  ├─ db/
│  │  └─ mongo.js
│  ├─ utils/
│  │  └─ document.js
│  ├─ seed/
│  │  └─ seedDatabase.js
│  ├─ controllers/
│  │  ├─ documentsController.js
│  │  ├─ searchController.js
│  │  └─ analyticsController.js
│  └─ routes/
│     ├─ index.js
│     ├─ documents.js
│     ├─ search.js
│     └─ analytics.js
├─ docker-compose.yml
├─ Dockerfile
├─ package.json
└─ .env.example
```

## Environment Variables

Defined in `.env.example`:

- `PORT` (default `3000`)
- `MONGO_URI` (default `mongodb://mongo:27017`)
- `DATABASE_NAME` (default `collaborative_wiki`)
- `SEED_COUNT` (default `10000`, minimum enforced `1000`)
- `MIGRATION_BATCH_SIZE` (default `1000`)

## Run Locally (Docker)

1. Optional: copy `.env.example` to `.env` and customize values.
2. Start services:

```bash
docker compose up -d --build
```

3. Check health:

```bash
docker compose ps
curl http://localhost:3000/health
```

API base URL: `http://localhost:3000`

## Data Model

The primary collection is `documents` with this shape:

```json
{
  "slug": "unique-url-slug",
  "title": "Document title",
  "content": "Markdown or text content",
  "version": 1,
  "tags": ["mongodb", "guide"],
  "metadata": {
    "author": {
      "id": "user-123",
      "name": "Jane Doe",
      "email": "jane@example.com"
    },
    "createdAt": "ISODate",
    "updatedAt": "ISODate",
    "wordCount": 123
  },
  "revision_history": [
    {
      "version": 1,
      "updatedAt": "ISODate",
      "authorId": "user-123",
      "contentDiff": "Initial creation"
    }
  ]
}
```

Indexes created automatically on first run:
- Unique index on `slug`.
- Text index on `title` and `content`.

## API Endpoints

### POST /api/documents

Create a document.

Request:

```json
{
  "title": "My Doc",
  "content": "Hello mongo wiki",
  "tags": ["mongodb", "guide"],
  "authorName": "Jane",
  "authorEmail": "jane@example.com"
}
```

Response: `201 Created` with created document and `version: 1`.

### GET /api/documents/:slug

Fetch one document by slug.

- `200 OK` when found.
- `404 Not Found` when missing.

Also performs lazy schema upgrade for legacy author format:

```json
"metadata": { "author": "Old Name" }
```

is returned as:

```json
"metadata": { "author": { "id": null, "name": "Old Name", "email": null } }
```

### PUT /api/documents/:slug

Update document with OCC.

Request must include client-side `version`:

```json
{
  "title": "Updated title",
  "content": "Updated content",
  "tags": ["mongodb", "guide"],
  "version": 5
}
```

- `200 OK` if version matches current DB version.
- `409 Conflict` if stale version is sent; response includes latest document.

Revision history is capped to the latest 20 entries.

### DELETE /api/documents/:slug

Delete by slug.

- `204 No Content` when deleted.
- `404 Not Found` when missing.

### GET /api/search?q=<term>&tags=<tag1>,<tag2>

Full-text search on `title` and `content`, sorted by text relevance score.

- `q` is required.
- `tags` is optional; when provided, all specified tags must be present.

### GET /api/analytics/most-edited

Returns top 10 by revision count.

### GET /api/analytics/tag-cooccurrence

Returns tag-pair co-occurrence frequencies.

## Seeding Behavior

At API startup, the seed process runs if `documents` is empty.

- Loads `data/wikipedia_stub.xml`.
- Inserts up to `SEED_COUNT` documents (minimum 1000).
- Intentionally writes ~10% documents with legacy author string schema for migration testing.

## Migration Script

Background migration script:

```bash
npm run migrate:author
```

It:
- Finds documents where `metadata.author` is a string.
- Processes in batches (`MIGRATION_BATCH_SIZE`).
- Uses `bulkWrite` for efficient updates.
- Logs progress and totals.

## Verification

Automated contract verification script:

```bash
node scripts/verify_contracts.js
```

The script validates:
- Seed count and indexes.
- CRUD endpoints.
- OCC success and conflict behavior.
- Full-text search and tag filtering.
- Analytics endpoints.
- Lazy schema upgrade on read.

Expected final output:

```text
ALL CONTRACT CHECKS PASSED
```

## Troubleshooting

- If Docker is not running, start Docker Desktop first.
- If PowerShell blocks npm scripts, use:

```powershell
npm.cmd run migrate:author
```

- To reset and reseed from scratch:

```bash
docker compose down -v
docker compose up -d --build
```
