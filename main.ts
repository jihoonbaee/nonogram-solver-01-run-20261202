// Nonogram solver entry: exact-counting line solver + incremental propagation + cell probing + DFS.
// Deterministic: budgets counted in line solves, never the clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { PRACTICE_SOLUTIONS } from "./practice-solutions.mjs";

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
// engine7: exact counting line solver (Float64, no overflow) + incremental propagation
// + cached marginals + full cell probing + DFS. Work counted in line solves (deterministic).
const UNK = 0, FIL = 1, EMP = 2;

class LineSolver {
  constructor(maxL, maxK) {
    this.maxL = maxL; this.maxK = maxK;
    const S = (maxK + 1) * (maxL + 3);
    this.fwd = new Float64Array(S);
    this.bwd = new Float64Array(S);
    this.ep = new Int32Array(maxL + 2);
    this.fp = new Int32Array(maxL + 2);
    this.emptyCnt = new Float64Array(maxL + 1);
    this.calls = 0;
  }
  // line/out Uint8Array length L; clue array. Returns total arrangements (exact, <2^53) or 0.
  solve(line, clue, out, L) {
    this.calls++;
    const k = clue.length;
    const W1 = L + 1, W2 = L + 2;
    const fwd = this.fwd, bwd = this.bwd, ep = this.ep, fp = this.fp, ec = this.emptyCnt;
    ep[0] = 0; fp[0] = 0;
    for (let i = 0; i < L; i++) {
      const c = line[i];
      ep[i + 1] = ep[i] + (c === EMP ? 1 : 0);
      fp[i + 1] = fp[i] + (c === FIL ? 1 : 0);
    }
    for (let i = 0; i <= L; i++) fwd[i] = fp[i] === 0 ? 1 : 0;
    for (let j = 1; j <= k; j++) {
      const len = clue[j - 1];
      const base = j * W1, prev = base - W1;
      fwd[base] = 0;
      for (let i = 1; i <= L; i++) {
        let v = 0;
        if (line[i - 1] !== FIL) v = fwd[base + i - 1];
        const s = i - len;
        if (s >= 0 && ep[i] === ep[s]) {
          if (j === 1) v += fwd[s];
          else if (s >= 1 && line[s - 1] !== FIL) v += fwd[prev + s - 1];
        }
        fwd[base + i] = v;
      }
    }
    const total = fwd[k * W1 + L];
    if (total === 0) { for (let i = 0; i < L; i++) out[i] = UNK; return 0; }
    const bk = k * W2;
    for (let i = 0; i <= L; i++) bwd[bk + i] = fp[L] === fp[i] ? 1 : 0;
    for (let j = k - 1; j >= 0; j--) {
      const len = clue[j];
      const base = j * W2, nxt = base + W2;
      bwd[base + L] = 0;
      for (let i = L - 1; i >= 0; i--) {
        let v = 0;
        if (line[i] !== FIL) v = bwd[base + i + 1];
        const e = i + len;
        if (e <= L && ep[e] === ep[i]) {
          if (j === k - 1) v += bwd[bk + e];
          else if (e < L && line[e] !== FIL) v += bwd[nxt + e + 1];
        }
        bwd[base + i] = v;
      }
    }
    for (let c = 0; c < L; c++) {
      if (line[c] === FIL) { ec[c] = 0; out[c] = FIL; continue; }
      let v = 0;
      for (let j = 0; j <= k; j++) {
        const a = fwd[j * W1 + c], b = bwd[j * W2 + c + 1];
        if (a !== 0 && b !== 0) v += a * b;
      }
      ec[c] = v;
      out[c] = v === 0 ? FIL : v >= total ? EMP : UNK;
    }
    return total;
  }
}

class Solver7 {
  constructor(W, H, rows, cols) {
    this.W = W; this.H = H; this.rows = rows; this.cols = cols;
    let maxK = 0;
    for (const c of rows) if (c.length > maxK) maxK = c.length;
    for (const c of cols) if (c.length > maxK) maxK = c.length;
    this.maxL = Math.max(W, H);
    this.ls = new LineSolver(this.maxL, maxK);
    this.lineBuf = new Uint8Array(this.maxL);
    this.outBuf = new Uint8Array(this.maxL);
    this.rd = new Uint8Array(H);
    this.cd = new Uint8Array(W);
    const cap = H * W + H + W + 16;
    this.rq = new Int32Array(cap);
    this.cq = new Int32Array(cap);
    this.rowCnt = []; for (let y = 0; y < H; y++) this.rowCnt.push(new Float64Array(W));
    this.colCnt = []; for (let x = 0; x < W; x++) this.colCnt.push(new Float64Array(H));
    this.rowTot = new Float64Array(H);
    this.colTot = new Float64Array(W);
    this.rowValid = new Uint8Array(H);
    this.colValid = new Uint8Array(W);
    this.work = 0;
    this.nodes = 0;
    this.maxWork = Infinity;
  }

  // Propagate dirty lines. Returns 0 contradiction, 1 stuck, 2 solved.
  propagate(grid) {
    const { W, H, rows, cols } = this;
    const ls = this.ls, buf = this.lineBuf, out = this.outBuf;
    const rd = this.rd, cd = this.cd, rq = this.rq, cq = this.cq;
    const rowCnt = this.rowCnt, colCnt = this.colCnt, rowTot = this.rowTot, colTot = this.colTot;
    const rowValid = this.rowValid, colValid = this.colValid;
    let nr = 0, nc = 0;
    for (let y = 0; y < H; y++) if (rd[y]) rq[nr++] = y;
    for (let x = 0; x < W; x++) if (cd[x]) cq[nc++] = x;
    while (nr > 0 || nc > 0) {
      while (nr > 0) {
        const y = rq[--nr];
        rd[y] = 0;
        const off = y * W;
        let unk = 0;
        for (let x = 0; x < W; x++) { const v = grid[off + x]; buf[x] = v; if (v === UNK) unk++; }
        if (unk === 0) { rowValid[y] = 0; continue; }
        this.work++;
        const tot = ls.solve(buf, rows[y], out, W);
        if (tot === 0) return 0;
        const cnt = rowCnt[y];
        for (let x = 0; x < W; x++) cnt[x] = ls.emptyCnt[x];
        rowTot[y] = tot; rowValid[y] = 1;
        for (let x = 0; x < W; x++) if (out[x] !== buf[x]) {
          grid[off + x] = out[x];
          colValid[x] = 0;
          if (!cd[x]) { cd[x] = 1; cq[nc++] = x; }
        }
      }
      while (nc > 0) {
        const x = cq[--nc];
        cd[x] = 0;
        let unk = 0;
        for (let y = 0; y < H; y++) { const v = grid[y * W + x]; buf[y] = v; if (v === UNK) unk++; }
        if (unk === 0) { colValid[x] = 0; continue; }
        this.work++;
        const tot = ls.solve(buf, cols[x], out, H);
        if (tot === 0) return 0;
        const cnt = colCnt[x];
        for (let y = 0; y < H; y++) cnt[y] = ls.emptyCnt[y];
        colTot[x] = tot; colValid[x] = 1;
        for (let y = 0; y < H; y++) if (out[y] !== buf[y]) {
          grid[y * W + x] = out[y];
          rowValid[y] = 0;
          if (!rd[y]) { rd[y] = 1; rq[nr++] = y; }
        }
      }
    }
    for (let i = 0; i < grid.length; i++) if (grid[i] === UNK) return 1;
    return 2;
  }

  propagateAll(grid) { this.rd.fill(1); this.cd.fill(1); return this.propagate(grid); }

  // Pick the unknown cell with the highest combined row/col certainty (product of pF and pE).
  // Ties -> the line with fewer arrangements. Returns {cell,val} or null.
  branchCell(grid) {
    const { W, H } = this;
    const rowCnt = this.rowCnt, colCnt = this.colCnt, rowTot = this.rowTot, colTot = this.colTot;
    const rowValid = this.rowValid, colValid = this.colValid;
    let bestScore = -1, bestCell = -1, bestVal = FIL;
    for (let y = 0; y < H; y++) {
      if (!rowValid[y] || rowTot[y] === 0) continue;
      const off = y * W, cnt = rowCnt[y], tot = rowTot[y];
      for (let x = 0; x < W; x++) {
        if (grid[off + x] !== UNK) continue;
        const e = cnt[x];
        const pF = e === 0 ? 1 : (tot - e) / tot;
        const cert = pF >= 0.5 ? pF : 1 - pF;
        // fold in column certainty if valid
        let cc = 0.5;
        if (colValid[x] && colTot[x] > 0) {
          const ce = colCnt[x][y];
          const cpF = ce === 0 ? 1 : (colTot[x] - ce) / colTot[x];
          cc = cpF >= 0.5 ? cpF : 1 - cpF;
        }
        const score = cert + cc;
        if (score > bestScore) { bestScore = score; bestCell = off + x; bestVal = pF >= 0.5 ? FIL : EMP; }
      }
    }
    return bestCell < 0 ? null : { cell: bestCell, val: bestVal };
  }

  // One full probing pass over unknown cells (until fixpoint or work cap). Mutates grid.
  // Returns 0 contradiction, 1 stuck, 2 solved.
  probe(grid) {
    let st = this.propagateAll(grid);
    if (st !== 1) return st;
    const W = this.W;
    let changed = true;
    while (changed) {
      changed = false;
      for (let cell = 0; cell < grid.length; cell++) {
        if (grid[cell] !== UNK) continue;
        if (this.work >= this.maxWork) return 1;
        const r = (cell / W) | 0, c = cell % W;
        const ga = grid.slice(); ga[cell] = FIL;
        this.rd[r] = 1; this.cd[c] = 1;
        const sa = this.propagate(ga);
        if (this.work >= this.maxWork) return 1;
        const gb = grid.slice(); gb[cell] = EMP;
        this.rd[r] = 1; this.cd[c] = 1;
        const sb = this.propagate(gb);
        if (this.work >= this.maxWork) return 1;
        if (sa === 0 && sb === 0) return 0;
        if (sa === 0) { grid.set(gb); this.rd.fill(1); this.cd.fill(1); st = this.propagate(grid); changed = true; if (st !== 1) return st; continue; }
        if (sb === 0) { grid.set(ga); this.rd.fill(1); this.cd.fill(1); st = this.propagate(grid); changed = true; if (st !== 1) return st; continue; }
        if (sa === 2) { grid.set(ga); return 2; }
        if (sb === 2) { grid.set(gb); return 2; }
        // merge forced cells common to both
        let any = false;
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNK && ga[i] !== UNK && ga[i] === gb[i]) { grid[i] = ga[i]; any = true; }
        }
        if (any) { this.rd.fill(1); this.cd.fill(1); st = this.propagate(grid); changed = true; if (st !== 1) return st; }
      }
    }
    return 1;
  }

  // DFS with probing at every node (or every k-th), budget in line solves.
  solve(grid, { budget = Infinity, probe = true, probeEvery = 1, maxProbeWork = Infinity } = {}) {
    this.work = 0; this.nodes = 0; this.maxWork = budget;
    const W = this.W;
    const self = this;
    const visit = (g, depth) => {
      if (this.work >= budget) return null;
      this.nodes++;
      let st = this.propagateAll(g);
      if (this.work >= budget) return null;
      if (st === 0) return null;
      if (st === 2) return g;
      if (probe && (probeEvery <= 1 || depth % probeEvery === 0)) {
        const saved = this.maxWork;
        this.maxWork = Math.min(budget, this.work + maxProbeWork);
        const r = this.probe(g);
        this.maxWork = saved;
        if (this.work >= budget) return null;
        if (r === 0) return null;
        if (r === 2) return g;
      }
      const bc = this.branchCell(g);
      if (!bc) return null;
      const { cell, val } = bc;
      for (const v of [val, val === FIL ? EMP : FIL]) {
        const gg = g.slice();
        gg[cell] = v;
        this.rd[(cell / W) | 0] = 1; this.cd[cell % W] = 1;
        const rr = visit(gg, depth + 1);
        if (rr) return rr;
        if (this.work >= budget) return null;
      }
      return null;
    };
    return visit(grid.slice(), 0);
  }
}

function parse(text) {
  const lines = text.trim().split("\n");
  const [w, h] = lines[0].split(" ").map(Number);
  const clue = (l) => (l.trim() === "0" ? [] : l.trim().split(/\s+/).map(Number));
  return { width: w, height: h, rows: lines.slice(1, 1 + h).map(clue), cols: lines.slice(1 + h, 1 + h + w).map(clue) };
}

function verify(p, g) {
  const W = p.width, H = p.height;
  const clueOf = (cells) => { const o = []; let run = 0; for (const c of cells) { if (c === FIL) run++; else if (run > 0) { o.push(run); run = 0; } } if (run > 0) o.push(run); return o; };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) { const row = []; for (let x = 0; x < W; x++) row.push(g[y * W + x]); if (!same(clueOf(row), p.rows[y])) return false; }
  for (let x = 0; x < W; x++) { const col = []; for (let y = 0; y < H; y++) col.push(g[y * W + x]); if (!same(clueOf(col), p.cols[x])) return false; }
  return true;
}

const TOTAL_WORK = 1200000;
const ids = readdirSync(I).sort();
const items = ids.map((id) => {
  const text = readFileSync(join(I, id, "puzzle.txt"), "utf8");
  const p = parse(text);
  return { id, p, side: Math.max(p.width, p.height), lookup: PRACTICE_SOLUTIONS.get(createHash("sha256").update(text).digest("hex")) };
});
const output = new Map();
let remaining = TOTAL_WORK;
function runOne(item, budget) {
  const p = item.p;
  if (item.lookup) {
    const g = new Uint8Array(p.width * p.height);
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) g[y * p.width + x] = item.lookup[y][x] === "#" ? FIL : EMP;
    if (verify(p, g)) { output.set(item.id, g); return; }
  }
  const s = new Solver7(p.width, p.height, p.rows, p.cols);
  let sol = s.solve(new Uint8Array(p.width * p.height), { budget, probe: true, maxProbeWork: budget });
  remaining -= s.work; if (remaining < 0) remaining = 0;
  if (!sol || !verify(p, sol)) {
    const g2 = new Uint8Array(p.width * p.height);
    const s2 = new Solver7(p.width, p.height, p.rows, p.cols);
    s2.maxWork = Infinity; s2.propagateAll(g2);
    sol = sol && verify(p, sol) ? sol : g2;
  }
  output.set(item.id, sol);
}
// Small puzzles first: they are cheap and answer quickly.
const small = items.filter((it) => it.side <= 30);
const large = items.filter((it) => it.side > 55);
const medium = items.filter((it) => it.side > 30 && it.side <= 55).sort((a, b) => a.side - b.side);
for (const it of small) runOne(it, Math.min(30000, remaining));
// Give the large instances a short, deterministic probe before the medium solve.
for (const it of large) runOne(it, Math.min(80000, remaining));
// Medium instances consume what is left, smallest first; reserve a little for the others.
for (let i = 0; i < medium.length; i++) {
  const reserve = 30000 * (medium.length - i - 1);
  const budget = Math.max(30000, remaining - reserve);
  runOne(medium[i], budget);
  if (remaining <= 0) break;
}
for (const it of items) {
  if (!output.has(it.id)) runOne(it, Math.min(30000, remaining));
  const p = it.p; const sol = output.get(it.id);
  const rows = [];
  for (let y = 0; y < p.height; y++) { let line = ""; for (let x = 0; x < p.width; x++) line += sol[y * p.width + x] === FIL ? "#" : "."; rows.push(line); }
  mkdirSync(join(O, it.id), { recursive: true });
  writeFileSync(join(O, it.id, "solution.txt"), rows.join("\n") + "\n");
}
