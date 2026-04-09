/**
 * When migrations are not applied yet, PostgREST returns 404 / schema-cache errors
 * for unknown tables or RPCs. Treat as "feature unavailable remotely" and fall back locally.
 */
export function isMissingSupabaseRelationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const e = error as { code?: string; message?: string; details?: string };
  const code = String(e.code ?? '');
  const msg = `${e.message ?? ''} ${e.details ?? ''}`.toLowerCase();

  if (code === 'PGRST205' || code === 'PGRST202' || code === '42P01') {
    return true;
  }

  return (
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}
