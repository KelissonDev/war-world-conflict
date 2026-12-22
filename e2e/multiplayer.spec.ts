import { expect, test, type Browser } from '@playwright/test';
import { Player } from './player.js';

async function openTable(browser: Browser): Promise<[Player, Player, Player]> {
  const host = await Player.open(browser, 'Ana', 'Azul');
  const link = await host.createRoom();
  const guests = [await Player.open(browser, 'Rui', 'Vermelho'), await Player.open(browser, 'Bia', 'Verde')] as const;
  for (const guest of guests) await guest.joinByLink(link);
  return [host, ...guests];
}

async function startMatch(browser: Browser) {
  const players = await openTable(browser);
  await players[0].button('Começar partida').click();
  for (const p of players) await expect(p.page.getByText('O teu objetivo secreto')).toBeVisible();
  const turns = await Promise.all(players.map((p) => p.isMyTurn()));
  const active = players[turns.indexOf(true)]!;
  return { players, active, others: players.filter((p) => p !== active) };
}

/** Corta e repõe a rede desta pessoa, incluindo ligações já abertas. */
async function controlNetwork(player: Player) {
  let online = true;
  const sockets = new Set<{ close(): Promise<void> }>();
  await player.page.route(/:3101\//, (route) => (online ? route.continue() : route.abort()));
  await player.page.routeWebSocket(/:3101\//, (ws) => {
    if (!online) return void ws.close();
    ws.connectToServer();
    sockets.add(ws);
  });
  return {
    cut: async () => {
      online = false;
      await Promise.all([...sockets].map((ws) => ws.close()));
      sockets.clear();
    },
    restore: () => {
      online = true;
    },
  };
}

test('três browsers: convite, chat, partida sincronizada e segredos separados', async ({ browser }) => {
  const [host, rui, bia] = await openTable(browser);
  await rui.page.getByLabel('Escrever mensagem').fill('<b>Prontos</b> <img src=x onerror=alert(1)>');
  await rui.button('Enviar').click();
  // Mostrado como texto, sem criar elementos.
  await expect(host.page.getByRole('log', { name: 'Mensagens' })).toContainText('Rui: <b>Prontos</b> <img src=x onerror=alert(1)>');
  await expect(host.page.locator('img[src="x"]')).toHaveCount(0);

  await host.button('Começar partida').click();
  const players = [host, rui, bia];
  for (const p of players) await expect(p.page.getByText('O teu objetivo secreto')).toBeVisible();
  const turns = await Promise.all(players.map((p) => p.isMyTurn()));
  expect(turns.filter(Boolean)).toHaveLength(1);
  const active = players[turns.indexOf(true)]!;
  const watchers = players.filter((p) => p !== active);

  const { from, to } = await active.front();
  await active.reinforce(from);
  await active.pick(from);
  await active.pick(to);
  await active.button('Com 3 dados').click();
  for (const p of watchers) {
    const battle = p.page.getByRole('region', { name: 'Painel de Batalha' });
    await expect(battle.getByText(/Baixas:/)).toBeVisible();
    await expect(battle.getByRole('button')).toHaveCount(0);
  }
  const log = (p: Player) => p.page.getByRole('log', { name: 'Relatório de guerra' }).innerText();
  await expect.poll(async () => new Set(await Promise.all(players.map(log))).size).toBe(1);
  const boards = await Promise.all(players.map((p) => p.board()));
  expect(boards[1]).toEqual(boards[0]);
  expect(boards[2]).toEqual(boards[0]);
  for (const p of players) expect(p.errors).toEqual([]);
});

test('quem perde a rede volta sozinho ao mesmo lugar e recebe o que perdeu', async ({ browser }) => {
  const host = await Player.open(browser, 'Ana', 'Azul');
  const network = await controlNetwork(host);
  const link = await host.createRoom();
  const rui = await Player.open(browser, 'Rui', 'Vermelho');
  await rui.joinByLink(link);

  await network.cut();
  await expect(host.page.getByText('Ligação perdida').last()).toBeVisible();
  await expect(rui.page.getByText(/Sem ligação, \d s para voltar/)).toBeVisible();
  await rui.page.getByLabel('Escrever mensagem').fill('Ainda aí estás?');
  await rui.button('Enviar').click();
  await expect(rui.page.getByRole('log', { name: 'Mensagens' })).toContainText('Tu: Ainda aí estás?');

  network.restore();
  await expect(rui.page.getByText(/Sem ligação/)).toBeHidden();
  await expect(host.page.getByRole('log', { name: 'Mensagens' })).toContainText('Rui: Ainda aí estás?');
  await expect(host.page.getByText('Ana (tu)')).toBeVisible();
  expect(host.errors).toEqual([]);
});

test('esgotado o prazo joga um bot, e ao recarregar a pessoa recupera a vez, o objetivo e o tabuleiro', async ({ browser }) => {
  const { active, others } = await startMatch(browser);
  const objective = active.page.getByText('O teu objetivo secreto').locator('..');
  const secret = await objective.innerText();

  await active.page.goto('about:blank');
  const [watcher] = others;
  await expect(watcher!.page.getByText(/Sem ligação, \d s para voltar/)).toBeVisible();
  await expect(watcher!.page.getByText('Ausente: joga um bot no seu lugar')).toBeVisible({ timeout: 15_000 });
  await expect(watcher!.page.getByRole('heading', { name: `Vez de ${active.name}` })).toBeHidden({ timeout: 40_000 });

  await active.page.goto('/');
  await expect(objective).toHaveText(secret, { useInnerText: true });
  await expect(watcher!.page.getByText('Ausente: joga um bot no seu lugar')).toBeHidden();
  expect(await active.board()).toEqual(await watcher!.board());
});

test('o anfitrião expulsa, e um código errado dá um erro claro', async ({ browser }) => {
  const [host, rui] = await openTable(browser);
  await host.button('Expulsar Rui').click();
  await expect(rui.page.getByText('O anfitrião retirou-te da sala.')).toBeVisible();
  await rui.page.goto('/#/entrar');
  await rui.page.getByLabel('Código da sala').fill('AAAAA-AAAAA');
  await rui.button('Entrar').click();
  await expect(rui.page.getByRole('alert')).toContainText('Sala não encontrada');
});
