'use client';

import { BASE_PATH } from '@/lib/base-path';
import { useActionState, useEffect } from 'react';
import { loginAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);

  useEffect(() => {
    if (state?.success) window.location.href = `${BASE_PATH}/admin/viewers`;
  }, [state]);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error && <p className="p-3 text-sm rounded-md bg-red-50 text-red-600">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending || state?.success}>
        {pending || state?.success ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
