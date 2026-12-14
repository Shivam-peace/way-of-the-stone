export const BLACK = 1;
export const WHITE = 2;

const otherColor = (color) => (color === BLACK ? WHITE : BLACK);

export function createGame(size = 19, komi = 7.5) {
  if (![9, 13, 19].includes(size)) throw new RangeError("Board size must be 9, 13, or 19.");
  return {
    size,
    komi,
    board: Array.from({ length: size }, () => Array(size).fill(0)),
    turn: BLACK,
    captures: { [BLACK]: 0, [WHITE]: 0 },
    consecutivePasses: 0,
    koPoint: null,
    lastMove: null,
    moveNumber: 0,
    status: "playing",
    winner: null,
    resignation: null,
    endedBy: null,
    history: [],
  };
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function boardKey(board) {
  return board.map((row) => row.join("")).join("/");
}

export function getNeighbors(row, col, size) {
  const neighbors = [];
  if (row > 0) neighbors.push([row - 1, col]);
  if (row + 1 < size) neighbors.push([row + 1, col]);
  if (col > 0) neighbors.push([row, col - 1]);
  if (col + 1 < size) neighbors.push([row, col + 1]);
  return neighbors;
}

export function getGroup(board, row, col) {
  const color = board[row]?.[col];
  if (!color) return { color: 0, stones: [], liberties: new Set() };

  const size = board.length;
  const stones = [];
  const liberties = new Set();
  const seen = new Set([`${row},${col}`]);
  const queue = [[row, col]];

  while (queue.length) {
    const [currentRow, currentCol] = queue.pop();
    stones.push([currentRow, currentCol]);
    for (const [nextRow, nextCol] of getNeighbors(currentRow, currentCol, size)) {
      const key = `${nextRow},${nextCol}`;
      if (board[nextRow][nextCol] === 0) {
        liberties.add(key);
      } else if (board[nextRow][nextCol] === color && !seen.has(key)) {
        seen.add(key);
        queue.push([nextRow, nextCol]);
      }
    }
  }

  return { color, stones, liberties };
}

export function getLiberties(board, row, col) {
  return getGroup(board, row, col).liberties;
}

export function analyzeMove(game, row, col, color = game.turn) {
  if (game.status !== "playing") return { legal: false, reason: "The game is over." };
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= game.size || col >= game.size) {
    return { legal: false, reason: "That point is outside the board." };
  }
  if (game.board[row][col] !== 0) return { legal: false, reason: "That intersection is occupied." };
  if (color !== game.turn) return { legal: false, reason: "It is not that color's turn." };
  if (game.koPoint?.[0] === row && game.koPoint?.[1] === col) {
    return { legal: false, reason: "The ko rule forbids immediately recapturing here." };
  }

  const board = cloneBoard(game.board);
  board[row][col] = color;
  const captured = [];
  const checked = new Set();

  for (const [nextRow, nextCol] of getNeighbors(row, col, game.size)) {
    if (board[nextRow][nextCol] !== otherColor(color)) continue;
    const key = `${nextRow},${nextCol}`;
    if (checked.has(key)) continue;
    const group = getGroup(board, nextRow, nextCol);
    for (const [stoneRow, stoneCol] of group.stones) checked.add(`${stoneRow},${stoneCol}`);
    if (group.liberties.size === 0) captured.push(...group.stones);
  }

  for (const [capturedRow, capturedCol] of captured) board[capturedRow][capturedCol] = 0;
  const ownGroup = getGroup(board, row, col);
  if (ownGroup.liberties.size === 0) return { legal: false, reason: "Suicide is not allowed unless the move captures first." };

  const koPoint = captured.length === 1 && ownGroup.stones.length === 1 && ownGroup.liberties.size === 1
    ? captured[0]
    : null;
  return { legal: true, board, captured, koPoint, ownGroup };
}

function saveUndoState(game) {
  game.history.push({
    board: cloneBoard(game.board),
    turn: game.turn,
    captures: { ...game.captures },
    consecutivePasses: game.consecutivePasses,
    koPoint: game.koPoint ? [...game.koPoint] : null,
    lastMove: game.lastMove ? { ...game.lastMove } : null,
    moveNumber: game.moveNumber,
    status: game.status,
    winner: game.winner,
    resignation: game.resignation,
    endedBy: game.endedBy,
  });
}

export function hasLegalMove(game, color = game.turn) {
  if (game.status !== "playing") return false;
  const position = {
    ...game,
    turn: color,
    koPoint: color === game.turn ? game.koPoint : null,
  };
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      if (analyzeMove(position, row, col, color).legal) return true;
    }
  }
  return false;
}

function finishForNoMoves(game) {
  if (hasLegalMove(game, BLACK) || hasLegalMove(game, WHITE)) return false;
  game.status = "finished";
  game.endedBy = "no-legal-moves";
  game.winner = scorePosition(game).winner;
  return true;
}

export function playMove(game, row, col) {
  const result = analyzeMove(game, row, col);
  if (!result.legal) return result;

  saveUndoState(game);
  const color = game.turn;
  game.board = result.board;
  game.captures[color] += result.captured.length;
  game.koPoint = result.koPoint;
  game.consecutivePasses = 0;
  game.lastMove = { row, col, color, type: "move", captured: result.captured.length };
  game.moveNumber += 1;
  game.turn = otherColor(color);
  const ended = finishForNoMoves(game);
  return {
    legal: true,
    captured: result.captured,
    color,
    nextTurn: game.turn,
    ended,
    ...(ended ? { endedBy: game.endedBy, winner: game.winner } : {}),
  };
}

export function passTurn(game) {
  if (game.status !== "playing") return { legal: false, reason: "The game is over." };
  saveUndoState(game);
  const color = game.turn;
  game.consecutivePasses += 1;
  game.koPoint = null;
  game.lastMove = { color, type: "pass" };
  game.moveNumber += 1;
  if (game.consecutivePasses >= 2) {
    game.status = "finished";
    game.endedBy = "two-passes";
    const score = scorePosition(game);
    game.winner = score.winner;
    return { legal: true, ended: true, endedBy: game.endedBy, color, score };
  }
  game.turn = otherColor(color);
  const ended = finishForNoMoves(game);
  return {
    legal: true,
    ended,
    color,
    nextTurn: game.turn,
    ...(ended ? { endedBy: game.endedBy, score: scorePosition(game) } : {}),
  };
}

export function resign(game) {
  if (game.status !== "playing") return false;
  saveUndoState(game);
  game.status = "finished";
  game.resignation = game.turn;
  game.winner = otherColor(game.turn);
  game.endedBy = "resignation";
  game.lastMove = { color: game.turn, type: "resign" };
  return true;
}

export function undoMove(game) {
  const previous = game.history.pop();
  if (!previous) return false;
  Object.assign(game, previous);
  return true;
}

export function legalMoves(game, color = game.turn) {
  const moves = [];
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      if (analyzeMove(game, row, col, color).legal) moves.push([row, col]);
    }
  }
  return moves;
}

export function scorePosition(game) {
  const territory = Array.from({ length: game.size }, () => Array(game.size).fill(0));
  const stones = { [BLACK]: 0, [WHITE]: 0 };
  const territoryCount = { [BLACK]: 0, [WHITE]: 0 };
  const visited = new Set();

  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const stone = game.board[row][col];
      if (stone) stones[stone] += 1;
      if (stone || visited.has(`${row},${col}`)) continue;

      const region = [];
      const borders = new Set();
      const boundaryStones = new Set();
      const queue = [[row, col]];
      visited.add(`${row},${col}`);
      while (queue.length) {
        const [currentRow, currentCol] = queue.pop();
        region.push([currentRow, currentCol]);
        for (const [nextRow, nextCol] of getNeighbors(currentRow, currentCol, game.size)) {
          const neighbor = game.board[nextRow][nextCol];
          if (neighbor) {
            borders.add(neighbor);
            boundaryStones.add(`${nextRow},${nextCol}`);
          } else {
            const key = `${nextRow},${nextCol}`;
            if (!visited.has(key)) {
              visited.add(key);
              queue.push([nextRow, nextCol]);
            }
          }
        }
      }

      const owner = borders.size === 1 && boundaryStones.size >= Math.sqrt(region.length) ? [...borders][0] : 0;
      for (const [territoryRow, territoryCol] of region) territory[territoryRow][territoryCol] = owner;
      if (owner) territoryCount[owner] += region.length;
    }
  }

  const black = stones[BLACK] + territoryCount[BLACK];
  const white = stones[WHITE] + territoryCount[WHITE] + game.komi;
  return {
    black,
    white,
    stones,
    territory: territoryCount,
    territoryMap: territory,
    komi: game.komi,
    winner: black === white ? null : black > white ? BLACK : WHITE,
    margin: Math.abs(black - white),
  };
}
