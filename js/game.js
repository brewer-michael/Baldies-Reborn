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
        this.convertMode = null; // role type icon selected for conversion
        this.convertDragBox = null; // visual drag box for area conversion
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

        // Animal system (for research)
        this.animals = [];
        this.heldAnimal = null; // animal picked up by the hand

        this.messages = [];
    }

    init() {
        this.audio.init();
        this.map.generate();
        this._setupPlayer();
        this._setupEnemy();
        // Spawn initial animals for research
        for (let i = 0; i < 8; i++) {
            this.spawnAnimals();
        }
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

            // Update animals
            this.updateAnimals();

            // Spawn animals periodically
            if (this.frameCount % 600 === 0) {
                this.spawnAnimals();
            }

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

    // === ROLE CONVERSION (the original's core mechanic) ===
    // Select a type icon, then click a baldie to instantly convert them

    convertBaldieAt(wx, wy, newType) {
        for (const b of this.baldies) {
            if (b.dead || !b.visible || b.owner !== OWNER.PLAYER) continue;
            if (dist(wx, wy, b.x, b.y) < 15) {
                if (b.type !== newType) {
                    b.changeType(newType);
                    this.particles.addBurst(b.x, b.y, BALDIE_COLORS[newType].body, 6);
                    this.audio.play('click');
                    this.addMessage(`Converted to ${newType}!`, 'default');
                }
                return true;
            }
        }
        return false;
    }

    // Convert all baldies in a rectangular area (drag-to-convert)
    convertBaldiesInRect(x1, y1, x2, y2, newType) {
        const minX = Math.min(x1, x2);
        const maxX = Math.max(x1, x2);
        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);
        let count = 0;

        for (const b of this.baldies) {
            if (b.owner !== OWNER.PLAYER || b.dead || !b.visible) continue;
            if (b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY) {
                if (b.type !== newType) {
                    b.changeType(newType);
                    count++;
                }
            }
        }

        if (count > 0) {
            this.particles.addBurst((x1 + x2) / 2, (y1 + y2) / 2, BALDIE_COLORS[newType].body, 8);
            this.audio.play('click');
            this.addMessage(`Converted ${count} to ${newType}!`, 'default');
        }
        return count;
    }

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

        // Check if dropping on water - baldie drowns!
        if (this.map.getTerrain(tile.x, tile.y) === TERRAIN.WATER) {
            this.heldBaldie = null;
            baldie.die(this);
            this.addMessage('Baldie drowned!', 'enemy');
            this.particles.addBurst(wx, wy, '#4488cc', 8);
            return;
        }

        // Check if dropping on a building
        const building = this.map.getBuildingAt(tile.x, tile.y);
        if (building && building.built) {
            // Try to capture enemy building (must be empty)
            if (building.owner !== OWNER.PLAYER) {
                if (this.tryCaptureBuilding(building, baldie)) {
                    this.heldBaldie = null;
                    return;
                } else if (building.occupants.length > 0) {
                    this.addMessage('Kill all enemies inside first!', 'enemy');
                }
                // Fall through to drop on terrain
            } else {
                // Specialized buildings auto-convert on drop (the original's training mechanic)
                if (building.type === BUILDING_TYPE.LAB || building.type === BUILDING_TYPE.BARRACKS) {
                    if (building.enterBuilding(baldie)) {
                        this.heldBaldie = null;
                        this.audio.play('click');
                        if (building.type === BUILDING_TYPE.LAB && baldie.type !== BALDIE_TYPE.SCIENTIST) {
                            baldie.changeType(BALDIE_TYPE.SCIENTIST);
                            this.addMessage('Trained as scientist!', 'default');
                        } else if (building.type === BUILDING_TYPE.BARRACKS && baldie.type !== BALDIE_TYPE.SOLDIER) {
                            baldie.changeType(BALDIE_TYPE.SOLDIER);
                            this.addMessage('Trained as soldier!', 'default');
                        }
                        return;
                    } else {
                        this.addMessage('Building is full!', 'default');
                    }
                } else if (building.type === BUILDING_TYPE.HOUSE) {
                    // Houses are multipurpose — open the interior panel so the player
                    // can pick a room/role (worker, builder, scientist, soldier)
                    this.inspectedBuilding = building;
                    this.addMessage('Pick a room to assign role (or click building again)', 'default');
                    // Don't consume the held baldie — let the interior panel handle it
                    return;
                } else if (building.type === BUILDING_TYPE.TOWER) {
                    if (building.enterBuilding(baldie)) {
                        this.heldBaldie = null;
                        this.audio.play('click');
                        return;
                    } else {
                        this.addMessage('Tower is full!', 'default');
                    }
                }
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

    // === ANIMAL SYSTEM (for research) ===

    pickUpAnimal(wx, wy) {
        if (this.heldBaldie || this.heldAnimal) return null;

        for (let i = 0; i < this.animals.length; i++) {
            const a = this.animals[i];
            if (a.dead) continue;
            if (dist(wx, wy, a.x, a.y) < 18) {
                this.heldAnimal = a;
                a.held = true;
                this.audio.play('select');
                return a;
            }
        }
        return null;
    }

    dropAnimal(wx, wy) {
        if (!this.heldAnimal) return;

        const animal = this.heldAnimal;
        const tile = worldToTile(wx, wy);

        // Check if dropping on a lab
        const building = this.map.getBuildingAt(tile.x, tile.y);
        if (building && building.built && building.type === BUILDING_TYPE.LAB && building.owner === OWNER.PLAYER) {
            const scientists = building.occupants.filter(b => b.type === BALDIE_TYPE.SCIENTIST);
            if (scientists.length > 0) {
                // Consume animal to advance research
                animal.dead = true;
                this.heldAnimal = null;
                building.researchAnimalDeposited = true;
                this.audio.play('research');
                this.addMessage(`${animal.type} dropped into lab - research accelerated!`, 'research');
                return;
            } else {
                this.addMessage('Need scientists in the lab first!', 'default');
            }
        }

        // Drop on terrain
        if (this.map.isWalkable(tile.x, tile.y)) {
            const pos = tileToWorld(tile.x, tile.y);
            animal.x = pos.x;
            animal.y = pos.y;
            animal.held = false;
            this.heldAnimal = null;
        } else {
            const nearest = this.map.findNearestWalkable(tile.x, tile.y);
            const pos = tileToWorld(nearest.x, nearest.y);
            animal.x = pos.x;
            animal.y = pos.y;
            animal.held = false;
            this.heldAnimal = null;
        }
    }

    spawnAnimals() {
        // Spawn animals on walkable grass/forest tiles
        const maxAnimals = 12;
        if (this.animals.filter(a => !a.dead).length >= maxAnimals) return;

        const types = ['cow', 'sheep', 'bird'];
        const type = types[Math.floor(Math.random() * types.length)];

        // Find a random walkable tile away from bases
        for (let attempt = 0; attempt < 20; attempt++) {
            const tx = randInt(5, MAP_WIDTH - 5);
            const ty = randInt(5, MAP_HEIGHT - 5);
            if (this.map.isWalkable(tx, ty) && !this.map.getBuildingAt(tx, ty)) {
                const pos = tileToWorld(tx, ty);
                this.animals.push({
                    x: pos.x, y: pos.y,
                    type: type,
                    held: false, dead: false,
                    wanderTimer: 0,
                    animTimer: Math.random() * 1000,
                    facing: Math.random() < 0.5 ? 1 : -1
                });
                return;
            }
        }
    }

    updateAnimals() {
        for (const a of this.animals) {
            if (a.dead || a.held) continue;
            a.animTimer++;
            a.wanderTimer++;

            // Wander randomly
            if (a.wanderTimer > 180 + Math.random() * 240) {
                a.wanderTimer = 0;
                const tile = worldToTile(a.x, a.y);
                const dx = randInt(-2, 2);
                const dy = randInt(-2, 2);
                const ntx = tile.x + dx;
                const nty = tile.y + dy;
                if (this.map.isWalkable(ntx, nty)) {
                    const target = tileToWorld(ntx, nty);
                    a.targetX = target.x;
                    a.targetY = target.y;
                    a.facing = target.x > a.x ? 1 : -1;
                }
            }

            // Move toward target
            if (a.targetX !== undefined) {
                const d = dist(a.x, a.y, a.targetX, a.targetY);
                if (d > 2) {
                    const angle = Math.atan2(a.targetY - a.y, a.targetX - a.x);
                    a.x += Math.cos(angle) * 0.5;
                    a.y += Math.sin(angle) * 0.5;
                } else {
                    a.targetX = undefined;
                    a.targetY = undefined;
                }
            }
        }

        // Clean up dead animals
        this.animals = this.animals.filter(a => !a.dead);
    }

    // === BUILDING CAPTURE ===

    tryCaptureBuilding(building, baldie) {
        if (building.owner === baldie.owner) return false;
        if (building.occupants.length > 0) return false;
        if (!building.built) return false;

        // Capture! Convert building to player's side
        const oldOwner = building.owner;
        building.owner = baldie.owner;

        // Update tile ownership
        const size = BUILDING_SIZE[building.type];
        for (let dy = 0; dy < size.h; dy++) {
            for (let dx = 0; dx < size.w; dx++) {
                this.map.setOwner(building.tx + dx, building.ty + dy, baldie.owner);
            }
        }

        // Place baldie inside
        building.enterBuilding(baldie);
        this.expandTerritory(building.tx, building.ty, baldie.owner);

        this.audio.play('research');
        if (baldie.owner === OWNER.PLAYER) {
            this.addMessage(`Captured enemy ${building.type}!`, 'research');
        }
        return true;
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

        // First check for free builders on the map
        let freeBuilders = this.baldies.filter(
            b => b.owner === OWNER.PLAYER && b.type === BALDIE_TYPE.BUILDER &&
                !b.dead && b.visible && (b.state === 'idle' || b.state === 'moving')
        );

        // If not enough free builders, pull them from buildings
        if (freeBuilders.length < needed) {
            const deficit = needed - freeBuilders.length;
            const buildingsWithBuilders = this.buildings.filter(b =>
                b.owner === OWNER.PLAYER && b.built &&
                b.occupants.some(o => o.type === BALDIE_TYPE.BUILDER)
            );

            let pulled = 0;
            for (const building of buildingsWithBuilders) {
                if (pulled >= deficit) break;
                const builderInside = building.occupants.find(o => o.type === BALDIE_TYPE.BUILDER);
                if (builderInside) {
                    building.exitBuilding(builderInside, this.map);
                    freeBuilders.push(builderInside);
                    pulled++;
                }
            }
        }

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

    useAngelWings(sourceX, sourceY, targetX, targetY) {
        if (!this.canUseAngelWings()) {
            this.addMessage('Need 4 houses and white energy for Angel Wings!', 'default');
            return;
        }

        // Fly all player baldies near the source point to the target
        const nearbyBaldies = this.baldies.filter(b =>
            b.owner === OWNER.PLAYER && !b.dead && b.visible &&
            b.state !== 'held' && dist(b.x, b.y, sourceX, sourceY) < 120
        );

        if (nearbyBaldies.length === 0) {
            this.addMessage('No baldies near source to fly!', 'default');
            return;
        }

        this.energy.white -= POWER_COSTS.angel_wings;

        for (const b of nearbyBaldies) {
            b.state = 'flying';
            b.flyTargetX = targetX + randFloat(-30, 30);
            b.flyTargetY = targetY + randFloat(-30, 30);
            b.flyTimer = 0;
            this.particles.addBurst(b.x, b.y, '#ffffff', 8);
        }
        this.audio.play('research');
        this.addMessage(`Angel Wings: ${nearbyBaldies.length} baldies flying!`, 'research');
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

    evictFromBuildings() {
        for (const building of this.buildings) {
            if (building.owner !== OWNER.PLAYER) continue;
            for (const occ of [...building.occupants]) {
                building.exitBuilding(occ, this.map);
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
            canAngelWings: this.canUseAngelWings(),
            animalCount: this.animals.filter(a => !a.dead && !a.held).length
        };
    }
}
