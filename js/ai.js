// === ENEMY AI ===

class EnemyAI {
    constructor() {
        this.decisionTimer = 0;
        this.buildTimer = 0;
        this.assignTimer = 0;
        this.attackTimer = 0;
        this.difficulty = 1; // 1 = normal
    }

    update(game) {
        this.decisionTimer++;
        this.buildTimer++;
        this.assignTimer++;
        this.attackTimer++;

        // Make strategic decisions periodically
        if (this.assignTimer >= 120) {
            this.assignTimer = 0;
            this._assignRoles(game);
        }

        if (this.buildTimer >= 300) {
            this.buildTimer = 0;
            this._tryBuild(game);
        }

        if (this.attackTimer >= 600) {
            this.attackTimer = 0;
            this._tryAttack(game);
        }
    }

    _assignRoles(game) {
        const enemyBaldies = game.baldies.filter(b => b.owner === OWNER.ENEMY && !b.dead && b.visible);
        const enemyBuildings = game.buildings.filter(b => b.owner === OWNER.ENEMY && b.built);

        const workers = enemyBaldies.filter(b => b.type === BALDIE_TYPE.WORKER);
        const builders = enemyBaldies.filter(b => b.type === BALDIE_TYPE.BUILDER);
        const scientists = enemyBaldies.filter(b => b.type === BALDIE_TYPE.SCIENTIST);
        const soldiers = enemyBaldies.filter(b => b.type === BALDIE_TYPE.SOLDIER);

        const houses = enemyBuildings.filter(b => b.type === BUILDING_TYPE.HOUSE);
        const labs = enemyBuildings.filter(b => b.type === BUILDING_TYPE.LAB);
        const barracks = enemyBuildings.filter(b => b.type === BUILDING_TYPE.BARRACKS);

        const total = enemyBaldies.length;
        if (total === 0) return;

        // Target distribution: 30% workers, 15% builders, 15% scientists, 40% soldiers
        const targetWorkers = Math.max(4, Math.floor(total * 0.3));
        const targetBuilders = Math.max(2, Math.floor(total * 0.15));
        const targetScientists = Math.max(2, Math.floor(total * 0.15));

        // Convert excess of one type to needed types
        const convertOne = (from, toType) => {
            if (from.length > 0) {
                const b = from.find(b => b.state === 'idle');
                if (b) {
                    b.changeType(toType);
                    return true;
                }
            }
            return false;
        };

        if (workers.length < targetWorkers && soldiers.length > 3) {
            convertOne(soldiers, BALDIE_TYPE.WORKER);
        }
        if (builders.length < targetBuilders && workers.length > targetWorkers) {
            convertOne(workers, BALDIE_TYPE.BUILDER);
        }
        if (scientists.length < targetScientists && workers.length > targetWorkers) {
            convertOne(workers, BALDIE_TYPE.SCIENTIST);
        }
        if (soldiers.length < total - targetWorkers - targetBuilders - targetScientists) {
            if (workers.length > targetWorkers + 2) {
                convertOne(workers, BALDIE_TYPE.SOLDIER);
            }
        }

        // Send workers to houses for breeding
        for (const house of houses) {
            const workersInside = house.occupants.filter(b => b.type === BALDIE_TYPE.WORKER).length;
            if (workersInside < 2) {
                const freeWorker = workers.find(b => b.state === 'idle');
                if (freeWorker) {
                    freeWorker.enterBuildingCmd(house, game);
                }
            }
        }

        // Send builders to houses for maintenance (prevent decay)
        for (const house of houses) {
            const buildersInside = house.occupants.filter(b => b.type === BALDIE_TYPE.BUILDER).length;
            if (buildersInside < 1) {
                const freeBuilder = builders.find(b => b.state === 'idle');
                if (freeBuilder) {
                    freeBuilder.enterBuildingCmd(house, game);
                }
            }
        }

        // Send scientists to labs
        for (const lab of labs) {
            if (lab.occupants.length < 2) {
                const freeSci = scientists.find(b => b.state === 'idle');
                if (freeSci) {
                    freeSci.enterBuildingCmd(lab, game);
                }
            }
        }
    }

    _tryBuild(game) {
        const enemyBaldies = game.baldies.filter(b => b.owner === OWNER.ENEMY && !b.dead && b.visible);
        const enemyBuildings = game.buildings.filter(b => b.owner === OWNER.ENEMY);
        const builders = enemyBaldies.filter(b => b.type === BALDIE_TYPE.BUILDER && b.state === 'idle');

        if (builders.length === 0) return;

        const builtBuildings = enemyBuildings.filter(b => b.built);
        const houses = builtBuildings.filter(b => b.type === BUILDING_TYPE.HOUSE);
        const labs = builtBuildings.filter(b => b.type === BUILDING_TYPE.LAB);
        const barracks = builtBuildings.filter(b => b.type === BUILDING_TYPE.BARRACKS);
        const towers = builtBuildings.filter(b => b.type === BUILDING_TYPE.TOWER);

        // Decide what to build
        let buildType = null;
        if (houses.length < 2) buildType = BUILDING_TYPE.HOUSE;
        else if (labs.length < 1) buildType = BUILDING_TYPE.LAB;
        else if (barracks.length < 1) buildType = BUILDING_TYPE.BARRACKS;
        else if (houses.length < 4 && enemyBaldies.length < 20) buildType = BUILDING_TYPE.HOUSE;
        else if (towers.length < 3) buildType = BUILDING_TYPE.TOWER;
        else if (labs.length < 2) buildType = BUILDING_TYPE.LAB;
        else if (houses.length < 6) buildType = BUILDING_TYPE.HOUSE;
        else buildType = pick([BUILDING_TYPE.TOWER, BUILDING_TYPE.BARRACKS, BUILDING_TYPE.HOUSE]);

        // Building already in progress? Don't start another
        const inProgress = enemyBuildings.find(b => !b.built);
        if (inProgress) return;

        // Find a build location near existing buildings
        const baseBuilding = builtBuildings.length > 0 ? pick(builtBuildings) : null;
        const baseTx = baseBuilding ? baseBuilding.tx : MAP_WIDTH - 10;
        const baseTy = baseBuilding ? baseBuilding.ty : MAP_HEIGHT - 10;

        const size = BUILDING_SIZE[buildType];
        for (let attempt = 0; attempt < 30; attempt++) {
            const tx = baseTx + randInt(-6, 6);
            const ty = baseTy + randInt(-6, 6);

            if (game.map.canPlaceBuilding(tx, ty, buildType, OWNER.ENEMY)) {
                const building = new Building(buildType, tx, ty, OWNER.ENEMY);
                game.addBuilding(building);

                // Assign builders
                const needed = BUILDING_COSTS[buildType].builders;
                let assigned = 0;
                for (const builder of builders) {
                    if (assigned >= needed) break;
                    builder.goToBuild(building, game);
                    assigned++;
                }
                return;
            }
        }
    }

    _tryAttack(game) {
        const soldiers = game.baldies.filter(
            b => b.owner === OWNER.ENEMY && b.type === BALDIE_TYPE.SOLDIER &&
                !b.dead && b.visible && b.state === 'idle'
        );

        // Need enough soldiers to attack
        if (soldiers.length < 5) return;

        // Find player buildings or baldies to target
        const playerBuildings = game.buildings.filter(b => b.owner === OWNER.PLAYER && b.built);
        const playerBaldies = game.baldies.filter(b => b.owner === OWNER.PLAYER && !b.dead && b.visible);

        if (playerBaldies.length === 0 && playerBuildings.length === 0) return;

        let targetX, targetY;
        if (playerBuildings.length > 0 && Math.random() < 0.6) {
            const target = pick(playerBuildings);
            targetX = target.x;
            targetY = target.y;
        } else if (playerBaldies.length > 0) {
            const target = pick(playerBaldies);
            targetX = target.x;
            targetY = target.y;
        } else return;

        // Send attack group
        const attackGroup = soldiers.slice(0, Math.min(soldiers.length, 8));
        for (const s of attackGroup) {
            s.moveTo(targetX + randFloat(-30, 30), targetY + randFloat(-30, 30), game);
        }

        game.addMessage('Enemy forces are attacking!', 'enemy');
    }
}
