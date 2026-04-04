// === MAP / TERRAIN SYSTEM ===

class GameMap {
    constructor() {
        this.width = MAP_WIDTH;
        this.height = MAP_HEIGHT;
        this.tiles = [];
        this.ownership = [];
        this.buildings = []; // building refs on tiles
    }

    generate() {
        const noise = new SimplexNoise();
        const noise2 = new SimplexNoise(42);

        this.tiles = [];
        this.ownership = [];
        this.buildings = [];

        for (let y = 0; y < this.height; y++) {
            this.tiles[y] = [];
            this.ownership[y] = [];
            this.buildings[y] = [];
            for (let x = 0; x < this.width; x++) {
                const nx = x / this.width;
                const ny = y / this.height;
                const elevation = noise.noise2D(nx * 6, ny * 6) * 0.5 +
                    noise.noise2D(nx * 12, ny * 12) * 0.25 +
                    noise2.noise2D(nx * 3, ny * 3) * 0.25;

                // Distance from edges creates ocean border
                const edgeDist = Math.min(nx, ny, 1 - nx, 1 - ny);
                const edgeFactor = Math.min(1, edgeDist * 5);
                const finalElev = elevation * edgeFactor;

                let terrain;
                if (finalElev < -0.15) terrain = TERRAIN.WATER;
                else if (finalElev < -0.05) terrain = TERRAIN.SAND;
                else if (finalElev < 0.25) terrain = TERRAIN.GRASS;
                else if (finalElev < 0.35) {
                    terrain = Math.random() < 0.5 ? TERRAIN.FOREST : TERRAIN.GRASS;
                } else terrain = TERRAIN.HILL;

                this.tiles[y][x] = terrain;
                this.ownership[y][x] = OWNER.NONE;
                this.buildings[y][x] = null;
            }
        }

        // Ensure player and enemy starting areas are grass
        this._clearArea(5, 5, 8, 8);
        this._clearArea(this.width - 13, this.height - 13, 8, 8);
    }

    _clearArea(sx, sy, w, h) {
        for (let y = sy; y < sy + h && y < this.height; y++) {
            for (let x = sx; x < sx + w && x < this.width; x++) {
                if (inBounds(x, y)) {
                    this.tiles[y][x] = TERRAIN.GRASS;
                }
            }
        }
    }

    getTerrain(tx, ty) {
        if (!inBounds(tx, ty)) return TERRAIN.WATER;
        return this.tiles[ty][tx];
    }

    getOwner(tx, ty) {
        if (!inBounds(tx, ty)) return OWNER.NONE;
        return this.ownership[ty][tx];
    }

    setOwner(tx, ty, owner) {
        if (inBounds(tx, ty)) {
            this.ownership[ty][tx] = owner;
        }
    }

    isWalkable(tx, ty) {
        if (!inBounds(tx, ty)) return false;
        const t = this.tiles[ty][tx];
        return t !== TERRAIN.WATER;
    }

    isBuildable(tx, ty) {
        if (!inBounds(tx, ty)) return false;
        const t = this.tiles[ty][tx];
        return (t === TERRAIN.GRASS || t === TERRAIN.DIRT) && !this.buildings[ty][tx];
    }

    canPlaceBuilding(tx, ty, buildingType, owner) {
        const size = BUILDING_SIZE[buildingType];
        for (let dy = 0; dy < size.h; dy++) {
            for (let dx = 0; dx < size.w; dx++) {
                const bx = tx + dx;
                const by = ty + dy;
                if (!this.isBuildable(bx, by)) return false;
                // Must be on own territory or unclaimed
                const tileOwner = this.getOwner(bx, by);
                if (tileOwner !== OWNER.NONE && tileOwner !== owner) return false;
            }
        }
        return true;
    }

    placeBuilding(building) {
        const size = BUILDING_SIZE[building.type];
        for (let dy = 0; dy < size.h; dy++) {
            for (let dx = 0; dx < size.w; dx++) {
                this.buildings[building.ty + dy][building.tx + dx] = building;
                this.ownership[building.ty + dy][building.tx + dx] = building.owner;
            }
        }
    }

    removeBuilding(building) {
        const size = BUILDING_SIZE[building.type];
        for (let dy = 0; dy < size.h; dy++) {
            for (let dx = 0; dx < size.w; dx++) {
                this.buildings[building.ty + dy][building.tx + dx] = null;
            }
        }
    }

    expandTerritory(tx, ty, owner, radius = 3) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const nx = tx + dx;
                const ny = ty + dy;
                if (inBounds(nx, ny) && dist(tx, ty, nx, ny) <= radius) {
                    const t = this.tiles[ny][nx];
                    if (t !== TERRAIN.WATER && this.ownership[ny][nx] === OWNER.NONE) {
                        this.ownership[ny][nx] = owner;
                    }
                }
            }
        }
    }

    countTerritory(owner) {
        let count = 0;
        let total = 0;
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (this.tiles[y][x] !== TERRAIN.WATER) {
                    total++;
                    if (this.ownership[y][x] === owner) count++;
                }
            }
        }
        return { count, total, percent: Math.round((count / total) * 100) };
    }

    getBuildingAt(tx, ty) {
        if (!inBounds(tx, ty)) return null;
        return this.buildings[ty][tx];
    }

    findNearestWalkable(tx, ty) {
        for (let r = 1; r < 10; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (this.isWalkable(tx + dx, ty + dy) && !this.buildings[ty + dy]?.[tx + dx]) {
                        return { x: tx + dx, y: ty + dy };
                    }
                }
            }
        }
        return { x: tx, y: ty };
    }
}
