'use client';

import { BASE_PATH } from '@/lib/base-path';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Eye, KeyRound, LayoutGrid, LogOut, User } from 'lucide-react';
import { changePasswordAction, logoutAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const ITEM = 'w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2';

function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  if (state?.success) {
    return <p className="p-3 text-sm text-green-700 bg-green-50 rounded-md">Password changed.</p>;
  }
  return (
    <form action={action} className="space-y-4">
      {state?.error && <p className="p-3 text-sm text-red-600 bg-red-50 rounded-md">{state.error}</p>}
      <div className="space-y-2">
        <Label htmlFor="currentPassword">Current password</Label>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="newPassword">New password (at least 10 characters)</Label>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Repeat new password</Label>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Changing…' : 'Change password'}
      </Button>
    </form>
  );
}

/** The menu behind the round button at the top right, for signed-in staff. */
export function AccountMenu({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const close = () => setOpen(false);

  const signOut = async () => {
    await logoutAction();
    // A full page load, so nothing of the staff pages stays in memory.
    window.location.href = `${BASE_PATH}/`;
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-label="Account menu"
        className="h-8 w-8 rounded-full bg-gray-300 flex items-center justify-center hover:opacity-80 transition-opacity"
      >
        <User className="h-5 w-5 text-gray-600" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={close} />
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-20">
            <p className="px-4 py-3 border-b border-gray-200 text-sm font-medium text-gray-900 truncate">{email}</p>
            <Link href="/admin/viewers" className={ITEM} onClick={close}>
              <Eye className="h-4 w-4" />
              Viewers
            </Link>
            <Link href="/admin/exhibition" className={ITEM} onClick={close}>
              <LayoutGrid className="h-4 w-4" />
              Exhibition Grid
            </Link>
            <button
              className={ITEM}
              onClick={() => {
                setShowPassword(true);
                close();
              }}
            >
              <KeyRound className="h-4 w-4" />
              Change password
            </button>
            <button onClick={signOut} className={`${ITEM} text-red-600 border-t border-gray-200`}>
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </>
      )}

      <Dialog open={showPassword} onOpenChange={setShowPassword}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Other browsers signed in to this account will be signed out.</DialogDescription>
          </DialogHeader>
          <ChangePasswordForm />
        </DialogContent>
      </Dialog>
    </div>
  );
}
