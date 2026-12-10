export type WorkspaceMode = 'command' | 'research' | 'development' | 'media' | 'meeting';

export interface ModeField {
  name: 'focus' | 'depth' | 'repo' | 'branch' | 'channel' | 'tone' | 'participants';
  label: string;
  placeholder?: string;
  kind?: 'text' | 'select';
  options?: string[];
}

export interface ModeSpec {
  mode: WorkspaceMode;
  eyebrow: string;
  title: string;
  description: string;
  placeholder: string;
  submitLabel: string;
  emptyTitle: string;
  emptyBody: string;
  fields: ModeField[];
}

export const MODES: Record<WorkspaceMode, ModeSpec> = {
  command: {
    mode: 'command',
    eyebrow: 'Workspace',
    title: 'Command',
    description:
      'Give NEXUS an objective. It plans, calls governed tools, and stops for approval when a policy requires one.',
    placeholder: 'What should NEXUS get done?',
    submitLabel: 'Run objective',
    emptyTitle: 'No runs yet',
    emptyBody: 'Your first objective will appear here with its live status and evidence.',
    fields: [],
  },
  research: {
    mode: 'research',
    eyebrow: 'Workspace',
    title: 'Research',
    description:
      'Run an evidence-backed investigation. The result separates sourced statements from inference and records what it could not settle.',
    placeholder: 'What should NEXUS investigate?',
    submitLabel: 'Start research',
    emptyTitle: 'No research runs yet',
    emptyBody: 'Ask a question above to collect sources, synthesize findings, and audit citations.',
    fields: [
      {
        name: 'focus',
        label: 'Must include',
        placeholder: 'Optional: companies, dates, angles',
      },
      {
        name: 'depth',
        label: 'Depth',
        kind: 'select',
        options: ['Quick scan', 'Standard', 'Deep dive'],
      },
    ],
  },
  development: {
    mode: 'development',
    eyebrow: 'Workspace',
    title: 'Development',
    description:
      'Describe a change. Give NEXUS the repository context it needs; tool calls stay inside the sandbox and policy gate.',
    placeholder: 'What should be built or fixed?',
    submitLabel: 'Start task',
    emptyTitle: 'No development runs yet',
    emptyBody: 'Describe a change above. Runs that need a write will wait for approval.',
    fields: [
      { name: 'repo', label: 'Repository path', placeholder: '/home/you/project' },
      { name: 'branch', label: 'Branch', placeholder: 'Optional: feature/name' },
    ],
  },
  media: {
    mode: 'media',
    eyebrow: 'Workspace',
    title: 'Media',
    description:
      'Turn a brief into a finished draft. Keep the channel and tone explicit so the output is usable without a rewrite.',
    placeholder: 'What is the brief?',
    submitLabel: 'Create draft',
    emptyTitle: 'No media runs yet',
    emptyBody: 'Write a brief above. Finished drafts and their sources appear here.',
    fields: [
      {
        name: 'channel',
        label: 'Channel',
        kind: 'select',
        options: ['Blog', 'LinkedIn', 'X / Twitter', 'Email', 'Landing page'],
      },
      { name: 'tone', label: 'Tone', placeholder: 'e.g. direct, warm, technical' },
    ],
  },
  meeting: {
    mode: 'meeting',
    eyebrow: 'Workspace',
    title: 'Meeting',
    description:
      'Prepare or debrief a working session. NEXUS can pull context, draft an agenda, or turn notes into decisions and owners.',
    placeholder: 'What is the meeting for?',
    submitLabel: 'Prepare meeting',
    emptyTitle: 'No meeting runs yet',
    emptyBody: 'Describe the session above to get an agenda, context, or a decision summary.',
    fields: [
      {
        name: 'participants',
        label: 'Participants',
        placeholder: 'Optional: names or roles',
      },
      {
        name: 'focus',
        label: 'Desired outcome',
        placeholder: 'Optional: decisions, next steps',
      },
    ],
  },
};

export interface ModeValues {
  objective: string;
  focus?: string;
  depth?: string;
  repo?: string;
  branch?: string;
  channel?: string;
  tone?: string;
  participants?: string;
}

const clean = (value?: string) => value?.trim() ?? '';

/**
 * Builds the objective text sent to the runtime. The runtime has no typed
 * per-mode request contract, so mode-specific inputs become explicit
 * instructions rather than being silently dropped.
 */
export function buildObjective(mode: WorkspaceMode, values: ModeValues): string {
  const objective = clean(values.objective);
  if (!objective) return '';

  switch (mode) {
    case 'research': {
      const lines = [objective];
      if (clean(values.focus)) lines.push(`Must include: ${clean(values.focus)}.`);
      if (clean(values.depth)) lines.push(`Depth: ${clean(values.depth)}.`);
      lines.push(
        'Use web search, cite every claim with its source id, separate evidence from inference, and record unresolved questions.'
      );
      return lines.join('\n');
    }
    case 'development': {
      const lines = [objective];
      if (clean(values.repo)) lines.push(`Repository: ${clean(values.repo)}.`);
      if (clean(values.branch)) lines.push(`Branch: ${clean(values.branch)}.`);
      lines.push('Explain the change before writing, then verify the result.');
      return lines.join('\n');
    }
    case 'media': {
      const lines = [objective];
      if (clean(values.channel)) lines.push(`Channel: ${clean(values.channel)}.`);
      if (clean(values.tone)) lines.push(`Tone: ${clean(values.tone)}.`);
      lines.push('Produce a final draft, not an outline.');
      return lines.join('\n');
    }
    case 'meeting': {
      const lines = [objective];
      if (clean(values.participants)) lines.push(`Participants: ${clean(values.participants)}.`);
      if (clean(values.focus)) lines.push(`Desired outcome: ${clean(values.focus)}.`);
      lines.push('Return decisions, owners, and open questions.');
      return lines.join('\n');
    }
    default:
      return objective;
  }
}
