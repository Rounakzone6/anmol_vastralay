import { Button } from './ui';

export function ListPager({page, setPage, hasMore, loading}: {
  page: number; setPage: (page: number) => void; hasMore: boolean; loading: boolean;
}) {
  if (page === 1 && !hasMore) return null;
  return <nav aria-label="Results" className="mt-4 flex items-center justify-end gap-4 text-sm">
    <Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(page-1)}>Previous</Button>
    <span aria-live="polite">Page {page}</span>
    <Button variant="outline" disabled={loading || !hasMore} onClick={() => setPage(page+1)}>Next</Button>
  </nav>;
}
