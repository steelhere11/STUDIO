/**
 * What the studio's Render tab can start (tools/lib/studio-api.ts runs them):
 * each kind is a list of this repo's own npm scripts, in order.
 */
export type JobKind = 'card' | 'score' | 'draft' | 'review' | 'final';

export const JOB_KINDS: { kind: JobKind; label: string; note: string }[] = [
  { kind: 'card', label: 'End card', note: 'renders the end card with the saved slogan (every format): seconds' },
  { kind: 'score', label: 'Score', note: 'mix, stems, master, listening report: ~20 s' },
  { kind: 'draft', label: 'Draft copy', note: 'quick look at the whole film: preview quality, half size (minutes on a GPU, ~5 min without)' },
  { kind: 'review', label: 'Review copy', note: 'score + card + final frames + the light copy to send for notes (fast on a GPU, ~35 min without)' },
  { kind: 'final', label: 'Finals', note: 'score + card + final frames + master and social cuts' },
];

export function jobSteps(kind: JobKind, film: string, format: string): { label: string; args: string[] }[] {
  const f = ['--film', film];
  const fmt = ['--format', format];
  const score = { label: 'score', args: ['score', '--', ...f] };
  const card = { label: 'card', args: ['card', '--', ...f, '--format', 'all'] };
  const frames = { label: `frames ${format}`, args: ['render', '--', ...f, ...fmt, '--quality', 'final'] };
  switch (kind) {
    case 'card':
      return [card];
    case 'score':
      return [score, { label: 'listen', args: ['listen', '--', ...f] }];
    case 'draft':
      return [
        { label: 'card', args: ['card', '--', ...f, ...fmt] },
        { label: `draft frames ${format}`, args: ['render', '--', ...f, ...fmt, '--quality', 'preview', '--scale', '0.5', '--draft'] },
        { label: 'encode draft', args: ['encode', '--', ...f, ...fmt, '--preset', 'draft'] },
      ];
    case 'review':
      return [score, card, frames, { label: 'encode review', args: ['encode', '--', ...f, ...fmt, '--preset', 'review'] }];
    case 'final':
      return [
        score,
        card,
        frames,
        { label: 'encode master', args: ['encode', '--', ...f, ...fmt, '--preset', 'master'] },
        { label: 'encode social', args: ['encode', '--', ...f, ...fmt, '--preset', 'social'] },
        { label: 'encode review', args: ['encode', '--', ...f, ...fmt, '--preset', 'review'] },
      ];
  }
}
