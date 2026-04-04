// === RENDERER ===

class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.camera = { x: 0, y: 0 };
        this.zoom = 1;
        this.screenShake = 0;
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    clear() {
        this.ctx.fillStyle = '#1a2a3a';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    render(game) {
        this.ctx.save();

        // Screen shake
        let shakeX = 0, shakeY = 0;
        if (this.screenShake > 0) {
            shakeX = (Math.random() - 0.5) * this.screenShake;
            shakeY = (Math.random() - 0.5) * this.screenShake;
            this.screenShake *= 0.92;
            if (this.screenShake < 0.5) this.screenShake = 0;
        }

        this.ctx.translate(shakeX, shakeY);
        this.ctx.scale(this.zoom, this.zoom);

        this._renderMap(game);
        this._renderBuildings(game);
        this._renderBaldies(game);
        game.particles.render(this.ctx, this.camera);
        this._renderSelectionBox(game);

        this.ctx.restore();
    }

    _renderMap(game) {
        const map = game.map;
        const startTx = Math.max(0, Math.floor(this.camera.x / TILE_SIZE) - 1);
        const startTy = Math.max(0, Math.floor(this.camera.y / TILE_SIZE) - 1);
        const endTx = Math.min(map.width, startTx + Math.ceil(this.canvas.width / (TILE_SIZE * this.zoom)) + 3);
        const endTy = Math.min(map.height, startTy + Math.ceil(this.canvas.height / (TILE_SIZE * this.zoom)) + 3);

        for (let ty = startTy; ty < endTy; ty++) {
            for (let tx = startTx; tx < endTx; tx++) {
                const terrain = map.getTerrain(tx, ty);
                const sx = tx * TILE_SIZE - this.camera.x;
                const sy = ty * TILE_SIZE - this.camera.y;

                // Terrain
                const colors = TERRAIN_COLORS[terrain];
                const colorIdx = ((tx * 7 + ty * 13) % 3);
                this.ctx.fillStyle = colors[colorIdx];
                this.ctx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);

                // Water animation
                if (terrain === TERRAIN.WATER) {
                    const wave = Math.sin((game.frameCount * 0.02) + tx * 0.5 + ty * 0.3) * 0.1;
                    this.ctx.fillStyle = `rgba(100,180,255,${0.1 + wave})`;
                    this.ctx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);
                }

                // Forest trees
                if (terrain === TERRAIN.FOREST) {
                    this._drawTree(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2);
                }

                // Territory overlay
                const owner = map.getOwner(tx, ty);
                if (owner !== OWNER.NONE) {
                    this.ctx.fillStyle = OWNER_COLORS[owner];
                    this.ctx.fillRect(sx, sy, TILE_SIZE + 1, TILE_SIZE + 1);

                    // Draw territory border
                    const drawBorder = (dx, dy, bx, by, bw, bh) => {
                        const neighborOwner = map.getOwner(tx + dx, ty + dy);
                        if (neighborOwner !== owner) {
                            this.ctx.fillStyle = OWNER_BORDER_COLORS[owner];
                            this.ctx.fillRect(sx + bx, sy + by, bw, bh);
                        }
                    };
                    drawBorder(-1, 0, 0, 0, 2, TILE_SIZE);
                    drawBorder(1, 0, TILE_SIZE - 2, 0, 2, TILE_SIZE);
                    drawBorder(0, -1, 0, 0, TILE_SIZE, 2);
                    drawBorder(0, 1, 0, TILE_SIZE - 2, TILE_SIZE, 2);
                }
            }
        }
    }

    _drawTree(sx, sy) {
        this.ctx.fillStyle = '#5b3a1a';
        this.ctx.fillRect(sx - 2, sy, 4, 10);
        this.ctx.fillStyle = '#2d6b1e';
        this.ctx.beginPath();
        this.ctx.arc(sx, sy - 2, 8, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.fillStyle = '#3d8b2e';
        this.ctx.beginPath();
        this.ctx.arc(sx - 2, sy - 4, 5, 0, Math.PI * 2);
        this.ctx.fill();
    }

    _renderBuildings(game) {
        for (const building of game.buildings) {
            const sx = building.tx * TILE_SIZE - this.camera.x;
            const sy = building.ty * TILE_SIZE - this.camera.y;
            const pw = building.size.w * TILE_SIZE;
            const ph = building.size.h * TILE_SIZE;

            // Check if visible
            if (sx + pw < -50 || sy + ph < -50 ||
                sx > this.canvas.width / this.zoom + 50 ||
                sy > this.canvas.height / this.zoom + 50) continue;

            const isPlayer = building.owner === OWNER.PLAYER;
            const baseColor = isPlayer ? '#4477bb' : '#bb4444';
            const roofColor = isPlayer ? '#3355aa' : '#aa3333';
            const progress = building.getProgressPercent();

            if (!building.built) {
                // Construction scaffolding
                this.ctx.globalAlpha = 0.4 + progress * 0.6;
                this.ctx.strokeStyle = baseColor;
                this.ctx.lineWidth = 2;
                this.ctx.strokeRect(sx + 2, sy + 2, pw - 4, ph - 4);

                // Progress bar
                this.ctx.fillStyle = '#333';
                this.ctx.fillRect(sx, sy + ph + 2, pw, 4);
                this.ctx.fillStyle = '#44cc44';
                this.ctx.fillRect(sx, sy + ph + 2, pw * progress, 4);
                this.ctx.globalAlpha = 1;
                continue;
            }

            // Draw building based on type
            switch (building.type) {
                case BUILDING_TYPE.HOUSE:
                    this._drawHouse(sx, sy, pw, ph, baseColor, roofColor, building);
                    break;
                case BUILDING_TYPE.BARRACKS:
                    this._drawBarracks(sx, sy, pw, ph, baseColor, roofColor, building);
                    break;
                case BUILDING_TYPE.LAB:
                    this._drawLab(sx, sy, pw, ph, baseColor, roofColor, building);
                    break;
                case BUILDING_TYPE.TOWER:
                    this._drawTower(sx, sy, pw, ph, baseColor, roofColor, building);
                    break;
            }

            // HP bar if damaged
            if (building.hp < building.maxHp) {
                const hpPct = building.hp / building.maxHp;
                this.ctx.fillStyle = '#333';
                this.ctx.fillRect(sx, sy - 6, pw, 4);
                this.ctx.fillStyle = hpPct > 0.5 ? '#44cc44' : hpPct > 0.25 ? '#cccc44' : '#cc4444';
                this.ctx.fillRect(sx, sy - 6, pw * hpPct, 4);
            }

            // Occupant count
            if (building.occupants.length > 0) {
                this.ctx.fillStyle = '#fff';
                this.ctx.font = '11px sans-serif';
                this.ctx.textAlign = 'center';
                this.ctx.fillText(
                    `${building.occupants.length}/${building.capacity}`,
                    sx + pw / 2, sy - 8
                );
            }
        }
    }

    _drawHouse(sx, sy, pw, ph, baseColor, roofColor, building) {
        // Walls
        this.ctx.fillStyle = baseColor;
        this.ctx.fillRect(sx + 4, sy + ph * 0.4, pw - 8, ph * 0.6 - 2);
        // Roof
        this.ctx.fillStyle = roofColor;
        this.ctx.beginPath();
        this.ctx.moveTo(sx, sy + ph * 0.4);
        this.ctx.lineTo(sx + pw / 2, sy + 2);
        this.ctx.lineTo(sx + pw, sy + ph * 0.4);
        this.ctx.closePath();
        this.ctx.fill();
        // Door
        this.ctx.fillStyle = '#553322';
        this.ctx.fillRect(sx + pw / 2 - 5, sy + ph - 14, 10, 12);
        // Window
        this.ctx.fillStyle = '#ffee88';
        this.ctx.fillRect(sx + pw * 0.2, sy + ph * 0.5, 8, 8);
        this.ctx.fillRect(sx + pw * 0.7, sy + ph * 0.5, 8, 8);
        // Chimney smoke if breeding
        if (building.occupants.filter(b => b.type === BALDIE_TYPE.WORKER).length >= 2) {
            this.ctx.fillStyle = 'rgba(200,200,200,0.4)';
            const t = Date.now() * 0.002;
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.75, sy - 5 + Math.sin(t) * 3, 4, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.75 - 3, sy - 12 + Math.sin(t + 1) * 3, 3, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }

    _drawBarracks(sx, sy, pw, ph, baseColor, roofColor, building) {
        // Fort-like building
        this.ctx.fillStyle = baseColor;
        this.ctx.fillRect(sx + 2, sy + 6, pw - 4, ph - 8);
        // Battlements
        this.ctx.fillStyle = roofColor;
        for (let i = 0; i < pw - 4; i += 10) {
            this.ctx.fillRect(sx + 2 + i, sy, 6, 8);
        }
        // Gate
        this.ctx.fillStyle = '#553322';
        this.ctx.fillRect(sx + pw / 2 - 8, sy + ph - 16, 16, 14);
        this.ctx.fillStyle = '#332211';
        this.ctx.fillRect(sx + pw / 2 - 1, sy + ph - 16, 2, 14);
        // Weapon rack
        this.ctx.strokeStyle = '#aaa';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.moveTo(sx + 10, sy + 14);
        this.ctx.lineTo(sx + 10, sy + ph - 18);
        this.ctx.moveTo(sx + 14, sy + 14);
        this.ctx.lineTo(sx + 14, sy + ph - 18);
        this.ctx.stroke();
    }

    _drawLab(sx, sy, pw, ph, baseColor, roofColor, building) {
        // Walls
        this.ctx.fillStyle = baseColor;
        this.ctx.fillRect(sx + 3, sy + 8, pw - 6, ph - 10);
        // Dome roof
        this.ctx.fillStyle = roofColor;
        this.ctx.beginPath();
        this.ctx.arc(sx + pw / 2, sy + 10, pw / 2 - 2, Math.PI, 0);
        this.ctx.closePath();
        this.ctx.fill();
        // Door
        this.ctx.fillStyle = '#553322';
        this.ctx.fillRect(sx + pw / 2 - 5, sy + ph - 14, 10, 12);
        // Bubbling flask
        if (building.occupants.length > 0) {
            const t = Date.now() * 0.003;
            this.ctx.fillStyle = '#44ff88';
            this.ctx.globalAlpha = 0.6;
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.3, sy + 4 + Math.sin(t) * 2, 3, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.7, sy + 3 + Math.cos(t) * 2, 2, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.globalAlpha = 1;
        }
    }

    _drawTower(sx, sy, pw, ph, baseColor, roofColor, building) {
        // Tower body
        const tw = pw * 0.8;
        const tOff = (pw - tw) / 2;
        this.ctx.fillStyle = baseColor;
        this.ctx.fillRect(sx + tOff, sy + 6, tw, ph - 6);
        // Pointed roof
        this.ctx.fillStyle = roofColor;
        this.ctx.beginPath();
        this.ctx.moveTo(sx, sy + 8);
        this.ctx.lineTo(sx + pw / 2, sy - 8);
        this.ctx.lineTo(sx + pw, sy + 8);
        this.ctx.closePath();
        this.ctx.fill();
        // Window slit
        this.ctx.fillStyle = '#222';
        this.ctx.fillRect(sx + pw / 2 - 2, sy + ph * 0.4, 4, 8);
    }

    _renderBaldies(game) {
        for (const baldie of game.baldies) {
            if (!baldie.visible || baldie.dead) continue;

            const sx = baldie.x - this.camera.x;
            const sy = baldie.y - this.camera.y;

            // Check if on screen
            if (sx < -30 || sy < -30 ||
                sx > this.canvas.width / this.zoom + 30 ||
                sy > this.canvas.height / this.zoom + 30) continue;

            const colors = BALDIE_COLORS[baldie.type];
            const bobY = Math.sin(baldie.animTimer * 0.15) * 1.5;
            const isMoving = baldie.state === 'moving' || baldie.state === 'building' ||
                baldie.state === 'fighting' || baldie.state === 'entering';

            // Shadow
            this.ctx.fillStyle = 'rgba(0,0,0,0.2)';
            this.ctx.beginPath();
            this.ctx.ellipse(sx, sy + 2, 6, 3, 0, 0, Math.PI * 2);
            this.ctx.fill();

            // Body
            this.ctx.fillStyle = colors.body;
            this.ctx.fillRect(sx - 5, sy - 8 + bobY, 10, 10);

            // Legs (animated when moving)
            if (isMoving) {
                const legAnim = Math.sin(baldie.animTimer * 0.3) * 3;
                this.ctx.fillStyle = colors.body;
                this.ctx.fillRect(sx - 4, sy + 2, 3, 5 + legAnim);
                this.ctx.fillRect(sx + 1, sy + 2, 3, 5 - legAnim);
            } else {
                this.ctx.fillStyle = colors.body;
                this.ctx.fillRect(sx - 4, sy + 2, 3, 5);
                this.ctx.fillRect(sx + 1, sy + 2, 3, 5);
            }

            // Head (the iconic bald head!)
            this.ctx.fillStyle = colors.skin;
            this.ctx.beginPath();
            this.ctx.arc(sx, sy - 12 + bobY, 7, 0, Math.PI * 2);
            this.ctx.fill();

            // Shine on bald head
            this.ctx.fillStyle = 'rgba(255,255,255,0.4)';
            this.ctx.beginPath();
            this.ctx.arc(sx - 2, sy - 14 + bobY, 2.5, 0, Math.PI * 2);
            this.ctx.fill();

            // Eyes
            const eyeX = baldie.facing * 2;
            this.ctx.fillStyle = '#000';
            this.ctx.fillRect(sx + eyeX - 3, sy - 12 + bobY, 2, 2);
            this.ctx.fillRect(sx + eyeX + 1, sy - 12 + bobY, 2, 2);

            // Type-specific accessories
            if (baldie.type === BALDIE_TYPE.BUILDER) {
                // Hard hat
                this.ctx.fillStyle = '#ffcc00';
                this.ctx.fillRect(sx - 8, sy - 18 + bobY, 16, 3);
            } else if (baldie.type === BALDIE_TYPE.SCIENTIST) {
                // Glasses
                this.ctx.strokeStyle = '#fff';
                this.ctx.lineWidth = 1;
                this.ctx.beginPath();
                this.ctx.arc(sx - 3, sy - 12 + bobY, 3, 0, Math.PI * 2);
                this.ctx.arc(sx + 3, sy - 12 + bobY, 3, 0, Math.PI * 2);
                this.ctx.stroke();
            } else if (baldie.type === BALDIE_TYPE.SOLDIER) {
                // Sword
                this.ctx.strokeStyle = '#ccc';
                this.ctx.lineWidth = 2;
                const swordAngle = baldie.state === 'fighting' ?
                    Math.sin(baldie.animTimer * 0.2) * 0.5 : 0.3;
                this.ctx.beginPath();
                this.ctx.moveTo(sx + baldie.facing * 6, sy - 4 + bobY);
                this.ctx.lineTo(
                    sx + baldie.facing * (6 + Math.cos(swordAngle) * 12),
                    sy - 4 + bobY - Math.sin(swordAngle) * 12
                );
                this.ctx.stroke();
            }

            // Selection ring
            if (baldie.selected) {
                this.ctx.strokeStyle = '#ffcc00';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.ellipse(sx, sy + 2, 10, 5, 0, 0, Math.PI * 2);
                this.ctx.stroke();
            }

            // Owner indicator
            if (baldie.owner === OWNER.ENEMY) {
                this.ctx.fillStyle = '#ff3333';
                this.ctx.beginPath();
                this.ctx.arc(sx, sy - 22 + bobY, 2, 0, Math.PI * 2);
                this.ctx.fill();
            }

            // HP bar (only if damaged)
            if (baldie.hp < baldie.maxHp) {
                const hpPct = baldie.hp / baldie.maxHp;
                this.ctx.fillStyle = '#333';
                this.ctx.fillRect(sx - 8, sy - 24 + bobY, 16, 3);
                this.ctx.fillStyle = hpPct > 0.5 ? '#44cc44' : hpPct > 0.25 ? '#cccc44' : '#cc4444';
                this.ctx.fillRect(sx - 8, sy - 24 + bobY, 16 * hpPct, 3);
            }
        }
    }

    _renderSelectionBox(game) {
        if (game.selectionBox) {
            const sb = game.selectionBox;
            const x = Math.min(sb.startX, sb.endX) - this.camera.x;
            const y = Math.min(sb.startY, sb.endY) - this.camera.y;
            const w = Math.abs(sb.endX - sb.startX);
            const h = Math.abs(sb.endY - sb.startY);

            this.ctx.strokeStyle = '#ffcc00';
            this.ctx.lineWidth = 1;
            this.ctx.setLineDash([4, 4]);
            this.ctx.strokeRect(x, y, w, h);
            this.ctx.setLineDash([]);
            this.ctx.fillStyle = 'rgba(255,204,0,0.1)';
            this.ctx.fillRect(x, y, w, h);
        }
    }

    renderMinimap(game, minimapCanvas) {
        const ctx = minimapCanvas.getContext('2d');
        const scale = minimapCanvas.width / MAP_WIDTH;

        ctx.fillStyle = '#111';
        ctx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);

        // Terrain
        for (let ty = 0; ty < MAP_HEIGHT; ty++) {
            for (let tx = 0; tx < MAP_WIDTH; tx++) {
                const terrain = game.map.getTerrain(tx, ty);
                const owner = game.map.getOwner(tx, ty);

                if (terrain === TERRAIN.WATER) {
                    ctx.fillStyle = '#1155aa';
                } else if (owner === OWNER.PLAYER) {
                    ctx.fillStyle = '#3366cc';
                } else if (owner === OWNER.ENEMY) {
                    ctx.fillStyle = '#cc3333';
                } else {
                    ctx.fillStyle = TERRAIN_COLORS[terrain][0];
                }

                ctx.fillRect(tx * scale, ty * scale, scale + 0.5, scale + 0.5);
            }
        }

        // Buildings
        for (const b of game.buildings) {
            if (!b.built) continue;
            ctx.fillStyle = b.owner === OWNER.PLAYER ? '#6699ff' : '#ff6666';
            ctx.fillRect(b.tx * scale, b.ty * scale, b.size.w * scale, b.size.h * scale);
        }

        // Baldies as dots
        for (const b of game.baldies) {
            if (b.dead || !b.visible) continue;
            ctx.fillStyle = b.owner === OWNER.PLAYER ? '#aaccff' : '#ffaaaa';
            const bx = (b.x / TILE_SIZE) * scale;
            const by = (b.y / TILE_SIZE) * scale;
            ctx.fillRect(bx - 1, by - 1, 2, 2);
        }

        // Camera viewport
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.strokeRect(
            (this.camera.x / TILE_SIZE) * scale,
            (this.camera.y / TILE_SIZE) * scale,
            (this.canvas.width / this.zoom / TILE_SIZE) * scale,
            (this.canvas.height / this.zoom / TILE_SIZE) * scale
        );
    }

    screenToWorld(sx, sy) {
        return {
            x: sx / this.zoom + this.camera.x,
            y: sy / this.zoom + this.camera.y
        };
    }
}
