import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApp } from './api/app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './repo/db.ts';
import { createEventsRepo } from './repo/eventsRepo.ts';
import { seedIfEmpty } from './seed/seed.ts';
import { SEARCH_MODEL, createClaudeSearch, keywordOnlySearch } from './services/eventSearch.ts';
import { createOsrmRouting } from './services/routing.ts';

const config = loadConfig();
const db = openDb(config.dbFile);
const repo = createEventsRepo(db);

const seeded = seedIfEmpty(repo);
if (seeded) console.info(`Empty database — seeded ${seeded} demo events`);

const routing = createOsrmRouting({
  baseUrl: config.osrmUrl,
  userAgent: config.osrmUserAgent,
  minIntervalMs: 1000,
});

// Пошук звичайною мовою: з ключем ANTHROPIC_API_KEY — через Claude, без нього — за словами
const search = config.anthropicApiKey
  ? createClaudeSearch({ apiKey: config.anthropicApiKey })
  : keywordOnlySearch;
console.info(
  config.anthropicApiKey
    ? `AI search enabled (${SEARCH_MODEL})`
    : 'ANTHROPIC_API_KEY is not set, terminal search uses keywords only',
);

const app = createApp({
  repo,
  routing,
  search,
  adminKey: config.adminKey,
  partnerKeys: config.partnerKeys,
});

// Зібраний клієнт (npm run build) роздається тим самим сервером
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(config.clientDist, 'index.html'));
  });
}

app.listen(config.port, () => {
  console.info(`LvivCultureNav server: http://localhost:${config.port}`);
});
