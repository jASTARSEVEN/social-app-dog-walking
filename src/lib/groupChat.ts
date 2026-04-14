import type { GroupChatMessage } from '../types';
import { isMissingSupabaseRelationError } from './supabaseRelationErrors';
import {
  isSupabaseConfigured,
  resolveSupabaseAuthUserId,
  supabase,
} from './supabase';
import { fetchBlockedUsernamesFromSupabase, moderateUserText } from './moderation';
import { normalizeUsername } from '../username';

type GroupMsgRow = {
  id: string;
  client_id: string;
  activity_id: string;
  sender_user_id: string;
  sender_username: string;
  body: string;
  created_at: string;
};

function rowToMessage(row: GroupMsgRow): GroupChatMessage {
  return {
    id: row.client_id || row.id,
    activityId: row.activity_id,
    fromUsername: row.sender_username || 'user',
    body: row.body || '',
    createdAt: new Date(row.created_at).getTime() || Date.now(),
  };
}

async function resolveGroupChatSenderUsername(
  senderUserId: string,
  fallbackUsername: string,
): Promise<string> {
  const { data: senderRow } = await supabase
    .from('users')
    .select('username')
    .eq('id', senderUserId)
    .maybeSingle();

  return typeof senderRow?.username === 'string' && senderRow.username.trim()
    ? senderRow.username.trim()
    : fallbackUsername.trim() || 'user';
}

async function fetchActivityGroupMessagesDirect(
  activityId: string,
  authUserId?: string | null,
): Promise<GroupChatMessage[]> {
  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('activity_group_messages')
    .select(
      `
      id,
      client_id,
      activity_id,
      sender_user_id,
      sender_username,
      body,
      created_at
    `,
    )
    .eq('activity_id', activityId)
    .order('created_at', { ascending: true })
    .limit(400);

  if (error) {
    return [];
  }

  const blockedSet = new Set(await fetchBlockedUsernamesFromSupabase(authUserId));
  return ((data ?? []) as GroupMsgRow[])
    .map(rowToMessage)
    .filter((message) => !blockedSet.has(normalizeUsername(message.fromUsername)));
}

export async function fetchActivityGroupMessages(
  activityId: string,
  authUserId?: string | null,
): Promise<GroupChatMessage[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  const trimmed = activityId.trim();
  if (!trimmed) {
    return [];
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return [];
  }

  const { data, error } = await supabase.rpc('fetch_activity_group_messages', {
    p_activity_id: trimmed,
  });

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return fetchActivityGroupMessagesDirect(trimmed, authUserId);
    }
    return [];
  }

  if (!data) {
    return [];
  }

  const blockedSet = new Set(await fetchBlockedUsernamesFromSupabase(authUserId));
  return (data as GroupMsgRow[])
    .map(rowToMessage)
    .filter((message) => !blockedSet.has(normalizeUsername(message.fromUsername)));
}

export async function appendActivityGroupMessage(
  message: GroupChatMessage,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }

  const senderUserId = await resolveSupabaseAuthUserId(authUserId);
  if (!senderUserId) {
    return false;
  }

  const activityId = message.activityId.trim();
  const body = message.body.trim();
  const moderationCheck = moderateUserText(body);
  if (!moderationCheck.ok) {
    return false;
  }
  if (!activityId || !body) {
    return false;
  }

  const senderUsername = await resolveGroupChatSenderUsername(
    senderUserId,
    message.fromUsername,
  );

  const { error, data } = await supabase.rpc('insert_activity_group_message', {
    p_client_id: message.id,
    p_activity_id: activityId,
    p_sender_username: senderUsername,
    p_body: body,
    p_created_at: new Date(message.createdAt).toISOString(),
  });

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      const { error: insertError } = await supabase
        .from('activity_group_messages')
        .insert({
          client_id: message.id,
          activity_id: activityId,
          sender_user_id: senderUserId,
          sender_username: senderUsername,
          body,
          created_at: new Date(message.createdAt).toISOString(),
        });

      return !insertError;
    }

    return false;
  }

  return !error && data === true;
}

export async function deleteActivityGroupMessage(
  messageId: string,
  authUserId?: string | null,
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }

  const senderUserId = await resolveSupabaseAuthUserId(authUserId);
  if (!senderUserId) {
    return false;
  }

  const trimmedId = messageId.trim();
  if (!trimmedId) {
    return false;
  }

  const { error } = await supabase
    .from('activity_group_messages')
    .delete()
    .eq('client_id', trimmedId)
    .eq('sender_user_id', senderUserId);

  if (error) {
    if (isMissingSupabaseRelationError(error)) {
      return false;
    }
    return false;
  }

  return true;
}

export function mapRealtimeGroupChatMessage(
  raw: Record<string, unknown>,
): GroupChatMessage | null {
  const clientId = typeof raw.client_id === 'string' ? raw.client_id : '';
  const id = typeof raw.id === 'string' ? raw.id : '';
  const activityId = typeof raw.activity_id === 'string' ? raw.activity_id : '';
  const sender =
    typeof raw.sender_username === 'string' ? raw.sender_username : '';
  const body = typeof raw.body === 'string' ? raw.body : '';
  const createdAtRaw = raw.created_at;
  const createdAt =
    typeof createdAtRaw === 'string'
      ? new Date(createdAtRaw).getTime()
      : Date.now();

  if (!activityId || !body) {
    return null;
  }

  return {
    id: clientId || id || `g-${activityId}-${createdAt}`,
    activityId,
    fromUsername: sender || 'user',
    body,
    createdAt: Number.isNaN(createdAt) ? Date.now() : createdAt,
  };
}
