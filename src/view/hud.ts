import type { Match } from '../core/match';
import { JUMP_COST, MOVE_BUDGET } from '../core/rules';

export function element<T extends HTMLElement>(id: string): T {
  const item = document.getElementById(id);
  if (!item) throw new Error('Missing interface element: ' + id);
  return item as T;
}

export class Hud {
  readonly restart = element<HTMLButtonElement>('restart');
  readonly replay = element<HTMLButtonElement>('replay');
  readonly skip = element<HTMLButtonElement>('skip');
  private readonly status = element('turn-status');
  private readonly playerHealth = element<HTMLProgressElement>('player-health');
  private readonly botHealth = element<HTMLProgressElement>('bot-health');
  private readonly playerPoints = element('player-hp');
  private readonly botPoints = element('bot-hp');
  private readonly movement = element<HTMLProgressElement>('movement');
  private readonly charge = element<HTMLProgressElement>('charge');
  private readonly result = element('result');
  private readonly resultTitle = element('result-title');

  update(match: Match): void {
    const [player, bot] = match.fighters;
    this.playerHealth.value = player.health;
    this.botHealth.value = bot.health;
    this.playerPoints.textContent = String(player.health);
    this.botPoints.textContent = String(bot.health);
    this.movement.value = match.phase === 'aim' && match.active === 0
      ? Math.round(match.movement / MOVE_BUDGET * 100)
      : 0;
    this.movement.dataset.low = String(match.movement < JUMP_COST);
    this.charge.value = Math.round((match.charge ?? 0) * 100);
    this.skip.disabled = !match.canAct(0) || match.charge !== null;

    const status = match.phase === 'aim' ? (match.active === 0 ? 'Твой ход' : 'Ход бота')
      : match.phase === 'finished' ? 'Матч окончен' : 'Выстрел';
    if (this.status.textContent !== status) this.status.textContent = status;
    this.status.dataset.tone = match.phase === 'aim' ? (match.active === 0 ? 'player' : 'bot') : 'neutral';

    if (match.outcome === null) {
      this.result.hidden = true;
    } else if (this.result.hidden) {
      this.resultTitle.textContent = match.outcome === 'draw' ? 'Ничья' : match.outcome === 0 ? 'Победа' : 'Поражение';
      this.result.hidden = false;
      this.replay.focus({ preventScroll: true });
    }
  }
}
