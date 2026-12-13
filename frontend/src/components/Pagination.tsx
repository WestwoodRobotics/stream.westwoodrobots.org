import React from 'react';
import { arrow_left, arrow_right } from '../icons';

interface PaginationProps {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}

const pageWindow = (page: number, pages: number): Array<number | 'gap'> => {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = Array.from(set).sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? (['gap', n] as const) : [n]));
};

const Pagination: React.FC<PaginationProps> = ({ page, pages, onChange }) => {
  if (pages <= 1) return null;

  return (
    <nav className="pagination" aria-label="Pagination">
      <button type="button" className="button secondary sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {arrow_left()}
        Previous
      </button>
      <ol>
        {pageWindow(page, pages).map((item, index) =>
          item === 'gap' ? (
            <li key={`gap-${index}`} className="page-gap" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={item}>
              <button
                type="button"
                className={item === page ? 'page-number is-current' : 'page-number'}
                aria-current={item === page ? 'page' : undefined}
                onClick={() => onChange(item)}
              >
                {item}
              </button>
            </li>
          )
        )}
      </ol>
      <button type="button" className="button secondary sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
        {arrow_right()}
      </button>
    </nav>
  );
};

export default Pagination;
