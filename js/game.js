// === GAME STATE ===

class Game {
    constructor() {
        this.map = new GameMap();
        this.baldies = [];
        this.buildings = [];
        this.particles = new ParticleSystem();
        this.ai = new EnemyAI();
        this.audio = new AudioSystem();

        this.frameCount = 0;
        this.gameSpeed = 1;
        this.running = false;
        this.gameOver = false;

        // Hand cursor state (the core Baldies mechanic!)
        this.heldBaldie = null; // baldie currently picked up by the hand
        this.handX = 0;
        this.handY = 0;

        // Player state
        this.selectedBaldies = [];
        this.selectedType = null;
        this.buildMode = null;
        this.powerMode = null;
        this.spadeMode = null; // 'dig' or 'fill'

        // Inventions
        this.playerInventions = new Set();
        this.enemyInventions = new Set();
        this.playerResearchLevel = 0;
        this.enemyResearchLevel = 0;

        // Energy system (4 colors)
        this.energy = { red: 20, blue: 20, white: 10, grey: 10 };
        this.enemyEnergy = { red: 20, blue: 20, white: 10, grey: 10 };

        // Building interior view
        this.inspectedBuilding = null;

        this.selectionBox = null;
        this.messages = [];
    }

    init() {
        this.audio.init();
        this.map.generate();
        this._setupPlayer();
        this._setupEnemy();
        this.running = true;
    }

    _setupPlayer() {
        const baseTx = 8;
        const baseTy = 8;
        this.map.expandTerritory(baseTx, baseTy, OWNER.PLAYER, 6);

        const house = new Building(BUILDING_TYPE.HOUSE, baseTx, baseTy, OWNER.PLAYER);
        house.built = true;
        house.buildProgress = house.buildTime;
        house.active = true;
        this.addBuilding(house);

        const types = [
            BALDIE_TYPE.WORKER, BALDIE_TYPE.WORKER, BALDIE_TYPE.WORKER,
            BALDIE_TYPE.WORKER, BALDIE_TYPE.BUILDER, BALDIE_TYPE.BUILDER,
            BALDIE_TYPE.SCIENTIST, BALDIE_TYPE.SOLDIER, BALDIE_TYPE.SOLDIER
        ];

        for (let i = 0; i < types.length; i++) {
            const tile = this.map.findNearestWalkable(
                baseTx + 3 + (i % 4) * 2,
                baseTy + 3 + Math.floor(i / 4) * 2
            );
            const pos = tileToWorld(tile.x, tile.y);
            this.addBaldie(new Baldie(pos.x, pos.y, types[i], OWNER.PLAYER));
        }
    }

    _setupEnemy() {
        const baseTx = MAP_WIDTH - 12;
        const baseTy = MAP_HEIGHT - 12;
        this.map.expandTerritory(baseTx, baseTy, OWNER.ENEMY, 6);

        const house = new Building(BUILDING_TYPE.HOUSE, baseTx, baseTy, OWNER.ENEMY);
        house.built = true;
        house.buildProgress = house.buildTime;
        house.active = true;
        this.addBuilding(house);

        const types = [
            BALDIE_TYPE.WORKER, BALDIE_TYPE.WORKER, BALDIE_TYPE.WORKER,
            BALDIE_TYPE.WORKER, BALDIE_TYPE.BUILDER, BALDIE_TYPE.BUILDER,
            BALDIE_TYPE.SCIENTIST, BALDIE_TYPE.SOLDIER, BALDIE_TYPE.SOLDIER
        ];

        for (let i = 0; i < types.length; i++) {
            const tile = this.map.findNearestWalkable(
                baseTx + 3 + (i % 4) * 2,
                baseTy + 3 + Math.floor(i / 4) * 2
            );
            const pos = tileToWorld(tile.x, tile.y);
            this.addBaldie(new Baldie(pos.x, pos.y, types[i], OWNER.ENEMY));
        }

        // Put 2 workers in enemy house
        const enemyWorkers = this.baldies.filter(b => b.owner === OWNER.ENEMY && b.type === BALDIE_TYPE.WORKER);
        if (enemyWorkers.length >= 2) {
            house.enterBuilding(enemyWorkers[0]);
            house.enterBuilding(enemyWorkers[1]);
        }
    }

    update() {
        if (!this.running || this.gameOver) return;

        const ticks = this.gameSpeed === 2 ? 2 : 1;

        for (let t = 0; t < ticks; t++) {
            this.frameCount++;

            // Update baldies
            for (const baldie of this.baldies) {
                if (!baldie.dead) baldie.update(this);
            }

            // Update buildings
            for (const building of this.buildings) {
                building.update(this);
            }

            // Update AI
            this.ai.update(this);

            // Update particles
            this.particles.update();

            // Energy generation
            if (this.frameCount % 30 === 0) {
                this._updateEnergy(OWNER.PLAYER, this.energy);
                this._updateEnergy(OWNER.ENEMY, this.enemyEnergy);
            }

            // Clean up dead baldies
            this.baldies = this.baldies.filter(b => !b.dead);

            // Remove destroyed buildings
            for (let i = this.buildings.length - 1; i >= 0; i--) {
                if (this.buildings[i].hp <= 0) {
                    const b = this.buildings[i];
                    for (const occ of [...b.occupants]) {
                        b.exitBuilding(occ, this.map);
                        occ.die(this);
                    }
                    this.map.removeBuilding(b);
                    this.particles.addBurst(b.x, b.y, '#ff8800', 15);
                    if (this.inspectedBuilding === b) this.inspectedBuilding = null;
                    this.buildings.splice(i, 1);
                }
            }

            // Check win/lose
            if (this.frameCount % 60 === 0) this._checkGameOver();
        }

        const now = Date.now();
        this.messages = this.messages.filter(m => now - m.time < 5000);
    }

    _updateEnergy(owner, energy) {
        const baldies = this.baldies.filter(b => b.owner === owner && !b.dead && b.visible);
        const workers = baldies.filter(b => b.type === BALDIE_TYPE.WORKER).length;
        const builders = baldies.filter(b => b.type === BALDIE_TYPE.BUILDER).length;
        const scientists = baldies.filter(b => b.type === BALDIE_TYPE.SCIENTIST).length;
        const soldiers = baldies.filter(b => b.type === BALDIE_TYPE.SOLDIER).length;

        energy.red = Math.min(100, energy.red + workers * 0.05);
        energy.blue = Math.min(100, energy.blue + builders * 0.04);
        energy.white = Math.min(100, energy.white + scientists * 0.03);
        energy.grey = Math.min(100, energy.grey + soldiers * 0.03);
    }

    _checkGameOver() {
        const playerAlive = this.baldies.some(b => b.owner === OWNER.PLAYER && !b.dead);
        const enemyAlive = this.baldies.some(b => b.owner === OWNER.ENEMY && !b.dead);
        const playerBuildings = this.buildings.some(b => b.owner === OWNER.PLAYER);
        const enemyBuildings = this.buildings.some(b => b.owner === OWNER.ENEMY);

        if (!enemyAlive && !enemyBuildings) {
            this.gameOver = true;
            this.audio.play('victory');
            document.getElementById('victory-screen').classList.remove('hidden');
        } else if (!playerAlive && !playerBuildings) {
            this.gameOver = true;
            this.audio.play('defeat');
            document.getElementById('defeat-screen').classList.remove('hidden');
        }
    }

    addBaldie(baldie) {
        baldie._game = this;
        this.baldies.push(baldie);
    }

    addBuilding(building) {
        this.buildings.push(building);
        this.map.placeBuilding(building);
    }

    expandTerritory(tx, ty, owner) {
        this.map.expandTerritory(tx, ty, owner, 4);
    }

    findNearestEnemy(x, y, myOwner, range) {
        let nearest = null;
        let minDist = range;
        for (const b of this.baldies) {
            if (b.owner === myOwner || b.dead || !b.visible) continue;
            const d = dist(x, y, b.x, b.y);
            if (d < minDist) {
                minDist = d;
                nearest = b;
            }
        }
        return nearest;
    }

    // === HAND CURSOR MECHANICS ===

    pickUpBaldie(wx, wy) {
        if (this.heldBaldie) return null;

        for (const b of this.baldies) {
            if (b.dead || !b.visible || b.owner !== OWNER.PLAYER) continue;
            if (dist(wx, wy, b.x, b.y) < 15) {
                this.heldBaldie = b;
                b.visible = false;
                b.state = 'held';
                this.audio.play('select');
                return b;
            }
        }
        return null;
    }

    dropBaldie(wx, wy) {
        if (!this.heldBaldie) return;

        const baldie = this.heldBaldie;
        const tile = worldToTile(wx, wy);

        // Check if dropping on a building
        const building = this.map.getBuildingAt(tile.x, tile.y);
        if (building && building.built && building.owner === OWNER.PLAYER) {
            if (building.enterBuilding(baldie)) {
                this.heldBaldie = null;
                this.audio.play('click');

                // Auto-change type based on building
                if (building.type === BUILDING_TYPE.LAB && baldie.type !== BALDIE_TYPE.SCIENTIST) {
                    baldie.changeType(BALDIE_TYPE.SCIENTIST);
                } else if (building.type === BUILDING_TYPE.BARRACKS && baldie.type !== BALDIE_TYPE.SOLDIER) {
                    baldie.changeType(BALDIE_TYPE.SOLDIER);
                }
                return;
            } else {
                this.addMessage('Building is full!', 'default');
            }
        }

        // Drop on terrain
        if (this.map.isWalkable(tile.x, tile.y)) {
            const pos = tileToWorld(tile.x, tile.y);
            baldie.x = pos.x;
            baldie.y = pos.y;
            baldie.visible = true;
            baldie.state = 'idle';
            this.heldBaldie = null;
            this.audio.play('click');
        } else {
            // Can't drop here - find nearest walkable
            const nearest = this.map.findNearestWalkable(tile.x, tile.y);
            const pos = tileToWorld(nearest.x, nearest.y);
            baldie.x = pos.x;
            baldie.y = pos.y;
            baldie.visible = true;
            baldie.state = 'idle';
            this.heldBaldie = null;
        }
    }

    // Pick up a baldie from inside a building
    pickUpFromBuilding(building, type) {
        if (this.heldBaldie) return null;
        const occ = building.occupants.find(b => b.type === type);
        if (occ) {
            building.exitBuilding(occ, this.map);
            this.heldBaldie = occ;
            occ.visible = false;
            occ.state = 'held';
            this.audio.play('select');
            return occ;
        }
        return null;
    }

    // === SELECTION (for group commands with right-click) ===

    selectBaldiesInRect(x1, y1, x2, y2) {
        const minX = Math.min(x1, x2);
        const maxX = Math.max(x1, x2);
        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);

        this.clearSelection();

        for (const b of this.baldies) {
            if (b.owner !== OWNER.PLAYER || b.dead || !b.visible) continue;
            if (this.selectedType && b.type !== this.selectedType) continue;
            if (b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY) {
                b.selected = true;
                this.selectedBaldies.push(b);
            }
        }
    }

    selectBaldieAt(wx, wy) {
        this.clearSelection();

        for (const b of this.baldies) {
            if (b.dead || !b.visible || b.owner !== OWNER.PLAYER) continue;
            if (dist(wx, wy, b.x, b.y) < 15) {
                b.selected = true;
                this.selectedBaldies.push(b);
                this.audio.play('select');
                return b;
            }
        }
        return null;
    }

    clearSelection() {
        for (const b of this.selectedBaldies) b.selected = false;
        this.selectedBaldies = [];
    }

    commandSelectedTo(wx, wy) {
        if (this.selectedBaldies.length === 0) return;

        // Check clicking on enemy (attack)
        for (const b of this.baldies) {
            if (b.owner === OWNER.ENEMY && !b.dead && b.visible && dist(wx, wy, b.x, b.y) < 20) {
                for (const sel of this.selectedBaldies) sel.attackTarget(b, this);
                this.audio.play('attack');
                return;
            }
        }

        // Move
        const spread = Math.ceil(Math.sqrt(this.selectedBaldies.length)) * 15;
        for (let i = 0; i < this.selectedBaldies.length; i++) {
            const offsetX = (i % 4 - 1.5) * 15;
            const offsetY = (Math.floor(i / 4) - 0.5) * 15;
            this.selectedBaldies[i].moveTo(wx + offsetX, wy + offsetY, this);
        }
        this.audio.play('click');
    }

    // === BUILD MODE ===

    tryPlaceBuilding(wx, wy) {
        if (!this.buildMode) return false;

        const tile = worldToTile(wx, wy);
        const type = this.buildMode;

        if (!this.map.canPlaceBuilding(tile.x, tile.y, type, OWNER.PLAYER)) {
            this.audio.play('error');
            this.addMessage("Can't build here!", 'default');
            return false;
        }

        const needed = BUILDING_COSTS[type].builders;
        const freeBuilders = this.baldies.filter(
            b => b.owner === OWNER.PLAYER && b.type === BALDIE_TYPE.BUILDER &&
                !b.dead && b.visible && (b.state === 'idle' || b.state === 'moving')
        );

        if (freeBuilders.length < needed) {
            this.audio.play('error');
            this.addMessage(`Need ${needed} free builder(s)!`, 'default');
            return false;
        }

        // Check blue energy cost
        if (this.energy.blue < 5) {
            this.audio.play('error');
            this.addMessage('Not enough blue energy!', 'default');
            return false;
        }
        this.energy.blue -= 5;

        const building = new Building(type, tile.x, tile.y, OWNER.PLAYER);
        this.addBuilding(building);

        freeBuilders.sort((a, b) =>
            dist(a.x, a.y, building.x, building.y) - dist(b.x, b.y, building.x, building.y)
        );

        for (let i = 0; i < needed; i++) {
            freeBuilders[i].goToBuild(building, this);
        }

        this.audio.play('build');
        this.buildMode = null;
        return true;
    }

    // === SPADE / TERRAFORMING ===

    useSpadeDig(wx, wy) {
        const tile = worldToTile(wx, wy);
        if (!inBounds(tile.x, tile.y)) return;

        if (this.energy.red < SPADE_DIG_COST) {
            this.addMessage('Not enough red energy!', 'default');
            return;
        }

        const terrain = this.map.getTerrain(tile.x, tile.y);
        if (terrain === TERRAIN.WATER) return;

        this.energy.red -= SPADE_DIG_COST;

        // Lower terrain
        if (terrain === TERRAIN.HILL) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.GRASS;
        } else if (terrain === TERRAIN.GRASS || terrain === TERRAIN.FOREST) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.SAND;
        } else if (terrain === TERRAIN.SAND || terrain === TERRAIN.DIRT) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.WATER;
        }
        this.particles.addBurst(wx, wy, '#885522', 5);
    }

    useSpadeFill(wx, wy) {
        const tile = worldToTile(wx, wy);
        if (!inBounds(tile.x, tile.y)) return;

        if (this.energy.red < SPADE_FILL_COST) {
            this.addMessage('Not enough red energy!', 'default');
            return;
        }

        const terrain = this.map.getTerrain(tile.x, tile.y);
        if (terrain === TERRAIN.HILL) return;

        this.energy.red -= SPADE_FILL_COST;

        // Raise terrain
        if (terrain === TERRAIN.WATER) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.SAND;
        } else if (terrain === TERRAIN.SAND || terrain === TERRAIN.DIRT) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.GRASS;
        } else if (terrain === TERRAIN.GRASS) {
            this.map.tiles[tile.y][tile.x] = TERRAIN.HILL;
        }
        this.particles.addBurst(wx, wy, '#44aa44', 5);
    }

    // === ANGEL WINGS ===

    canUseAngelWings() {
        const houses = this.buildings.filter(
            b => b.owner === OWNER.PLAYER && b.built && b.type === BUILDING_TYPE.HOUSE
        ).length;
        return houses >= ANGEL_WINGS_HOUSES && this.energy.white >= POWER_COSTS.angel_wings;
    }

    useAngelWings(baldies, targetX, targetY) {
        if (!this.canUseAngelWings()) {
            this.addMessage('Need 4 houses and white energy for Angel Wings!', 'default');
            return;
        }

        this.energy.white -= POWER_COSTS.angel_wings;

        for (const b of baldies) {
            b.state = 'flying';
            b.flyTargetX = targetX + randFloat(-30, 30);
            b.flyTargetY = targetY + randFloat(-30, 30);
            b.flyTimer = 0;
            this.particles.addBurst(b.x, b.y, '#ffffff', 8);
        }
        this.audio.play('research');
        this.addMessage('Angel Wings activated!', 'research');
    }

    // === GOD POWERS ===

    usePower(type, wx, wy) {
        const cost = POWER_COSTS[type];
        const energyType = type === 'flamehead' ? 'red' :
                          type === 'storm' ? 'blue' :
                          type === 'armageddon' ? 'grey' : 'white';

        if (this.energy[energyType] < cost) {
            this.addMessage(`Not enough ${energyType} energy!`, 'default');
            this.audio.play('error');
            return false;
        }

        this.energy[energyType] -= cost;

        switch (type) {
            case 'flamehead': {
                this.particles.addLightning(wx, wy);
                this.audio.play('lightning');
                for (const b of this.baldies) {
                    if (b.owner === OWNER.ENEMY && !b.dead && b.visible && dist(wx, wy, b.x, b.y) < 60) {
                        b.takeDamage(80, this);
                    }
                }
                for (const b of this.buildings) {
                    if (b.owner === OWNER.ENEMY && dist(wx, wy, b.x, b.y) < 60) {
                        b.takeDamage(60);
                    }
                }
                break;
            }
            case 'storm': {
                this.particles.addEarthquake(wx, wy);
                this.audio.play('earthquake');
                for (const b of this.buildings) {
                    if (b.owner === OWNER.ENEMY && dist(wx, wy, b.x, b.y) < 120) {
                        b.takeDamage(100);
                    }
                }
                for (const b of this.baldies) {
                    if (b.owner === OWNER.ENEMY && !b.dead && b.visible && dist(wx, wy, b.x, b.y) < 100) {
                        b.takeDamage(40, this);
                    }
                }
                // Storm erodes terrain
                for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -3; dx <= 3; dx++) {
                        const tile = worldToTile(wx, wy);
                        const tx = tile.x + dx, ty = tile.y + dy;
                        if (inBounds(tx, ty) && Math.random() < 0.3) {
                            const t = this.map.getTerrain(tx, ty);
                            if (t === TERRAIN.SAND || t === TERRAIN.DIRT) {
                                this.map.tiles[ty][tx] = TERRAIN.WATER;
                            }
                        }
                    }
                }
                break;
            }
            case 'armageddon': {
                // ARMAGEDDON! All become soldiers and fight
                this.addMessage('ARMAGEDDON!', 'enemy');
                this.particles.addBurst(wx, wy, '#ff0000', 30);
                this.audio.play('earthquake');

                // Convert all to soldiers
                for (const b of this.baldies) {
                    if (b.dead) continue;
                    if (b.insideBuilding) {
                        b.insideBuilding.exitBuilding(b, this.map);
                    }
                    b.changeType(BALDIE_TYPE.SOLDIER);
                    // Move all toward center
                    const cx = MAP_WIDTH * TILE_SIZE / 2 + randFloat(-100, 100);
                    const cy = MAP_HEIGHT * TILE_SIZE / 2 + randFloat(-100, 100);
                    b.moveTo(cx, cy, this);
                }
                break;
            }
        }

        this.powerMode = null;
        return true;
    }

    // === BUILDING INSPECTION ===

    inspectBuilding(wx, wy) {
        const tile = worldToTile(wx, wy);
        const building = this.map.getBuildingAt(tile.x, tile.y);

        if (building && building.built && building.owner === OWNER.PLAYER) {
            this.inspectedBuilding = building;
            return building;
        }
        this.inspectedBuilding = null;
        return null;
    }

    changeSelectedType(newType) {
        if (this.selectedBaldies.length > 0) {
            for (const b of this.selectedBaldies) {
                if (b.insideBuilding) b.insideBuilding.exitBuilding(b, this.map);
                b.changeType(newType);
            }
            this.audio.play('click');
        }
    }

    evictFromBuildings() {
        for (const building of this.buildings) {
            if (building.owner !== OWNER.PLAYER) continue;
            for (const occ of [...building.occupants]) {
                if (!this.selectedType || occ.type === this.selectedType) {
                    building.exitBuilding(occ, this.map);
                }
            }
        }
    }

    addMessage(text, type = 'default') {
        this.messages.push({ text, type, time: Date.now() });
    }

    getStats() {
        const playerBaldies = this.baldies.filter(b => b.owner === OWNER.PLAYER && !b.dead);
        const insideBaldies = this.buildings
            .filter(b => b.owner === OWNER.PLAYER)
            .reduce((arr, b) => arr.concat(b.occupants), []);

        const countType = (type) => {
            return playerBaldies.filter(b => b.type === type && b.visible).length +
                insideBaldies.filter(b => b.type === type).length;
        };

        const houses = this.buildings.filter(
            b => b.owner === OWNER.PLAYER && b.built && b.type === BUILDING_TYPE.HOUSE
        );

        return {
            total: playerBaldies.length + insideBaldies.length,
            workers: countType(BALDIE_TYPE.WORKER),
            builders: countType(BALDIE_TYPE.BUILDER),
            scientists: countType(BALDIE_TYPE.SCIENTIST),
            soldiers: countType(BALDIE_TYPE.SOLDIER),
            territory: this.map.countTerritory(OWNER.PLAYER).percent,
            researchLevel: this.playerResearchLevel,
            energy: this.energy,
            houseCount: houses.length,
            canAngelWings: this.canUseAngelWings()
        };
    }
}
