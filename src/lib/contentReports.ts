import { resolveSupabaseAuthUserId, isSupabaseConfigured, supabase } from './supabase';

export type ContentReportTargetKind =
  | 'post'
  | 'post_comment'
  | 'buddy_chat'
  | 'group_chat'
  | 'user_profile'
  | 'user_block';

export type SubmitContentReportInput = {
  kind: ContentReportTargetKind;
  /** Post id, message client_id, etc. */
  targetId?: string | null;
  reportedUsername?: string | null;
  bodySnapshot?: string | null;
  notes?: string | null;
  authUserId?: string | null;
};

export type SubmitContentReportResult =
  | { ok: true }
  | { ok: false; message: string };

function truncateSnapshot(value: string, max = 1200): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}…`;
}

/**
 * Persists a moderation report for the developer dashboard (24h review process).
 * Fails softly when Supabase is unavailable so local safety actions still work.
 */
export async function submitContentReport(
  input: SubmitContentReportInput,
): Promise<SubmitContentReportResult> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const reporterUserId = await resolveSupabaseAuthUserId(input.authUserId);
  if (!reporterUserId) {
    return { ok: false, message: 'Sign in to submit a report.' };
  }

  try {
    const { error } = await supabase.from('content_reports').insert({
      reporter_user_id: reporterUserId,
      reported_username: input.reportedUsername?.trim() || null,
      target_kind: input.kind,
      target_id: input.targetId?.trim() || null,
      body_snapshot: input.bodySnapshot ? truncateSnapshot(input.bodySnapshot) : null,
      notes: input.notes?.trim() || null,
    });

    if (error) {
      return {
        ok: false,
        message: error.message ?? 'Could not submit the report to the server.',
      };
    }

    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Could not submit the report right now.';
    return { ok: false, message };
  }
}
