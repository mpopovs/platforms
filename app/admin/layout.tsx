import { redirect } from 'next/navigation';
import { NavBar } from '@/components/navbar';
import { getStaff } from '@/lib/auth';
import { AdminFrame } from './admin-frame';

/** Sends visitors who aren't signed in to the login page. Each page still checks for itself before loading data. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getStaff())) redirect('/login');
  return <AdminFrame navbar={<NavBar />}>{children}</AdminFrame>;
}
