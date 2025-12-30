export interface ModerationResult {
  allowed: boolean;
  reasons: string[];
}

const BANNED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bkill\b|\bviolence\b|\bexterminate\b/i, reason: 'Violence or incitement' },
  { pattern: /\bidiot\b|\bmoron\b|\bstupid\b/i, reason: 'Personal insult' },
  { pattern: /\bhate\b.*\b(group|people|religion)\b/i, reason: 'Hate speech framing' }
];

export function moderateContent(text: string): ModerationResult {
  const reasons: string[] = [];
  for (const entry of BANNED_PATTERNS) {
    if (entry.pattern.test(text)) {
      reasons.push(entry.reason);
    }
  }
  return { allowed: reasons.length === 0, reasons };
}
