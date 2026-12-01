import { describe, expect, it } from 'vitest';
import { applyGameAction, newGameState, publicGameState } from '../src/services/playGames';

const players = [{ id: 'alice' }, { id: 'bob' }];

describe('server-authoritative mini-games', () => {
  it('rejects out-of-turn Tic Tac Toe moves without mutating state', () => {
    const state = newGameState('tictactoe', players);
    const first = applyGameAction('tictactoe', state, 'alice', 'move', 0, players);
    expect(() => applyGameAction('tictactoe', first.state, 'alice', 'move', 1, players)).toThrow('Chưa đến lượt');
    expect(first.state.board[0]).toBe('X');
    expect(first.state.board).toHaveLength(9);
  });

  it('does not expose quiz answer keys to players', () => {
    const state = newGameState('quiz', players);
    const visible = publicGameState('quiz', state, 'alice');
    expect(visible.questions).toHaveLength(1);
    expect(visible.questions?.[0]).not.toHaveProperty('answer');
  });

  it('records incorrect Team Puzzle guesses in the returned authoritative state', () => {
    const state = newGameState('team_puzzle', players);
    const attempt = applyGameAction('team_puzzle', state, 'alice', 'answer', 'not-the-answer', players);
    expect(attempt.complete).toBe(false);
    expect(attempt.state).toMatchObject({ attempts: 1, solved: false });
  });
});
