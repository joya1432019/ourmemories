export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start py-16 sm:py-24">
      <h2 className="t-title max-w-lg">{title}</h2>
      {children && <p className="mt-4 max-w-md text-ink-2">{children}</p>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}
