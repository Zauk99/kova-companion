'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Disc3, FolderOpen, ListMusic, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';

interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof ListMusic;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Cola',
    description: 'CSV y descargas',
    icon: ListMusic,
  },
  {
    href: '/library',
    label: 'Biblioteca',
    description: 'MP3 y etiquetas',
    icon: FolderOpen,
  },
  {
    href: '/settings',
    label: 'Ajustes',
    description: 'Binarios y ritmo',
    icon: SlidersHorizontal,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isShareRoute = pathname === '/share' || pathname.startsWith('/share/');

  if (isShareRoute) {
    return (
      <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-base)]">
        <main className="scroll-area flex-1 overflow-y-auto px-4 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto w-full max-w-md">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-base)] md:flex-row">
      {/* Barra lateral en escritorio */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 md:flex">
        <div className="space-y-8">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-2 py-1 transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
              <Disc3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-2xl leading-none font-normal tracking-tight text-[var(--text-primary)]">
                Kova
              </p>
              <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                Companion
              </p>
            </div>
          </Link>

          <nav aria-label="Navegación principal" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex min-h-[48px] items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    isActive
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      isActive ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-tight">{item.label}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{item.description}</p>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Estudio local
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            MP3 <span className="font-mono text-[var(--text-primary)]">320 kbps</span> · ID3v2.3 · QR Wi-Fi
          </p>
        </div>
      </aside>

      {/* Cabecera compacta en móvil */}
      <header className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 md:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
            <Disc3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-display text-2xl leading-none font-normal text-[var(--text-primary)]">
            Kova <span className="italic text-[var(--text-secondary)]">Companion</span>
          </span>
        </Link>
        <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
          320k
        </span>
      </header>

      {/* Área principal con scroll único */}
      <main className="scroll-area flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto w-full max-w-5xl pb-6 md:pb-8">{children}</div>
      </main>

      {/* Barra de navegación inferior en móvil */}
      <nav
        aria-label="Navegación inferior"
        className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 transition-colors ${
                  isActive
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${isActive ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
