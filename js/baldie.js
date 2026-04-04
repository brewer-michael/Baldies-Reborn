// === BALDIE ENTITY ===

class Baldie {
    constructor(x, y, type, owner) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.owner = owner;
        this.hp = type === BALDIE_TYPE.SOLDIER ? SOLDIER_MAX_HP : BALDIE_MAX_HP;
        this.maxHp = this.hp;
        this.speed = BALDIE_SPEED;
        this.state = 'idle'; // idle, moving, building, fighting, entering
        this.targetX = x;
        this.targetY = y;
        this.path = null;
        this.pathIndex = 0;
        this.targetBuilding = null;
        this.targetEnemy = null;
        this.insideBuilding = null;
        this.visible = true;
        this.selected = false;
        this.attackTimer = 0;
        this.animTimer = 0;
        this.animFrame = 0;
        this.facing = 1; // 1 = right, -1 = left
        this._game = null;
        this.dead = false;
        this.idleTimer = 0;
        this.wanderTarget = null;
        // Angel wings flight
        this.flyTargetX = 0;
        this.flyTargetY = 0;
        this.flyTimer = 0;
        this.flying = false;
    }

    update(game) {
        this._game = game;
        if (this.dead) return;
        if (this.state === 'held' || this.state === 'inside') return;

        this.animTimer++;
        if (this.animTimer % 10 === 0) {
            this.animFrame = (this.animFrame + 1) % 4;
        }

        // Regeneration from Medicine invention
        const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
        if (inventions.has('regen') && this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + 0.05);
        }

        switch (this.state) {
            case 'idle':
                this._updateIdle(game);
                break;
            case 'moving':
                this._updateMoving(game);
                break;
            case 'building':
                this._updateBuilding(game);
                break;
            case 'fighting':
                this._updateFighting(game);
                break;
            case 'entering':
                this._updateEntering(game);
                break;
            case 'flying':
                this._updateFlying(game);
                break;
        }
    }

    _updateIdle(game) {
        this.idleTimer++;

        // Soldiers auto-attack nearby enemies
        if (this.type === BALDIE_TYPE.SOLDIER) {
            const nearby = game.findNearestEnemy(this.x, this.y, this.owner, 200);
            if (nearby) {
                this.targetEnemy = nearby;
                this.state = 'fighting';
                return;
            }
        }

        // Wander a bit when idle
        if (this.idleTimer > 120 + Math.random() * 180) {
            this.idleTimer = 0;
            const tile = worldToTile(this.x, this.y);
            const dx = randInt(-3, 3);
            const dy = randInt(-3, 3);
            const ntx = tile.x + dx;
            const nty = tile.y + dy;
            if (game.map.isWalkable(ntx, nty)) {
                const wpos = tileToWorld(ntx, nty);
                this.moveTo(wpos.x, wpos.y, game);
            }
        }
    }

    _updateMoving(game) {
        if (this.path && this.pathIndex < this.path.length) {
            const target = this.path[this.pathIndex];
            const tpos = tileToWorld(target.x, target.y);
            const d = dist(this.x, this.y, tpos.x, tpos.y);

            let speed = this.speed;
            const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
            if (this.type === BALDIE_TYPE.SOLDIER && inventions.has('speed_boost')) {
                speed *= 1.2;
            }

            if (d < speed * 2) {
                this.pathIndex++;
                if (this.pathIndex >= this.path.length) {
                    this.path = null;
                    this._arriveAtDestination(game);
                    return;
                }
            } else {
                const angle = Math.atan2(tpos.y - this.y, tpos.x - this.x);
                this.x += Math.cos(angle) * speed;
                this.y += Math.sin(angle) * speed;
                this.facing = Math.cos(angle) >= 0 ? 1 : -1;
            }
        } else {
            // Direct movement (no path)
            const d = dist(this.x, this.y, this.targetX, this.targetY);
            if (d < this.speed * 2) {
                this._arriveAtDestination(game);
            } else {
                const angle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
                this.x += Math.cos(angle) * this.speed;
                this.y += Math.sin(angle) * this.speed;
                this.facing = Math.cos(angle) >= 0 ? 1 : -1;
            }
        }

        // Soldiers check for enemies while moving
        if (this.type === BALDIE_TYPE.SOLDIER && !this.targetEnemy) {
            const nearby = game.findNearestEnemy(this.x, this.y, this.owner, 150);
            if (nearby) {
                this.targetEnemy = nearby;
                this.state = 'fighting';
            }
        }
    }

    _updateBuilding(game) {
        if (!this.targetBuilding || this.targetBuilding.built) {
            this.state = 'idle';
            this.targetBuilding = null;
            return;
        }

        // Move toward building site
        const d = dist(this.x, this.y, this.targetBuilding.x, this.targetBuilding.y);
        if (d > TILE_SIZE * 2) {
            const angle = Math.atan2(this.targetBuilding.y - this.y, this.targetBuilding.x - this.x);
            this.x += Math.cos(angle) * this.speed;
            this.y += Math.sin(angle) * this.speed;
            this.facing = Math.cos(angle) >= 0 ? 1 : -1;
        }
        // Building update handles the actual construction progress
    }

    _updateFighting(game) {
        if (!this.targetEnemy || this.targetEnemy.dead) {
            this.targetEnemy = null;
            this.state = 'idle';
            // Look for more enemies
            const nearby = game.findNearestEnemy(this.x, this.y, this.owner, 200);
            if (nearby) {
                this.targetEnemy = nearby;
                this.state = 'fighting';
            }
            return;
        }

        const d = dist(this.x, this.y, this.targetEnemy.x, this.targetEnemy.y);
        const attackRange = SOLDIER_ATTACK_RANGE;

        if (d > attackRange) {
            // Move toward enemy
            const angle = Math.atan2(this.targetEnemy.y - this.y, this.targetEnemy.x - this.x);
            let speed = this.speed * 1.1;
            const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
            if (inventions.has('speed_boost')) speed *= 1.2;
            this.x += Math.cos(angle) * speed;
            this.y += Math.sin(angle) * speed;
            this.facing = Math.cos(angle) >= 0 ? 1 : -1;
        } else {
            // Attack
            this.attackTimer++;
            if (this.attackTimer >= 30) {
                this.attackTimer = 0;
                let damage = SOLDIER_DAMAGE;
                const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
                if (inventions.has('damage_boost')) damage *= 1.2;

                // Non-soldiers do less damage
                if (this.type !== BALDIE_TYPE.SOLDIER) damage *= 0.3;

                this.targetEnemy.takeDamage(damage, game);
                game.particles.addBurst(this.targetEnemy.x, this.targetEnemy.y, '#ff4444', 3);
            }
        }
    }

    _updateEntering(game) {
        if (!this.targetBuilding) {
            this.state = 'idle';
            return;
        }

        const d = dist(this.x, this.y, this.targetBuilding.x, this.targetBuilding.y);
        if (d < TILE_SIZE) {
            if (this.targetBuilding.enterBuilding(this)) {
                this.state = 'inside';
            } else {
                this.state = 'idle'; // building full
                this.targetBuilding = null;
            }
        } else {
            const angle = Math.atan2(this.targetBuilding.y - this.y, this.targetBuilding.x - this.x);
            this.x += Math.cos(angle) * this.speed;
            this.y += Math.sin(angle) * this.speed;
            this.facing = Math.cos(angle) >= 0 ? 1 : -1;
        }
    }

    _updateFlying(game) {
        this.flyTimer++;
        this.flying = true;
        const d = dist(this.x, this.y, this.flyTargetX, this.flyTargetY);

        if (d < 10 || this.flyTimer > 300) {
            // Land
            this.flying = false;
            this.state = 'idle';
            this.x = this.flyTargetX;
            this.y = this.flyTargetY;
            game.particles.addBurst(this.x, this.y, '#ffffff', 6);
            return;
        }

        const angle = Math.atan2(this.flyTargetY - this.y, this.flyTargetX - this.x);
        const flySpeed = 3;
        this.x += Math.cos(angle) * flySpeed;
        this.y += Math.sin(angle) * flySpeed;
        this.facing = Math.cos(angle) >= 0 ? 1 : -1;

        // Trail particles
        if (this.flyTimer % 5 === 0) {
            game.particles.addBurst(this.x, this.y + 5, '#ffffff', 2);
        }
    }

    _arriveAtDestination(game) {
        this.state = 'idle';
        this.path = null;
        this.idleTimer = 0;
    }

    moveTo(wx, wy, game) {
        const startTile = worldToTile(this.x, this.y);
        const endTile = worldToTile(wx, wy);

        this.targetX = wx;
        this.targetY = wy;

        const path = findPath(startTile.x, startTile.y, endTile.x, endTile.y, game.map);
        if (path) {
            this.path = path;
            this.pathIndex = 1; // skip start node
        }
        this.state = 'moving';
    }

    goToBuild(building, game) {
        this.targetBuilding = building;
        this.state = 'building';
        // Move toward building
        const path = findPath(
            worldToTile(this.x, this.y).x,
            worldToTile(this.x, this.y).y,
            building.tx + Math.floor(building.size.w / 2),
            building.ty + building.size.h,
            game.map
        );
        if (path) {
            this.path = path;
            this.pathIndex = 1;
        }
    }

    enterBuildingCmd(building, game) {
        if (!building.built) return;
        this.targetBuilding = building;
        this.state = 'entering';
    }

    attackTarget(target, game) {
        this.targetEnemy = target;
        this.state = 'fighting';
    }

    takeDamage(amount, game) {
        // Defense boost
        const inventions = this.owner === OWNER.PLAYER ? game.playerInventions : game.enemyInventions;
        if (inventions.has('defense_boost') && this.type === BALDIE_TYPE.SOLDIER) {
            amount *= 0.85;
        }

        this.hp -= amount;
        if (this.hp <= 0) {
            this.die(game);
        }
    }

    die(game) {
        this.dead = true;
        this.visible = false;
        if (this.insideBuilding) {
            this.insideBuilding.exitBuilding(this);
        }
        game.particles.addBurst(this.x, this.y, '#ffffff', 12);
        game.audio.play('death');
    }

    changeType(newType) {
        this.type = newType;
        if (newType === BALDIE_TYPE.SOLDIER) {
            this.maxHp = SOLDIER_MAX_HP;
            this.hp = SOLDIER_MAX_HP;
        } else {
            this.maxHp = BALDIE_MAX_HP;
            this.hp = Math.min(this.hp, BALDIE_MAX_HP);
        }
    }

    getBounds() {
        return {
            x: this.x - 8,
            y: this.y - 16,
            w: 16,
            h: 20
        };
    }
}
