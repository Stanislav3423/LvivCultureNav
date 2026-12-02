import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { EventSearch } from '../../src/services/eventSearch.ts';
import { makeTestApp, opera, rynok } from './helpers.ts';

describe('Пошук подій звичайною мовою: GET /api/search', () => {
  it('без ключа ШІ шукає за словами серед подій з бази', async () => {
    const { app, repo } = makeTestApp();
    const operaId = repo.create(opera()).id;
    repo.create(rynok());

    const res = await request(app).get('/api/search').query({ q: 'Opera tickets' }).expect(200);
    expect(res.body).toEqual({ mode: 'keywords', ids: [operaId] });
  });

  it('передає запит і всі події сервісу пошуку з ШІ', async () => {
    const search: EventSearch = { search: vi.fn(async () => ({ mode: 'ai' as const, ids: [2] })) };
    const { app, repo } = makeTestApp(undefined, search);
    repo.create(opera());
    repo.create(rynok());

    const res = await request(app).get('/api/search').query({ q: 'щось на вихідні' }).expect(200);
    expect(res.body).toEqual({ mode: 'ai', ids: [2] });
    expect(search.search).toHaveBeenCalledWith(
      'щось на вихідні',
      expect.arrayContaining([expect.objectContaining({ id: 1 }), expect.objectContaining({ id: 2 })]),
    );
  });

  it('відхиляє порожній або задовгий запит', async () => {
    const { app } = makeTestApp();
    await request(app).get('/api/search').expect(400);
    await request(app).get('/api/search').query({ q: '   ' }).expect(400);
    const tooLong = await request(app)
      .get('/api/search')
      .query({ q: 'а'.repeat(201) })
      .expect(400);
    expect(tooLong.body.error).toMatch(/q/);
  });
});
