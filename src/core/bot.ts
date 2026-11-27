import { blastDamage, launchRocket, stepRocket } from './rocket';
import { distance } from './rules';
import type { Match } from './match';

export type Shot = { angle: number; power: number };
const POWERS = [0.3, 0.4, 0.5, 0.59, 0.67, 0.74, 0.81, 0.88, 0.94, 1];
const AIM_ERROR = [0.11, -0.075, 0.04, -0.045];

export function chooseBotShot(match: Match): Shot {
  const [player, bot] = match.fighters;
  const facingRight = player.x >= bot.x;
  let bestShot: Shot = { angle: match.angle, power: 0.65 };
  let bestScore = -Infinity;

  for (let ray = 0; ray < 24; ray += 1) {
    const elevation = -1.42 + ray * 0.09;
    const angle = facingRight ? elevation : Math.PI - elevation;
    for (const power of POWERS) {
      const rocket = launchRocket(bot, angle, power);
      let impact = stepRocket(rocket, match.terrain, match.fighters);
      let closest = distance(rocket, player);
      while (!impact) {
        impact = stepRocket(rocket, match.terrain, match.fighters);
        closest = Math.min(closest, distance(rocket, player));
      }
      const enemyDamage = impact.kind === 'blast' ? blastDamage(impact, player) : 0;
      const selfDamage = impact.kind === 'blast' ? blastDamage(impact, bot) : 0;
      const score = enemyDamage * 3 - selfDamage * 4 - closest * 0.14;
      if (score <= bestScore) continue;
      bestScore = score;
      bestShot = { angle, power };
    }
  }

  const error = AIM_ERROR[(Math.floor(match.turn / 2) - 1 + AIM_ERROR.length) % AIM_ERROR.length];
  return { ...bestShot, angle: bestShot.angle + error };
}
