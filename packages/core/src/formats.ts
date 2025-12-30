import { DebateFormatId, Speaker } from './types';

export interface FormatPhase {
  id: string;
  title: string;
  instruction: string;
  turns: number;
}

export interface DebateFormatSpec {
  id: DebateFormatId;
  name: string;
  description: string;
  phases: FormatPhase[];
  cycle?: boolean;
}

const OXFORD_PHASES: FormatPhase[] = [
  {
    id: 'opening',
    title: 'Opening statements',
    instruction:
      'Deliver a concise opening statement. Define your thesis, key arguments, and the stakes. No direct attacks.',
    turns: 3
  },
  {
    id: 'cross',
    title: 'Cross-examination',
    instruction:
      'Ask exactly two questions to opponents that clarify their assumptions. Keep questions crisp. Answer any pending question briefly.',
    turns: 3
  },
  {
    id: 'rebuttal',
    title: 'Rebuttals',
    instruction:
      'Respond to prior critiques and unanswered questions. Steelman the strongest opposing point before rebutting.',
    turns: 3
  },
  {
    id: 'closing',
    title: 'Closing statements',
    instruction:
      'Provide a tight closing summary and a final takeaway. No new arguments.',
    turns: 3
  }
];

const FREE_PHASES: FormatPhase[] = [
  {
    id: 'free',
    title: 'Free debate turn',
    instruction:
      'Provide a thesis, supporting arguments, and ask one question to an opponent. Keep it concise and focused.',
    turns: 1
  }
];

const QA_PHASES: FormatPhase[] = [
  {
    id: 'answer',
    title: 'Answer',
    instruction:
      'Answer the user question directly. Cite sources if you are confident, otherwise note uncertainty.',
    turns: 3
  },
  {
    id: 'critique',
    title: 'Critique',
    instruction:
      'Briefly critique the other answers with steelman first. End with one clarifying question.',
    turns: 3
  }
];

export const DEBATE_FORMATS: Record<DebateFormatId, DebateFormatSpec> = {
  oxford: {
    id: 'oxford',
    name: 'Oxford',
    description: 'Opening statements, cross-examination, rebuttals, closing statements.',
    phases: OXFORD_PHASES
  },
  free: {
    id: 'free',
    name: 'Free debate',
    description: 'Turn-based debate with thesis, arguments, and a question each turn.',
    phases: FREE_PHASES,
    cycle: true
  },
  qa: {
    id: 'qa',
    name: 'Q&A mode',
    description: 'Agents answer the user, then critique each other.',
    phases: QA_PHASES,
    cycle: true
  }
};

export function getPhaseForTurn(format: DebateFormatId, turnIndex: number): FormatPhase {
  const spec = DEBATE_FORMATS[format];
  const totalTurns = spec.phases.reduce((sum, phase) => sum + phase.turns, 0);
  const index = spec.cycle ? turnIndex % totalTurns : Math.min(turnIndex, totalTurns - 1);
  let cursor = 0;
  for (const phase of spec.phases) {
    if (index < cursor + phase.turns) {
      return phase;
    }
    cursor += phase.turns;
  }
  const fallback = spec.phases[spec.phases.length - 1];
  if (!fallback) {
    throw new Error(`No phases defined for format: ${format}`);
  }
  return fallback;
}

export function determineNextSpeaker(speakers: Speaker[], turnIndex: number): Speaker {
  if (speakers.length === 0) {
    return 'moderator';
  }
  return speakers[turnIndex % speakers.length] ?? 'moderator';
}
