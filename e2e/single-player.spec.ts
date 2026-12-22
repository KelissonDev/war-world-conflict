import { expect, test } from '@playwright/test';
import { Player } from './player.js';

test('jogada completa contra bots: reforçar, atacar, remanejar, guardar e retomar', async ({ browser }) => {
  const me = await Player.open(browser, 'General', 'Azul');
  const { page } = me;
  await me.startSolo();
  await expect(page.getByRole('heading', { name: 'A tua vez' })).toBeVisible({ timeout: 30_000 });

  const { from, to } = await me.front();
  const before = await me.board();
  await me.reinforce(from);
  expect((await me.board())[from].armies).toBeGreaterThan(before[from].armies);

  await me.pick(from);
  await me.pick(to);
  const battle = page.getByRole('region', { name: 'Painel de Batalha' });
  await battle.getByRole('button', { name: 'Com 3 dados' }).click();
  await expect(battle.getByRole('img', { name: /Dados do ataque: \d, \d, \d/ })).toBeVisible();
  await expect(battle.getByText(/Baixas: \d no ataque, \d na defesa/)).toBeVisible();
  if (await battle.getByText('Conquistado!').isVisible()) await battle.getByRole('button', { name: '1', exact: true }).click();
  await me.button('Terminar ataques').click();
  // Devagar, para haver tempo de pausar durante a vez dos bots.
  await page.getByLabel('Velocidade dos bots').selectOption('lenta');
  await me.button('Terminar jogada').click();
  await expect(page.getByRole('heading', { name: /Vez de/ })).toBeVisible();

  await me.button('Pausar').click();
  await expect(page.getByText('A partida está em pausa.')).toBeVisible();
  const saved = await me.board();
  const history = await page.getByRole('log', { name: 'Relatório de guerra' }).innerText();
  await me.button('Guardar e sair').click();
  await expect(page.getByRole('heading', { name: 'Partidas guardadas' })).toBeVisible();
  await page.reload();
  await me.button('Retomar').click();
  await expect(page.getByText('A partida está em pausa.')).toBeVisible();
  expect(await me.board()).toEqual(saved);
  await expect(page.getByRole('log', { name: 'Relatório de guerra' })).toHaveText(history, { useInnerText: true });
  expect(me.errors).toEqual([]);
});

test('configurações aplicam-se logo e mantêm-se ao recarregar', async ({ browser }) => {
  const me = await Player.open(browser, 'General', 'Azul', { reducedMotion: 'reduce' });
  const { page } = me;
  await page.goto('/');
  const html = page.locator('html');
  // Sem escolha feita, respeita a preferência do sistema.
  await expect(html).toHaveAttribute('data-motion', 'reduzida');

  await me.button('Configurações').click();
  await page.getByLabel('Animações').selectOption('desligada');
  await page.getByLabel('Tamanho do texto').selectOption('grande');
  await page.getByLabel('Contraste alto').check();
  await page.getByLabel('Silenciar tudo').check();
  await page.getByLabel('Efeitos').fill('30');
  await me.button('Fechar').click();
  await page.reload();
  await expect(html).toHaveAttribute('data-motion', 'desligada');
  await expect(html).toHaveAttribute('data-contrast', 'alto');
  await expect(html).toHaveCSS('font-size', '18.4px');
  await me.button('Configurações').click();
  await expect(page.getByLabel('Silenciar tudo')).toBeChecked();
  await expect(page.getByLabel('Efeitos')).toHaveValue('30');
  expect(me.errors).toEqual([]);
});

test('no telemóvel, as zonas alternam por separadores sem transbordar', async ({ browser }) => {
  const me = await Player.open(browser, 'General', 'Azul', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await me.startSolo('lenta');
  await me.button('Jogadores').click();
  await expect(me.page.getByRole('cell', { name: /General \(tu\)/ })).toBeVisible();
  await expect(me.page.getByText('O teu objetivo secreto')).toBeHidden();
  await me.button('Relatório').click();
  await expect(me.page.getByRole('log', { name: 'Relatório de guerra' })).toBeVisible();
  const overflow = await me.page.locator('html').evaluate((html) => html.scrollWidth - html.clientWidth);
  expect(overflow).toBe(0);
});

test('uma partida jogada até ao fim mostra o resultado', async ({ browser }) => {
  test.setTimeout(150_000);
  const me = await Player.open(browser, 'General', 'Azul');
  const { page } = me;
  await page.goto('/#/solo');
  await me.identify();
  await me.button('Retirar bot 2').click();
  await page.getByLabel('Dificuldade do bot 1').selectOption('muito_dificil');
  await page.getByLabel('Velocidade dos bots').selectOption('rapida');
  await me.button('Começar partida').click();

  // Só reforça e passa a vez: o bot acaba por cumprir o objetivo.
  const over = page.getByRole('heading', { name: 'Derrota' });
  const myTurn = page.getByRole('heading', { name: 'A tua vez' });
  for (;;) {
    await expect(over.or(myTurn)).toBeVisible({ timeout: 60_000 });
    if (await over.isVisible()) break;
    await me.reinforce((await me.front()).from);
    await me.button('Terminar ataques').click();
    await me.button('Terminar jogada').click();
    await expect(myTurn).toBeHidden();
  }
  await expect(page.getByText('Falcão venceu a partida')).toBeVisible();
  await expect(page.getByText(/Objetivo cumprido:|Foi o último jogador/)).toBeVisible();
  await expect(page.getByRole('row', { name: /^Branco Falcão/ })).toBeVisible();
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
  await me.button('Ver o tabuleiro').click();
  await expect(page.getByRole('heading', { name: 'Falcão venceu' })).toBeVisible();
  await me.button('Sair').click();
  await expect(page.getByRole('heading', { name: 'Single Player' })).toBeVisible();
  // Uma partida terminada já não se pode retomar.
  await expect(page.getByRole('heading', { name: 'Partidas guardadas' })).toHaveCount(0);
  expect(me.errors).toEqual([]);
});
