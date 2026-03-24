(function () {
  const GRID_DIM_KEY = "checkers-grid-dim";

  /** Even sizes only; piece rows = N/2 − 1 per side */
  const ALLOWED_GRID_DIMS = [4, 6, 8, 10, 12, 14, 16, 18, 20];

  /** @type {number} square board dimension */
  let boardDim = 8;
  try {
    const raw = localStorage.getItem(GRID_DIM_KEY);
    if (raw !== null) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed) && ALLOWED_GRID_DIMS.includes(parsed)) {
        boardDim = parsed;
      }
    }
  } catch (e) {
    /* ignore */
  }
  document.documentElement.style.setProperty("--board-cells", String(boardDim));

  /** @typedef {'red' | 'black'} Color */
  /** @typedef {{ color: Color, king: boolean } | null} Cell */

  /** @returns {Cell[][]} */
  function initialBoard() {
    const n = boardDim;
    const rowsPerSide = n / 2 - 1;
    const b = Array.from({ length: n }, () => Array(n).fill(null));
    for (let r = 0; r < rowsPerSide; r++) {
      for (let c = 0; c < n; c++) {
        if (isDark(r, c)) b[r][c] = { color: "black", king: false };
      }
    }
    for (let r = n - rowsPerSide; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (isDark(r, c)) b[r][c] = { color: "red", king: false };
      }
    }
    return b;
  }

  function isDark(r, c) {
    return (r + c) % 2 === 1;
  }

  /** @param {Cell} cell */
  function dirsFor(cell) {
    if (!cell) return [];
    const d = [
      [1, -1],
      [1, 1],
      [-1, -1],
      [-1, 1],
    ];
    if (cell.king) return d;
    return cell.color === "black"
      ? [
          [1, -1],
          [1, 1],
        ]
      : [
          [-1, -1],
          [-1, 1],
        ];
  }

  /**
   * @param {Cell[][]} board
   * @param {Color} turn
   * @returns {boolean}
   */
  function anyCaptureExists(board, turn) {
    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = board[r][c];
        if (!cell || cell.color !== turn) continue;
        if (capturesFrom(board, r, c).length > 0) return true;
      }
    }
    return false;
  }

  /**
   * @param {Cell[][]} board
   * @param {number} r
   * @param {number} c
   * @returns {Array<{ tr: number, tc: number, jr: number, jc: number }>}
   */
  function capturesFrom(board, r, c) {
    const cell = board[r][c];
    if (!cell) return [];
    const out = [];
    for (const [dr, dc] of dirsFor(cell)) {
      const jr = r + dr;
      const jc = c + dc;
      const tr = r + 2 * dr;
      const tc = c + 2 * dc;
      if (tr < 0 || tr >= boardDim || tc < 0 || tc >= boardDim) continue;
      const mid = board[jr][jc];
      const land = board[tr][tc];
      if (
        mid &&
        mid.color !== cell.color &&
        !land
      ) {
        out.push({ tr, tc, jr, jc });
      }
    }
    return out;
  }

  /**
   * Deep copy board
   * @param {Cell[][]} board
   */
  function cloneBoard(board) {
    return board.map((row) =>
      row.map((cell) => (cell ? { color: cell.color, king: cell.king } : null))
    );
  }

  /**
   * @param {Cell[][]} board
   * @param {number} r
   * @param {number} c
   * @returns {Array<{ r: number, c: number }>}
   */
  function simpleMovesFrom(board, r, c) {
    const cell = board[r][c];
    if (!cell) return [];
    const mustCap = anyCaptureExists(board, cell.color);
    if (mustCap) return [];

    const out = [];
    for (const [dr, dc] of dirsFor(cell)) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= boardDim || nc < 0 || nc >= boardDim) continue;
      if (!isDark(nr, nc)) continue;
      if (board[nr][nc]) continue;
      out.push({ r: nr, c: nc });
    }
    return out;
  }

  /**
   * Recursive capture paths from (r,c) on a working board state
   * @param {Cell[][]} wb
   * @param {number} r
   * @param {number} c
   * @returns {Array<{ path: Array<{ r: number, c: number }>, jumped: Array<{ r: number, c: number }> }>}
   */
  function capturePathsFrom(wb, r, c) {
    const cell = wb[r][c];
    if (!cell) return [];

    const caps = capturesFrom(wb, r, c);
    if (caps.length === 0) {
      return [{ path: [{ r, c }], jumped: [] }];
    }

    const all = [];
    for (const { tr, tc, jr, jc } of caps) {
      const next = cloneBoard(wb);
      next[tr][tc] = { ...cell };
      const promote =
        (!cell.king &&
          ((cell.color === "red" && tr === 0) ||
            (cell.color === "black" && tr === boardDim - 1)));
      if (promote) next[tr][tc].king = true;
      next[r][c] = null;
      next[jr][jc] = null;

      const sub = capturePathsFrom(next, tr, tc);
      for (const s of sub) {
        all.push({
          path: [{ r, c }, ...s.path],
          jumped: [{ r: jr, c: jc }, ...s.jumped],
        });
      }
    }
    return all;
  }

  /**
   * Full paths starting from (r,c) — first step must be a capture if any capture exists for player
   * @param {Cell[][]} board
   * @param {number} r
   * @param {number} c
   */
  function allMovesFrom(board, r, c) {
    const cell = board[r][c];
    if (!cell) return [];

    const mustCap = anyCaptureExists(board, cell.color);

    if (mustCap) {
      const first = capturesFrom(board, r, c);
      if (first.length === 0) return [];

      const results = [];
      for (const { tr, tc, jr, jc } of first) {
        const wb = cloneBoard(board);
        wb[tr][tc] = { ...cell };
        let promoted = false;
        if (
          !cell.king &&
          ((cell.color === "red" && tr === 0) ||
            (cell.color === "black" && tr === boardDim - 1))
        ) {
          wb[tr][tc].king = true;
          promoted = true;
        }
        wb[r][c] = null;
        wb[jr][jc] = null;

        if (promoted) {
          results.push({
            path: [
              { r, c },
              { r: tr, c: tc },
            ],
            jumped: [{ r: jr, c: jc }],
          });
        } else {
          const cont = capturePathsFrom(wb, tr, tc);
          for (const cp of cont) {
            const fullPath = [{ r, c }, ...cp.path];
            const jumped = [{ r: jr, c: jc }, ...cp.jumped];
            results.push({ path: fullPath, jumped });
          }
        }
      }
      return results;
    }

    const slides = simpleMovesFrom(board, r, c);
    return slides.map((sq) => ({
      path: [{ r, c }, sq],
      jumped: [],
    }));
  }

  /**
   * @param {Cell[][]} board
   * @param {Color} color
   * @returns {Array<{ path: Array<{ r: number, c: number }>, jumped: Array<{ r: number, c: number }> }>}
   */
  function getAllLegalMoves(board, color) {
    const out = [];
    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = board[r][c];
        if (!cell || cell.color !== color) continue;
        for (const m of allMovesFrom(board, r, c)) {
          out.push(m);
        }
      }
    }
    return out;
  }

  /**
   * @param {Cell[][]} board
   * @param {Color} color
   */
  function hasAnyMove(board, color) {
    return getAllLegalMoves(board, color).length > 0;
  }

  /**
   * @param {Cell[][]} board
   * @param {{ path: Array<{ r: number, c: number }>, jumped: Array<{ r: number, c: number }> }} move
   * @returns {Cell[][]}
   */
  function applyMoveOnBoard(board, move) {
    const b = cloneBoard(board);
    const start = b[move.path[0].r][move.path[0].c];
    if (!start) return b;

    if (move.jumped.length === 0) {
      const dest = move.path[move.path.length - 1];
      b[dest.r][dest.c] = { ...start };
      b[move.path[0].r][move.path[0].c] = null;
      if (!start.king) {
        if (start.color === "red" && dest.r === 0) b[dest.r][dest.c].king = true;
        if (start.color === "black" && dest.r === boardDim - 1) b[dest.r][dest.c].king = true;
      }
      return b;
    }

    b[move.path[0].r][move.path[0].c] = null;
    for (const j of move.jumped) {
      b[j.r][j.c] = null;
    }
    const dest = move.path[move.path.length - 1];
    b[dest.r][dest.c] = { ...start };
    if (!start.king) {
      if (start.color === "red" && dest.r === 0) b[dest.r][dest.c].king = true;
      if (start.color === "black" && dest.r === boardDim - 1) b[dest.r][dest.c].king = true;
    }
    return b;
  }

  /**
   * @param {Cell[][]} board
   * @param {Color} aiColor
   */
  function evaluate(board, aiColor) {
    let score = 0;
    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const material = cell.king ? 5 : 3;
        const sign = cell.color === aiColor ? 1 : -1;
        score += sign * material;
        if (!cell.king) {
          if (cell.color === "red") {
            score += sign * (boardDim - 1 - r) * 0.15;
          } else {
            score += sign * r * 0.15;
          }
        }
      }
    }
    return score;
  }

  function getAiSearchDepth() {
    if (boardDim <= 8) return 4;
    if (boardDim <= 10) return 3;
    if (boardDim <= 14) return 2;
    return 1;
  }

  const WIN_SCORE = 10000;

  /**
   * @param {Cell[][]} board
   * @param {number} depth
   * @param {number} alpha
   * @param {number} beta
   * @param {Color} currentPlayer
   * @param {Color} aiColor
   */
  function minimax(board, depth, alpha, beta, currentPlayer, aiColor) {
    let redCount = 0;
    let blackCount = 0;
    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.color === "red") redCount++;
        else blackCount++;
      }
    }
    if (redCount === 0) return aiColor === "black" ? WIN_SCORE - depth : -WIN_SCORE + depth;
    if (blackCount === 0) return aiColor === "red" ? WIN_SCORE - depth : -WIN_SCORE + depth;
    if (!hasAnyMove(board, currentPlayer)) {
      return currentPlayer === aiColor ? -WIN_SCORE + depth : WIN_SCORE - depth;
    }
    if (depth === 0) {
      return evaluate(board, aiColor);
    }

    const moves = getAllLegalMoves(board, currentPlayer);
    moves.sort((a, b) => b.jumped.length - a.jumped.length);
    const nextP = currentPlayer === "red" ? "black" : "red";
    const maximizing = currentPlayer === aiColor;

    if (maximizing) {
      let maxEval = -Infinity;
      for (const m of moves) {
        const nb = applyMoveOnBoard(board, m);
        const ev = minimax(nb, depth - 1, alpha, beta, nextP, aiColor);
        maxEval = Math.max(maxEval, ev);
        alpha = Math.max(alpha, ev);
        if (beta <= alpha) break;
      }
      return maxEval;
    }

    let minEval = Infinity;
    for (const m of moves) {
      const nb = applyMoveOnBoard(board, m);
      const ev = minimax(nb, depth - 1, alpha, beta, nextP, aiColor);
      minEval = Math.min(minEval, ev);
      beta = Math.min(beta, ev);
      if (beta <= alpha) break;
    }
    return minEval;
  }

  /**
   * @param {Cell[][]} board
   * @param {Color} aiColor
   */
  function pickBestMove(board, aiColor) {
    const moves = getAllLegalMoves(board, aiColor);
    if (moves.length === 0) return null;
    moves.sort((a, b) => b.jumped.length - a.jumped.length);
    let bestMove = moves[0];
    let best = -Infinity;
    const nextP = aiColor === "red" ? "black" : "red";
    for (const m of moves) {
      const nb = applyMoveOnBoard(board, m);
      const sc = minimax(nb, getAiSearchDepth() - 1, -Infinity, Infinity, nextP, aiColor);
      if (sc > best) {
        best = sc;
        bestMove = m;
      }
    }
    return bestMove;
  }

  const boardEl = document.getElementById("board");
  const statusEl = document.getElementById("status");

  /** @type {Cell[][]} */
  let board = initialBoard();
  /** @type {Color} */
  let turn = "red";
  /** @type {{ r: number, c: number } | null} */
  let selected = null;

  /** @type {'pvp' | 'pvc' | 'cvc'} */
  let gameMode = "pvp";

  let aiScheduleToken = 0;
  let aiThinking = false;

  const gameModeSelect = document.getElementById("gameMode");
  const boardThemeSelect = document.getElementById("boardTheme");
  const gridSizeSelect = document.getElementById("gridSize");
  const boardDisplayWidthInput = document.getElementById("boardDisplayWidth");
  const boardDisplayWidthValueEl = document.getElementById("boardDisplayWidthValue");
  const helpTextEl = document.getElementById("helpText");

  const THEME_STORAGE_KEY = "checkers-board-theme";
  const BOARD_DISPLAY_WIDTH_KEY = "checkers-board-display-width-max";
  const BOARD_DISPLAY_MIN = 260;
  const BOARD_DISPLAY_MAX = 960;
  const BOARD_DISPLAY_DEFAULT = 440;

  /**
   * @param {number} px
   */
  function applyDisplayWidth(px) {
    const n = Math.max(
      BOARD_DISPLAY_MIN,
      Math.min(BOARD_DISPLAY_MAX, Math.round(Number(px) / 10) * 10)
    );
    document.documentElement.style.setProperty("--board-size-max", n + "px");
    boardDisplayWidthInput.value = String(n);
    boardDisplayWidthInput.setAttribute("aria-valuenow", String(n));
    boardDisplayWidthInput.setAttribute("aria-valuetext", n + " pixels wide");
    boardDisplayWidthValueEl.textContent = n + " px";
    try {
      localStorage.setItem(BOARD_DISPLAY_WIDTH_KEY, String(n));
    } catch (e) {
      /* ignore */
    }
  }

  /**
   * @param {number} n
   */
  function applyGridSize(n) {
    const v = parseInt(String(n), 10);
    if (!ALLOWED_GRID_DIMS.includes(v)) return;
    boardDim = v;
    document.documentElement.style.setProperty("--board-cells", String(boardDim));
    gridSizeSelect.value = String(boardDim);
    try {
      localStorage.setItem(GRID_DIM_KEY, String(boardDim));
    } catch (e) {
      /* ignore */
    }
    resetGame();
  }

  /** @param {'midnight' | 'classic' | 'marble' | 'sunset' | 'forest'} id */
  function applyBoardTheme(id) {
    if (id === "midnight") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", id);
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch (e) {
      /* ignore */
    }
  }

  function isHumanTurn() {
    if (gameMode === "pvp") return true;
    if (gameMode === "pvc") return turn === "red";
    return false;
  }

  function maybeScheduleComputer() {
    if (getWinner()) return;
    if (gameMode === "pvp") return;
    if (gameMode === "pvc" && turn === "black") {
      scheduleComputerMove();
    } else if (gameMode === "cvc") {
      scheduleComputerMove();
    }
  }

  function scheduleComputerMove() {
    const token = ++aiScheduleToken;
    setTimeout(() => {
      if (token !== aiScheduleToken) return;
      if (getWinner()) return;
      if (gameMode === "pvp") return;
      if (gameMode === "pvc" && turn !== "black") return;
      runComputerMove(token);
    }, 450);
  }

  function runComputerMove(token) {
    if (token !== aiScheduleToken) return;
    const aiColor = turn;
    setTimeout(() => {
      if (token !== aiScheduleToken) return;
      if (getWinner()) return;
      aiThinking = true;
      render();
      const move = pickBestMove(board, aiColor);
      aiThinking = false;
      if (!move) {
        render();
        return;
      }
      applyMove(move);
      selected = null;
      render();
      if (!getWinner()) {
        if (gameMode === "cvc") {
          scheduleComputerMove();
        } else if (gameMode === "pvc" && turn === "black") {
          scheduleComputerMove();
        }
      }
    }, 30);
  }

  function syncHelpText() {
    const gridNote =
      " Board grid sets how many squares per side (4x4 through 20x20) and starting piece counts.";
    if (gameMode === "pvp") {
      helpTextEl.textContent =
        "Red moves first (up the board). Click a piece, then a highlighted square. Jumps are mandatory when available; multi-jumps are completed in one turn after you pick the first landing square." +
        gridNote;
    } else if (gameMode === "pvc") {
      helpTextEl.textContent =
        "You play red (bottom); the computer plays black. Red moves first. Jumps are mandatory when available." +
        gridNote;
    } else {
      helpTextEl.textContent =
        "Both sides are played by the computer. Red moves first; watch the game or switch mode to play yourself." +
        gridNote;
    }
  }

  function pieceClass(cell) {
    if (!cell) return "";
    const base = cell.color === "red" ? "red" : "black";
    return "piece " + base + (cell.king ? " king" : "");
  }

  function setStatus(msg) {
    statusEl.innerHTML = msg;
  }

  function currentTurnLabel() {
    return turn === "red" ? "<strong>Red</strong>" : "<strong>Black</strong>";
  }

  function updateStatus() {
    if (getWinner()) return;
    if (aiThinking) {
      setStatus("Computer is thinking...");
      return;
    }
    if (gameMode === "pvc" && turn === "black") {
      setStatus("Turn: <strong>Black</strong> (computer)");
      return;
    }
    setStatus("Turn: " + currentTurnLabel());
  }

  function render() {
    boardEl.innerHTML = "";
    const mustCap = anyCaptureExists(board, turn);
    const targets = new Set();
    if (selected && isHumanTurn()) {
      const moves = allMovesFrom(board, selected.r, selected.c);
      for (const m of moves) {
        if (m.path.length >= 2) {
          targets.add(m.path[1].r + "," + m.path[1].c);
        }
      }
    }

    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = document.createElement("div");
        cell.className = "cell " + (isDark(r, c) ? "dark" : "light");
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);

        if (!isDark(r, c)) {
          boardEl.appendChild(cell);
          continue;
        }

        const isSel = selected && selected.r === r && selected.c === c;
        if (isSel) {
          cell.classList.add("highlight");
        }

        const key = r + "," + c;
        if (targets.has(key)) {
          cell.classList.add("capture-hint");
        }

        const pc = board[r][c];
        if (pc) {
          const div = document.createElement("div");
          div.className = pieceClass(pc);
          cell.appendChild(div);
        }

        if (pc && pc.color === turn && isHumanTurn()) {
          if (mustCap && capturesFrom(board, r, c).length === 0) {
            cell.classList.add("invalid");
          }
        }

        if (!isHumanTurn()) {
          cell.classList.add("invalid");
        }

        cell.addEventListener("click", () => onCellClick(r, c));
        boardEl.appendChild(cell);
      }
    }

    const winner = getWinner();
    if (winner) {
      setStatus(
        "<strong>" +
          (winner === "red" ? "Red" : "Black") +
          "</strong> wins! Click <em>New game</em>."
      );
    } else {
      updateStatus();
    }
  }

  /**
   * @returns {Color | null}
   */
  function getWinner() {
    let redCount = 0;
    let blackCount = 0;
    for (let r = 0; r < boardDim; r++) {
      for (let c = 0; c < boardDim; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.color === "red") redCount++;
        else blackCount++;
      }
    }
    if (redCount === 0) return "black";
    if (blackCount === 0) return "red";

    const canMove = (color) => {
      for (let r = 0; r < boardDim; r++) {
        for (let c = 0; c < boardDim; c++) {
          const cell = board[r][c];
          if (!cell || cell.color !== color) continue;
          if (allMovesFrom(board, r, c).length > 0) return true;
        }
      }
      return false;
    };

    if (!canMove(turn)) return turn === "red" ? "black" : "red";
    return null;
  }

  /**
   * @param {number} r
   * @param {number} c
   */
  function onCellClick(r, c) {
    if (!isDark(r, c)) return;
    if (getWinner()) return;
    if (!isHumanTurn()) return;

    const cell = board[r][c];
    if (cell && cell.color === turn) {
      const mustCap = anyCaptureExists(board, turn);
      if (mustCap && capturesFrom(board, r, c).length === 0) {
        return;
      }
      selected = { r, c };
      render();
      return;
    }

    if (selected) {
      const moves = allMovesFrom(board, selected.r, selected.c);
      const pick = moves.find(
        (m) => m.path.length >= 2 && m.path[1].r === r && m.path[1].c === c
      );
      if (pick) {
        applyMove(pick);
        selected = null;
        maybeScheduleComputer();
      }
    }
    render();
  }

  /**
   * @param {{ path: Array<{ r: number, c: number }>, jumped: Array<{ r: number, c: number }> }} move
   */
  function applyMove(move) {
    const start = board[move.path[0].r][move.path[0].c];
    if (!start) return;

    if (move.jumped.length === 0) {
      const dest = move.path[move.path.length - 1];
      board[dest.r][dest.c] = { ...start };
      board[move.path[0].r][move.path[0].c] = null;
      if (!start.king) {
        if (start.color === "red" && dest.r === 0) board[dest.r][dest.c].king = true;
        if (start.color === "black" && dest.r === boardDim - 1)
          board[dest.r][dest.c].king = true;
      }
      turn = turn === "red" ? "black" : "red";
      return;
    }

    board[move.path[0].r][move.path[0].c] = null;
    for (const j of move.jumped) {
      board[j.r][j.c] = null;
    }
    const dest = move.path[move.path.length - 1];
    board[dest.r][dest.c] = { ...start };
    if (!start.king) {
      if (start.color === "red" && dest.r === 0) board[dest.r][dest.c].king = true;
      if (start.color === "black" && dest.r === boardDim - 1) board[dest.r][dest.c].king = true;
    }
    turn = turn === "red" ? "black" : "red";
  }

  function resetGame() {
    aiScheduleToken++;
    aiThinking = false;
    board = initialBoard();
    turn = "red";
    selected = null;
    render();
    maybeScheduleComputer();
  }

  document.getElementById("newGame").addEventListener("click", resetGame);

  gameModeSelect.addEventListener("change", () => {
    gameMode = /** @type {'pvp' | 'pvc' | 'cvc'} */ (gameModeSelect.value);
    syncHelpText();
    resetGame();
  });

  boardThemeSelect.addEventListener("change", () => {
    applyBoardTheme(
      /** @type {'midnight' | 'classic' | 'marble' | 'sunset' | 'forest'} */ (
        boardThemeSelect.value
      )
    );
  });

  boardDisplayWidthInput.addEventListener("input", () => {
    applyDisplayWidth(Number(boardDisplayWidthInput.value));
  });

  gridSizeSelect.addEventListener("change", () => {
    applyGridSize(parseInt(gridSizeSelect.value, 10));
  });

  gameModeSelect.value = gameMode;
  let initialTheme = "midnight";
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (
      saved === "classic" ||
      saved === "marble" ||
      saved === "sunset" ||
      saved === "forest" ||
      saved === "midnight"
    ) {
      initialTheme = saved;
    }
  } catch (e) {
    /* ignore */
  }
  boardThemeSelect.value = initialTheme;
  applyBoardTheme(
    /** @type {'midnight' | 'classic' | 'marble' | 'sunset' | 'forest'} */ (initialTheme)
  );

  gridSizeSelect.value = String(boardDim);

  let initialDisplayWidth = BOARD_DISPLAY_DEFAULT;
  try {
    let raw = localStorage.getItem(BOARD_DISPLAY_WIDTH_KEY);
    if (raw === null) {
      raw = localStorage.getItem("checkers-board-size-max");
    }
    if (raw !== null) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed)) {
        initialDisplayWidth = parsed;
      }
    }
  } catch (e) {
    /* ignore */
  }
  applyDisplayWidth(initialDisplayWidth);

  syncHelpText();
  render();
  maybeScheduleComputer();
})();
