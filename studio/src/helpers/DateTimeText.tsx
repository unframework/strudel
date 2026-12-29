const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTime(time: number): string {
  const date = new Date(time);
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DateTimeText({ time, className }: { time: number; className?: string }) {
  return (
    <time dateTime={new Date(time).toISOString()} className={className}>
      {formatDateTime(time)}
    </time>
  );
}
