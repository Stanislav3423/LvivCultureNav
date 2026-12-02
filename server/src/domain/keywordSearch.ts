import type { EventFull } from '@lcn/shared';

/** Слова запиту без коротких службових («в», «на», «та»), у нижньому регістрі */
function queryWords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
}

/** Грубе відкидання закінчення, щоб «оперу», «концерти» знаходили «опера», «концерт» */
function stem(word: string): string {
  return word.length >= 5 ? word.slice(0, Math.max(3, word.length - 2)) : word;
}

function eventText(e: EventFull): string {
  return Object.values(e.translations)
    .flatMap((tr) => (tr ? [tr.title, tr.category, tr.venue, tr.description] : []))
    .join(' ')
    .toLowerCase();
}

/**
 * Запасний пошук без ШІ: подія підходить, якщо будь-яке слово запиту трапляється
 * в назві, категорії, місці чи описі будь-якою мовою. Порядок подій зберігається.
 */
export function keywordSearch(query: string, events: EventFull[]): number[] {
  const stems = queryWords(query).map(stem);
  if (!stems.length) return [];
  return events.filter((e) => stems.some((s) => eventText(e).includes(s))).map((e) => e.id);
}
