import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  usePathname: () => '/painel',
}));

import { InactivityGuard } from './inactivity-guard';

describe('InactivityGuard', () => {
  beforeEach(() => {
    sessionStorage.clear();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  it('fica inativo e avisa no console quando env do Supabase falta', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<InactivityGuard />);
    expect(warn).toHaveBeenCalled();
    const msg = String(warn.mock.calls[0]?.[0] ?? '');
    expect(msg).toContain('inativo');
    expect(sessionStorage.getItem('tarefitas.lastActiveAt')).toBeNull();
    warn.mockRestore();
  });
});
