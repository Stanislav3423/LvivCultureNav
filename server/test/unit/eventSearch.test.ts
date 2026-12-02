import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventFull } from '@lcn/shared';
import { keywordSearch } from '../../src/domain/keywordSearch.ts';
import { createClaudeSearch, keywordOnlySearch } from '../../src/services/eventSearch.ts';
import { createRateLimiter } from '../../src/services/throttle.ts';

function event(id: number, startsAt: string, uk: string[], en?: string[]): EventFull {
  const tr = ([title, category, venue, description = '']: string[]) => ({
    title,
    category,
    venue,
    description,
  });
  return {
    id,
    startsAt,
    lat: 49.84,
    lng: 24.03,
    mediaUrl: null,
    source: 'admin',
    translations: { uk: tr(uk), ...(en && { en: tr(en) }) },
  };
}

const catalog: EventFull[] = [
  event(
    1,
    '2026-12-02T19:00',
    ['Джаз у підвалі', 'Концерт', 'Клуб «Купол»', 'Вечір живої музики'],
    ['Jazz in the cellar', 'Concert', 'Kupol club'],
  ),
  event(2, '2026-12-05T11:00', ['Казкова вистава', 'Театр', 'Театр ляльок', 'Для дітей від 4 років']),
  event(
    3,
    '2026-12-06T18:00',
    ['Травіата', 'Опера', 'Львівська опера'],
    ['La Traviata', 'Opera', 'Lviv Opera'],
  ),
];

describe('пошук подій за словами — запасний варіант без ШІ', () => {
  it('шукає за словами в усіх мовах і полях, з урахуванням закінчень', () => {
    expect(keywordSearch('jazz', catalog)).toEqual([1]);
    expect(keywordSearch('ДЛЯ ДІТЕЙ', catalog)).toEqual([2]);
    expect(keywordSearch('квитки в оперу', catalog)).toEqual([3]); // «оперу» → «опера»
    expect(keywordSearch('концерти та театри', catalog)).toEqual([1, 2]);
  });

  it('ігнорує короткі слова і повертає порожній список, якщо нічого не знайдено', () => {
    expect(keywordSearch('в і на', catalog)).toEqual([]);
    expect(keywordSearch('футбол', catalog)).toEqual([]);
    expect(keywordSearch('', catalog)).toEqual([]);
  });

  it('keywordOnlySearch позначає результат режимом keywords', async () => {
    expect(await keywordOnlySearch.search('опера', catalog)).toEqual({ mode: 'keywords', ids: [3] });
  });
});

describe('обмеження частоти запитів до ШІ', () => {
  it('дозволяє не більше max запитів за вікно, потім знову пропускає', () => {
    let time = 0;
    const allow = createRateLimiter(2, 60_000, () => time);
    expect([allow(), allow(), allow()]).toEqual([true, true, false]);
    time = 60_001;
    expect(allow()).toBe(true);
  });
});

/** Відповідь Messages API з текстом, який повернула модель */
function claudeReply(text: string, stopReason = 'end_turn') {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup(reply: () => Response | Promise<Response>, maxPerMinute = 30) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => reply());
  const search = createClaudeSearch({
    apiKey: 'test-key',
    fetch,
    timeoutMs: 1000,
    maxPerMinute,
    now: () => new Date('2026-12-02T15:30:00Z'), // 17:30 за київським часом
  });
  return { fetch, search };
}

describe('пошук звичайною мовою через Claude API', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('надсилає моделі запит туриста, події й поточний час і повертає знайдені id', async () => {
    const { fetch, search } = setup(() => json(claudeReply('{"ids":[1]}')));

    expect(await search.search('щось послухати сьогодні ввечері', catalog)).toEqual({ mode: 'ai', ids: [1] });

    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer test-key');
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('claude-haiku-5-5');
    expect(body.output_config.format.type).toBe('json_schema');
    const prompt = body.messages[0].content as string;
    expect(prompt).toContain('щось послухати сьогодні ввечері');
    expect(prompt).toContain('2026-12-02 17:30');
    expect(prompt).toContain('"Jazz in the cellar"');
  });

  it('відкидає id, яких немає в каталозі, і дублікати', async () => {
    const { search } = setup(() => json(claudeReply('{"ids":[3,99,3,1]}')));
    expect(await search.search('опера або джаз', catalog)).toEqual({ mode: 'ai', ids: [3, 1] });
  });

  it('кешує відповідь на однаковий запит', async () => {
    const { fetch, search } = setup(() => json(claudeReply('{"ids":[2]}')));
    await search.search('Для дітей', catalog);
    expect(await search.search('  для   дітей ', catalog)).toEqual({ mode: 'ai', ids: [2] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['помилка API', () => json({ type: 'error', error: { type: 'api_error', message: 'boom' } }, 500)],
    ['мережа недоступна', () => Promise.reject(new TypeError('fetch failed'))],
    ['відмова моделі', () => json(claudeReply('', 'refusal'))],
    ['невалідний JSON', () => json(claudeReply('не JSON'))],
  ])('при збої (%s) переходить на пошук за словами', async (_case, reply) => {
    const { search } = setup(reply);
    expect(await search.search('опера', catalog)).toEqual({ mode: 'keywords', ids: [3] });
    expect(console.warn).toHaveBeenCalled();
  });

  it('після ліміту запитів за хвилину шукає за словами, не звертаючись до ШІ', async () => {
    const { fetch, search } = setup(() => json(claudeReply('{"ids":[1]}')), 1);
    await search.search('джаз', catalog);
    expect(await search.search('опера', catalog)).toEqual({ mode: 'keywords', ids: [3] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
