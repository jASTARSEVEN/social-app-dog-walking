/**
 * Client-side checks for user-generated text (posts, comments, chat).
 * This is not a substitute for server moderation, but satisfies App Review
 * expectations for a basic filtering step before content is published.
 */

const MAX_CAPTION_CHARS = 2000;
const MAX_COMMENT_CHARS = 800;
const MAX_CHAT_CHARS = 2000;

/** Conservative list of common abusive / harassing terms (partial match, word-aware where possible). */
const BLOCKED_TERM_PATTERNS: RegExp[] = [
  /\b(f+u+c+k+|f+ck)\b/i,
  /\b(s+h+i+t+|sh1t)\b/i,
  /\b(b+i+t+c+h+)\b/i,
  /\b(a+s+s+h+o+l+e+|a+sshole)\b/i,
  /\b(n+i+g+g+e+r+|n1gger)\b/i,
  /\b(f+a+g+g+o+t+|faggot)\b/i,
  /\b(c+u+n+t+)\b/i,
  /\b(d+i+c+k+h+e+a+d+)\b/i,
  /\b(r+e+t+a+r+d+)\b/i,
  /\b(k+i+l+l+\s+y+o+u+r+s+e+l+f+)\b/i,
  /\b(d+i+e+\s+u+)\b/i,
];

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

export type TextSafetyKind = 'caption' | 'comment' | 'chat' | 'profile_message';

const limits: Record<TextSafetyKind, number> = {
  caption: MAX_CAPTION_CHARS,
  comment: MAX_COMMENT_CHARS,
  chat: MAX_CHAT_CHARS,
  profile_message: MAX_CHAT_CHARS,
};

export function containsBlockedLanguage(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  if (CONTROL_CHARS_RE.test(normalized)) {
    return true;
  }
  for (const pattern of BLOCKED_TERM_PATTERNS) {
    if (pattern.test(normalized)) {
      return true;
    }
  }
  return false;
}

export function validateUserGeneratedText(
  raw: string,
  kind: TextSafetyKind,
): { ok: true; text: string } | { ok: false; message: string } {
  const text = raw.trim();
  if (!text) {
    return { ok: false, message: 'Please enter some text before sending.' };
  }

  const max = limits[kind];
  if (text.length > max) {
    return {
      ok: false,
      message: `Please keep this under ${max} characters.`,
    };
  }

  if (containsBlockedLanguage(text)) {
    return {
      ok: false,
      message:
        'This message was blocked because it may violate community guidelines. Please revise and try again.',
    };
  }

  return { ok: true, text };
}
