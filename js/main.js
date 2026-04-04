// === MAIN ENTRY POINT ===

(function () {
    const canvas = document.getElementById('game-canvas');
    const minimapCanvas = document.getElementById('minimap-canvas');
    const renderer = new Renderer(canvas);
    let game = null;
    let ui = null;

    function startGame() {
        game = new Game();
        ui = new UIController(game, renderer);

        renderer.resize();
        game.init();
        ui.init();

        // Show HUD
        document.getElementById('hud').style.display = 'block';
        document.getElementById('minimap-container').style.display = 'block';
        document.getElementById('message-log').style.display = 'block';
        document.getElementById('main-menu').classList.add('hidden');

        // Center camera on player start
        renderer.camera.x = 4 * TILE_SIZE;
        renderer.camera.y = 4 * TILE_SIZE;

        game.addMessage('Welcome to Baldies Reborn!', 'default');
        game.addMessage('Build houses and breed baldies!', 'default');
    }

    function returnToMenu() {
        document.getElementById('hud').style.display = 'none';
        document.getElementById('minimap-container').style.display = 'none';
        document.getElementById('message-log').style.display = 'none';
        document.getElementById('main-menu').classList.remove('hidden');
        document.getElementById('victory-screen').classList.add('hidden');
        document.getElementById('defeat-screen').classList.add('hidden');
        game = null;
        ui = null;
    }

    // Menu buttons
    document.getElementById('btn-new-game').addEventListener('click', startGame);
    document.getElementById('btn-skirmish').addEventListener('click', startGame);
    document.getElementById('btn-how-to-play').addEventListener('click', () => {
        document.getElementById('how-to-play').classList.toggle('hidden');
    });
    document.getElementById('btn-victory-menu').addEventListener('click', returnToMenu);
    document.getElementById('btn-defeat-menu').addEventListener('click', returnToMenu);

    // Handle resize
    window.addEventListener('resize', () => {
        renderer.resize();
    });

    renderer.resize();

    // Main game loop
    let lastTime = 0;
    const targetFPS = 60;
    const frameTime = 1000 / targetFPS;
    let accumulator = 0;

    function gameLoop(timestamp) {
        const delta = timestamp - lastTime;
        lastTime = timestamp;
        accumulator += delta;

        // Prevent spiral of death
        if (accumulator > 200) accumulator = 200;

        while (accumulator >= frameTime) {
            if (game && game.running) {
                game.update();
                ui.update();
            }
            accumulator -= frameTime;
        }

        // Render
        renderer.clear();
        if (game) {
            renderer.render(game);
            renderer.renderMinimap(game, minimapCanvas);
        }

        requestAnimationFrame(gameLoop);
    }

    requestAnimationFrame(gameLoop);
})();
