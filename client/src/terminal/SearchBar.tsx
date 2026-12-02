import { useState, type FormEvent } from 'react';
import { SEARCH_MAX_LENGTH, type Lang } from '@lcn/shared';
import { SEARCH_EXAMPLES, eventsCount, t } from '../i18n.ts';
import type { SearchState } from './hooks.ts';

interface Props {
  lang: Lang;
  state: SearchState;
  /** скільки знайдених подій показано */
  found: number;
  onSearch(query: string): void;
  onClear(): void;
}

function SearchStatus({ lang, state, found, onClear }: Omit<Props, 'onSearch'>) {
  if (state.status === 'idle') return null;
  if (state.status === 'loading') return <p className="search-status">{t(lang, 'searching')}</p>;
  if (state.status === 'error') {
    return (
      <p className="search-status error" role="alert">
        {t(lang, 'searchError')}
      </p>
    );
  }
  const ai = state.result.mode === 'ai';
  return (
    <div className="search-status">
      <span className={ai ? 'search-mode ai' : 'search-mode'}>
        {found === 0
          ? t(lang, 'nothingFound')
          : `${t(lang, ai ? 'foundByAi' : 'foundByWords')}: ${eventsCount(found, lang)}`}
      </span>
      <button type="button" className="search-clear" onClick={onClear}>
        {t(lang, 'showAll')}
      </button>
    </div>
  );
}

/** Пошук подій звичайною мовою: поле вводу, готові приклади і пояснення, хто знайшов події */
export function SearchBar({ lang, state, found, onSearch, onClear }: Props) {
  const [text, setText] = useState('');
  const clear = () => {
    setText('');
    onClear();
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const query = text.trim();
    if (query) onSearch(query);
  }

  return (
    <div className="search">
      <form role="search" className="search-form" onSubmit={submit}>
        <input
          type="search"
          aria-label={t(lang, 'searchLabel')}
          placeholder={t(lang, 'searchPlaceholder')}
          maxLength={SEARCH_MAX_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={state.status === 'loading'}>
          {t(lang, 'find')}
        </button>
      </form>
      <div className="search-examples">
        {SEARCH_EXAMPLES[lang].map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setText(example);
              onSearch(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>
      <SearchStatus lang={lang} state={state} found={found} onClear={clear} />
    </div>
  );
}
