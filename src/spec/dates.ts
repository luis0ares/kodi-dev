/** `YYYY-MM-DD HH:MM (UTC±HH:MM)`, on the local clock. */
export function formatCreated(now = new Date()): string {
  const two = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  const offset = -now.getTimezoneOffset();
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const time = `${two(now.getHours())}:${two(now.getMinutes())}`;
  return `${date} ${time} (UTC${offset < 0 ? '-' : '+'}${two(offset / 60)}:${two(offset % 60)})`;
}
