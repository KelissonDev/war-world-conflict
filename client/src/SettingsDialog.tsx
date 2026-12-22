import { useEffect, useRef, type ReactNode } from 'react';
import { play } from './audio';
import { settings, useSettings, type Settings } from './settings';
import { Button, Field, Select } from './ui';

type Volume = 'master' | 'effects' | 'ambience';

export function SettingsButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button onClick={() => dialog.current?.showModal()}>Configurações</Button>
      <dialog
        ref={dialog}
        aria-labelledby="configuracoes"
        className="m-auto max-h-[90dvh] w-[min(34rem,94vw)] overflow-y-auto border border-latao bg-oliva-escuro p-6 text-pergaminho backdrop:bg-carvao/80"
      >
        <SettingsForm />
        <form method="dialog" className="mt-6">
          <Button type="submit" variant="primary" className="w-full">
            Fechar
          </Button>
        </form>
      </dialog>
    </>
  );
}

function SettingsForm() {
  const current = useSettings();
  return (
    <div className="space-y-6">
      <h2 id="configuracoes" className="text-3xl">
        Configurações
      </h2>
      <section className="space-y-3">
        <h3 className="font-semibold">Áudio</h3>
        <Toggle name="muted">Silenciar tudo</Toggle>
        <Slider name="master" label="Volume geral" />
        <Slider name="effects" label="Efeitos" />
        <Slider name="ambience" label="Ambiente (vento)" />
        <Button disabled={current.muted} onClick={() => play('conquista')}>
          Ouvir um exemplo
        </Button>
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold">Acessibilidade</h3>
        <Field label="Animações">
          <Select
            value={current.motion}
            options={{ completa: 'Completas', reduzida: 'Reduzidas (sem movimento)', desligada: 'Desligadas' }}
            onChange={(motion) => settings.set({ motion })}
          />
        </Field>
        <Field label="Tamanho do texto">
          <Select
            value={current.textSize}
            options={{ normal: 'Normal', grande: 'Grande', muito_grande: 'Muito grande' }}
            onChange={(textSize) => settings.set({ textSize })}
          />
        </Field>
        <Toggle name="highContrast">Contraste alto</Toggle>
        <Toggle name="initials">Mostrar as iniciais da cor em cada exército</Toggle>
      </section>
    </div>
  );
}

function Toggle({ name, children }: { name: { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]; children: ReactNode }) {
  const checked = useSettings()[name];
  return (
    <label className="flex min-h-10 items-center gap-3">
      <input type="checkbox" className="size-5 accent-latao" checked={checked} onChange={(e) => settings.set({ [name]: e.target.checked })} />
      {children}
    </label>
  );
}

function Slider({ name, label }: { name: Volume; label: string }) {
  const value = useSettings()[name];
  const percent = Math.round(value * 100);
  // Num telemóvel com o ecrã táctil, o arrasto chega em muitos passos: só se ouve o som ao largar.
  const released = useRef(value);
  useEffect(() => {
    if (released.current === value || name === 'ambience') return;
    const timer = setTimeout(() => {
      released.current = value;
      play('colocar');
    }, 200);
    return () => clearTimeout(timer);
  }, [value, name]);
  return (
    <label className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3">
      {label}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        className="min-h-10 accent-latao"
        onChange={(e) => settings.set({ [name]: Number(e.target.value) / 100 })}
      />
      <span className="text-right tabular-nums">{percent}%</span>
    </label>
  );
}
