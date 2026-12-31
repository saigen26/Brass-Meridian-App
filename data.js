// Every number that shapes the game lives here, so balance changes touch one file.
export const W = 12, H = 19;                 // map size in districts, taller than wide for a phone held upright
export const START_YEAR = 1820, LAST_YEAR = 1920;
export const EXPOS = [1840, 1860, 1880, 1900, 1920];

export const YIELD = [1, 2, 4, 6];            // loads a year at each district level
export const CART = 2;                       // most a cart brings from a district beside the capital
export const MILL_MAX = 16;

export const RAW = ['grain', 'timber', 'wool', 'coal', 'ore', 'oil'];
export const GOODS = ['planks', 'cloth', 'steel', 'wares', 'arms'];
export const ALL = RAW.concat(GOODS);
export const LABEL = { grain: 'Grain', timber: 'Timber', wool: 'Wool', coal: 'Coal', ore: 'Iron ore', oil: 'Oil',
  planks: 'Planks', cloth: 'Cloth', steel: 'Steel', wares: 'Wares', arms: 'Arms', coin: 'coin' };
export const BASE = { grain: 12, timber: 14, wool: 16, coal: 16, ore: 18, oil: 45,
  planks: 40, cloth: 46, steel: 54, wares: 125, arms: 105 };
export const LAND = { grain: 'Farmland', timber: 'Forest', wool: 'Pasture', coal: 'Coal hills', ore: 'Mountains', oil: 'Barrens' };

export const MILLS = {
  steel:  { name: 'Foundry',  use: { coal: 1, ore: 1 },     boost: 'blast' },
  planks: { name: 'Sawmill',  use: { timber: 2 },           boost: 'saws' },
  cloth:  { name: 'Loom house', use: { wool: 2 },           boost: 'looms' },
  wares:  { name: 'Workshop', use: { planks: 1, cloth: 1 }, boost: 'lines' },
  arms:   { name: 'Arsenal',  use: { steel: 1, coal: 1 },   boost: null },
};
export const MILL_KEYS = Object.keys(MILLS);

export const PATENTS = {
  plough:    { name: 'Iron ploughs',      cost: 20, need: [],                    gain: 'Improved farms grow 1 more grain' },
  pumps:     { name: 'Shaft pumps',       cost: 22, need: [],                    gain: 'Improved coal and ore districts yield 1 more' },
  saws:      { name: 'Steam saws',        cost: 24, need: [],                    gain: 'Sawmills make 2 planks a run' },
  looms:     { name: 'Power looms',       cost: 26, need: [],                    gain: 'Loom houses make 2 cloth a run' },
  forestry:  { name: 'Planted forests',   cost: 28, need: ['saws'],              gain: 'Improved forests and pastures yield 1 more' },
  rotation:  { name: 'Crop rotation',     cost: 28, need: ['plough'],            gain: 'Your capital brings in 2 more grain' },
  rifles:    { name: 'Rifled barrels',    cost: 32, need: [],                    gain: 'All regiments modernise: 60% stronger' },
  powder:    { name: 'Blasting powder',   cost: 32, need: ['pumps'],             gain: 'Improving a district no longer takes steel' },
  compound:  { name: 'Compound engines',  cost: 34, need: ['pumps'],             gain: 'Each engine hauls 2 more loads' },
  blast:     { name: 'Hot blast',         cost: 36, need: ['pumps'],             gain: 'Foundries make 2 steel a run' },
  wire:      { name: 'Telegraph',         cost: 38, need: ['saws'],              gain: 'Goodwill with free states grows 50% faster' },
  schools:   { name: 'Public schools',    cost: 40, need: ['looms'],             gain: 'Room for 1 more crew per district; research 25% faster' },
  banks:     { name: 'Joint-stock banks', cost: 42, need: ['wire'],              gain: 'Taxes bring in 25% more' },
  screws:    { name: 'Screw steamers',    cost: 44, need: ['compound'],          gain: 'Each ship carries 2 more cargoes' },
  parts:     { name: 'Standard parts',    cost: 46, need: ['blast'],             gain: 'Expanding a mill costs a third less coin' },
  signals:   { name: 'Block signals',     cost: 46, need: ['compound', 'wire'],  gain: 'Each engine hauls 1 more load' },
  concrete:  { name: 'Reinforced concrete', cost: 48, need: ['blast'],           gain: 'Forts are twice as strong' },
  hospital:  { name: 'Field hospitals',   cost: 48, need: ['rifles', 'schools'], gain: 'You lose a third fewer regiments in battle' },
  drill:     { name: 'Deep drilling',     cost: 50, need: ['blast'],             gain: 'Barrens start to yield oil' },
  dynamo:    { name: 'Electric dynamo',   cost: 54, need: ['blast', 'wire'],     gain: 'Every 3 crews do the work of 4' },
  cold:      { name: 'Refrigerated holds', cost: 54, need: ['screws'],           gain: 'Everything you sell earns 10% more' },
  lines:     { name: 'Assembly lines',    cost: 58, need: ['parts', 'schools'],  gain: 'Workshops make 2 wares a run' },
  motors:    { name: 'Motor works',       cost: 62, need: ['rifles', 'drill'],   gain: 'All regiments motorise: 60% stronger again' },
  wireless:  { name: 'Wireless',          cost: 62, need: ['dynamo'],            gain: 'Goodwill no longer fades with the years' },
  tractors:  { name: 'Motor tractors',    cost: 66, need: ['motors'],            gain: 'Improved farms grow 1 more grain again' },
  aerial:    { name: 'Aerial survey',     cost: 70, need: ['motors'],            gain: 'Oil districts yield 2 more' },
};
export const PATENT_KEYS = Object.keys(PATENTS);
export const FUND = [ { name: 'None', coin: 0, pts: 0 }, { name: 'Modest', coin: 30, pts: 7 },
  { name: 'Strong', coin: 80, pts: 13 }, { name: 'Lavish', coin: 180, pts: 22 } ];

export const ERA_POWER = [1, 1.6, 2.56];
export const UNITS = {
  foot:  { names: ['Musketeers', 'Riflemen', 'Trench infantry'],  atk: 1.0, def: 1.4, cost: { arms: 1, coin: 30 } },
  horse: { names: ['Dragoons', 'Carbineers', 'Armoured cars'],    atk: 1.5, def: 1.0, cost: { arms: 1, grain: 1, coin: 45 } },
  guns:  { names: ['Field guns', 'Breech-loaders', 'Howitzers'],  atk: 1.8, def: 1.6, cost: { arms: 2, coin: 60 } },
};
export const UNIT_KEYS = Object.keys(UNITS);

// Late in the game coin buys standing: each great work costs more than the last and adds 10 prestige.
export const WORKS = ['Grand terminus', 'Glass hall', 'Harbour light', 'People’s opera', 'Sky bridge', 'Great clock', 'Botanic dome', 'Meridian tower'];

export const FREE_NAMES = ['Pellory', 'Quillmark', 'The Marrows', 'Sarnby', 'Isk', 'Cantle'];
export const COLORS = ['#e0402c', '#7d4fc4', '#2673c9', '#e39a16', '#5f7d78', '#8a6f5c', '#4f7f9a', '#94677f', '#6d7a4a', '#7b7b86'];
export const LEVELS = { gentle: { name: 'Gentle', coin: 0.75, war: 0.5 }, fair: { name: 'Fair', coin: 1, war: 1 }, fierce: { name: 'Fierce', coin: 1.35, war: 1.5 } };
