import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-slate-200 pb-5 flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description ? (
          <p className="mt-1.5 text-sm font-medium text-slate-500">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2 min-w-0">{action}</div> : null}
    </header>
  );
}
