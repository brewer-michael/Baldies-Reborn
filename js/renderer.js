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
        this._renderAnimals(game);
        this._renderBaldies(game);
        game.particles.render(this.ctx, this.camera);
        this._renderConvertBox(game);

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
        const level = building.level || 0;

        // Walls - taller at higher levels
        const wallHeight = ph * (0.5 + level * 0.05);
        const wallTop = sy + ph - wallHeight;
        this.ctx.fillStyle = baseColor;
        this.ctx.fillRect(sx + 3, wallTop, pw - 6, wallHeight - 2);

        // Higher level = fancier walls
        if (level >= 2) {
            this.ctx.fillStyle = 'rgba(255,255,255,0.08)';
            this.ctx.fillRect(sx + 3, wallTop, pw - 6, 3);
        }
        if (level >= 3) {
            // Stone texture for manor+
            this.ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            this.ctx.lineWidth = 1;
            for (let row = 0; row < 3; row++) {
                const ry = wallTop + 8 + row * 10;
                this.ctx.beginPath();
                this.ctx.moveTo(sx + 3, ry);
                this.ctx.lineTo(sx + pw - 3, ry);
                this.ctx.stroke();
            }
        }

        // Roof
        this.ctx.fillStyle = roofColor;
        if (level >= 4) {
            // Castle battlements
            for (let i = 0; i < pw - 4; i += 8) {
                this.ctx.fillRect(sx + 2 + i, wallTop - 6, 5, 6);
            }
            // Flag
            this.ctx.fillStyle = building.owner === OWNER.PLAYER ? '#3366ff' : '#ff3333';
            this.ctx.fillRect(sx + pw / 2, wallTop - 18, 12, 8);
            this.ctx.fillStyle = '#555';
            this.ctx.fillRect(sx + pw / 2 - 1, wallTop - 20, 2, 22);
        } else {
            this.ctx.beginPath();
            this.ctx.moveTo(sx, wallTop);
            this.ctx.lineTo(sx + pw / 2, wallTop - 12 - level * 4);
            this.ctx.lineTo(sx + pw, wallTop);
            this.ctx.closePath();
            this.ctx.fill();
        }

        // Door
        this.ctx.fillStyle = '#553322';
        const doorW = 8 + level * 2;
        this.ctx.fillRect(sx + pw / 2 - doorW / 2, sy + ph - 14, doorW, 12);

        // Windows (more at higher levels)
        this.ctx.fillStyle = '#ffee88';
        this.ctx.fillRect(sx + pw * 0.2, wallTop + 10, 7, 7);
        this.ctx.fillRect(sx + pw * 0.65, wallTop + 10, 7, 7);
        if (level >= 2) {
            this.ctx.fillRect(sx + pw * 0.42, wallTop + 10, 7, 7);
        }

        // Level indicator
        if (level > 0) {
            this.ctx.fillStyle = '#ffcc00';
            this.ctx.font = '9px sans-serif';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('Lv.' + (level + 1), sx + pw / 2, sy + ph + 10);
        }

        // Chimney smoke if breeding
        if (building.occupants.filter(b => b.type === BALDIE_TYPE.WORKER).length >= 2) {
            this.ctx.fillStyle = 'rgba(200,200,200,0.4)';
            const t = Date.now() * 0.002;
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.75, wallTop - 15 + Math.sin(t) * 3, 4, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.beginPath();
            this.ctx.arc(sx + pw * 0.75 - 3, wallTop - 22 + Math.sin(t + 1) * 3, 3, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Decay warning
        if (building.decayTimer > 400) {
            const flash = Math.sin(Date.now() * 0.005) > 0;
            if (flash) {
                this.ctx.fillStyle = '#ff4444';
                this.ctx.font = '10px sans-serif';
                this.ctx.textAlign = 'center';
                this.ctx.fillText('DECAY!', sx + pw / 2, wallTop - 20);
            }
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

            if (sx < -30 || sy < -30 ||
                sx > this.canvas.width / this.zoom + 30 ||
                sy > this.canvas.height / this.zoom + 30) continue;

            this._drawBaldieSprite(baldie, sx, sy);
        }

        // Draw held baldie following the hand cursor
        if (game.heldBaldie) {
            const hsx = game.handX - this.camera.x;
            const hsy = game.handY - this.camera.y - 15; // Float above cursor
            const bob = Math.sin(Date.now() * 0.005) * 3;
            this._drawBaldieSprite(game.heldBaldie, hsx, hsy + bob, true);

            // Draw the "hand" cursor
            this.ctx.font = '20px sans-serif';
            this.ctx.fillText('🤚', hsx - 10, hsy + 30);
        }
    }

    _drawBaldieSprite(baldie, sx, sy, isHeld = false) {
        const isEnemy = baldie.owner === OWNER.ENEMY;
        const colors = isEnemy ? HAIRY_COLORS[baldie.type] : BALDIE_COLORS[baldie.type];
        const bobY = isHeld ? 0 : Math.sin(baldie.animTimer * 0.15) * 1.5;
        const isMoving = baldie.state === 'moving' || baldie.state === 'building' ||
            baldie.state === 'fighting' || baldie.state === 'entering' || baldie.state === 'flying';

        // Angel wings while flying
        if (baldie.state === 'flying' || baldie.flying) {
            this.ctx.fillStyle = 'rgba(255,255,255,0.6)';
            // Left wing
            this.ctx.beginPath();
            this.ctx.ellipse(sx - 10, sy - 10 + bobY, 8, 4, -0.3, 0, Math.PI * 2);
            this.ctx.fill();
            // Right wing
            this.ctx.beginPath();
            this.ctx.ellipse(sx + 10, sy - 10 + bobY, 8, 4, 0.3, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Shadow (not when held or flying)
        if (!isHeld && baldie.state !== 'flying') {
            this.ctx.fillStyle = 'rgba(0,0,0,0.2)';
            this.ctx.beginPath();
            this.ctx.ellipse(sx, sy + 2, 6, 3, 0, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Body
        this.ctx.fillStyle = colors.body;
        this.ctx.fillRect(sx - 5, sy - 8 + bobY, 10, 10);

        // Legs
        if (isMoving && !isHeld) {
            const legAnim = Math.sin(baldie.animTimer * 0.3) * 3;
            this.ctx.fillRect(sx - 4, sy + 2, 3, 5 + legAnim);
            this.ctx.fillRect(sx + 1, sy + 2, 3, 5 - legAnim);
        } else {
            this.ctx.fillRect(sx - 4, sy + 2, 3, 5);
            this.ctx.fillRect(sx + 1, sy + 2, 3, 5);
        }

        // Head
        this.ctx.fillStyle = colors.skin;
        this.ctx.beginPath();
        this.ctx.arc(sx, sy - 12 + bobY, 7, 0, Math.PI * 2);
        this.ctx.fill();

        if (isEnemy) {
            // HAIRY head - draw messy hair
            this.ctx.fillStyle = colors.hair;
            // Hair tufts
            for (let i = 0; i < 7; i++) {
                const angle = -Math.PI * 0.8 + (Math.PI * 1.6 / 6) * i;
                const hx = sx + Math.cos(angle) * 7;
                const hy = sy - 12 + bobY + Math.sin(angle) * 7;
                this.ctx.beginPath();
                this.ctx.moveTo(hx, hy);
                this.ctx.lineTo(
                    hx + Math.cos(angle) * (4 + Math.sin(baldie.animTimer * 0.1 + i) * 2),
                    hy + Math.sin(angle) * (4 + Math.sin(baldie.animTimer * 0.1 + i) * 2)
                );
                this.ctx.lineWidth = 2;
                this.ctx.strokeStyle = colors.hair;
                this.ctx.stroke();
            }
            // Beard
            this.ctx.fillStyle = colors.hair;
            this.ctx.beginPath();
            this.ctx.arc(sx, sy - 7 + bobY, 4, 0, Math.PI);
            this.ctx.fill();
        } else {
            // BALD head - iconic shine
            this.ctx.fillStyle = 'rgba(255,255,255,0.4)';
            this.ctx.beginPath();
            this.ctx.arc(sx - 2, sy - 14 + bobY, 2.5, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Eyes
        const eyeX = baldie.facing * 2;
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(sx + eyeX - 3, sy - 12 + bobY, 2, 2);
        this.ctx.fillRect(sx + eyeX + 1, sy - 12 + bobY, 2, 2);

        // Type-specific accessories
        if (baldie.type === BALDIE_TYPE.BUILDER) {
            this.ctx.fillStyle = isEnemy ? '#cc8800' : '#ffcc00';
            this.ctx.fillRect(sx - 8, sy - 18 + bobY, 16, 3);
        } else if (baldie.type === BALDIE_TYPE.SCIENTIST) {
            this.ctx.strokeStyle = isEnemy ? '#aaa' : '#fff';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.arc(sx - 3, sy - 12 + bobY, 3, 0, Math.PI * 2);
            this.ctx.arc(sx + 3, sy - 12 + bobY, 3, 0, Math.PI * 2);
            this.ctx.stroke();
        } else if (baldie.type === BALDIE_TYPE.SOLDIER) {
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

        // Held glow
        if (isHeld) {
            this.ctx.strokeStyle = 'rgba(255,255,100,0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.ellipse(sx, sy, 12, 14, 0, 0, Math.PI * 2);
            this.ctx.stroke();
        }

        // HP bar (only if damaged)
        if (!isHeld && baldie.hp < baldie.maxHp) {
            const hpPct = baldie.hp / baldie.maxHp;
            this.ctx.fillStyle = '#333';
            this.ctx.fillRect(sx - 8, sy - 24 + bobY, 16, 3);
            this.ctx.fillStyle = hpPct > 0.5 ? '#44cc44' : hpPct > 0.25 ? '#cccc44' : '#cc4444';
            this.ctx.fillRect(sx - 8, sy - 24 + bobY, 16 * hpPct, 3);
        }
    }

    _renderConvertBox(game) {
        if (!game.convertDragBox) return;
        const box = game.convertDragBox;
        const x = Math.min(box.startX, box.endX) - this.camera.x;
        const y = Math.min(box.startY, box.endY) - this.camera.y;
        const w = Math.abs(box.endX - box.startX);
        const h = Math.abs(box.endY - box.startY);

        const color = game.convertMode ? BALDIE_COLORS[game.convertMode].body : '#ffcc00';
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([4, 4]);
        this.ctx.strokeRect(x, y, w, h);
        this.ctx.setLineDash([]);
        this.ctx.fillStyle = color.replace(')', ',0.1)').replace('rgb', 'rgba');
        // Simple alpha overlay
        this.ctx.globalAlpha = 0.15;
        this.ctx.fillStyle = color;
        this.ctx.fillRect(x, y, w, h);
        this.ctx.globalAlpha = 1;
    }

    _renderAnimals(game) {
        for (const animal of game.animals) {
            if (animal.dead || animal.held) continue;

            const sx = animal.x - this.camera.x;
            const sy = animal.y - this.camera.y;

            if (sx < -30 || sy < -30 ||
                sx > this.canvas.width / this.zoom + 30 ||
                sy > this.canvas.height / this.zoom + 30) continue;

            this._drawAnimal(animal, sx, sy);
        }

        // Draw held animal following the hand cursor
        if (game.heldAnimal) {
            const hsx = game.handX - this.camera.x;
            const hsy = game.handY - this.camera.y - 12;
            const bob = Math.sin(Date.now() * 0.005) * 3;
            this._drawAnimal(game.heldAnimal, hsx, hsy + bob);

            // Draw glow around held animal
            this.ctx.strokeStyle = 'rgba(255,255,100,0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.ellipse(hsx, hsy + bob, 12, 10, 0, 0, Math.PI * 2);
            this.ctx.stroke();
        }
    }

    _drawAnimal(animal, sx, sy) {
        const bob = Math.sin(animal.animTimer * 0.08) * 1;

        // Shadow
        this.ctx.fillStyle = 'rgba(0,0,0,0.15)';
        this.ctx.beginPath();
        this.ctx.ellipse(sx, sy + 4, 6, 2, 0, 0, Math.PI * 2);
        this.ctx.fill();

        switch (animal.type) {
            case 'cow': {
                // Body
                this.ctx.fillStyle = '#f5f5f0';
                this.ctx.fillRect(sx - 8, sy - 4 + bob, 16, 8);
                // Spots
                this.ctx.fillStyle = '#333';
                this.ctx.beginPath();
                this.ctx.arc(sx - 3, sy - 1 + bob, 3, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.beginPath();
                this.ctx.arc(sx + 5, sy + 1 + bob, 2, 0, Math.PI * 2);
                this.ctx.fill();
                // Head
                this.ctx.fillStyle = '#f5f5f0';
                this.ctx.beginPath();
                this.ctx.arc(sx + animal.facing * 10, sy - 2 + bob, 4, 0, Math.PI * 2);
                this.ctx.fill();
                // Legs
                this.ctx.fillStyle = '#ddd';
                this.ctx.fillRect(sx - 6, sy + 4, 2, 4);
                this.ctx.fillRect(sx + 4, sy + 4, 2, 4);
                break;
            }
            case 'sheep': {
                // Fluffy body
                this.ctx.fillStyle = '#eee8d5';
                this.ctx.beginPath();
                this.ctx.arc(sx, sy - 1 + bob, 7, 0, Math.PI * 2);
                this.ctx.fill();
                // Extra fluff
                this.ctx.beginPath();
                this.ctx.arc(sx - 3, sy - 3 + bob, 4, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.beginPath();
                this.ctx.arc(sx + 3, sy - 3 + bob, 4, 0, Math.PI * 2);
                this.ctx.fill();
                // Head
                this.ctx.fillStyle = '#555';
                this.ctx.beginPath();
                this.ctx.arc(sx + animal.facing * 7, sy + bob, 3, 0, Math.PI * 2);
                this.ctx.fill();
                // Legs
                this.ctx.fillStyle = '#888';
                this.ctx.fillRect(sx - 4, sy + 5, 2, 3);
                this.ctx.fillRect(sx + 2, sy + 5, 2, 3);
                break;
            }
            case 'bird': {
                // Body
                this.ctx.fillStyle = '#77aadd';
                this.ctx.beginPath();
                this.ctx.ellipse(sx, sy + bob, 5, 3, 0, 0, Math.PI * 2);
                this.ctx.fill();
                // Wing
                const wingFlap = Math.sin(animal.animTimer * 0.3) * 3;
                this.ctx.fillStyle = '#5588bb';
                this.ctx.beginPath();
                this.ctx.ellipse(sx, sy - 3 + bob + wingFlap, 4, 2, 0, 0, Math.PI * 2);
                this.ctx.fill();
                // Head
                this.ctx.fillStyle = '#77aadd';
                this.ctx.beginPath();
                this.ctx.arc(sx + animal.facing * 5, sy - 2 + bob, 2.5, 0, Math.PI * 2);
                this.ctx.fill();
                // Beak
                this.ctx.fillStyle = '#ff9900';
                this.ctx.fillRect(sx + animal.facing * 7, sy - 2 + bob, 3 * animal.facing, 1.5);
                break;
            }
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

        // Animals as green dots
        for (const a of game.animals) {
            if (a.dead || a.held) continue;
            ctx.fillStyle = '#88ff88';
            const ax = (a.x / TILE_SIZE) * scale;
            const ay = (a.y / TILE_SIZE) * scale;
            ctx.fillRect(ax - 1, ay - 1, 2, 2);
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
