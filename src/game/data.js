// Items, weapons, crafting recipes and difficulty tables.

export const ITEMS = {
  knife: { name: 'Boot Knife', kind: 'weapon', desc: 'A rescue knife with a seatbelt hook. It never runs out, and it never stops anything quickly.' },
  pistol: { name: 'Kestrel 9mm', kind: 'weapon', desc: 'A patrol officer\'s sidearm. Twelve rounds in the magazine. Aim up close for the head, down for anything on the floor.' },
  shotgun: { name: 'Warden 12', kind: 'weapon', w: 2, desc: 'A pump-action riot gun from the evidence cage. Devastating up close. Shells go in one at a time.' },
  magnum: { name: 'Constable .44', kind: 'weapon', desc: 'Chief Roe\'s presentation revolver. Six chambers. A single round passes through whatever stands behind the first.' },
  ammo9: { name: '9mm Rounds', kind: 'ammo', stack: 60, desc: 'Handgun ammunition for the Kestrel.' },
  shells: { name: '12-gauge Shells', kind: 'ammo', stack: 24, desc: 'Buckshot for the Warden.' },
  ammo44: { name: '.44 Rounds', kind: 'ammo', stack: 24, desc: 'Heavy revolver rounds for the Constable.' },
  casings: { name: 'Empty Casings', kind: 'material', desc: 'A bag of spent brass and primers. Combine with powder to hand-load ammunition.' },
  powderA: { name: 'Grey Powder', kind: 'material', desc: 'Fine smokeless powder. With casings: 9mm rounds. Mixed with red powder it becomes something stronger.' },
  powderB: { name: 'Red Powder', kind: 'material', desc: 'Coarse propellant. With casings: shotgun shells. Mixed with grey powder it becomes something stronger.' },
  powderC: { name: 'Black Powder', kind: 'material', desc: 'A hot blend of grey and red. With casings: .44 rounds.' },
  saline: { name: 'Saline Pack', kind: 'heal', heal: 30, desc: 'Fluids and a pressure wrap. Restores a little. Two packs can be combined.' },
  saline2: { name: 'Double Saline', kind: 'heal', heal: 60, desc: 'Two packs rigged to one line. Restores a good deal.' },
  coagulant: { name: 'Coagulant', kind: 'heal', cure: true, desc: 'Clotting agent with an antitoxin. Stops poisoning. Combine with saline for a full trauma dressing.' },
  medkit: { name: 'Trauma Dressing', kind: 'heal', full: true, cure: true, desc: 'Saline and coagulant together. Restores you completely and clears toxin.' },
  spray: { name: 'Field Spray', kind: 'heal', full: true, cure: true, desc: 'Paramedic-issue aerosol sealant. One use: full recovery.' },
  tape: { name: 'Blank Tape', kind: 'material', stack: 6, desc: 'A microcassette. A dictation recorder can save your progress onto it.' },
  keyWatch: { name: "Watchman's Key", kind: 'key', desc: 'A long brass key on a leather fob stamped WATCH. It fits the gallery stair.' },
  keyBoiler: { name: 'Boiler Key', kind: 'key', desc: 'A heavy steel key tagged PLANT ROOM.' },
  keyLocker: { name: 'Locker Key', kind: 'key', desc: 'A small key with a red evidence tag: CAGE 2.' },
  keycard: { name: 'Blue Keycard', kind: 'key', desc: 'Sergeant Dunne\'s departmental card. Opens the evidence lock-up.' },
  sealSun: { name: 'Sun Half-Seal', kind: 'key', desc: 'Half of a bronze municipal seal, engraved with a rising sun. The broken edge is keyed.' },
  sealMoon: { name: 'Moon Half-Seal', kind: 'key', desc: 'Half of a bronze municipal seal, engraved with a crescent. The broken edge is keyed.' },
  sealFull: { name: 'Council Seal', kind: 'key', desc: 'The whole seal of Port Calder: sun, moon, and a bell between them. It fits the council gate.' },
  fuse: { name: 'Cartridge Fuse', kind: 'key', desc: 'A main-bus cartridge fuse. Still smells of the coroner\'s cold drawer.' },
  syringe: { name: 'Clean Syringe', kind: 'key', desc: 'A sealed glass syringe from the autopsy tray.' },
  antigen: { name: 'Antigen Vial', kind: 'key', desc: 'Meridian Biologic evidence tag E-204. A cloudy, faintly warm liquid.' },
  serum: { name: 'Serum', kind: 'key', desc: 'Antigen drawn into a clean syringe. It will hold someone recently exposed. Not yourself — someone further gone.' },
  satchel: { name: 'Hip Satchel', kind: 'upgrade', desc: 'A canvas evidence satchel. Two more inventory slots.' },
  map: { name: 'Floor Plan', kind: 'map', desc: 'The Hall\'s evacuation plan.' },
};

export const WEAPONS = {
  knife: { melee: true, dmg: 9, interval: 0.56, range: 1.15, arc: 0.85, clip: 'aimKnife', noise: 0 },
  pistol: { ammo: 'ammo9', mag: 12, dmg: 18, interval: 0.38, range: 14, clip: 'aimPistol', sfx: 'pistol', reload: 1.15, noise: 20, recoil: 1, rumble: [0.35, 0.6, 90] },
  shotgun: { ammo: 'shells', mag: 6, dmg: 72, interval: 1.05, range: 8.5, spread: 0.3, clip: 'aimLong', sfx: 'shotgun', shellByShell: true, noise: 24, recoil: 2.2, rumble: [0.85, 0.7, 220], casingDelay: 0.62 },
  magnum: { ammo: 'ammo44', mag: 6, dmg: 130, interval: 0.95, range: 16, pierce: 3, clip: 'aimPistol', sfx: 'magnum', reload: 1.55, noise: 26, recoil: 2.6, rumble: [1, 0.8, 260], casing: false },
};

// [a, b, result, quantity]
export const RECIPES = [
  ['powderA', 'casings', 'ammo9', 14],
  ['powderB', 'casings', 'shells', 6],
  ['powderA', 'powderB', 'powderC', 1],
  ['powderC', 'casings', 'ammo44', 6],
  ['saline', 'saline', 'saline2', 1],
  ['saline', 'coagulant', 'medkit', 1],
  ['saline2', 'coagulant', 'medkit', 1],
  ['sealSun', 'sealMoon', 'sealFull', 1],
  ['syringe', 'antigen', 'serum', 1],
];

export const DIFFICULTY = {
  merciful: { label: 'Merciful', blurb: 'Gentler enemies, more supplies, and you may retry from any doorway.', taken: 0.6, enemyHp: 0.75, supply: 1.4, speed: 0.92, checkpoint: true },
  standard: { label: 'Standard', blurb: 'The intended night. Save with tape at the recorder. Bosses may be retried.', taken: 1, enemyHp: 1, supply: 1, speed: 1, checkpoint: false },
  lethal: { label: 'Lethal', blurb: 'Scarce supplies, relentless bodies, no second chances without tape.', taken: 1.5, enemyHp: 1.2, supply: 0.75, speed: 1.12, checkpoint: false },
};

export const itemName = (id) => ITEMS[id]?.name ?? id;
export const itemWidth = (id) => ITEMS[id]?.w ?? 1;
export const stackSize = (id) => ITEMS[id]?.stack ?? (ITEMS[id]?.kind === 'weapon' ? 1 : 1);
export const isWeapon = (id) => !!WEAPONS[id];
