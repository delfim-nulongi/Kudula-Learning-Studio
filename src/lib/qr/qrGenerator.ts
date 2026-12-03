/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1–8).
 * Runs 100% client-side to generate crisp scannable SVG paths & HTML5 Canvas QR matrices
 * without increasing server memory or external runtime dependencies.
 */

interface VersionSpec {
  version: number;
  size: number;
  alignment: number[];
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  totalDataCodewords: number;
}

const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, alignment: [], ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 16 }], totalDataCodewords: 16 },
  { version: 2, size: 25, alignment: [6, 18], ecPerBlock: 16, blocks: [{ count: 1, dataCodewords: 28 }], totalDataCodewords: 28 },
  { version: 3, size: 29, alignment: [6, 22], ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 44 }], totalDataCodewords: 44 },
  { version: 4, size: 33, alignment: [6, 26], ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 32 }], totalDataCodewords: 64 },
  { version: 5, size: 37, alignment: [6, 30], ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 43 }], totalDataCodewords: 86 },
  { version: 6, size: 41, alignment: [6, 34], ecPerBlock: 16, blocks: [{ count: 4, dataCodewords: 27 }], totalDataCodewords: 108 },
  { version: 7, size: 45, alignment: [6, 22, 38], ecPerBlock: 18, blocks: [{ count: 4, dataCodewords: 31 }], totalDataCodewords: 124 },
  {
    version: 8,
    size: 49,
    alignment: [6, 24, 42],
    ecPerBlock: 22,
    blocks: [
      { count: 2, dataCodewords: 38 },
      { count: 2, dataCodewords: 39 },
    ],
    totalDataCodewords: 154,
  },
];

// GF(256) multiplication with primitive polynomial 0x11d
function gfMultiply(a: number, b: number): number {
  let result = 0;
  let x = a;
  let y = b;
  for (let i = 0; i < 8; i += 1) {
    if ((y & 1) !== 0) result ^= x;
    const highBit = (x & 0x80) !== 0;
    x = (x << 1) & 0xff;
    if (highBit) x ^= 0x1d;
    y >>= 1;
  }
  return result;
}

function buildReedSolomonDivisor(degree: number): number[] {
  const poly = new Array<number>(degree).fill(0);
  poly[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      poly[j] = gfMultiply(poly[j], root);
      if (j + 1 < degree) {
        poly[j] ^= poly[j + 1];
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return poly;
}

function computeReedSolomonRemainder(data: number[], ecCount: number): number[] {
  const divisor = buildReedSolomonDivisor(ecCount);
  const result = new Array<number>(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ result.shift()!;
    result.push(0);
    for (let i = 0; i < ecCount; i += 1) {
      result[i] ^= gfMultiply(divisor[i], factor);
    }
  }
  return result;
}

function encodeBytePayload(text: string): { spec: VersionSpec; codewords: number[] } {
  const utf8 = Array.from(new TextEncoder().encode(text));
  // Byte mode header: 4 bits mode (0100) + 8 bits length (for V1-V9) + 8*N data bits
  const requiredBits = 4 + 8 + utf8.length * 8;
  const spec = VERSION_SPECS.find((s) => s.totalDataCodewords * 8 >= requiredBits);
  if (!spec) {
    throw new Error('Conteúdo demasiado longo para o QR Code do Passe Kudula.');
  }

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(utf8.length, 8);
  for (const byte of utf8) {
    pushBits(byte, 8);
  }

  const maxBits = spec.totalDataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i + b];
    }
    dataCodewords.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIndex = 0;
  while (dataCodewords.length < spec.totalDataCodewords) {
    dataCodewords.push(padBytes[padIndex % 2]);
    padIndex += 1;
  }

  // Split into RS blocks & interleave data + EC codewords
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (const group of spec.blocks) {
    for (let b = 0; b < group.count; b += 1) {
      const slice = dataCodewords.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(computeReedSolomonRemainder(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((blk) => blk.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const blk of ecBlocks) {
      interleaved.push(blk[i]);
    }
  }

  return { spec, codewords: interleaved };
}

function computeFormatBits(mask: number): number {
  // ECC Level M = 0b00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if (((rem >>> (i + 10)) & 1) !== 0) {
      rem ^= 0x537 << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 5; i >= 0; i -= 1) {
    if (((rem >>> (i + 12)) & 1) !== 0) {
      rem ^= 0x1f25 << i;
    }
  }
  return (version << 12) | rem;
}

function evaluateMaskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function scoreMatrixPenalty(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: Runs of >= 5 same-colored modules in rows & columns
  for (let r = 0; r < n; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 4: Dark module balance
  let dark = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (modules[r][c]) dark += 1;
    }
  }
  const ratio = Math.abs((dark * 100) / (n * n) - 50);
  penalty += Math.floor(ratio / 5) * 10;

  return penalty;
}

export interface QrMatrixResult {
  size: number;
  modules: boolean[][];
  svgPath: string;
}

export function generateQrMatrix(text: string): QrMatrixResult {
  const { spec, codewords } = encodeBytePayload(text);
  const n = spec.size;

  const baseModules: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFunction: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFunction = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    baseModules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunction(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 0; i < n; i += 1) {
    if (!isFunction[6][i]) setFunction(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunction(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignment;
  for (const cr of centers) {
    for (const cc of centers) {
      const overlapsFinder =
        (cr === 6 && cc === 6) ||
        (cr === 6 && cc === n - 7) ||
        (cr === n - 7 && cc === 6);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunction(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunction[8][i]) setFunction(8, i, false);
    if (!isFunction[i][8]) setFunction(i, 8, false);
  }
  for (let i = n - 8; i < n; i += 1) {
    if (!isFunction[8][i]) setFunction(8, i, false);
    if (!isFunction[i][8]) setFunction(i, 8, false);
  }
  setFunction(n - 8, 8, true); // Dark module

  // Version info for V7+
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((vBits >>> i) & 1) !== 0;
      const a = Math.floor(i / 3);
      const b = n - 11 + (i % 3);
      setFunction(a, b, dark);
      setFunction(b, a, dark);
    }
  }

  // Place data bits in zigzag
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < n; vert += 1) {
      const r = upward ? n - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
          bitIndex += 1;
        }
        baseModules[r][c] = dark;
      }
    }
  }

  // Apply format info helper
  const writeFormatInfo = (grid: boolean[][], mask: number) => {
    const bits = computeFormatBits(mask);
    for (let i = 0; i <= 5; i += 1) grid[8][i] = ((bits >>> i) & 1) !== 0;
    grid[8][7] = ((bits >>> 6) & 1) !== 0;
    grid[8][8] = ((bits >>> 7) & 1) !== 0;
    grid[7][8] = ((bits >>> 8) & 1) !== 0;
    for (let i = 9; i < 15; i += 1) grid[14 - i][8] = ((bits >>> i) & 1) !== 0;

    for (let i = 0; i < 8; i += 1) grid[n - 1 - i][8] = ((bits >>> i) & 1) !== 0;
    for (let i = 8; i < 15; i += 1) grid[8][n - 15 + i] = ((bits >>> i) & 1) !== 0;
    grid[n - 8][8] = true;
  };

  // Pick mask with lowest penalty
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestGrid: boolean[][] = baseModules;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!isFunction[r][c] && evaluateMaskCondition(mask, r, c) ? !val : val)),
    );
    writeFormatInfo(candidate, mask);
    const penalty = scoreMatrixPenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestGrid = candidate;
    }
  }

  void bestMask;

  // Build compact SVG path (1 unit = 1 module, quiet zone handled by viewBox)
  const pathParts: string[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (bestGrid[r][c]) {
        pathParts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }

  return {
    size: n,
    modules: bestGrid,
    svgPath: pathParts.join(''),
  };
}
