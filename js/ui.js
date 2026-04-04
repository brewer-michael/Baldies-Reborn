// === UI CONTROLLER ===

class UIController {
    constructor(game, renderer) {
        this.game = game;
        this.renderer = renderer;
        this.isDragging = false;
        this.isScrolling = false;
        this.scrollKeys = { up: false, down: false, left: false, right: false };
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.mouseWorldX = 0;
        this.mouseWorldY = 0;
        this.mouseScreenX = 0;
        this.mouseScreenY = 0;
        this.spadeHeld = false; // mouse held for continuous spade use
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

        // Type buttons - in Baldies you change type by dropping into buildings,
        // but we also allow click-to-convert for convenience
        document.querySelectorAll('.type-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.type;
                this._toggleTypeFilter(type);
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
                    // Drop held baldie into this room, changing their type
                    const b = this.game.heldBaldie;
                    b.changeType(type);
                    if (building.enterBuilding(b)) {
                        this.game.heldBaldie = null;
                        this.game.audio.play('click');
                    } else {
                        // Building full, put baldie back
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
            // If holding a baldie, drop it
            if (this.game.heldBaldie) {
                this.game.dropBaldie(world.x, world.y);
                return;
            }

            // Power mode
            if (this.game.powerMode) {
                if (this.game.powerMode === 'angel_wings') {
                    // Angel wings - fly selected baldies to target
                    this.game.useAngelWings(this.game.selectedBaldies, world.x, world.y);
                    this.game.clearSelection();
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

            // Close interior panel if clicking elsewhere
            if (this.game.inspectedBuilding) {
                this.game.inspectedBuilding = null;
                document.getElementById('building-interior').classList.add('hidden');
            }

            // Try to pick up a baldie (the core Baldies mechanic!)
            const picked = this.game.pickUpBaldie(world.x, world.y);
            if (picked) return;

            // Start drag selection
            this.isDragging = true;
            this.game.selectionBox = {
                startX: world.x, startY: world.y,
                endX: world.x, endY: world.y
            };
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

        if (this.isDragging && this.game.selectionBox) {
            this.game.selectionBox.endX = world.x;
            this.game.selectionBox.endY = world.y;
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

            if (this.isDragging) {
                this.isDragging = false;
                const world = this.renderer.screenToWorld(e.clientX, e.clientY);

                if (this.game.selectionBox) {
                    const dx = Math.abs(this.game.selectionBox.endX - this.game.selectionBox.startX);
                    const dy = Math.abs(this.game.selectionBox.endY - this.game.selectionBox.startY);

                    if (dx > 10 || dy > 10) {
                        this.game.selectBaldiesInRect(
                            this.game.selectionBox.startX,
                            this.game.selectionBox.startY,
                            this.game.selectionBox.endX,
                            this.game.selectionBox.endY
                        );
                    }
                    this.game.selectionBox = null;
                }
            }
        }
        if (e.button === 1) this.isScrolling = false;
    }

    _onRightClick(e) {
        const world = this.renderer.screenToWorld(e.clientX, e.clientY);

        // Cancel any mode
        if (this.game.buildMode || this.game.powerMode || this.game.spadeMode) {
            this._clearModes();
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

        // Command selected baldies
        if (this.game.selectedBaldies.length > 0) {
            this.game.commandSelectedTo(world.x, world.y);
        } else {
            this.game.clearSelection();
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
            case '1': this._toggleTypeFilter(BALDIE_TYPE.WORKER); break;
            case '2': this._toggleTypeFilter(BALDIE_TYPE.BUILDER); break;
            case '3': this._toggleTypeFilter(BALDIE_TYPE.SCIENTIST); break;
            case '4': this._toggleTypeFilter(BALDIE_TYPE.SOLDIER); break;
            case ' ':
                e.preventDefault();
                this._setSpeed(this.game.gameSpeed === 0 ? 1 : 0);
                break;
            case 'Escape':
                this._clearModes();
                this.game.clearSelection();
                this.game.inspectedBuilding = null;
                document.getElementById('building-interior').classList.add('hidden');
                if (this.game.heldBaldie) {
                    this.game.heldBaldie.visible = true;
                    this.game.heldBaldie.state = 'idle';
                    this.game.heldBaldie = null;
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

    _toggleTypeFilter(type) {
        if (this.game.selectedBaldies.length > 0) {
            this.game.changeSelectedType(type);
            this._updateTypeButtons();
            return;
        }

        if (this.game.selectedType === type) {
            this.game.selectedType = null;
        } else {
            this.game.selectedType = type;
        }
        this._updateTypeButtons();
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
        if (this.game.selectedBaldies.length === 0) {
            this.game.addMessage('Select baldies first, then click Angel Wings!', 'default');
            return;
        }
        if (!this.game.canUseAngelWings()) {
            this.game.addMessage('Need 4 houses and white energy!', 'default');
            this.game.audio.play('error');
            return;
        }
        // Set power mode for targeting
        this._clearModes();
        this.game.powerMode = 'angel_wings';
        this.game.audio.play('click');
    }

    _clearModes() {
        this.game.buildMode = null;
        this.game.powerMode = null;
        this.game.spadeMode = null;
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

    _updateTypeButtons() {
        document.querySelectorAll('.type-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.type === this.game.selectedType);
        });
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
                researchInfo.textContent = `Researching: ${INVENTIONS[level].name}`;
            } else {
                researchInfo.textContent = 'All inventions discovered!';
            }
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

        // Handle angel wings targeting
        if (this.game.powerMode === 'angel_wings') {
            // Will be handled in mousedown
        }

        this._updateHUD();
        if (this.game.inspectedBuilding) this._updateInteriorPanel();

        // Update cursor style
        const canvas = this.renderer.canvas;
        if (this.game.heldBaldie) {
            canvas.style.cursor = 'grabbing';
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
                'Angel Wings (select baldies first)' :
                `Need ${ANGEL_WINGS_HOUSES} houses (have ${stats.houseCount})`;
        }

        // Spade availability (need 3+ houses)
        const spadeAvail = stats.houseCount >= 3;
        document.getElementById('btn-spade-dig').disabled = !spadeAvail;
        document.getElementById('btn-spade-fill').disabled = !spadeAvail;

        // Selection info
        const selText = document.getElementById('selection-text');
        if (this.game.heldBaldie) {
            selText.textContent = `Holding ${this.game.heldBaldie.type} - click to drop`;
        } else if (this.game.buildMode) {
            selText.textContent = `Place ${this.game.buildMode} (right-click cancel)`;
        } else if (this.game.spadeMode) {
            selText.textContent = `Spade: ${this.game.spadeMode} (right-click cancel)`;
        } else if (this.game.powerMode) {
            selText.textContent = `Target: ${this.game.powerMode}`;
        } else if (this.game.selectedBaldies.length > 0) {
            selText.textContent = `${this.game.selectedBaldies.length} selected`;
        } else {
            selText.textContent = 'Click baldies to pick up & drop';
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
