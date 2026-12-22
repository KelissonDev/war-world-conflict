import { useSyncExternalStore } from 'react';

/** Ecrãs fora de uma sala. O endereço guarda o ecrã, para o botão de recuar funcionar. */
export type Route = { screen: 'inicio' | 'criar' | 'solo' } | { screen: 'entrar'; code: string };

export function parseRoute(hash: string): Route {
  const invite = /^#sala=(.+)$/.exec(hash)?.[1];
  if (invite) return { screen: 'entrar', code: invite };
  if (hash === '#/entrar') return { screen: 'entrar', code: '' };
  if (hash === '#/criar') return { screen: 'criar' };
  if (hash === '#/solo') return { screen: 'solo' };
  return { screen: 'inicio' };
}

export function inviteLink(code: string): string {
  // Depois de "#", o código não é enviado a servidores nem fica nos seus registos.
  return `${location.origin}${location.pathname}#sala=${code}`;
}

/** Volta ao ecrã inicial sem deixar o formulário no histórico do browser. */
export function goHome(): void {
  history.replaceState(null, '', location.pathname);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (listener) => {
      addEventListener('hashchange', listener);
      return () => removeEventListener('hashchange', listener);
    },
    () => location.hash,
  );
  return parseRoute(hash);
}
