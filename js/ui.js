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

        // Type buttons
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
        document.getElementById('btn-lightning').addEventListener('click', () => this._setPowerMode('lightning'));
        document.getElementById('btn-earthquake').addEventListener('click', () => this._setPowerMode('earthquake'));
        document.getElementById('btn-angel').addEventListener('click', () => this._setPowerMode('angel'));
        document.getElementById('btn-heal').addEventListener('click', () => this._setPowerMode('heal'));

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
    }

    _onMouseDown(e) {
        if (e.button === 0) { // Left click
            const world = this.renderer.screenToWorld(e.clientX, e.clientY);
            this.mouseWorldX = world.x;
            this.mouseWorldY = world.y;

            // Power mode - use power at location
            if (this.game.powerMode) {
                this.game.usePower(this.game.powerMode, world.x, world.y);
                this._clearModes();
                return;
            }

            // Build mode - place building
            if (this.game.buildMode) {
                if (this.game.tryPlaceBuilding(world.x, world.y)) {
                    this._clearBuildMode();
                }
                return;
            }

            // Start selection / click select
            this.isDragging = true;
            this.game.selectionBox = {
                startX: world.x,
                startY: world.y,
                endX: world.x,
                endY: world.y
            };
        } else if (e.button === 1) { // Middle click - scroll
            this.isScrolling = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        }
    }

    _onMouseMove(e) {
        const world = this.renderer.screenToWorld(e.clientX, e.clientY);
        this.mouseWorldX = world.x;
        this.mouseWorldY = world.y;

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
        if (e.button === 0 && this.isDragging) {
            this.isDragging = false;
            const world = this.renderer.screenToWorld(e.clientX, e.clientY);

            if (this.game.selectionBox) {
                const dx = Math.abs(this.game.selectionBox.endX - this.game.selectionBox.startX);
                const dy = Math.abs(this.game.selectionBox.endY - this.game.selectionBox.startY);

                if (dx < 10 && dy < 10) {
                    // Click - try to select single baldie or command
                    const selected = this.game.selectBaldieAt(world.x, world.y);
                    if (!selected && this.game.selectedBaldies.length > 0) {
                        // Nothing clicked - command selected baldies to move
                        // But only if not clicking nothing
                    }
                } else {
                    // Drag select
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

        if (e.button === 1) {
            this.isScrolling = false;
        }
    }

    _onRightClick(e) {
        const world = this.renderer.screenToWorld(e.clientX, e.clientY);

        if (this.game.buildMode || this.game.powerMode) {
            this._clearModes();
            return;
        }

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
                break;
            case 'h': this._setBuildMode(BUILDING_TYPE.HOUSE); break;
            case 'b': this._setBuildMode(BUILDING_TYPE.BARRACKS); break;
            case 'l': this._setBuildMode(BUILDING_TYPE.LAB); break;
            case 't': this._setBuildMode(BUILDING_TYPE.TOWER); break;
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
        // If we have selected baldies, change their type instead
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

    _clearModes() {
        this.game.buildMode = null;
        this.game.powerMode = null;
        this._updateActionButtons();
        this._updatePowerButtons();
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
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.classList.remove('active');
        });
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
        document.querySelectorAll('.power-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        if (this.game.powerMode) {
            const btnId = {
                lightning: 'btn-lightning',
                earthquake: 'btn-earthquake',
                angel: 'btn-angel',
                heal: 'btn-heal'
            }[this.game.powerMode];
            document.getElementById(btnId)?.classList.add('active');
        }
    }

    update() {
        // Keyboard scrolling
        const scrollSpeed = 6;
        if (this.scrollKeys.up) this.renderer.camera.y -= scrollSpeed;
        if (this.scrollKeys.down) this.renderer.camera.y += scrollSpeed;
        if (this.scrollKeys.left) this.renderer.camera.x -= scrollSpeed;
        if (this.scrollKeys.right) this.renderer.camera.x += scrollSpeed;
        this._clampCamera();

        // Update HUD
        this._updateHUD();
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

        // Selection info
        const selText = document.getElementById('selection-text');
        if (this.game.buildMode) {
            selText.textContent = `Place ${this.game.buildMode} (right-click cancel)`;
        } else if (this.game.powerMode) {
            selText.textContent = `Target ${this.game.powerMode} (PP: ${stats.powerPoints})`;
        } else if (this.game.selectedBaldies.length > 0) {
            selText.textContent = `${this.game.selectedBaldies.length} selected (1-4: change type)`;
        } else if (this.game.selectedType) {
            selText.textContent = `Filter: ${this.game.selectedType}s`;
        } else {
            selText.textContent = 'Click to select | Right-click to command';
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
