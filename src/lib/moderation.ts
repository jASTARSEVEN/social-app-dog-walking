import { normalizeUsername } from '../username';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';

export const CURRENT_TERMS_VERSION = '2026-04-14';

const BLOCKED_TERMS = [
  'nazi',
  'kys',
  'kill yourself',
  'rape',
  'child porn',
  'nigger',
  'faggot',
] as const;

export type ContentReportPayload = {
  contentType: 'feed_post' | 'post_comment' | 'discovery_post' | 'buddy_chat' | 'group_chat' | 'profile';
  contentId?: string;
  reason: string;
  details?: string;
  reportedUserId?: string;
  reportedUsername?: string;
};

type TermsStatusRow = {
  terms_version?: string | null;
  terms_accepted_at?: string | null;
};
type BlockedUserIdRow = { blocked_user_id: string | null };
type UsernameRow = { id: string; username: string };

function getErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object' || !('message' in error)) {
    return '';
  }
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : '';
}

function isMissingColumnError(error: unknown, columnName: string): boolean {
  const message = getErrorMessage(error).toLowerCase();
  return message.includes('schema cache') && message.includes(columnName.toLowerCase());
}

export function findObjectionableTerms(input: string): string[] {
  const normalized = input.toLowerCase();
  const hits = new Set<string>();
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      hits.add(term);
    }
  }
  return Array.from(hits);
}

export function moderateUserText(raw: string): { ok: true } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true };
  }
  const hits = findObjectionableTerms(trimmed);
  if (!hits.length) {
    return { ok: true };
  }
  return {
    ok: false,
    message:
      'Your message includes terms that violate Pawchio safety rules. Please revise and try again.',
  };
}

export async function hasAcceptedCurrentTerms(
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return true;
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return false;
  }

  const { data, error } = await supabase
    .from('users')
    .select('terms_version, terms_accepted_at')
    .eq('id', userId)
    .maybeSingle();

  if (isMissingColumnError(error, 'terms_accepted_at')) {
    const { data: fallbackData, error: fallbackError } = await supabase
      .from('users')
      .select('terms_version')
      .eq('id', userId)
      .maybeSingle();
    if (fallbackError || !fallbackData) {
      return false;
    }
    const fallbackRow = fallbackData as TermsStatusRow;
    return fallbackRow.terms_version === CURRENT_TERMS_VERSION;
  }

  if (error || !data) {
    return false;
  }

  const row = data as TermsStatusRow;
  return (
    row.terms_version === CURRENT_TERMS_VERSION &&
    typeof row.terms_accepted_at === 'string' &&
    Boolean(row.terms_accepted_at.trim())
  );
}

export async function acceptCurrentTerms(
  authUserId?: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'Sign in to continue.' };
  }

  const { error } = await supabase
    .from('users')
    .update({
      terms_version: CURRENT_TERMS_VERSION,
      terms_accepted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (isMissingColumnError(error, 'terms_accepted_at')) {
    const { error: fallbackError } = await supabase
      .from('users')
      .update({
        terms_version: CURRENT_TERMS_VERSION,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (fallbackError) {
      return {
        ok: false,
        message: getErrorMessage(fallbackError) || 'Could not save your terms acceptance.',
      };
    }
    return { ok: true };
  }

  if (error) {
    return { ok: false, message: getErrorMessage(error) || 'Could not save your terms acceptance.' };
  }

  return { ok: true };
}

export async function fetchBlockedUsernamesFromSupabase(
  authUserId?: string | null,
): Promise<string[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_user_id')
    .eq('blocker_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error || !data?.length) {
    return [];
  }

  const blockedRows = (data ?? []) as BlockedUserIdRow[];
  const blockedIds = Array.from(
    new Set(
      blockedRows
        .map((row) =>
          typeof row.blocked_user_id === 'string' ? row.blocked_user_id : '',
        )
        .filter(Boolean),
    ),
  );
  if (!blockedIds.length) {
    return [];
  }

  const { data: usersData, error: usersError } = await supabase
    .from('users')
    .select('id, username')
    .in('id', blockedIds);

  if (usersError || !usersData?.length) {
    return [];
  }

  const usernameRows = usersData as UsernameRow[];
  return Array.from(
    new Set(
      usernameRows
        .map((row) => (typeof row.username === 'string' ? normalizeUsername(row.username) : ''))
        .filter(Boolean),
    ),
  );
}

async function resolveUserByUsername(username: string): Promise<{ id: string; username: string } | null> {
  const normalized = normalizeUsername(username);
  if (!normalized) {
    return null;
  }
  const { data, error } = await supabase
    .from('users')
    .select('id, username')
    .eq('username', normalized)
    .maybeSingle();
  if (error || !data || typeof data.id !== 'string') {
    return null;
  }
  return {
    id: data.id,
    username: typeof data.username === 'string' ? data.username : normalized,
  };
}

export async function blockUserInSupabase(
  blockedUsername: string,
  options?: { reason?: string; authUserId?: string | null },
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const blockerUserId = await resolveSupabaseAuthUserId(options?.authUserId);
  if (!blockerUserId) {
    return { ok: false, message: 'Sign in to block users.' };
  }

  const blockedUser = await resolveUserByUsername(blockedUsername);
  if (!blockedUser) {
    return { ok: false, message: 'Could not find that user.' };
  }
  if (blockedUser.id === blockerUserId) {
    return { ok: false, message: 'You cannot block yourself.' };
  }

  const { error } = await supabase.from('user_blocks').upsert(
    {
      blocker_user_id: blockerUserId,
      blocked_user_id: blockedUser.id,
      reason: options?.reason ?? 'Blocked from user action',
    },
    { onConflict: 'blocker_user_id,blocked_user_id' },
  );

  if (error) {
    return { ok: false, message: error.message ?? 'Could not block that user.' };
  }
  return { ok: true };
}

export async function isBlockedRelationship(
  peerUsername: string,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }
  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return false;
  }
  const peer = await resolveUserByUsername(peerUsername);
  if (!peer) {
    return false;
  }

  const { data, error } = await supabase
    .from('user_blocks')
    .select('id')
    .or(
      `and(blocker_user_id.eq.${userId},blocked_user_id.eq.${peer.id}),and(blocker_user_id.eq.${peer.id},blocked_user_id.eq.${userId})`,
    )
    .limit(1);

  if (error) {
    return false;
  }
  return Boolean(data?.length);
}

export async function unblockUserInSupabase(
  blockedUsername: string,
  authUserId?: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: true };
  }

  const blockerUserId = await resolveSupabaseAuthUserId(authUserId);
  if (!blockerUserId) {
    return { ok: false, message: 'Sign in to unblock users.' };
  }
  const blockedUser = await resolveUserByUsername(blockedUsername);
  if (!blockedUser) {
    return { ok: true };
  }

  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_user_id', blockerUserId)
    .eq('blocked_user_id', blockedUser.id);

  if (error) {
    return { ok: false, message: error.message ?? 'Could not unblock that user.' };
  }
  return { ok: true };
}

export async function submitContentReport(
  payload: ContentReportPayload,
  authUserId?: string | null,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Reporting is unavailable right now.' };
  }

  const reporterUserId = await resolveSupabaseAuthUserId(authUserId);
  if (!reporterUserId) {
    return { ok: false, message: 'Sign in to report content.' };
  }

  const { data: reporterRow } = await supabase
    .from('users')
    .select('username')
    .eq('id', reporterUserId)
    .maybeSingle();

  const normalizedReportedUsername = normalizeUsername(payload.reportedUsername ?? '');
  const reportedUser =
    normalizedReportedUsername ? await resolveUserByUsername(normalizedReportedUsername) : null;

  const insertPayload = {
    reporter_user_id: reporterUserId,
    reporter_username:
      typeof reporterRow?.username === 'string'
        ? reporterRow.username
        : 'reporter',
    reported_user_id:
      payload.reportedUserId && payload.reportedUserId.trim()
        ? payload.reportedUserId.trim()
        : reportedUser?.id ?? null,
    reported_username:
      normalizedReportedUsername || reportedUser?.username || '',
    content_type: payload.contentType,
    content_id: payload.contentId?.trim() || null,
    reason: payload.reason.trim(),
    details: payload.details?.trim() || null,
    status: 'open',
  };

  const { data, error } = await supabase
    .from('content_reports')
    .insert(insertPayload)
    .select('id')
    .single();

  if (error || !data?.id) {
    return { ok: false, message: error?.message ?? 'Could not submit report.' };
  }

  void notifyModerationAlert({
    eventType: 'content_report_created',
    reportId: String(data.id),
    payload: insertPayload,
  });

  return { ok: true, id: String(data.id) };
}

export async function reportAndBlockUser(
  input: {
    blockedUsername: string;
    contentType: ContentReportPayload['contentType'];
    contentId?: string;
    reason: string;
    details?: string;
    reportedUserId?: string;
  },
  authUserId?: string | null,
): Promise<{ ok: true; reportId: string } | { ok: false; message: string }> {
  const blockResult = await blockUserInSupabase(input.blockedUsername, {
    reason: `Blocked from ${input.contentType}`,
    authUserId,
  });
  if (!blockResult.ok) {
    return blockResult;
  }

  const reportResult = await submitContentReport(
    {
      contentType: input.contentType,
      contentId: input.contentId,
      reason: input.reason,
      details: input.details,
      reportedUserId: input.reportedUserId,
      reportedUsername: input.blockedUsername,
    },
    authUserId,
  );
  if (!reportResult.ok) {
    return reportResult;
  }

  void notifyModerationAlert({
    eventType: 'user_blocked',
    reportId: reportResult.id,
    payload: {
      blockedUsername: normalizeUsername(input.blockedUsername),
      contentType: input.contentType,
      contentId: input.contentId ?? null,
      reason: input.reason,
    },
  });

  return { ok: true, reportId: reportResult.id };
}

async function notifyModerationAlert(payload: {
  eventType: string;
  reportId: string;
  payload: Record<string, unknown>;
}) {
  if (!isSupabaseConfigured) {
    return;
  }
  try {
    await supabase.functions.invoke('moderation-alert', {
      body: payload,
    });
  } catch {
    // Best effort: keep reporting flow resilient even if notifications fail.
  }
}
