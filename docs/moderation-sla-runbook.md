# Pawchio Moderation SLA Runbook

This runbook defines how moderators handle user-generated content reports and blocks under App Store Guideline 1.2.

## SLA

- Review every new report within 24 hours.
- If content is objectionable, remove the offending content and suspend/eject the offending user account.
- Record moderation action details in the report status and action notes.

## Daily Queue Process

1. Open the `content_reports` queue and sort by `status = open`, then oldest `created_at` first.
2. Verify the reported content context (`content_type`, `content_id`, `reported_username`, `details`).
3. Decide one of the following:
   - `dismissed`: report does not violate policy.
   - `actioned`: report confirmed and enforcement applied.
4. For confirmed violations:
   - Remove content (post/comment/chat/discovery row) from the corresponding table.
   - Suspend/eject the offending user account.
   - Set report `status = actioned`, `reviewed_at = now()`, and include `action_note`.
5. For non-violations:
   - Set report `status = dismissed`, `reviewed_at = now()`, and include dismissal rationale.

## Enforcement Matrix

- Hate speech, harassment, sexual exploitation, violent threats:
  - Remove content immediately.
  - Eject offending user.
- Repeated lower-severity abuse:
  - Remove content.
  - Eject after repeat threshold or severe recurrence.

## Escalation

- Any report indicating imminent physical harm: escalate immediately to on-call safety owner.
- Any child safety concern: prioritize immediate account ejection and evidence preservation.

## Evidence and Audit

- Keep report records in `content_reports` with:
  - report id
  - report timestamp
  - reviewer
  - status transition
  - action note
- Preserve enough metadata for App Review follow-up and internal audits.
