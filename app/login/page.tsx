import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getStaff } from '@/lib/auth';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Staff sign in' };

export default async function LoginPage() {
  if (await getStaff()) redirect('/admin/viewers');

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow-md p-8">
        <h1 className="text-2xl font-bold text-center mb-6">Staff sign in</h1>
        <LoginForm />
      </div>
    </div>
  );
}
