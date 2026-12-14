import { BLACK, WHITE, analyzeMove, getGroup, getNeighbors, legalMoves } from "./go-engine.js";

const otherColor = (color) => (color === BLACK ? WHITE : BLACK);
const center = (size) => (size - 1) / 2;

function proximity(game, row, col) {
  let score = 0;
  for (let r = 0; r < game.size; r += 1) {
    for (let c = 0; c < game.size; c += 1) {
      if (!game.board[r][c]) continue;
      const distance = Math.abs(row - r) + Math.abs(col - c);
      if (distance === 1) score += 1.8;
      else if (distance === 2) score += 0.65;
    }
  }
  return score;
}

function candidates(game, color, limit) {
  const all = legalMoves(game, color);
  if (!all.length) return [];
  const hasStones = game.board.some((row) => row.some(Boolean));
  const near = hasStones
    ? all.filter(([row, col]) => proximity(game, row, col) > 0)
    : all;
  const pool = near.length ? near : all;
  return pool
    .map((move) => ({ move, rank: proximity(game, ...move) + Math.random() * 0.2 }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map(({ move }) => move);
}

function evaluateMove(game, move, color) {
  const [row, col] = move;
  const result = analyzeMove(game, row, col, color);
  if (!result.legal) return -Infinity;

  let value = result.captured.length * 14;
  const own = result.ownGroup;
  const libertyCount = own.liberties.size;
  value += Math.min(own.stones.length, 8) * 0.85;
  value += Math.min(libertyCount, 5) * 1.15;
  if (libertyCount === 1) value -= 12;
  else if (libertyCount === 2) value -= 3.5;

  const seen = new Set();
  for (const [nextRow, nextCol] of getNeighbors(row, col, game.size)) {
    const neighbor = game.board[nextRow][nextCol];
    if (!neighbor || neighbor === color) continue;
    const key = `${nextRow},${nextCol}`;
    if (seen.has(key)) continue;
    const group = getGroup(game.board, nextRow, nextCol);
    for (const [stoneRow, stoneCol] of group.stones) seen.add(`${stoneRow},${stoneCol}`);
    if (group.liberties.size === 1) value += group.stones.length * 7;
    else if (group.liberties.size === 2) value += group.stones.length * 1.5;
  }

  const adjacentFriendly = getNeighbors(row, col, game.size).filter(([r, c]) => game.board[r][c] === color).length;
  const adjacentEnemy = getNeighbors(row, col, game.size).filter(([r, c]) => game.board[r][c] === otherColor(color)).length;
  value += adjacentFriendly * 1.2 + adjacentEnemy * 0.55;

  const edgeDistance = Math.min(row, col, game.size - 1 - row, game.size - 1 - col);
  const distanceFromCenter = Math.abs(row - center(game.size)) + Math.abs(col - center(game.size));
  if (game.moveNumber < game.size) value += Math.max(-3, 5 - distanceFromCenter * 0.5);
  if (edgeDistance === 0) value -= 1.2;
  if (edgeDistance >= 2 && edgeDistance <= 4) value += 0.6;
  if (adjacentFriendly === 0 && adjacentEnemy === 0 && game.moveNumber > 8) value -= 1.5;

  return value;
}

function positionPotential(game, color) {
  let result = 0;
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const stone = game.board[row][col];
      if (stone === color) result += 1;
      else if (stone === otherColor(color)) result -= 1;
    }
  }
  return result;
}

function rankMoves(game, moves, color, noise) {
  const currentPotential = positionPotential(game, color);
  return moves.map((move) => {
    const score = evaluateMove(game, move, color);
    const result = analyzeMove(game, ...move, color);
    let positional = score;
    if (result.legal) {
      const next = { ...game, board: result.board, turn: otherColor(color) };
      positional += (positionPotential(next, color) - currentPotential) * 0.15;
    }
    return { move, score: positional + (Math.random() - 0.5) * noise };
  }).sort((a, b) => b.score - a.score);
}

function shallowReplyPenalty(game, move, color, replyLimit) {
  const played = analyzeMove(game, ...move, color);
  if (!played.legal) return Infinity;
  const next = {
    ...game,
    board: played.board,
    turn: otherColor(color),
    koPoint: null,
    status: "playing",
  };
  const replies = candidates(next, otherColor(color), replyLimit);
  let strongestReply = 0;
  for (const reply of replies) {
    strongestReply = Math.max(strongestReply, evaluateMove(next, reply, otherColor(color)));
  }
  return strongestReply;
}

export function getCpuProfile(level) {
  const safeLevel = Math.max(1, Math.min(20, Number(level) || 1));
  if (safeLevel <= 5) return { level: safeLevel, tier: "Beginner", description: "A deliberately limited local heuristic; learning-friendly, not a strong Go player." };
  if (safeLevel <= 10) return { level: safeLevel, tier: "Intermediate", description: "Tactical capture and connection heuristics; still far below a dedicated Go engine." };
  if (safeLevel <= 14) return { level: safeLevel, tier: "Advanced", description: "More candidate reading with a shallow reply check; not professional-strength Go." };
  if (safeLevel <= 18) return { level: safeLevel, tier: "High-budget heuristic", description: "A higher-budget local heuristic with more reply checks; not a Go engine or professional-strength opponent." };
  if (safeLevel === 19) return { level: safeLevel, tier: "Very high-budget heuristic", description: "Very high local search budget, but still a heuristic—not a Go engine or human-rank strength." };
  return { level: safeLevel, tier: "Maximum local heuristic", description: "Maximum available browser heuristic search. KataGo and model weights are not bundled; this is not God-tier Go strength." };
}

export function chooseCpuMove(game, level = 5, color = game.turn) {
  const safeLevel = Math.max(1, Math.min(20, Number(level) || 1));
  const available = legalMoves(game, color);
  if (!available.length) return null;

  if (safeLevel <= 2) return available[Math.floor(Math.random() * available.length)];

  const candidateLimit = safeLevel <= 5 ? 35
    : safeLevel <= 10 ? 65
      : safeLevel <= 14 ? 100
        : Math.min(210, 90 + (safeLevel - 14) * 20);
  const moves = candidates(game, color, candidateLimit);
  if (safeLevel <= 5) {
    const ranked = rankMoves(game, moves, color, 18 - safeLevel * 2);
    const choiceBand = Math.max(1, 7 - safeLevel);
    return ranked[Math.floor(Math.random() * Math.min(choiceBand, ranked.length))].move;
  }

  const noise = safeLevel <= 10 ? 6 - (safeLevel - 6) * 0.9
    : safeLevel <= 14 ? 2.4 - (safeLevel - 11) * 0.4
      : Math.max(0.15, 1.4 - (safeLevel - 15) * 0.25);
  let ranked = rankMoves(game, moves, color, noise);
  if (safeLevel >= 11) {
    const shortlist = ranked.slice(0, safeLevel >= 15 ? 8 + (safeLevel - 14) * 2 : 6 + (safeLevel - 10));
    const replyLimit = safeLevel >= 15 ? 8 + (safeLevel - 14) * 4 : 8 + (safeLevel - 11) * 2;
    const replyWeight = safeLevel >= 15 ? 0.25 + (safeLevel - 15) * 0.025 : 0.2 + (safeLevel - 11) * 0.02;
    ranked = shortlist.map((candidate) => ({
      ...candidate,
      score: candidate.score - shallowReplyPenalty(game, candidate.move, color, replyLimit) * replyWeight,
    })).sort((a, b) => b.score - a.score);
  }
  return ranked[0]?.move ?? available[0];
}
