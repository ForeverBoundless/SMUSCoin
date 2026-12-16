import { sb } from '@/lib/format';
import type { RoundMoney } from '../luck/rules/games';
import type { TableTone } from './GameTable';

/** "You win", "You lose SB 20" and so on. Rounds with money in them name the amount. */
export function resultTitle(
  outcome: 'wins' | 'losses' | 'ties',
  round?: RoundMoney,
): { title: string; tone: TableTone } {
  if (round) {
    const net = round.payout - round.stake;
    return {
      title:
        net > 0
          ? `You win ${sb(net)}`
          : net < 0
            ? `You lose ${sb(-net)}`
            : `Your ${sb(round.stake)} bet is returned`,
      tone: net > 0 ? 'win' : net < 0 ? 'loss' : 'tie',
    };
  }
  return {
    title: outcome === 'wins' ? 'You win' : outcome === 'losses' ? 'You lose' : 'It’s a tie',
    tone: outcome === 'wins' ? 'win' : outcome === 'losses' ? 'loss' : 'tie',
  };
}
