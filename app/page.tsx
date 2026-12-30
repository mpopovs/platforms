import { BASE_PATH } from '@/lib/base-path';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NavBar } from '@/components/navbar';
import { Button } from '@/components/ui/button';
import { getMuseumName } from '@/lib/config';
import { getAllViewerConfigs } from '@/lib/viewers';

export function generateMetadata(): Metadata {
  return { title: getMuseumName() };
}

const SUPPORTERS = [
  {
    name: 'State Culture Capital Foundation',
    href: 'https://www.vkkf.lv/lv',
    logo: `${BASE_PATH}/supporters/vkkf.svg`,
    className: 'h-14',
  },
  {
    name: 'Rothko Museum',
    href: 'https://rothkomuseum.com/',
    logo: `${BASE_PATH}/supporters/rothko.svg`,
    className: 'h-10',
  },
  {
    name: 'Martinsona māja',
    href: 'https://rothkomuseum.com/apmekle/ieplano-apmeklejumu/martinsona-maja/',
    logo: `${BASE_PATH}/supporters/martinsons.svg`,
    className: 'h-10',
  },
];

export default async function HomePage() {
  const year = new Date().getFullYear();
  const canRegisterClass = (await getAllViewerConfigs()).some((v) => !v.parentViewerId && v.settings.classroomEnabled);

  return (
    <>
      <NavBar />
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-blue-50 to-white">
        <main className="flex flex-1 flex-col items-center justify-center p-4 pt-20">
          <div className="w-full max-w-2xl space-y-10">
            <div className="text-center">
              <h1 className="text-4xl font-bold tracking-tight text-gray-900">{getMuseumName()}</h1>
              <p className="mt-3 text-lg text-gray-500">
                Colour a worksheet, photograph it, and see your drawing on a 3D model.
              </p>
              {canRegisterClass && (
                <Button asChild size="lg" className="mt-8">
                  <Link href="/klase">Klases reģistrācija / Register a class</Link>
                </Button>
              )}
            </div>
          </div>
        </main>

        <section className="w-full px-4 mt-10" aria-labelledby="supported-by">
          <div className="max-w-2xl mx-auto text-center">
            <h2
              id="supported-by"
              className="text-xs font-medium uppercase tracking-widest text-gray-400"
            >
              Supported by
            </h2>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
              {SUPPORTERS.map((s) => (
                <a
                  key={s.href}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="opacity-80 transition-opacity hover:opacity-100"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.logo} alt={s.name} className={`${s.className} w-auto`} />
                </a>
              ))}
            </div>
          </div>
        </section>

        <footer className="w-full border-t border-gray-100 bg-white py-5 px-4 mt-10">
          <div className="flex items-center justify-between max-w-2xl mx-auto">
            <p className="text-sm text-gray-400">© {year} All rights reserved</p>
            <a
              href={`${BASE_PATH}/credits`}
              className="text-sm text-gray-300 hover:text-gray-400 transition-colors"
            >
              Credits
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}
