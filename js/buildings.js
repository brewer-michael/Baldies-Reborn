// === BUILDING SYSTEM ===

class Building {
    constructor(type, tx, ty, owner) {
        this.type = type;
        this.tx = tx;
        this.ty = ty;
        this.owner = owner;
        this.size = BUILDING_SIZE[type];
        this.hp = 200;
        this.maxHp = 200;
        this.built = false;
        this.buildProgress = 0;
        this.buildTime = BUILDING_COSTS[type].time;
        this.occupants = [];
        this.capacity = BUILDING_CAPACITY[type];
        this.active = false;
        this.breedTimer = 0;
        this.researchTimer = 0;
        this.attackTimer = 0;

        // World position (center of building)
        const worldPos = tileToWorld(tx, ty);
        this.x = worldPos.x + (this.size.w - 1) * TILE_SIZE / 2;
        this.y = worldPos.y + (this.size.h - 1) * TILE_SIZE / 2;
    }

    update(game) {
        if (!this.built) {
            // Check if builders are nearby
            const nearbyBuilders = game.baldies.filter(b =>
                b.owner === this.owner &&
                b.type === BALDIE_TYPE.BUILDER &&
                b.state === 'building' &&
                b.targetBuilding === this
            );

            if (nearbyBuilders.length > 0) {
                let speedMult = 1;
                if (game.playerInventions.has('build_speed') && this.owner === OWNER.PLAYER) {
                    speedMult = 1.3;
                }
                if (game.enemyInventions.has('build_speed') && this.owner === OWNER.ENEMY) {
                    speedMult = 1.3;
                }
                this.buildProgress += nearbyBuilders.length * speedMult;
                if (this.buildProgress >= this.buildTime) {
                    this.built = true;
                    this.active = true;
                    // Release builders
                    nearbyBuilders.forEach(b => {
                        b.state = 'idle';
                        b.targetBuilding = null;
                    });
                    game.expandTerritory(this.tx, this.ty, this.owner);
                    if (this.owner === OWNER.PLAYER) {
                        game.addMessage(`${this.type} completed!`, 'default');
                    }
                }
            }
            return;
        }

        // Active building behaviors
        if (this.type === BUILDING_TYPE.HOUSE) {
            this._updateHouse(game);
        } else if (this.type === BUILDING_TYPE.LAB) {
            this._updateLab(game);
        } else if (this.type === BUILDING_TYPE.TOWER) {
            this._updateTower(game);
        }
    }

    _updateHouse(game) {
        // Workers in house breed new baldies
        const workers = this.occupants.filter(b => b.type === BALDIE_TYPE.WORKER);
        if (workers.length >= 2) {
            this.breedTimer++;
            const breedSpeed = workers.length; // More workers = faster breeding
            if (this.breedTimer >= BREED_TIME / breedSpeed) {
                this.breedTimer = 0;
                // Spawn new baldie near house
                const spawnTile = game.map.findNearestWalkable(
                    this.tx + this.size.w,
                    this.ty + Math.floor(this.size.h / 2)
                );
                const pos = tileToWorld(spawnTile.x, spawnTile.y);
                const newBaldie = new Baldie(pos.x, pos.y, BALDIE_TYPE.WORKER, this.owner);
                game.addBaldie(newBaldie);
                if (this.owner === OWNER.PLAYER) {
                    game.addMessage('A new baldie is born!', 'default');
                    game.particles.addBurst(pos.x, pos.y, '#ffaaff', 8);
                }
            }
        }
    }

    _updateLab(game) {
        // Scientists in lab research inventions
        const scientists = this.occupants.filter(b => b.type === BALDIE_TYPE.SCIENTIST);
        if (scientists.length > 0) {
            this.researchTimer += scientists.length;
            if (this.researchTimer >= RESEARCH_TIME) {
                this.researchTimer = 0;
                const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
                const researchLevel = this.owner === OWNER.PLAYER ? game.playerResearchLevel : game.enemyResearchLevel;
                if (researchLevel < INVENTIONS.length) {
                    const invention = INVENTIONS[researchLevel];
                    inventions.add(invention.effect);
                    if (this.owner === OWNER.PLAYER) {
                        game.playerResearchLevel++;
                        game.addMessage(`Invented: ${invention.name}!`, 'research');
                        game.checkPowerUnlocks();
                    } else {
                        game.enemyResearchLevel++;
                    }
                }
            }
        }
    }

    _updateTower(game) {
        // Towers auto-attack nearby enemies
        this.attackTimer++;
        if (this.attackTimer < 60) return;

        let range = TOWER_RANGE;
        const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
        if (inventions.has('tower_range')) {
            range *= 1.25;
        }

        const enemies = game.baldies.filter(b =>
            b.owner !== this.owner && !b.dead && b.visible &&
            dist(this.x, this.y, b.x, b.y) < range
        );

        if (enemies.length > 0) {
            this.attackTimer = 0;
            const target = enemies[0];
            target.takeDamage(TOWER_DAMAGE, game);
            game.particles.addProjectile(this.x, this.y - 20, target.x, target.y, '#ffaa00');
        }
    }

    enterBuilding(baldie) {
        if (this.occupants.length < this.capacity) {
            this.occupants.push(baldie);
            baldie.insideBuilding = this;
            baldie.visible = false;
            return true;
        }
        return false;
    }

    exitBuilding(baldie, gameMap) {
        const idx = this.occupants.indexOf(baldie);
        if (idx !== -1) {
            this.occupants.splice(idx, 1);
            baldie.insideBuilding = null;
            baldie.visible = true;
            baldie.state = 'idle';
            // Place outside building
            const map = gameMap || baldie._game?.map;
            const spawnTile = this.getExitTile(map);
            if (spawnTile) {
                const pos = tileToWorld(spawnTile.x, spawnTile.y);
                baldie.x = pos.x;
                baldie.y = pos.y;
            }
        }
    }

    getExitTile(map) {
        if (!map) return { x: this.tx + this.size.w, y: this.ty };
        return map.findNearestWalkable(this.tx + this.size.w, this.ty + Math.floor(this.size.h / 2));
    }

    takeDamage(amount) {
        this.hp -= amount;
        if (this.hp <= 0) {
            return true; // destroyed
        }
        return false;
    }

    getProgressPercent() {
        if (this.built) return 1;
        return this.buildProgress / this.buildTime;
    }
}
