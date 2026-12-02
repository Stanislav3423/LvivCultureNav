import { Router } from 'express';
import { SEARCH_MAX_LENGTH } from '@lcn/shared';
import type { EventsRepo } from '../repo/eventsRepo.ts';
import type { EventSearch } from '../services/eventSearch.ts';
import { sendError } from './http.ts';

/** GET /api/search?q=щось для дітей — пошук подій звичайною мовою (ШІ або за словами) */
export function searchRouter(repo: EventsRepo, search: EventSearch) {
  const router = Router();

  router.get('/', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > SEARCH_MAX_LENGTH) {
      return sendError(res, 400, `Parameter q must be 1–${SEARCH_MAX_LENGTH} characters`);
    }
    res.json(await search.search(q, repo.list()));
  });

  return router;
}
