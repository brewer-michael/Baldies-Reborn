// === GAME CONSTANTS ===

const TILE_SIZE = 40;
const MAP_WIDTH = 60;
const MAP_HEIGHT = 60;

const TERRAIN = {
    WATER: 0,
    GRASS: 1,
    DIRT: 2,
    HILL: 3,
    FOREST: 4,
    SAND: 5
};

const TERRAIN_COLORS = {
    [TERRAIN.WATER]: ['#2266aa', '#2277bb', '#1155aa'],
    [TERRAIN.GRASS]: ['#44aa44', '#55bb55', '#339933'],
    [TERRAIN.DIRT]: ['#aa8855', '#bb9966', '#997744'],
    [TERRAIN.HILL]: ['#778866', '#889977', '#667755'],
    [TERRAIN.FOREST]: ['#227733', '#338844', '#226622'],
    [TERRAIN.SAND]: ['#ddcc88', '#ccbb77', '#eedd99']
};

const OWNER = {
    NONE: 0,
    PLAYER: 1,
    ENEMY: 2
};

const OWNER_COLORS = {
    [OWNER.NONE]: 'rgba(0,0,0,0)',
    [OWNER.PLAYER]: 'rgba(50,100,255,0.2)',
    [OWNER.ENEMY]: 'rgba(255,50,50,0.2)'
};

const OWNER_BORDER_COLORS = {
    [OWNER.PLAYER]: 'rgba(50,100,255,0.5)',
    [OWNER.ENEMY]: 'rgba(255,50,50,0.5)'
};

const BALDIE_TYPE = {
    WORKER: 'worker',
    BUILDER: 'builder',
    SCIENTIST: 'scientist',
    SOLDIER: 'soldier'
};

const BALDIE_COLORS = {
    [BALDIE_TYPE.WORKER]: { body: '#cc3333', skin: '#ffcc99', highlight: '#ff6666' },
    [BALDIE_TYPE.BUILDER]: { body: '#3366cc', skin: '#ffcc99', highlight: '#6699ff' },
    [BALDIE_TYPE.SCIENTIST]: { body: '#33aa33', skin: '#ffcc99', highlight: '#66dd66' },
    [BALDIE_TYPE.SOLDIER]: { body: '#ccaa33', skin: '#ffcc99', highlight: '#ffdd66' }
};

const BUILDING_TYPE = {
    HOUSE: 'house',
    BARRACKS: 'barracks',
    LAB: 'lab',
    TOWER: 'tower'
};

const BUILDING_COSTS = {
    [BUILDING_TYPE.HOUSE]: { builders: 1, time: 300 },
    [BUILDING_TYPE.BARRACKS]: { builders: 2, time: 500 },
    [BUILDING_TYPE.LAB]: { builders: 2, time: 600 },
    [BUILDING_TYPE.TOWER]: { builders: 1, time: 400 }
};

const BUILDING_SIZE = {
    [BUILDING_TYPE.HOUSE]: { w: 2, h: 2 },
    [BUILDING_TYPE.BARRACKS]: { w: 3, h: 2 },
    [BUILDING_TYPE.LAB]: { w: 2, h: 3 },
    [BUILDING_TYPE.TOWER]: { w: 1, h: 1 }
};

const BUILDING_CAPACITY = {
    [BUILDING_TYPE.HOUSE]: 6,
    [BUILDING_TYPE.BARRACKS]: 8,
    [BUILDING_TYPE.LAB]: 4,
    [BUILDING_TYPE.TOWER]: 1
};

const BREED_TIME = 600; // frames to produce a new baldie
const RESEARCH_TIME = 900; // frames per research level

const INVENTIONS = [
    { name: 'Stone Tools', description: 'Soldiers deal +20% damage', effect: 'damage_boost', value: 0.2 },
    { name: 'Wooden Shields', description: 'Soldiers take -15% damage', effect: 'defense_boost', value: 0.15 },
    { name: 'Fire Arrows', description: 'Tower range +25%', effect: 'tower_range', value: 0.25 },
    { name: 'Medicine', description: 'Baldies heal slowly over time', effect: 'regen', value: 0.1 },
    { name: 'Architecture', description: 'Buildings built 30% faster', effect: 'build_speed', value: 0.3 },
    { name: 'Lightning Rod', description: 'Unlocks Lightning Strike power', effect: 'unlock_lightning', value: 1 },
    { name: 'Seismology', description: 'Unlocks Earthquake power', effect: 'unlock_earthquake', value: 1 },
    { name: 'Theology', description: 'Unlocks Angel of Death power', effect: 'unlock_angel', value: 1 },
    { name: 'Herbalism', description: 'Unlocks Healing Rain power', effect: 'unlock_heal', value: 1 },
    { name: 'Advanced Tactics', description: 'Soldiers move 20% faster', effect: 'speed_boost', value: 0.2 }
];

const POWER_COSTS = {
    lightning: 5,
    earthquake: 10,
    angel: 15,
    heal: 8
};

const BALDIE_SPEED = 1.2;
const SOLDIER_ATTACK_RANGE = 30;
const SOLDIER_DAMAGE = 8;
const TOWER_RANGE = 150;
const TOWER_DAMAGE = 12;
const BALDIE_MAX_HP = 100;
const SOLDIER_MAX_HP = 150;
