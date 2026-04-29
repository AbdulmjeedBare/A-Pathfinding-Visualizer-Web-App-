/* ================================================================
   A* PATHFINDING VISUALIZER
   ================================================================ */

// ─── CONSTANTS ──────────────────────────────────────────────────
const ROWS = 20;
const COLS = 30;

// ─── STATE ──────────────────────────────────────────────────────
let grid       = [];          // 2D array of Cell objects
let startCell  = null;
let endCell    = null;
let isRunning  = false;
let drawMode   = 'wall';      // 'wall' | 'start' | 'end'
let isMouseDown = false;
let stepMode   = false;
let stepResolve = null;       // resolve fn for step-by-step

// ─── CELL CLASS ─────────────────────────────────────────────────
class Cell {
  constructor(row, col) {
    this.row    = row;
    this.col    = col;
    this.g      = Infinity;   // cost from start
    this.h      = 0;          // heuristic
    this.f      = Infinity;   // g + h
    this.parent = null;
    this.isWall = false;
    this.el     = null;       // DOM element reference
  }

  /** Reset pathfinding data (keep wall state) */
  resetPath() {
    this.g = Infinity;
    this.h = 0;
    this.f = Infinity;
    this.parent = null;
  }
}

// ─── HEURISTICS ─────────────────────────────────────────────────
const heuristics = {
  manhattan: (a, b) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col),
  euclidean: (a, b) => Math.sqrt((a.row-b.row)**2 + (a.col-b.col)**2),
  chebyshev: (a, b) => Math.max(Math.abs(a.row-b.row), Math.abs(a.col-b.col)),
};

// ─── MIN-HEAP (PRIORITY QUEUE) ───────────────────────────────────
class MinHeap {
  constructor() { this.data = []; }

  push(cell) {
    this.data.push(cell);
    this._bubbleUp(this.data.length - 1);
  }

  pop() {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  get size() { return this.data.length; }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent].f <= this.data[i].f) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }

  _sinkDown(i) {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const l = 2*i+1, r = 2*i+2;
      if (l < n && this.data[l].f < this.data[smallest].f) smallest = l;
      if (r < n && this.data[r].f < this.data[smallest].f) smallest = r;
      if (smallest === i) break;
      [this.data[smallest], this.data[i]] = [this.data[i], this.data[smallest]];
      i = smallest;
    }
  }
}

// ─── BUILD GRID ──────────────────────────────────────────────────
function buildGrid() {
  const container = document.getElementById('grid-container');
  container.innerHTML = '';
  container.style.gridTemplateColumns = `repeat(${COLS}, 28px)`;
  container.style.gridTemplateRows    = `repeat(${ROWS}, 28px)`;

  grid = [];
  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];
    for (let c = 0; c < COLS; c++) {
      const cell = new Cell(r, c);
      const el = document.createElement('div');
      el.className = 'cell';
      el.dataset.r = r;
      el.dataset.c = c;
      cell.el = el;
      grid[r][c] = cell;
      container.appendChild(el);
    }
  }

  // default start & end
  setStart(grid[Math.floor(ROWS/2)][3]);
  setEnd(grid[Math.floor(ROWS/2)][COLS-4]);

  attachGridEvents(container);
}

// ─── VISUAL STATE HELPERS ────────────────────────────────────────
function setCellClass(cell, ...classes) {
  const keep = [];
  if (cell === startCell) keep.push('start');
  if (cell === endCell)   keep.push('end');
  cell.el.className = ['cell', ...keep, ...classes].filter(Boolean).join(' ');
}

function setStart(cell) {
  if (startCell) { startCell.el.classList.remove('start'); }
  startCell = cell;
  cell.el.classList.add('start');
  cell.isWall = false;
}

function setEnd(cell) {
  if (endCell) { endCell.el.classList.remove('end'); }
  endCell = cell;
  cell.el.classList.add('end');
  cell.isWall = false;
}

// ─── MOUSE INTERACTION ─────────────────────────────────────────
function attachGridEvents(container) {
  const cellAt = (e) => {
    const target = e.target.closest('.cell');
    if (!target) return null;
    return grid[+target.dataset.r][+target.dataset.c];
  };

  const applyMode = (cell) => {
    if (!cell || isRunning) return;
    if (drawMode === 'start') { setStart(cell); return; }
    if (drawMode === 'end')   { setEnd(cell);   return; }
    if (cell === startCell || cell === endCell) return;
    cell.isWall = !cell.isWall;
    cell.el.classList.toggle('wall', cell.isWall);
  };

  const applyWallDrag = (cell) => {
    if (!cell || isRunning) return;
    if (drawMode !== 'wall') return;
    if (cell === startCell || cell === endCell) return;
    if (!cell.isWall) {
      cell.isWall = true;
      cell.el.classList.add('wall');
    }
  };

  container.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    applyMode(cellAt(e));
  });

  container.addEventListener('mousemove', (e) => {
    if (!isMouseDown) return;
    applyWallDrag(cellAt(e));
  });

  window.addEventListener('mouseup', () => { isMouseDown = false; });

  container.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const cell = el ? grid[+el.dataset.r]?.[+el.dataset.c] : null;
    if (cell) applyMode(cell);
  }, { passive: false });

  container.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const cell = el ? grid[+el.dataset.r]?.[+el.dataset.c] : null;
    if (cell) applyWallDrag(cell);
  }, { passive: false });
}

// ─── GET NEIGHBORS ───────────────────────────────────────────────
function getNeighbors(cell) {
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  return dirs
    .map(([dr,dc]) => grid[cell.row+dr]?.[cell.col+dc])
    .filter(n => n && !n.isWall);
}

// ─── CLEAR HELPERS ───────────────────────────────────────────────
function clearPath() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      cell.resetPath();
      if (cell !== startCell && cell !== endCell) {
        cell.el.className = 'cell' + (cell.isWall ? ' wall' : '');
      }
    }
  }
  resetMetrics();
}

function clearGrid() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      cell.isWall = false;
      cell.resetPath();
      if (cell !== startCell && cell !== endCell) {
        cell.el.className = 'cell';
      }
    }
  }
  resetMetrics();
}

// ─── METRICS ─────────────────────────────────────────────────────
let exploreCount = 0;
function resetMetrics() {
  exploreCount = 0;
  document.getElementById('m-explored').textContent = '0';
  document.getElementById('m-pathlen').textContent  = '—';
  document.getElementById('m-time').textContent     = '—';
}
function updateExplored() {
  document.getElementById('m-explored').textContent = exploreCount;
}

// ─── DELAY HELPER ────────────────────────────────────────────────
function delay(ms) {
  return new Promise(resolve => {
    if (stepMode) {
      stepResolve = resolve;
    } else {
      setTimeout(resolve, ms);
    }
  });
}

// ─── STATUS / TOAST ──────────────────────────────────────────────
function setStatus(msg, active = false) {
  document.getElementById('status-text').textContent = msg;
  document.getElementById('status-dot').className = 'status-dot' + (active ? ' active' : '');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

// ─── A* ALGORITHM ───────────────────────────────────────────────
async function runAStar() {
  if (!startCell || !endCell) { showToast('Set Start and Goal first!'); return; }
  if (startCell === endCell)  { showToast('Start and Goal are the same!'); return; }

  clearPath();
  isRunning = true;
  setStatus('Running A* Algorithm…', true);

  const hFn   = heuristics[document.getElementById('heuristic-select').value];
  const speed  = () => 305 - +document.getElementById('speed-slider').value;

  const openSet    = new MinHeap();
  const openCheck  = new Set();
  const closedSet  = new Set();

  startCell.g = 0;
  startCell.h = hFn(startCell, endCell);
  startCell.f = startCell.h;
  openSet.push(startCell);
  openCheck.add(startCell);

  const t0 = performance.now();
  let found = false;

  while (openSet.size > 0) {
    const current = openSet.pop();
    openCheck.delete(current);

    if (current === endCell) { found = true; break; }

    closedSet.add(current);
    exploreCount++;
    updateExplored();

    if (current !== startCell) setCellClass(current, 'current');
    await delay(speed());
    if (current !== startCell) setCellClass(current, 'closed');

    for (const neighbor of getNeighbors(current)) {
      if (closedSet.has(neighbor)) continue;

      const tentG = current.g + 1;
      if (tentG < neighbor.g) {
        neighbor.parent = current;
        neighbor.g = tentG;
        neighbor.h = hFn(neighbor, endCell);
        neighbor.f = neighbor.g + neighbor.h;

        if (!openCheck.has(neighbor)) {
          openSet.push(neighbor);
          openCheck.add(neighbor);
          if (neighbor !== endCell) setCellClass(neighbor, 'open');
        }
      }
    }
  }

  const elapsed = (performance.now() - t0).toFixed(1);
  document.getElementById('m-time').textContent = elapsed + 'ms';

  if (found) {
    await tracePath(speed);
    setStatus('Path found! ✦ Algorithm complete.', false);
  } else {
    setStatus('No path exists — blocked by walls.', false);
    showToast('No path found!');
  }

  isRunning = false;
  stepMode  = false;
  document.getElementById('btn-step').textContent = '⏭ Step Mode';
}

// ─── TRACE FINAL PATH ──────────────────────────────────────────
async function tracePath(speed) {
  const path = [];
  let cur = endCell;
  while (cur && cur !== startCell) {
    path.unshift(cur);
    cur = cur.parent;
  }

  document.getElementById('m-pathlen').textContent = path.length;

  for (const cell of path) {
    if (cell !== endCell) setCellClass(cell, 'path');
    await new Promise(r => setTimeout(r, Math.max(30, speed() * .6)));
  }
}

// ─── RANDOM MAZE (Recursive Division lite) ───────────────────────
function generateMaze() {
  if (isRunning) return;
  clearGrid();

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid[r][c];
      if (cell === startCell || cell === endCell) continue;
      cell.isWall = Math.random() < 0.30;
      cell.el.classList.toggle('wall', cell.isWall);
    }
  }
  showToast('Random maze generated!');
}

// ─── CONTROL PANEL WIRING ───────────────────────────────────────
function wireControls() {
  document.getElementById('btn-start').addEventListener('click', () => {
    if (isRunning) return;
    stepMode = false;
    runAStar();
  });

  document.getElementById('btn-step').addEventListener('click', () => {
    if (!isRunning) {
      stepMode = true;
      document.getElementById('btn-step').textContent = '⏭ Next Step';
      runAStar();
    } else if (stepMode && stepResolve) {
      const r = stepResolve;
      stepResolve = null;
      r();
    }
  });

  document.getElementById('btn-maze').addEventListener('click', generateMaze);
  document.getElementById('btn-clear-path').addEventListener('click', () => { if (!isRunning) clearPath(); });
  document.getElementById('btn-clear').addEventListener('click', () => { if (!isRunning) clearGrid(); });

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      drawMode = btn.dataset.mode;
    });
  });

  const speedSlider = document.getElementById('speed-slider');
  const speedLabel  = document.getElementById('speed-label');
  speedSlider.addEventListener('input', () => {
    const ms = 305 - +speedSlider.value;
    speedLabel.textContent = ms < 20 ? ms + ' ms ⚡' : ms + ' ms';
  });
}

// ─── INIT ───────────────────────────────────────────────────────
buildGrid();
wireControls();
resetMetrics();
setStatus('Ready — Set start, goal & walls, then run A*');
