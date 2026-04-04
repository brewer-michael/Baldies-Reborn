// === PARTICLE SYSTEM ===

class ParticleSystem {
    constructor() {
        this.particles = [];
        this.projectiles = [];
    }

    addBurst(x, y, color, count = 8) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
            const speed = 1 + Math.random() * 2;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1,
                color,
                life: 30 + Math.random() * 20,
                maxLife: 50,
                size: 2 + Math.random() * 3
            });
        }
    }

    addSmoke(x, y) {
        for (let i = 0; i < 3; i++) {
            this.particles.push({
                x: x + randFloat(-5, 5),
                y,
                vx: randFloat(-0.3, 0.3),
                vy: -0.5 - Math.random() * 0.5,
                color: `rgba(100,100,100,${0.3 + Math.random() * 0.3})`,
                life: 40 + Math.random() * 20,
                maxLife: 60,
                size: 4 + Math.random() * 4
            });
        }
    }

    addProjectile(fromX, fromY, toX, toY, color) {
        this.projectiles.push({
            x: fromX, y: fromY,
            toX, toY,
            color,
            speed: 5,
            life: 60,
            trail: []
        });
    }

    addLightning(x, y) {
        for (let i = 0; i < 20; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 4;
            this.particles.push({
                x: x + randFloat(-20, 20),
                y: y + randFloat(-20, 20),
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                color: '#ffff88',
                life: 15 + Math.random() * 15,
                maxLife: 30,
                size: 2 + Math.random() * 4
            });
        }
        // Lightning bolt segments
        let bx = x;
        let by = y - 200;
        for (let i = 0; i < 8; i++) {
            const nextX = bx + randFloat(-30, 30);
            const nextY = by + 25 + Math.random() * 10;
            this.projectiles.push({
                x: bx, y: by,
                toX: nextX, toY: nextY,
                color: '#ffffff',
                speed: 100,
                life: 12,
                trail: [],
                isLightning: true
            });
            bx = nextX;
            by = nextY;
        }
    }

    addEarthquake(x, y) {
        for (let i = 0; i < 30; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = Math.random() * 80;
            this.particles.push({
                x: x + Math.cos(angle) * r,
                y: y + Math.sin(angle) * r,
                vx: Math.cos(angle) * (1 + Math.random()),
                vy: -2 - Math.random() * 3,
                color: pick(['#885522', '#aa7744', '#664411']),
                life: 30 + Math.random() * 30,
                maxLife: 60,
                size: 3 + Math.random() * 5
            });
        }
    }

    addHeal(x, y) {
        for (let i = 0; i < 15; i++) {
            this.particles.push({
                x: x + randFloat(-40, 40),
                y: y + 30,
                vx: randFloat(-0.3, 0.3),
                vy: -1 - Math.random(),
                color: '#44ff88',
                life: 40 + Math.random() * 20,
                maxLife: 60,
                size: 3 + Math.random() * 3
            });
        }
    }

    update() {
        // Update particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.02; // gravity
            p.life--;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.life--;

            if (p.isLightning) {
                if (p.life <= 0) this.projectiles.splice(i, 1);
                continue;
            }

            const d = dist(p.x, p.y, p.toX, p.toY);
            if (d < p.speed || p.life <= 0) {
                this.projectiles.splice(i, 1);
                continue;
            }

            p.trail.push({ x: p.x, y: p.y });
            if (p.trail.length > 5) p.trail.shift();

            const angle = Math.atan2(p.toY - p.y, p.toX - p.x);
            p.x += Math.cos(angle) * p.speed;
            p.y += Math.sin(angle) * p.speed;
        }
    }

    render(ctx, camera) {
        // Draw particles
        for (const p of this.particles) {
            const sx = p.x - camera.x;
            const sy = p.y - camera.y;
            const alpha = p.life / p.maxLife;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(sx, sy, p.size * alpha, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw projectiles
        for (const p of this.projectiles) {
            if (p.isLightning) {
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 2 + Math.random() * 2;
                ctx.globalAlpha = p.life / 12;
                ctx.beginPath();
                ctx.moveTo(p.x - camera.x, p.y - camera.y);
                ctx.lineTo(p.toX - camera.x, p.toY - camera.y);
                ctx.stroke();
                continue;
            }

            ctx.globalAlpha = 1;
            // Trail
            for (let i = 0; i < p.trail.length; i++) {
                const t = p.trail[i];
                ctx.globalAlpha = (i / p.trail.length) * 0.5;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(t.x - camera.x, t.y - camera.y, 2, 0, Math.PI * 2);
                ctx.fill();
            }
            // Head
            ctx.globalAlpha = 1;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x - camera.x, p.y - camera.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalAlpha = 1;
    }
}
