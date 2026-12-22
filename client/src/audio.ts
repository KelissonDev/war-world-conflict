import type { GameEvent, PlayerId } from '@war/shared';
import { settings } from './settings';

/**
 * Sons sintetizados com Web Audio: não há ficheiros para descarregar nem licenças de terceiros.
 * O browser só permite som depois de um gesto, por isso o contexto nasce no primeiro.
 */
export type Sound = 'dados' | 'combate' | 'conquista' | 'colocar' | 'vez' | 'mensagem' | 'vitoria' | 'derrota';

interface Engine {
  readonly context: AudioContext;
  readonly master: GainNode;
  readonly effects: GainNode;
  readonly ambience: GainNode;
  readonly noise: AudioBuffer;
}
let engine: Engine | null = null;

function applyVolumes(): void {
  if (!engine) return;
  const { muted, master, effects, ambience } = settings.get();
  const now = engine.context.currentTime;
  engine.master.gain.setTargetAtTime(muted ? 0 : master, now, 0.02);
  engine.effects.gain.setTargetAtTime(effects, now, 0.02);
  engine.ambience.gain.setTargetAtTime(ambience, now, 0.2);
}

function createEngine(): Engine {
  const context = new AudioContext();
  const gain = (to: AudioNode) => {
    const node = context.createGain();
    node.gain.value = 0;
    node.connect(to);
    return node;
  };
  const master = gain(context.destination);
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const created = { context, master, effects: gain(master), ambience: gain(master), noise };

  // Ambiente: vento grave, com uma oscilação lenta.
  const wind = context.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const sway = context.createOscillator();
  sway.frequency.value = 0.09;
  const depth = context.createGain();
  depth.gain.value = 160;
  sway.connect(depth).connect(filter.frequency);
  const level = context.createGain();
  level.gain.value = 0.35;
  wind.connect(filter).connect(level).connect(created.ambience);
  wind.start();
  sway.start();
  return created;
}

export function startAudio(): void {
  const unlock = () => {
    removeEventListener('pointerdown', unlock);
    removeEventListener('keydown', unlock);
    engine = createEngine();
    applyVolumes();
  };
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);
  settings.subscribe(applyVolumes);
}

/** Som curto que decai: um tom ou, sem frequência, ruído filtrado. */
function hit(at: number, length: number, volume: number, tone: { type: OscillatorType; from: number; to?: number } | { cutoff: number }): void {
  if (!engine) return;
  const { context, effects, noise } = engine;
  const start = context.currentTime + at;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
  envelope.connect(effects);
  const filter = context.createBiquadFilter();
  filter.connect(envelope);
  filter.type = 'lowpass';
  let source: AudioScheduledSourceNode;
  if ('cutoff' in tone) {
    const buffer = context.createBufferSource();
    buffer.buffer = noise;
    filter.frequency.value = tone.cutoff;
    source = buffer;
  } else {
    const oscillator = context.createOscillator();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.from, start);
    if (tone.to) oscillator.frequency.exponentialRampToValueAtTime(tone.to, start + length);
    filter.frequency.value = 1800;
    source = oscillator;
  }
  source.connect(filter);
  source.start(start);
  source.stop(start + length);
}

const bugle = (notes: readonly number[], step: number, volume = 0.16) =>
  notes.forEach((from, i) => hit(i * step, i === notes.length - 1 ? step * 3 : step * 1.1, volume, { type: 'sawtooth', from }));

const SOUNDS: Record<Sound, () => void> = {
  dados: () => [0, 0.06, 0.11, 0.19, 0.3].forEach((at) => hit(at, 0.05, 0.35, { cutoff: 5200 })),
  combate: () => {
    SOUNDS.dados();
    hit(0.35, 0.5, 0.7, { type: 'sine', from: 95, to: 32 });
    hit(0.35, 0.35, 0.4, { cutoff: 700 });
  },
  conquista: () => bugle([392, 523, 659], 0.13),
  colocar: () => hit(0, 0.09, 0.4, { cutoff: 1500 }),
  vez: () => bugle([392, 523], 0.16),
  mensagem: () => hit(0, 0.1, 0.12, { type: 'square', from: 880 }),
  vitoria: () => bugle([392, 392, 523, 659, 784], 0.17, 0.2),
  derrota: () => bugle([330, 294, 247, 196], 0.3, 0.12),
};

export function play(sound: Sound): void {
  // Uma página em segundo plano não deve fazer barulho a cada jogada dos bots.
  if (engine && !settings.get().muted && !document.hidden) SOUNDS[sound]();
}

/** O som mais importante de um conjunto de acontecimentos. */
export function soundFor(events: readonly GameEvent[], me: PlayerId): Sound | null {
  const find = <T extends GameEvent['type']>(type: T) => events.find((e): e is Extract<GameEvent, { type: T }> => e.type === type);
  const won = find('gameWon');
  if (won) return won.victory.playerId === me ? 'vitoria' : 'derrota';
  if (find('territoryConquered')) return 'conquista';
  if (find('battle')) return 'combate';
  if (find('turnStarted')?.playerId === me) return 'vez';
  if (find('armiesPlaced') ?? find('cardsTraded')) return 'colocar';
  return null;
}
