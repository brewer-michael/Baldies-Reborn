// === BUILDING SYSTEM ===

class Building {
    constructor(type, tx, ty, owner) {
        this.type = type;
        this.tx = tx;
        this.ty = ty;
        this.owner = owner;
        this.size = BUILDING_SIZE[type];
        this.level = 0; // upgrade level (houses only)
        this.hp = type === BUILDING_TYPE.HOUSE ? HOUSE_LEVELS[0].hp : 200;
        this.maxHp = this.hp;
        this.built = false;
        this.buildProgress = 0;
        this.buildTime = BUILDING_COSTS[type].time;
        this.occupants = [];
        this.capacity = type === BUILDING_TYPE.HOUSE ? HOUSE_LEVELS[0].capacity : BUILDING_CAPACITY[type];
        this.active = false;
        this.breedTimer = 0;
        this.researchTimer = 0;
        this.attackTimer = 0;
        this.upgradeProgress = 0;
        this.upgrading = false;
        this.decayTimer = 0;

        // World position (center of building)
        const worldPos = tileToWorld(tx, ty);
        this.x = worldPos.x + (this.size.w - 1) * TILE_SIZE / 2;
        this.y = worldPos.y + (this.size.h - 1) * TILE_SIZE / 2;

        // Interior view state
        this.showInterior = false;

        // Animal-based research: need animal deposited to research
        this.researchAnimalDeposited = false;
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
                const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
                if (inventions.has('build_speed')) speedMult = 1.3;

                this.buildProgress += nearbyBuilders.length * speedMult;
                if (this.buildProgress >= this.buildTime) {
                    this.built = true;
                    this.active = true;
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

        // Building decay - needs at least 1 builder inside to maintain
        if (this.type === BUILDING_TYPE.HOUSE) {
            const buildersInside = this.occupants.filter(b => b.type === BALDIE_TYPE.BUILDER).length;
            if (buildersInside === 0) {
                this.decayTimer++;
                if (this.decayTimer > 600) { // Grace period before decay starts
                    this.hp -= DECAY_RATE;
                }
            } else {
                this.decayTimer = 0;
                // Builders repair damage
                if (this.hp < this.maxHp) {
                    this.hp = Math.min(this.maxHp, this.hp + 0.05 * buildersInside);
                }
            }
        }

        // Upgrade system (houses with builders inside)
        if (this.type === BUILDING_TYPE.HOUSE && this.level < HOUSE_LEVELS.length - 1) {
            const buildersInside = this.occupants.filter(b => b.type === BALDIE_TYPE.BUILDER).length;
            if (buildersInside > 0 && this.hp >= this.maxHp * 0.9) {
                this.upgradeProgress += buildersInside * 0.5;
                this.upgrading = true;
                if (this.upgradeProgress >= UPGRADE_TIME) {
                    this.upgradeProgress = 0;
                    this.level++;
                    const levelData = HOUSE_LEVELS[this.level];
                    this.capacity = levelData.capacity;
                    this.maxHp = levelData.hp;
                    this.hp = this.maxHp;
                    if (this.owner === OWNER.PLAYER) {
                        game.addMessage(`House upgraded to ${levelData.name}!`, 'research');
                    }
                }
            } else {
                this.upgrading = false;
            }
        }

        // Active building behaviors
        if (this.type === BUILDING_TYPE.HOUSE) {
            this._updateHouse(game);
        } else if (this.type === BUILDING_TYPE.LAB) {
            this._updateLab(game);
        } else if (this.type === BUILDING_TYPE.TOWER) {
            this._updateTower(game);
        } else if (this.type === BUILDING_TYPE.BARRACKS) {
            this._updateBarracks(game);
        }
    }

    _updateHouse(game) {
        // Workers in house breed new baldies
        const workers = this.occupants.filter(b => b.type === BALDIE_TYPE.WORKER);
        if (workers.length >= 2) {
            this.breedTimer++;
            const breedSpeed = Math.min(workers.length, 4);
            if (this.breedTimer >= BREED_TIME / breedSpeed) {
                this.breedTimer = 0;
                // Check capacity
                const totalPop = game.baldies.filter(b => b.owner === this.owner && !b.dead).length;
                const totalCapacity = game.buildings
                    .filter(b => b.owner === this.owner && b.built && b.type === BUILDING_TYPE.HOUSE)
                    .reduce((sum, b) => sum + b.capacity, 0);

                if (totalPop < totalCapacity) {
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
                        game.audio.play('birth');
                    }
                }
            }
        }
    }

    _updateLab(game) {
        const scientists = this.occupants.filter(b => b.type === BALDIE_TYPE.SCIENTIST);
        if (scientists.length > 0) {
            // Player labs require animals to be deposited for research
            // Enemy labs research passively (AI can't pick up animals)
            if (this.owner === OWNER.PLAYER && !this.researchAnimalDeposited) {
                return; // Need an animal deposited to research
            }

            this.researchTimer += scientists.length;
            if (this.researchTimer >= RESEARCH_TIME) {
                this.researchTimer = 0;
                this.researchAnimalDeposited = false; // Consumed the animal's contribution
                const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
                const researchLevel = this.owner === OWNER.PLAYER ? game.playerResearchLevel : game.enemyResearchLevel;
                if (researchLevel < INVENTIONS.length) {
                    const invention = INVENTIONS[researchLevel];
                    inventions.add(invention.effect);
                    if (this.owner === OWNER.PLAYER) {
                        game.playerResearchLevel++;
                        game.addMessage(`Invented: ${invention.name}! Drop another animal to continue.`, 'research');
                        game.audio.play('research');
                    } else {
                        game.enemyResearchLevel++;
                    }
                }
            }
        }
    }

    _updateBarracks(game) {
        // Soldiers inside barracks produce ammo / train
        const soldiers = this.occupants.filter(b => b.type === BALDIE_TYPE.SOLDIER);
        // Soldiers in barracks boost nearby soldiers' damage
        if (soldiers.length > 0) {
            const energyBoost = this.owner === OWNER.PLAYER ? game.energy : game.enemyEnergy;
            energyBoost.grey = Math.min(100, energyBoost.grey + soldiers.length * 0.02);
        }
    }

    _updateTower(game) {
        this.attackTimer++;
        if (this.attackTimer < 60) return;

        let range = TOWER_RANGE;
        const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
        if (inventions.has('tower_range')) range *= 1.25;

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
        if (this.occupants.length < this.capacity && this.owner === baldie.owner) {
            this.occupants.push(baldie);
            baldie.insideBuilding = this;
            baldie.visible = false;
            baldie.state = 'inside';
            baldie.homeBuilding = this;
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
        return this.hp <= 0;
    }

    getProgressPercent() {
        if (this.built) return 1;
        return this.buildProgress / this.buildTime;
    }

    getOccupantsByType() {
        return {
            workers: this.occupants.filter(b => b.type === BALDIE_TYPE.WORKER).length,
            builders: this.occupants.filter(b => b.type === BALDIE_TYPE.BUILDER).length,
            scientists: this.occupants.filter(b => b.type === BALDIE_TYPE.SCIENTIST).length,
            soldiers: this.occupants.filter(b => b.type === BALDIE_TYPE.SOLDIER).length
        };
    }
}
