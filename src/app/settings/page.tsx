import { SettingsForm } from '@/components/settings/SettingsForm';
import { SystemDiagnosticsCard } from '@/components/settings/SystemDiagnosticsCard';

export default function SettingsPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-[var(--border-subtle)] pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">
          Estudio local · Ajustes
        </p>
        <h1 className="mt-1 font-display text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Ajustes y diagnóstico
        </h1>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Comprueba que los binarios externos estén listos en tu equipo y calibra
          el ritmo de descarga para listas extensas.
        </p>
      </header>

      <SystemDiagnosticsCard />
      <SettingsForm />
    </div>
  );
}
