import test from "node:test";
import assert from "node:assert/strict";
import { BLACK, WHITE, analyzeMove, createGame, getGroup, hasLegalMove, passTurn, playMove, scorePosition, undoMove } from "../go-engine.js";
import { chooseCpuMove } from "../cpu-ai.js";

test("a move captures an adjacent group after its last liberty is filled", () => {
  const game = createGame(9);
  game.board[2][2] = WHITE;
  game.board[1][2] = BLACK;
  game.board[2][1] = BLACK;
  game.board[3][2] = BLACK;

  const result = playMove(game, 2, 3);

  assert.equal(result.legal, true);
  assert.deepEqual(result.captured, [[2, 2]]);
  assert.equal(game.board[2][2], 0);
  assert.equal(game.captures[BLACK], 1);
  assert.equal(game.turn, WHITE);
});

test("suicide is illegal and does not change the position", () => {
  const game = createGame(9);
  game.board[1][2] = WHITE;
  game.board[2][1] = WHITE;
  game.board[2][3] = WHITE;
  game.board[3][2] = WHITE;
  const before = game.board.map((row) => row.slice());

  const result = playMove(game, 2, 2);

  assert.equal(result.legal, false);
  assert.match(result.reason, /Suicide/);
  assert.deepEqual(game.board, before);
  assert.equal(game.turn, BLACK);
});

test("a single-stone ko forbids immediate recapture", () => {
  const game = createGame(9);
  game.board[0][1] = BLACK;
  game.board[1][0] = BLACK;
  game.board[2][1] = BLACK;
  game.board[1][1] = WHITE;
  game.board[0][2] = WHITE;
  game.board[2][2] = WHITE;
  game.board[1][3] = WHITE;

  const capture = playMove(game, 1, 2);
  assert.equal(capture.legal, true);
  assert.deepEqual(game.koPoint, [1, 1]);
  assert.equal(analyzeMove(game, 1, 1).legal, false);
  assert.equal(game.board[1][2], BLACK);
});

test("connected stones share liberties and a group is captured together", () => {
  const board = Array.from({ length: 5 }, () => Array(5).fill(0));
  board[2][2] = WHITE;
  board[2][3] = WHITE;
  board[1][2] = BLACK;
  board[1][3] = BLACK;
  board[3][2] = BLACK;
  board[3][3] = BLACK;
  board[2][1] = BLACK;
  board[2][4] = BLACK;
  const group = getGroup(board, 2, 2);
  assert.equal(group.stones.length, 2);
  assert.equal(group.liberties.size, 0);
});

test("two consecutive passes end the game and undo restores the prior state", () => {
  const game = createGame(9);
  assert.equal(passTurn(game).ended, false);
  const result = passTurn(game);
  assert.equal(result.ended, true);
  assert.equal(game.status, "finished");
  assert.equal(undoMove(game), true);
  assert.equal(game.status, "playing");
  assert.equal(game.turn, WHITE);
  assert.equal(game.consecutivePasses, 1);
});

test("the game also ends when neither color has a legal move", () => {
  const game = createGame(9);
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      game.board[row][col] = (row + col) % 2 === 0 ? BLACK : WHITE;
    }
  }
  assert.equal(hasLegalMove(game, BLACK), false);
  assert.equal(hasLegalMove(game, WHITE), false);

  const result = passTurn(game);

  assert.equal(result.ended, true);
  assert.equal(result.endedBy, "no-legal-moves");
  assert.equal(game.status, "finished");
});

test("Chinese area scoring counts enclosed empty area, stones, and White komi", () => {
  const game = createGame(9, 7.5);
  for (let row = 3; row <= 5; row += 1) {
    for (let col = 3; col <= 5; col += 1) {
      if (row !== 4 || col !== 4) game.board[row][col] = BLACK;
    }
  }
  const score = scorePosition(game);
  assert.equal(score.stones[BLACK], 8);
  assert.equal(score.territory[BLACK], 1);
  assert.equal(score.black, 9);
  assert.equal(score.white, 7.5);
  assert.equal(score.winner, BLACK);
});

test("one isolated stone does not claim the entire open board as territory", () => {
  const game = createGame(9);
  game.board[0][0] = BLACK;
  const score = scorePosition(game);
  assert.equal(score.black, 1);
  assert.equal(score.territory[BLACK], 0);
  assert.equal(score.white, 7.5);
});

test("CPU levels return legal moves on a small board", () => {
  for (const level of Array.from({ length: 20 }, (_, index) => index + 1)) {
    const game = createGame(9);
    game.board[4][4] = BLACK;
    game.turn = WHITE;
    const move = chooseCpuMove(game, level, WHITE);
    assert.ok(move, `level ${level} should find a legal move`);
    assert.equal(analyzeMove(game, move[0], move[1], WHITE).legal, true);
  }
});
