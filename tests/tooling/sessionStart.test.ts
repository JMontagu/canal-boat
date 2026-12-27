// The cloud set-up hook (.claude/hooks/session-start.sh) leaves a person's own machine alone.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('session-start hook', () => {
  it('does nothing outside a cloud session', () => {
    const out = execFileSync('.claude/hooks/session-start.sh', {
      env: { ...process.env, CLAUDE_CODE_REMOTE: '', CLAUDE_ENV_FILE: '/nonexistent/env' },
      encoding: 'utf8',
    });
    expect(out).toBe('');
  });
});
