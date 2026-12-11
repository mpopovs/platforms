import { NavBarSupabase } from '@/components/navbar-supabase';
import { rootDomain } from '@/lib/utils';

const SUPPORTERS = [
  {
    name: 'State Culture Capital Foundation',
    href: 'https://www.vkkf.lv/lv',
    logo: '/supporters/vkkf.svg',
    className: 'h-14',
  },
  {
    name: 'Rothko Museum',
    href: 'https://rothkomuseum.com/',
    logo: '/supporters/rothko.svg',
    className: 'h-10',
  },
  {
    name: 'Martinsona māja',
    href: 'https://rothkomuseum.com/apmekle/ieplano-apmeklejumu/martinsona-maja/',
    logo: '/supporters/martinsons.svg',
    className: 'h-10',
  },
];

export default async function HomePage() {
  const year = new Date().getFullYear();

  return (
    <>
      <NavBarSupabase />
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-blue-50 to-white">
        <main className="flex flex-1 flex-col items-center justify-center p-4 pt-20">
          <div className="w-full max-w-2xl space-y-10">
            <div className="text-center">
              <h1 className="text-4xl font-bold tracking-tight text-gray-900">
                {rootDomain}
              </h1>
              <p className="mt-3 text-lg text-gray-500">
                Phygital 3D experience platform
              </p>
            </div>

            <div className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm space-y-4">
              <h2 className="text-xl font-semibold text-gray-800">What is this?</h2>
              <p className="text-gray-600 leading-relaxed">
                This platform lets you create phygital experiences and share them with
                your audience. Admins set up <strong>viewers, 3D models</strong> — each one displays a 3D model
                that visitors can personalise by uploading their own drawings. The uploaded
                image wraps around the model in real time, so every visitor sees a unique result.
              </p>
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
              href="/credits"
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


