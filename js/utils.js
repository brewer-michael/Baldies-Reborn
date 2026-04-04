// === UTILITY FUNCTIONS ===

function dist(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min, max) {
    return Math.random() * (max - min) + min;
}

function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function tileToWorld(tx, ty) {
    return { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
}

function worldToTile(wx, wy) {
    return { x: Math.floor(wx / TILE_SIZE), y: Math.floor(wy / TILE_SIZE) };
}

function inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < MAP_WIDTH && ty < MAP_HEIGHT;
}

// Simple A* pathfinding
function findPath(startTx, startTy, endTx, endTy, map, maxSteps = 200) {
    if (!inBounds(endTx, endTy) || !map.isWalkable(endTx, endTy)) return null;

    const key = (x, y) => x + ',' + y;
    const open = [{ x: startTx, y: startTy, g: 0, h: 0, f: 0, parent: null }];
    const closed = new Set();
    let steps = 0;

    while (open.length > 0 && steps < maxSteps) {
        steps++;
        open.sort((a, b) => a.f - b.f);
        const current = open.shift();
        const ck = key(current.x, current.y);

        if (current.x === endTx && current.y === endTy) {
            const path = [];
            let node = current;
            while (node) {
                path.unshift({ x: node.x, y: node.y });
                node = node.parent;
            }
            return path;
        }

        closed.add(ck);

        const neighbors = [
            { x: current.x - 1, y: current.y },
            { x: current.x + 1, y: current.y },
            { x: current.x, y: current.y - 1 },
            { x: current.x, y: current.y + 1 },
            { x: current.x - 1, y: current.y - 1 },
            { x: current.x + 1, y: current.y - 1 },
            { x: current.x - 1, y: current.y + 1 },
            { x: current.x + 1, y: current.y + 1 }
        ];

        for (const n of neighbors) {
            if (!inBounds(n.x, n.y) || !map.isWalkable(n.x, n.y)) continue;
            const nk = key(n.x, n.y);
            if (closed.has(nk)) continue;

            const isDiag = n.x !== current.x && n.y !== current.y;
            const g = current.g + (isDiag ? 1.414 : 1);
            const h = Math.abs(n.x - endTx) + Math.abs(n.y - endTy);
            const f = g + h;

            const existing = open.find(o => o.x === n.x && o.y === n.y);
            if (existing) {
                if (g < existing.g) {
                    existing.g = g;
                    existing.f = f;
                    existing.parent = current;
                }
            } else {
                open.push({ x: n.x, y: n.y, g, h, f, parent: current });
            }
        }
    }
    return null;
}

// Noise function for terrain generation
class SimplexNoise {
    constructor(seed = Math.random()) {
        this.p = new Uint8Array(512);
        const perm = new Uint8Array(256);
        for (let i = 0; i < 256; i++) perm[i] = i;
        // Fisher-Yates shuffle with seed
        let s = seed * 2147483647;
        for (let i = 255; i > 0; i--) {
            s = (s * 16807) % 2147483647;
            const j = s % (i + 1);
            [perm[i], perm[j]] = [perm[j], perm[i]];
        }
        for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
    }

    noise2D(x, y) {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        const u = this._fade(xf);
        const v = this._fade(yf);
        const a = this.p[X] + Y;
        const b = this.p[X + 1] + Y;
        return this._lerp(v,
            this._lerp(u, this._grad(this.p[a], xf, yf), this._grad(this.p[b], xf - 1, yf)),
            this._lerp(u, this._grad(this.p[a + 1], xf, yf - 1), this._grad(this.p[b + 1], xf - 1, yf - 1))
        );
    }

    _fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    _lerp(t, a, b) { return a + t * (b - a); }
    _grad(hash, x, y) {
        const h = hash & 3;
        return ((h & 1) === 0 ? x : -x) + ((h & 2) === 0 ? y : -y);
    }
}
