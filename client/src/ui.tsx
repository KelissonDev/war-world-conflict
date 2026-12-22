import { PLAYER_COLORS, type PlayerColor } from '@war/shared';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { COLOR_LABELS } from './labels';
import { PLAYER_STYLES } from './map/theme';
import { useSettings } from './settings';

const VARIANTS = {
  primary: 'border-latao bg-latao font-semibold text-carvao enabled:hover:border-pergaminho enabled:hover:bg-pergaminho',
  secondary: 'border-oliva bg-carvao text-pergaminho enabled:hover:border-latao',
  danger: 'border-tijolo bg-tijolo font-semibold text-pergaminho enabled:hover:border-pergaminho',
  /** Sobre papel. */
  ink: 'border-couro bg-couro text-pergaminho enabled:hover:border-tijolo',
};
type Variant = keyof typeof VARIANTS;
const BUTTON = 'inline-flex min-h-10 items-center justify-center whitespace-nowrap border px-3 py-1.5';

export function Button({ variant = 'secondary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button type="button" {...props} className={`${BUTTON} disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTS[variant]} ${className}`} />
  );
}

export function LinkButton({ href, variant = 'secondary', className = '', children }: { href: string; variant?: Variant; className?: string; children: ReactNode }) {
  return (
    <a href={href} className={`${BUTTON} ${VARIANTS[variant].replaceAll('enabled:', '')} ${className}`}>
      {children}
    </a>
  );
}

export const FIELD = 'min-h-10 w-full border border-oliva bg-carvao px-3 py-1.5 text-pergaminho';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-caqui">
      {label}
      <span className="mt-1 block text-base">{children}</span>
    </label>
  );
}

export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: Record<T, string>; onChange: (value: T) => void; label?: string }) {
  return (
    <select className={FIELD} value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)}>
      {(Object.entries(options) as [T, string][]).map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}

export function ColorDot({ color }: { color: PlayerColor }) {
  const { initials } = useSettings();
  const style = PLAYER_STYLES[color];
  return (
    <span
      role="img"
      aria-label={COLOR_LABELS[color]}
      className={`inline-grid shrink-0 place-items-center rounded-full border border-caqui text-[0.6rem] font-bold ${initials ? 'size-5' : 'size-4'}`}
      style={{ background: style.fill, color: style.text }}
    >
      {initials && style.initials}
    </span>
  );
}

export function ColorPicker({ value, taken = [], onChange }: { value: PlayerColor; taken?: readonly PlayerColor[]; onChange: (color: PlayerColor) => void }) {
  return (
    <fieldset>
      <legend className="text-sm text-caqui">Cor dos exércitos</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {PLAYER_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={COLOR_LABELS[color]}
            aria-pressed={value === color}
            disabled={taken.includes(color)}
            onClick={() => onChange(color)}
            className={`size-10 rounded-full border-2 disabled:opacity-20 ${value === color ? 'border-latao ring-3 ring-latao' : 'border-caqui'}`}
            style={{ background: PLAYER_STYLES[color].fill }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Ecrã com título. O foco vai para o título, para os leitores de ecrã anunciarem a mudança. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <main className="flex-1 overflow-y-auto">
      <div className="anim-enter mx-auto w-full max-w-3xl px-4 py-8">
        <h1 ref={heading} tabIndex={-1} className="text-5xl">
          {title}
        </h1>
        <div className="mt-6 space-y-8">{children}</div>
      </div>
    </main>
  );
}
