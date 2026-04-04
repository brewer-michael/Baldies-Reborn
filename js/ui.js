// === UI CONTROLLER ===

class UIController {
    constructor(game, renderer) {
        this.game = game;
        this.renderer = renderer;
        this.isScrolling = false;
        this.scrollKeys = { up: false, down: false, left: false, right: false };
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.mouseWorldX = 0;
        this.mouseWorldY = 0;
        this.mouseScreenX = 0;
        this.mouseScreenY = 0;
        this.spadeHeld = false; // mouse held for continuous spade use
        // Angel wings two-step: first click sets source, second sets destination
        this.angelWingsSource = null;
        // Convert mode drag box (select role icon, then drag to convert area)
        this.convertDragStart = null;
        this.convertDragBox = null;
    }

    init() {
        const canvas = this.renderer.canvas;

        canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
        canvas.addEventListener('mouseup', (e) => this._onMouseUp(e));
        canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this._onRightClick(e);
        });
        canvas.addEventListener('wheel', (e) => this._onWheel(e));

        document.addEventListener('keydown', (e) => this._onKeyDown(e));
        document.addEventListener('keyup', (e) => this._onKeyUp(e));

        // Type buttons — select a role icon, then click a baldie to convert them
        // (the original Baldies mechanic: icon → click → instant convert)
        document.querySelectorAll('.type-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.type;
                this._setConvertMode(type);
            });
        });

        // Build buttons
        document.getElementById('btn-build-house').addEventListener('click', () => this._setBuildMode(BUILDING_TYPE.HOUSE));
        document.getElementById('btn-build-barracks').addEventListener('click', () => this._setBuildMode(BUILDING_TYPE.BARRACKS));
        document.getElementById('btn-build-lab').addEventListener('click', () => this._setBuildMode(BUILDING_TYPE.LAB));
        document.getElementById('btn-build-tower').addEventListener('click', () => this._setBuildMode(BUILDING_TYPE.TOWER));

        // Power buttons
        document.getElementById('btn-flamehead').addEventListener('click', () => this._setPowerMode('flamehead'));
        document.getElementById('btn-storm').addEventListener('click', () => this._setPowerMode('storm'));
        document.getElementById('btn-armageddon').addEventListener('click', () => this._setPowerMode('armageddon'));

        // Tool buttons
        document.getElementById('btn-spade-dig').addEventListener('click', () => this._setSpadeMode('dig'));
        document.getElementById('btn-spade-fill').addEventListener('click', () => this._setSpadeMode('fill'));
        document.getElementById('btn-angel-wings').addEventListener('click', () => this._activateAngelWings());

        // Speed buttons
        document.getElementById('btn-pause').addEventListener('click', () => this._setSpeed(0));
        document.getElementById('btn-play').addEventListener('click', () => this._setSpeed(1));
        document.getElementById('btn-fast').addEventListener('click', () => this._setSpeed(2));

        // Minimap click
        document.getElementById('minimap-canvas').addEventListener('click', (e) => {
            const rect = e.target.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const scale = e.target.width / MAP_WIDTH;
            this.renderer.camera.x = (mx / scale) * TILE_SIZE - this.renderer.canvas.width / (2 * this.renderer.zoom);
            this.renderer.camera.y = (my / scale) * TILE_SIZE - this.renderer.canvas.height / (2 * this.renderer.zoom);
            this._clampCamera();
        });

        // Building interior panel close
        document.getElementById('btn-close-interior').addEventListener('click', () => {
            this.game.inspectedBuilding = null;
            document.getElementById('building-interior').classList.add('hidden');
        });

        // Interior room clicks
        document.querySelectorAll('.room-slot').forEach(slot => {
            slot.addEventListener('click', () => {
                const type = slot.dataset.type;
                const building = this.game.inspectedBuilding;
                if (!building) return;

                if (this.game.heldBaldie) {
                    // Drop held baldie into this room, training them as that type
                    const b = this.game.heldBaldie;
                    const oldType = b.type;
                    b.changeType(type);
                    if (building.enterBuilding(b)) {
                        this.game.heldBaldie = null;
                        this.game.audio.play('click');
                        if (oldType !== type) {
                            this.game.addMessage(`Trained as ${type}!`, 'default');
                        }
                    } else {
                        // Building full, revert type and put baldie back
                        b.changeType(oldType);
                        b.visible = true;
                        b.state = 'idle';
                        this.game.heldBaldie = null;
                    }
                } else {
                    // Pick up a baldie of this type from the building
                    this.game.pickUpFromBuilding(building, type);
                }
                this._updateInteriorPanel();
            });
        });
    }

    _onMouseDown(e) {
        const world = this.renderer.screenToWorld(e.clientX, e.clientY);
        this.mouseWorldX = world.x;
        this.mouseWorldY = world.y;

        if (e.button === 0) { // Left click
            // If holding an animal, drop it
            if (this.game.heldAnimal) {
                this.game.dropAnimal(world.x, world.y);
                return;
            }

            // If holding a baldie, drop it
            if (this.game.heldBaldie) {
                this.game.dropBaldie(world.x, world.y);
                return;
            }

            // Power mode
            if (this.game.powerMode) {
                if (this.game.powerMode === 'angel_wings') {
                    // Angel wings two-step: first click = source, second = destination
                    if (!this.angelWingsSource) {
                        this.angelWingsSource = { x: world.x, y: world.y };
                        this.game.addMessage('Now click destination for Angel Wings!', 'research');
                        return;
                    } else {
                        this.game.useAngelWings(
                            this.angelWingsSource.x, this.angelWingsSource.y,
                            world.x, world.y
                        );
                        this.angelWingsSource = null;
                    }
                } else {
                    this.game.usePower(this.game.powerMode, world.x, world.y);
                }
                this._clearModes();
                return;
            }

            // Spade mode
            if (this.game.spadeMode) {
                this.spadeHeld = true;
                if (this.game.spadeMode === 'dig') {
                    this.game.useSpadeDig(world.x, world.y);
                } else {
                    this.game.useSpadeFill(world.x, world.y);
                }
                return;
            }

            // Build mode
            if (this.game.buildMode) {
                if (this.game.tryPlaceBuilding(world.x, world.y)) {
                    this._clearBuildMode();
                }
                return;
            }

            // Check if clicking on a building (inspect it)
            const tile = worldToTile(world.x, world.y);
            const building = this.game.map.getBuildingAt(tile.x, tile.y);
            if (building && building.built && building.owner === OWNER.PLAYER) {
                this.game.inspectedBuilding = building;
                this._showInteriorPanel(building);
                return;
            }

            // Convert mode: click a baldie to instantly change their type,
            // or start a drag to convert all baldies in an area
            if (this.game.convertMode) {
                if (this.game.convertBaldieAt(world.x, world.y, this.game.convertMode)) {
                    return; // Converted a single baldie
                }
                // Start drag-to-convert box
                this.convertDragStart = { x: world.x, y: world.y };
                this.convertDragBox = {
                    startX: world.x, startY: world.y,
                    endX: world.x, endY: world.y
                };
                return;
            }

            // Close interior panel if clicking elsewhere
            if (this.game.inspectedBuilding) {
                this.game.inspectedBuilding = null;
                document.getElementById('building-interior').classList.add('hidden');
            }

            // Try to pick up a baldie (the core Baldies mechanic!)
            const picked = this.game.pickUpBaldie(world.x, world.y);
            if (picked) return;

            // Try to pick up an animal
            const animal = this.game.pickUpAnimal(world.x, world.y);
            if (animal) return;

        } else if (e.button === 1) {
            this.isScrolling = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        }
    }

    _onMouseMove(e) {
        const world = this.renderer.screenToWorld(e.clientX, e.clientY);
        this.mouseWorldX = world.x;
        this.mouseWorldY = world.y;
        this.mouseScreenX = e.clientX;
        this.mouseScreenY = e.clientY;
        this.game.handX = world.x;
        this.game.handY = world.y;

        // Update convert drag box
        if (this.convertDragBox) {
            this.convertDragBox.endX = world.x;
            this.convertDragBox.endY = world.y;
            this.game.convertDragBox = this.convertDragBox;
        }

        if (this.isScrolling) {
            const dx = e.clientX - this.lastMouseX;
            const dy = e.clientY - this.lastMouseY;
            this.renderer.camera.x -= dx / this.renderer.zoom;
            this.renderer.camera.y -= dy / this.renderer.zoom;
            this._clampCamera();
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        }

        // Continuous spade use while held
        if (this.spadeHeld && this.game.spadeMode) {
            if (this.game.spadeMode === 'dig') {
                this.game.useSpadeDig(world.x, world.y);
            } else {
                this.game.useSpadeFill(world.x, world.y);
            }
        }

        // Edge scrolling
        const edgeSize = 20;
        const speed = 8;
        if (e.clientX < edgeSize) this.renderer.camera.x -= speed;
        else if (e.clientX > window.innerWidth - edgeSize) this.renderer.camera.x += speed;
        if (e.clientY < edgeSize) this.renderer.camera.y -= speed;
        else if (e.clientY > window.innerHeight - edgeSize) this.renderer.camera.y += speed;
        this._clampCamera();
    }

    _onMouseUp(e) {
        if (e.button === 0) {
            this.spadeHeld = false;

            // Finish convert drag-to-convert
            if (this.convertDragBox && this.game.convertMode) {
                const box = this.convertDragBox;
                const dx = Math.abs(box.endX - box.startX);
                const dy = Math.abs(box.endY - box.startY);
                if (dx > 10 || dy > 10) {
                    this.game.convertBaldiesInRect(
                        box.startX, box.startY, box.endX, box.endY,
                        this.game.convertMode
                    );
                }
            }
            this.convertDragStart = null;
            this.convertDragBox = null;
            this.game.convertDragBox = null;
        }
        if (e.button === 1) this.isScrolling = false;
    }

    _onRightClick(e) {
        // Cancel any mode
        if (this.game.buildMode || this.game.powerMode || this.game.spadeMode) {
            this.angelWingsSource = null;
            this._clearModes();
            return;
        }

        // If holding an animal, put it back
        if (this.game.heldAnimal) {
            this.game.heldAnimal.held = false;
            this.game.heldAnimal = null;
            return;
        }

        // If holding a baldie, put them back
        if (this.game.heldBaldie) {
            const b = this.game.heldBaldie;
            b.visible = true;
            b.state = 'idle';
            this.game.heldBaldie = null;
            return;
        }
    }

    _onWheel(e) {
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        this.renderer.zoom = clamp(this.renderer.zoom + delta, 0.5, 2.5);
    }

    _onKeyDown(e) {
        switch (e.key) {
            case 'w': case 'ArrowUp': this.scrollKeys.up = true; break;
            case 's': case 'ArrowDown': this.scrollKeys.down = true; break;
            case 'a': case 'ArrowLeft': this.scrollKeys.left = true; break;
            case 'd': case 'ArrowRight': this.scrollKeys.right = true; break;
            case '1': this._setConvertMode(BALDIE_TYPE.WORKER); break;
            case '2': this._setConvertMode(BALDIE_TYPE.BUILDER); break;
            case '3': this._setConvertMode(BALDIE_TYPE.SOLDIER); break;
            case '4': this._setConvertMode(BALDIE_TYPE.SCIENTIST); break;
            case ' ':
                e.preventDefault();
                this._setSpeed(this.game.gameSpeed === 0 ? 1 : 0);
                break;
            case 'Escape':
                this._clearModes();
                this.angelWingsSource = null;
                this.game.inspectedBuilding = null;
                document.getElementById('building-interior').classList.add('hidden');
                if (this.game.heldBaldie) {
                    this.game.heldBaldie.visible = true;
                    this.game.heldBaldie.state = 'idle';
                    this.game.heldBaldie = null;
                }
                if (this.game.heldAnimal) {
                    this.game.heldAnimal.held = false;
                    this.game.heldAnimal = null;
                }
                break;
            case 'h': this._setBuildMode(BUILDING_TYPE.HOUSE); break;
            case 'b': this._setBuildMode(BUILDING_TYPE.BARRACKS); break;
            case 'l': this._setBuildMode(BUILDING_TYPE.LAB); break;
            case 't': this._setBuildMode(BUILDING_TYPE.TOWER); break;
            case 'q': this._setSpadeMode('dig'); break;
            case 'f': this._setSpadeMode('fill'); break;
            case 'e': this.game.evictFromBuildings(); break;
        }
    }

    _onKeyUp(e) {
        switch (e.key) {
            case 'w': case 'ArrowUp': this.scrollKeys.up = false; break;
            case 's': case 'ArrowDown': this.scrollKeys.down = false; break;
            case 'a': case 'ArrowLeft': this.scrollKeys.left = false; break;
            case 'd': case 'ArrowRight': this.scrollKeys.right = false; break;
        }
    }


    _setBuildMode(type) {
        this._clearModes();
        this.game.buildMode = type;
        this._updateActionButtons();
        this.game.audio.play('click');
    }

    _setPowerMode(type) {
        this._clearModes();
        this.game.powerMode = type;
        this._updatePowerButtons();
        this.game.audio.play('click');
    }

    _setSpadeMode(mode) {
        if (this.game.spadeMode === mode) {
            this.game.spadeMode = null;
        } else {
            this._clearModes();
            this.game.spadeMode = mode;
        }
        this._updateToolButtons();
        this.game.audio.play('click');
    }

    _activateAngelWings() {
        if (!this.game.canUseAngelWings()) {
            this.game.addMessage('Need 4 houses and white energy!', 'default');
            this.game.audio.play('error');
            return;
        }
        // Two-step: first click source area, then destination
        this._clearModes();
        this.angelWingsSource = null;
        this.game.powerMode = 'angel_wings';
        this.game.addMessage('Click source area (near baldies), then destination', 'research');
        this.game.audio.play('click');
    }

    _setConvertMode(type) {
        if (this.game.convertMode === type) {
            // Toggle off
            this.game.convertMode = null;
        } else {
            this._clearModes();
            this.game.convertMode = type;
        }
        this._updateTypeButtons();
        this.game.audio.play('click');
    }

    _updateTypeButtons() {
        document.querySelectorAll('.type-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.type === this.game.convertMode);
        });
    }

    _clearModes() {
        this.game.convertMode = null;
        this.game.buildMode = null;
        this.game.powerMode = null;
        this.game.spadeMode = null;
        this._updateTypeButtons();
        this._updateActionButtons();
        this._updatePowerButtons();
        this._updateToolButtons();
    }

    _clearBuildMode() {
        this.game.buildMode = null;
        this._updateActionButtons();
    }

    _setSpeed(speed) {
        this.game.gameSpeed = speed;
        document.querySelectorAll('#game-speed button').forEach(b => b.classList.remove('active'));
        if (speed === 0) document.getElementById('btn-pause').classList.add('active');
        else if (speed === 1) document.getElementById('btn-play').classList.add('active');
        else document.getElementById('btn-fast').classList.add('active');
    }

    _updateActionButtons() {
        document.querySelectorAll('.action-btn').forEach(btn => btn.classList.remove('active'));
        if (this.game.buildMode) {
            const btnId = {
                [BUILDING_TYPE.HOUSE]: 'btn-build-house',
                [BUILDING_TYPE.BARRACKS]: 'btn-build-barracks',
                [BUILDING_TYPE.LAB]: 'btn-build-lab',
                [BUILDING_TYPE.TOWER]: 'btn-build-tower'
            }[this.game.buildMode];
            document.getElementById(btnId)?.classList.add('active');
        }
    }

    _updatePowerButtons() {
        document.querySelectorAll('.power-btn').forEach(btn => btn.classList.remove('active'));
    }

    _updateToolButtons() {
        document.getElementById('btn-spade-dig')?.classList.toggle('active', this.game.spadeMode === 'dig');
        document.getElementById('btn-spade-fill')?.classList.toggle('active', this.game.spadeMode === 'fill');
    }

    _showInteriorPanel(building) {
        const panel = document.getElementById('building-interior');
        panel.classList.remove('hidden');
        this._updateInteriorPanel();
    }

    _updateInteriorPanel() {
        const building = this.game.inspectedBuilding;
        if (!building) return;

        const counts = building.getOccupantsByType();
        document.getElementById('interior-title').textContent =
            building.type === BUILDING_TYPE.HOUSE ?
                `${HOUSE_LEVELS[building.level].name} (Lv.${building.level + 1})` :
                building.type.charAt(0).toUpperCase() + building.type.slice(1);

        document.getElementById('interior-capacity').textContent =
            `${building.occupants.length}/${building.capacity}`;

        document.getElementById('room-workers').textContent = counts.workers;
        document.getElementById('room-builders').textContent = counts.builders;
        document.getElementById('room-scientists').textContent = counts.scientists;
        document.getElementById('room-soldiers').textContent = counts.soldiers;

        // Show upgrade progress for houses
        const upgradeBar = document.getElementById('upgrade-progress');
        if (building.type === BUILDING_TYPE.HOUSE && building.level < HOUSE_LEVELS.length - 1 && building.upgrading) {
            upgradeBar.classList.remove('hidden');
            upgradeBar.value = building.upgradeProgress / UPGRADE_TIME * 100;
        } else {
            upgradeBar.classList.add('hidden');
        }

        // Show breed indicator
        const breedInfo = document.getElementById('breed-info');
        const workers = counts.workers;
        if (building.type === BUILDING_TYPE.HOUSE && workers >= 2) {
            breedInfo.textContent = `Breeding... (${workers} workers)`;
            breedInfo.classList.remove('hidden');
        } else if (building.type === BUILDING_TYPE.HOUSE) {
            breedInfo.textContent = 'Need 2+ workers to breed';
            breedInfo.classList.remove('hidden');
        } else {
            breedInfo.classList.add('hidden');
        }

        // Show research indicator for labs
        const researchInfo = document.getElementById('research-info');
        if (building.type === BUILDING_TYPE.LAB && counts.scientists > 0) {
            const level = this.game.playerResearchLevel;
            if (level < INVENTIONS.length) {
                const needsAnimal = !building.researchAnimalDeposited;
                researchInfo.textContent = needsAnimal ?
                    `Next: ${INVENTIONS[level].name} (drop animal in lab!)` :
                    `Researching: ${INVENTIONS[level].name}`;
            } else {
                researchInfo.textContent = 'All inventions discovered!';
            }
            researchInfo.classList.remove('hidden');
        } else if (building.type === BUILDING_TYPE.LAB) {
            researchInfo.textContent = 'Need scientists + drop animals for research';
            researchInfo.classList.remove('hidden');
        } else {
            researchInfo.classList.add('hidden');
        }
    }

    update() {
        const scrollSpeed = 6;
        if (this.scrollKeys.up) this.renderer.camera.y -= scrollSpeed;
        if (this.scrollKeys.down) this.renderer.camera.y += scrollSpeed;
        if (this.scrollKeys.left) this.renderer.camera.x -= scrollSpeed;
        if (this.scrollKeys.right) this.renderer.camera.x += scrollSpeed;
        this._clampCamera();

        this._updateHUD();

        // Auto-show/hide interior panel based on game state
        const interiorPanel = document.getElementById('building-interior');
        if (this.game.inspectedBuilding) {
            if (interiorPanel.classList.contains('hidden')) {
                interiorPanel.classList.remove('hidden');
            }
            this._updateInteriorPanel();
        } else if (!interiorPanel.classList.contains('hidden')) {
            interiorPanel.classList.add('hidden');
        }

        // Update cursor style
        const canvas = this.renderer.canvas;
        if (this.game.heldBaldie || this.game.heldAnimal) {
            canvas.style.cursor = 'grabbing';
        } else if (this.game.convertMode) {
            canvas.style.cursor = 'pointer';
        } else if (this.game.buildMode) {
            canvas.style.cursor = 'crosshair';
        } else if (this.game.spadeMode) {
            canvas.style.cursor = 'cell';
        } else if (this.game.powerMode) {
            canvas.style.cursor = 'crosshair';
        } else {
            canvas.style.cursor = 'default';
        }
    }

    _updateHUD() {
        const stats = this.game.getStats();
        document.getElementById('population-count').textContent = stats.total;
        document.getElementById('territory-count').textContent = stats.territory + '%';
        document.getElementById('research-level').textContent = stats.researchLevel;
        document.getElementById('worker-count').textContent = stats.workers;
        document.getElementById('builder-count').textContent = stats.builders;
        document.getElementById('scientist-count').textContent = stats.scientists;
        document.getElementById('soldier-count').textContent = stats.soldiers;

        // Energy bars
        document.getElementById('energy-red').style.width = stats.energy.red + '%';
        document.getElementById('energy-blue').style.width = stats.energy.blue + '%';
        document.getElementById('energy-white').style.width = stats.energy.white + '%';
        document.getElementById('energy-grey').style.width = stats.energy.grey + '%';

        // Angel wings availability
        const awBtn = document.getElementById('btn-angel-wings');
        if (awBtn) {
            awBtn.disabled = !stats.canAngelWings;
            awBtn.title = stats.canAngelWings ?
                'Angel Wings (click source, then destination)' :
                `Need ${ANGEL_WINGS_HOUSES} houses (have ${stats.houseCount})`;
        }

        // Spade availability (need 3+ houses)
        const spadeAvail = stats.houseCount >= 3;
        document.getElementById('btn-spade-dig').disabled = !spadeAvail;
        document.getElementById('btn-spade-fill').disabled = !spadeAvail;

        // Status info
        const selText = document.getElementById('selection-text');
        if (this.game.convertMode) {
            selText.textContent = `Click baldie to make ${this.game.convertMode} (or drag area)`;
        } else if (this.game.heldAnimal) {
            selText.textContent = `Holding ${this.game.heldAnimal.type} - drop into lab!`;
        } else if (this.game.heldBaldie) {
            selText.textContent = `Holding ${this.game.heldBaldie.type} - click to drop`;
        } else if (this.game.buildMode) {
            selText.textContent = `Place ${this.game.buildMode} (right-click cancel)`;
        } else if (this.game.spadeMode) {
            selText.textContent = `Spade: ${this.game.spadeMode} (right-click cancel)`;
        } else if (this.game.powerMode === 'angel_wings') {
            selText.textContent = this.angelWingsSource ?
                'Click destination for Angel Wings' :
                'Click source area near baldies';
        } else if (this.game.powerMode) {
            selText.textContent = `Target: ${this.game.powerMode}`;
        } else {
            selText.textContent = `Pick up baldies & animals | ${stats.animalCount} animals roaming`;
        }

        // Messages
        const log = document.getElementById('message-log');
        log.innerHTML = '';
        for (const msg of this.game.messages) {
            const div = document.createElement('div');
            div.className = `message ${msg.type}`;
            div.textContent = msg.text;
            log.appendChild(div);
        }
    }

    _clampCamera() {
        const maxX = MAP_WIDTH * TILE_SIZE - this.renderer.canvas.width / this.renderer.zoom;
        const maxY = MAP_HEIGHT * TILE_SIZE - this.renderer.canvas.height / this.renderer.zoom;
        this.renderer.camera.x = clamp(this.renderer.camera.x, 0, Math.max(0, maxX));
        this.renderer.camera.y = clamp(this.renderer.camera.y, 0, Math.max(0, maxY));
    }
}
