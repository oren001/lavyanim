export function shortId(): string {
  const a = Math.random().toString(36).slice(2, 7);
  const b = Math.random().toString(36).slice(2, 7);
  return (a + b).slice(0, 10);
}

export function longId(): string {
  return shortId() + shortId().slice(0, 2);
}
