import { neighboursOf, TERRITORY_IDS, type TerritoryId } from '@war/shared';
import { expect, type Browser, type Page } from '@playwright/test';

/** Pessoa a jogar no seu próprio browser. */
export class Player {
  /** Erros de JavaScript ou da CSP; tem de acabar vazio. */
  readonly errors: string[] = [];

  constructor(
    readonly page: Page,
    readonly name: string,
    readonly color: string,
  ) {
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      // As falhas de rede são provocadas pelos testes de reconexão.
      if (message.type() === 'error' && !/net::ERR|WebSocket|Failed to load resource/.test(message.text())) this.errors.push(message.text());
    });
  }

  static async open(browser: Browser, name: string, color: string, options: Parameters<Browser['newContext']>[0] = {}): Promise<Player> {
    const context = await browser.newContext(options);
    return new Player(await context.newPage(), name, color);
  }

  button(name: string | RegExp) {
    return this.page.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) });
  }

  async identify(): Promise<void> {
    await this.page.getByLabel('Apelido').fill(this.name);
    await this.button(this.color).click();
  }

  async createRoom(): Promise<string> {
    await this.page.goto('/');
    await this.page.getByRole('link', { name: 'Criar sala' }).click();
    await this.identify();
    await this.button('Criar sala').click();
    return this.page.getByLabel('Link de convite').inputValue();
  }

  async joinByLink(link: string): Promise<void> {
    await this.page.goto(link);
    await this.identify();
    await this.button('Entrar').click();
    await this.button('Estou pronto').click();
  }

  async startSolo(speed = 'rapida'): Promise<void> {
    await this.page.goto('/#/solo');
    await this.identify();
    await this.page.getByLabel('Velocidade dos bots').selectOption(speed);
    await this.button('Começar partida').click();
    await expect(this.page.getByText('O teu objetivo secreto')).toBeVisible();
  }

  territory(id: TerritoryId) {
    return this.page.locator(`[data-territory="${id}"]`);
  }

  /** Lê o tabuleiro como um leitor de ecrã: "Brasil, 3 exércitos, azul". */
  async board(): Promise<Record<TerritoryId, { armies: number; color: string }>> {
    const labels = await this.page.locator('[data-territory]').evaluateAll((paths) => paths.map((p) => [p.getAttribute('data-territory'), p.getAttribute('aria-label')]));
    return Object.fromEntries(
      labels.map(([id, label]) => {
        const [, armies, color] = /, (\d+) exércitos?, (\w+)$/.exec(label!)!;
        return [id, { armies: Number(armies), color }];
      }),
    ) as Record<TerritoryId, { armies: number; color: string }>;
  }

  /** Pelo teclado: não depende da posição do território no ecrã. */
  async pick(id: TerritoryId): Promise<void> {
    await this.territory(id).press('Enter');
  }

  async isMyTurn(): Promise<boolean> {
    return this.page.getByRole('heading', { name: 'A tua vez' }).isVisible();
  }

  /** Território próprio com um vizinho inimigo. */
  async front(): Promise<{ from: TerritoryId; to: TerritoryId }> {
    const board = await this.board();
    const mine = this.color.toLowerCase();
    for (const from of TERRITORY_IDS) {
      if (board[from].color !== mine) continue;
      const to = neighboursOf(from).find((n) => board[n].color !== mine);
      if (to) return { from, to };
    }
    throw new Error('Sem fronteiras com inimigos.');
  }

  /** Coloca os reforços na frente. */
  async reinforce(from: TerritoryId): Promise<void> {
    await this.pick(from);
    await this.button(/^Todos \(/).click();
    // Com um continente completo, o bónus tem de ficar lá.
    const board = await this.board();
    for (const id of TERRITORY_IDS) {
      if (await this.button('Confirmar reforços').isEnabled()) break;
      if (board[id].color !== this.color.toLowerCase()) continue;
      await this.pick(id);
      if (await this.button(/^Todos \(/).isEnabled()) await this.button(/^Todos \(/).click();
    }
    await this.button('Confirmar reforços').click();
    await expect(this.button('Terminar ataques')).toBeVisible();
  }
}
