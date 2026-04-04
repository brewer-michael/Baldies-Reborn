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
        this.gameSpeed = 1; // 0=paused, 1=normal, 2=fast
        this.running = false;
        this.gameOver = false;

        // Player state
        this.selectedBaldies = [];
        this.selectedType = null; // current type filter for selection
        this.buildMode = null; // building type being placed
        this.powerMode = null; // special power being targeted

        this.playerInventions = new Set();
        this.enemyInventions = new Set();
        this.playerResearchLevel = 0;
        this.enemyResearchLevel = 0;
        this.playerPowerPoints = 0;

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
        // Starting area - top left
        const baseTx = 8;
        const baseTy = 8;

        // Claim starting territory
        this.map.expandTerritory(baseTx, baseTy, OWNER.PLAYER, 6);

        // Starting house
        const house = new Building(BUILDING_TYPE.HOUSE, baseTx, baseTy, OWNER.PLAYER);
        house.built = true;
        house.buildProgress = house.buildTime;
        house.active = true;
        this.addBuilding(house);

        // Starting baldies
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
        // Starting area - bottom right
        const baseTx = MAP_WIDTH - 12;
        const baseTy = MAP_HEIGHT - 12;

        this.map.expandTerritory(baseTx, baseTy, OWNER.ENEMY, 6);

        // Starting house
        const house = new Building(BUILDING_TYPE.HOUSE, baseTx, baseTy, OWNER.ENEMY);
        house.built = true;
        house.buildProgress = house.buildTime;
        house.active = true;
        this.addBuilding(house);

        // Enemy starting baldies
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
                if (!baldie.dead) {
                    baldie.update(this);
                }
            }

            // Update buildings
            for (const building of this.buildings) {
                building.update(this);
            }

            // Update AI
            this.ai.update(this);

            // Update particles
            this.particles.update();

            // Power points accumulate over time based on territory
            if (this.frameCount % 120 === 0) {
                const territory = this.map.countTerritory(OWNER.PLAYER);
                this.playerPowerPoints += Math.floor(territory.percent / 10) + 1;
            }

            // Clean up dead baldies
            this.baldies = this.baldies.filter(b => !b.dead);

            // Remove destroyed buildings
            for (let i = this.buildings.length - 1; i >= 0; i--) {
                if (this.buildings[i].hp <= 0) {
                    const b = this.buildings[i];
                    // Release occupants
                    for (const occ of [...b.occupants]) {
                        b.exitBuilding(occ, this.map);
                        occ.die(this);
                    }
                    this.map.removeBuilding(b);
                    this.particles.addBurst(b.x, b.y, '#ff8800', 15);
                    this.buildings.splice(i, 1);
                }
            }

            // Check win/lose conditions
            if (this.frameCount % 60 === 0) {
                this._checkGameOver();
            }
        }

        // Clean up old messages
        const now = Date.now();
        this.messages = this.messages.filter(m => now - m.time < 5000);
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
            if (b.dead || !b.visible) continue;
            if (b.owner !== OWNER.PLAYER) continue;
            if (this.selectedType && b.type !== this.selectedType) continue;
            const d = dist(wx, wy, b.x, b.y);
            if (d < 15) {
                b.selected = true;
                this.selectedBaldies.push(b);
                this.audio.play('select');
                return b;
            }
        }
        return null;
    }

    clearSelection() {
        for (const b of this.selectedBaldies) {
            b.selected = false;
        }
        this.selectedBaldies = [];
    }

    commandSelectedTo(wx, wy) {
        if (this.selectedBaldies.length === 0) return;

        const tile = worldToTile(wx, wy);
        const building = this.map.getBuildingAt(tile.x, tile.y);

        // Check if clicking on enemy baldie (attack)
        for (const b of this.baldies) {
            if (b.owner === OWNER.ENEMY && !b.dead && b.visible) {
                if (dist(wx, wy, b.x, b.y) < 20) {
                    for (const sel of this.selectedBaldies) {
                        sel.attackTarget(b, this);
                    }
                    this.audio.play('attack');
                    return;
                }
            }
        }

        // Check if clicking on own building (enter)
        if (building && building.owner === OWNER.PLAYER && building.built) {
            for (const sel of this.selectedBaldies) {
                sel.enterBuildingCmd(building, this);
            }
            return;
        }

        // Check if clicking on enemy building (attack)
        if (building && building.owner === OWNER.ENEMY) {
            for (const sel of this.selectedBaldies) {
                // Move toward building and attack nearby enemies
                sel.moveTo(building.x, building.y, this);
            }
            return;
        }

        // Move to location
        const spread = Math.ceil(Math.sqrt(this.selectedBaldies.length)) * 15;
        for (let i = 0; i < this.selectedBaldies.length; i++) {
            const offsetX = (i % 4 - 1.5) * 15;
            const offsetY = (Math.floor(i / 4) - 0.5) * 15;
            this.selectedBaldies[i].moveTo(wx + offsetX, wy + offsetY, this);
        }
        this.audio.play('click');
    }

    tryPlaceBuilding(wx, wy) {
        if (!this.buildMode) return false;

        const tile = worldToTile(wx, wy);
        const type = this.buildMode;

        if (!this.map.canPlaceBuilding(tile.x, tile.y, type, OWNER.PLAYER)) {
            this.audio.play('error');
            this.addMessage("Can't build here!", 'default');
            return false;
        }

        // Check for available builders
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

        const building = new Building(type, tile.x, tile.y, OWNER.PLAYER);
        this.addBuilding(building);

        // Assign nearest builders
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

    usePower(type, wx, wy) {
        const cost = POWER_COSTS[type];
        if (this.playerPowerPoints < cost) {
            this.addMessage('Not enough power points!', 'default');
            this.audio.play('error');
            return false;
        }

        this.playerPowerPoints -= cost;

        switch (type) {
            case 'lightning': {
                this.particles.addLightning(wx, wy);
                this.audio.play('lightning');
                // Damage enemies in area
                for (const b of this.baldies) {
                    if (b.owner === OWNER.ENEMY && !b.dead && dist(wx, wy, b.x, b.y) < 60) {
                        b.takeDamage(80, this);
                    }
                }
                // Damage enemy buildings
                for (const b of this.buildings) {
                    if (b.owner === OWNER.ENEMY && dist(wx, wy, b.x, b.y) < 60) {
                        b.takeDamage(60);
                    }
                }
                break;
            }
            case 'earthquake': {
                this.particles.addEarthquake(wx, wy);
                this.audio.play('earthquake');
                // Damage everything in large area
                for (const b of this.buildings) {
                    if (b.owner === OWNER.ENEMY && dist(wx, wy, b.x, b.y) < 120) {
                        b.takeDamage(100);
                    }
                }
                for (const b of this.baldies) {
                    if (b.owner === OWNER.ENEMY && !b.dead && dist(wx, wy, b.x, b.y) < 100) {
                        b.takeDamage(40, this);
                    }
                }
                break;
            }
            case 'angel': {
                // Angel of Death - kills all enemies in area
                for (const b of this.baldies) {
                    if (b.owner === OWNER.ENEMY && !b.dead && dist(wx, wy, b.x, b.y) < 80) {
                        b.takeDamage(200, this);
                    }
                }
                this.particles.addBurst(wx, wy, '#ffffff', 20);
                break;
            }
            case 'heal': {
                this.particles.addHeal(wx, wy);
                // Heal all player baldies in area
                for (const b of this.baldies) {
                    if (b.owner === OWNER.PLAYER && !b.dead && dist(wx, wy, b.x, b.y) < 100) {
                        b.hp = Math.min(b.maxHp, b.hp + 50);
                    }
                }
                break;
            }
        }

        this.powerMode = null;
        return true;
    }

    checkPowerUnlocks() {
        document.getElementById('btn-lightning').disabled = !this.playerInventions.has('unlock_lightning');
        document.getElementById('btn-earthquake').disabled = !this.playerInventions.has('unlock_earthquake');
        document.getElementById('btn-angel').disabled = !this.playerInventions.has('unlock_angel');
        document.getElementById('btn-heal').disabled = !this.playerInventions.has('unlock_heal');
    }

    changeSelectedType(newType) {
        if (this.selectedBaldies.length > 0) {
            for (const b of this.selectedBaldies) {
                if (b.insideBuilding) {
                    b.insideBuilding.exitBuilding(b);
                }
                b.changeType(newType);
            }
            this.audio.play('click');
        }
    }

    evictFromBuildings() {
        // Eject all player baldies from buildings of the selected type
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
        const insideCount = this.baldies.filter(
            b => b.owner === OWNER.PLAYER && !b.dead && b.insideBuilding
        ).length;

        return {
            total: playerBaldies.length + insideCount,
            workers: playerBaldies.filter(b => b.type === BALDIE_TYPE.WORKER).length +
                this.buildings.filter(b => b.owner === OWNER.PLAYER).reduce(
                    (sum, b) => sum + b.occupants.filter(o => o.type === BALDIE_TYPE.WORKER).length, 0),
            builders: playerBaldies.filter(b => b.type === BALDIE_TYPE.BUILDER).length +
                this.buildings.filter(b => b.owner === OWNER.PLAYER).reduce(
                    (sum, b) => sum + b.occupants.filter(o => o.type === BALDIE_TYPE.BUILDER).length, 0),
            scientists: playerBaldies.filter(b => b.type === BALDIE_TYPE.SCIENTIST).length +
                this.buildings.filter(b => b.owner === OWNER.PLAYER).reduce(
                    (sum, b) => sum + b.occupants.filter(o => o.type === BALDIE_TYPE.SCIENTIST).length, 0),
            soldiers: playerBaldies.filter(b => b.type === BALDIE_TYPE.SOLDIER).length +
                this.buildings.filter(b => b.owner === OWNER.PLAYER).reduce(
                    (sum, b) => sum + b.occupants.filter(o => o.type === BALDIE_TYPE.SOLDIER).length, 0),
            territory: this.map.countTerritory(OWNER.PLAYER).percent,
            researchLevel: this.playerResearchLevel,
            powerPoints: this.playerPowerPoints
        };
    }
}
