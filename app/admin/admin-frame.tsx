'use client';

import { usePathname } from 'next/navigation';

/** Shows the top bar on every staff page except the worksheet builder, which uses the whole screen. */
export function AdminFrame({ navbar, children }: { navbar: React.ReactNode; children: React.ReactNode }) {
  if (usePathname().includes('/worksheet-builder')) return <>{children}</>;
  return (
    <>
      {navbar}
      <div className="pt-16">{children}</div>
    </>
  );
}
