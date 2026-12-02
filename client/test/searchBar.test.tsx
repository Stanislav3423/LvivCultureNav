import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchBar } from '../src/terminal/SearchBar.tsx';

const noop = () => {};

describe('<SearchBar> — пошук подій звичайною мовою', () => {
  it('надсилає введений запит і запит з кнопки-прикладу', async () => {
    const onSearch = vi.fn();
    render(<SearchBar lang="uk" state={{ status: 'idle' }} found={0} onSearch={onSearch} onClear={noop} />);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Що вас цікавить?' }), 'джаз сьогодні');
    await userEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    expect(onSearch).toHaveBeenLastCalledWith('джаз сьогодні');

    await userEvent.click(screen.getByRole('button', { name: 'Для дітей' }));
    expect(onSearch).toHaveBeenLastCalledWith('Для дітей');
  });

  it('не надсилає порожній запит', async () => {
    const onSearch = vi.fn();
    render(<SearchBar lang="uk" state={{ status: 'idle' }} found={0} onSearch={onSearch} onClear={noop} />);
    await userEvent.type(screen.getByRole('searchbox'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Знайти' }));
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('показує, хто знайшов події: ШІ чи пошук за словами, і скидає пошук', async () => {
    const onClear = vi.fn();
    const { rerender } = render(
      <SearchBar lang="uk" state={{ status: 'loading' }} found={0} onSearch={noop} onClear={onClear} />,
    );
    expect(screen.getByText('Шукаємо…')).toBeTruthy();

    rerender(
      <SearchBar
        lang="uk"
        state={{ status: 'ready', result: { mode: 'ai', ids: [1, 2] } }}
        found={2}
        onSearch={noop}
        onClear={onClear}
      />,
    );
    expect(screen.getByText('Підібрано ШІ: 2 події')).toBeTruthy();

    rerender(
      <SearchBar
        lang="en"
        state={{ status: 'ready', result: { mode: 'keywords', ids: [] } }}
        found={0}
        onSearch={noop}
        onClear={onClear}
      />,
    );
    expect(screen.getByText('Nothing found, try other words')).toBeTruthy();

    rerender(
      <SearchBar
        lang="pl"
        state={{ status: 'ready', result: { mode: 'keywords', ids: [3] } }}
        found={1}
        onSearch={noop}
        onClear={onClear}
      />,
    );
    expect(screen.getByText('Wyszukiwanie po słowach: 1 wydarzenie')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Pokaż wszystkie' }));
    expect(onClear).toHaveBeenCalled();

    rerender(<SearchBar lang="uk" state={{ status: 'error' }} found={0} onSearch={noop} onClear={onClear} />);
    expect(screen.getByRole('alert').textContent).toBe('Пошук зараз недоступний. Спробуйте ще раз.');
  });
});
