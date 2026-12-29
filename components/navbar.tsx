import Link from 'next/link';
import { getStaff } from '@/lib/auth';
import { getMuseumName } from '@/lib/config';
import { Button } from '@/components/ui/button';
import { AccountMenu } from './account-menu';

export async function NavBar() {
  const staff = await getStaff();

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="text-xl font-bold text-gray-900">
            {getMuseumName()}
          </Link>
          {staff ? (
            <AccountMenu email={staff.email} />
          ) : (
            <Button asChild variant="outline">
              <Link href="/login">Staff sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </nav>
  );
}
