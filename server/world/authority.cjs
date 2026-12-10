'use strict';

// Authoritative, per-world economy and combat rules. Clients submit intent only: item IDs,
// quantities and target IDs are validated here; prices, stats, damage and rewards are server-owned.
// Persistence is deliberately behind an adapter so a world can use MySQL/Redis without trusting
// client save payloads. The default adapter is process-local and is suitable for tests/development.

const MAX_GOLD = 1_000_000_000;
const MAX_STACK = 999;
const MAX_INVENTORY_SLOTS = 200;
const ACTION_COOLDOWN_MS = 650;
const TRADE_TTL_MS = 60_000;

const DEFAULT_ITEMS = Object.freeze({
  'healing-herb': Object.freeze({ name: 'Healing Herb', price: 12, stackable: true }),
  'iron-ore': Object.freeze({ name: 'Iron Ore', price: 8, stackable: true }),
  'wolf-pelt': Object.freeze({ name: 'Wolf Pelt', price: 25, stackable: true }),
  'iron-sword': Object.freeze({ name: 'Iron Sword', price: 180, stackable: false }),
  'oak-shield': Object.freeze({ name: 'Oak Shield', price: 140, stackable: false }),
});

const DEFAULT_ENEMIES = Object.freeze({
  'ashen-wolf': Object.freeze({ name: 'Ashen Wolf', maxHp: 80, attack: 8, defense: 2, xp: 18, goldMin: 4, goldMax: 9, loot: 'wolf-pelt' }),
  'ruin-sentinel': Object.freeze({ name: 'Ruin Sentinel', maxHp: 260, attack: 18, defense: 12, xp: 75, goldMin: 20, goldMax: 35, loot: 'iron-ore' }),
  'moss-slime': Object.freeze({ name: 'Moss Slime', maxHp: 24, attack: 2, defense: 0, xp: 5, goldMin: 1, goldMax: 2, loot: 'healing-herb' }),
  'ash-wolf': Object.freeze({ name: 'Ashen Wolf', maxHp: 48, attack: 5, defense: 1, xp: 12, goldMin: 3, goldMax: 6, loot: 'wolf-pelt' }),
  'gloom-wisp': Object.freeze({ name: 'Gloom Wisp', maxHp: 72, attack: 7, defense: 2, xp: 22, goldMin: 5, goldMax: 9, loot: 'healing-herb' }),
  'thorn-stalker': Object.freeze({ name: 'Thorn Stalker', maxHp: 110, attack: 11, defense: 4, xp: 35, goldMin: 8, goldMax: 14, loot: 'iron-ore' }),
  'ruin-guardian': Object.freeze({ name: 'Ruin Guardian', maxHp: 260, attack: 18, defense: 12, xp: 75, goldMin: 20, goldMax: 35, loot: 'iron-ore' }),
  'rift-horror': Object.freeze({ name: 'Rift Horror', maxHp: 480, attack: 30, defense: 18, xp: 150, goldMin: 40, goldMax: 70, loot: 'iron-sword' }),
});

const clone = value => structuredClone(value);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(value);

function createMemoryStore() {
  const accounts = new Map();
  return {
    async transaction(uid, fn) {
      const current = accounts.get(uid) || { uid, level: 1, xp: 0, gold: 0, inventory: [], updatedAt: 0 };
      const draft = clone(current);
      const result = await fn(draft);
      accounts.set(uid, draft);
      return { result, state: clone(draft) };
    },
    async read(uid) {
      return clone(accounts.get(uid) || { uid, level: 1, xp: 0, gold: 0, inventory: [], updatedAt: 0 });
    },
  };
}

function createWorldAuthority({ store, items = DEFAULT_ITEMS, enemies = DEFAULT_ENEMIES, getPlayerStats = async () => ({ attack: 5, level: 1 }), now = () => Date.now(), random = Math.random } = {}) {
  if (!store || typeof store.transaction !== 'function' || typeof store.read !== 'function') {
    throw new Error('A player-state store adapter is required; do not use process-local state in a live world.');
  }
  const cooldowns = new Map();
  const pvpCooldowns = new Map();
  const monsterStrikeCooldowns = new Map();
  const enemyState = new Map();
  const trades = new Map();

  function enemyFor(id, instanceId = id) {
    const def = enemies[id];
    if (!def) fail('That enemy is not defined by the server.', 404);
    let current = enemyState.get(instanceId);
    if (current && current.hp <= 0 && current.respawnAt > now()) {
      fail('That enemy is defeated and respawning.', 409);
    }
    if (!current || current.hp <= 0) {
      current = { id, hp: def.maxHp, maxHp: def.maxHp, respawnAt: 0 };
      enemyState.set(instanceId, current);
    }
    return { def, current };
  }

  async function transact(uid, fn) {
    if (!validId(uid)) fail('Invalid authenticated player identity.', 401);
    const out = await store.transaction(uid, async state => {
      if (!Number.isInteger(state.gold) || state.gold < 0 || state.gold > MAX_GOLD ||
          !Array.isArray(state.inventory) || state.inventory.length > MAX_INVENTORY_SLOTS) {
        fail('Stored player state is invalid.', 500);
      }
      return fn(state);
    });
    return { result: out.result, state: out.state };
  }

  async function addItem(uid, itemId, quantity = 1) {
    const item = items[itemId];
    if (!item || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_STACK) fail('Invalid item or quantity.');
    return transact(uid, state => {
      const stack = item.stackable ? state.inventory.find(x => x.itemId === itemId) : null;
      if (stack) {
        if (stack.quantity + quantity > MAX_STACK) fail('That item stack is full.', 409);
        stack.quantity += quantity;
      } else {
        if (state.inventory.length >= MAX_INVENTORY_SLOTS) fail('Your inventory is full.', 409);
        for (let i = 0; i < quantity; i += item.stackable ? quantity : 1) {
          state.inventory.push({ itemId, quantity: item.stackable ? quantity : 1 });
        }
      }
      state.updatedAt = now();
      return { added: quantity };
    });
  }

  async function grantGold(uid, amount) {
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100_000) fail('Invalid server reward.');
    return transact(uid, state => {
      if (state.gold + amount > MAX_GOLD) fail('Gold limit reached.', 409);
      state.gold += amount; state.updatedAt = now();
      return { gold: state.gold };
    });
  }

  async function purchase(uid, itemId, quantity = 1) {
    const item = items[itemId];
    if (!item || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_STACK) fail('Invalid shop order.');
    const cost = item.price * quantity;
    if (!Number.isSafeInteger(cost) || cost < 1) fail('Invalid shop price.', 500);
    return transact(uid, state => {
      if (state.gold < cost) fail('Not enough gold.', 409);
      const existing = item.stackable ? state.inventory.find(x => x.itemId === itemId) : null;
      if (existing && existing.quantity + quantity > MAX_STACK) fail('That item stack is full.', 409);
      if (!existing && state.inventory.length + (item.stackable ? 1 : quantity) > MAX_INVENTORY_SLOTS) fail('Your inventory is full.', 409);
      state.gold -= cost;
      if (existing) existing.quantity += quantity;
      else if (item.stackable) state.inventory.push({ itemId, quantity });
      else for (let i = 0; i < quantity; i++) state.inventory.push({ itemId, quantity: 1 });
      state.updatedAt = now();
      return { purchased: itemId, quantity, cost, gold: state.gold };
    });
  }

  async function sell(uid, itemId, quantity = 1) {
    const item = items[itemId];
    if (!item || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_STACK) fail('Invalid sale.');
    const payout = Math.floor(item.price / 2) * quantity;
    return transact(uid, state => {
      const index = state.inventory.findIndex(x => x.itemId === itemId && x.quantity >= quantity);
      if (index < 0) fail('You do not have enough of that item.', 409);
      const stack = state.inventory[index];
      if (stack.quantity === quantity) state.inventory.splice(index, 1);
      else stack.quantity -= quantity;
      if (state.gold + payout > MAX_GOLD) fail('Gold limit reached.', 409);
      state.gold += payout; state.updatedAt = now();
      return { sold: itemId, quantity, payout, gold: state.gold };
    });
  }

  async function createTrade(fromUid, toUid) {
    if (!validId(fromUid) || !validId(toUid) || fromUid === toUid) fail('Invalid trade participants.');
    const id = require('node:crypto').randomUUID();
    trades.set(id, { id, fromUid, toUid, from: { gold: 0, items: [] }, to: { gold: 0, items: [] }, accepted: new Set(), expiresAt: now() + TRADE_TTL_MS });
    return { tradeId: id, expiresAt: now() + TRADE_TTL_MS };
  }

  async function offerTrade(tradeId, uid, offer) {
    const trade = trades.get(tradeId);
    if (!trade || trade.expiresAt <= now()) { trades.delete(tradeId); fail('Trade expired.', 410); }
    if (uid !== trade.fromUid && uid !== trade.toUid) fail('You are not part of this trade.', 403);
    if (trade.accepted.size) fail('Trade is locked; cancel and start again.', 409);
    if (!offer || !Number.isSafeInteger(offer.gold) || offer.gold < 0 || offer.gold > MAX_GOLD || !Array.isArray(offer.items) || offer.items.length > 20) fail('Invalid trade offer.');
    const quantities = new Map();
    for (const entry of offer.items) {
      if (!entry || !validId(entry.itemId) || !items[entry.itemId] || !Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > MAX_STACK) fail('Invalid trade item.');
      const total = (quantities.get(entry.itemId) || 0) + entry.quantity;
      if (total > MAX_STACK) fail('Trade item quantity exceeds the stack limit.');
      quantities.set(entry.itemId, total);
    }
    const normalized = [...quantities].map(([itemId, quantity]) => ({ itemId, quantity }));
    const side = uid === trade.fromUid ? 'from' : 'to';
    trade[side] = { gold: offer.gold, items: normalized };
    return { tradeId, updated: true };
  }

  async function cancelTrade(tradeId, uid) {
    const trade = trades.get(tradeId);
    if (!trade || trade.expiresAt <= now()) { trades.delete(tradeId); fail('Trade expired.', 410); }
    if (uid !== trade.fromUid && uid !== trade.toUid) fail('You are not part of this trade.', 403);
    trades.delete(tradeId);
    return { cancelled: true, tradeId };
  }

  async function acceptTrade(tradeId, uid) {
    const trade = trades.get(tradeId);
    if (!trade || trade.expiresAt <= now()) { trades.delete(tradeId); fail('Trade expired.', 410); }
    if (uid !== trade.fromUid && uid !== trade.toUid) fail('You are not part of this trade.', 403);
    trade.accepted.add(uid);
    if (trade.accepted.size < 2) return { complete: false };
    // Fail closed before inspecting or changing either account when the persistent atomic
    // multi-account transaction adapter is unavailable.
    if (typeof store.tradeTransaction !== 'function') { trade.accepted.clear(); fail('Persistent atomic trading is not configured.', 503); }
    // Transfer in deterministic order. A production store adapter must implement these operations
    // in one database transaction.
    const uids = [trade.fromUid, trade.toUid].sort();
    const snapshots = new Map();
    for (const id of uids) snapshots.set(id, await store.read(id));
    const sideFor = id => id === trade.fromUid ? trade.from : trade.to;
    for (const id of uids) {
      const state = snapshots.get(id), offer = sideFor(id);
      if (state.gold < offer.gold) { trade.accepted.clear(); fail('A player no longer has the offered gold.', 409); }
      for (const entry of offer.items) {
        const stack = state.inventory.find(x => x.itemId === entry.itemId && x.quantity >= entry.quantity);
        if (!stack) { trade.accepted.clear(); fail('A player no longer has the offered items.', 409); }
      }
    }
    // Commit both account drafts together through the persistent adapter.
    const result = await store.tradeTransaction(uids, drafts => {
      // Revalidate balances and item ownership while both account rows are locked. The earlier
      // snapshot check is only a fast failure path and is not relied on for transaction safety.
      for (const id of uids) {
        const state = drafts.get(id), offer = sideFor(id);
        if (state.gold < offer.gold) fail('A player no longer has the offered gold.', 409);
        for (const entry of offer.items) {
          const stack = state.inventory.find(x => x.itemId === entry.itemId && x.quantity >= entry.quantity);
          if (!stack) fail('A player no longer has the offered items.', 409);
        }
      }
      for (const id of uids) {
        const state = drafts.get(id), offer = sideFor(id);
        state.gold -= offer.gold;
        for (const entry of offer.items) {
          const stack = state.inventory.find(x => x.itemId === entry.itemId && x.quantity >= entry.quantity);
          stack.quantity -= entry.quantity;
          if (!stack.quantity) state.inventory.splice(state.inventory.indexOf(stack), 1);
        }
      }
      for (const id of uids) {
        const recipient = id === trade.fromUid ? trade.toUid : trade.fromUid;
        const offer = sideFor(recipient), state = drafts.get(id);
        state.gold += offer.gold;
        for (const entry of offer.items) {
          const item = items[entry.itemId];
          const existing = item.stackable ? state.inventory.find(x => x.itemId === entry.itemId) : null;
          if (existing) {
            if (existing.quantity + entry.quantity > MAX_STACK) fail('Trade would exceed a stack limit.', 409);
            existing.quantity += entry.quantity;
          } else if (item.stackable) {
            state.inventory.push({ ...entry });
          } else {
            for (let i = 0; i < entry.quantity; i++) state.inventory.push({ itemId: entry.itemId, quantity: 1 });
          }
        }
        if (state.gold > MAX_GOLD || state.inventory.length > MAX_INVENTORY_SLOTS || state.inventory.some(x => x.quantity > MAX_STACK)) fail('Trade would exceed player limits.', 409);
        state.updatedAt = now();
      }
    });
    trades.delete(tradeId);
    return { complete: true, participants: [trade.fromUid, trade.toUid], result };
  }

  async function attack(uid, enemyId, distance, instanceId = enemyId, maxRange = 2) {
    const def = enemies[enemyId];
    if (!def) fail('Unknown enemy.', 404);
    if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(maxRange) || maxRange < 1 || maxRange > 12 || distance > maxRange) fail('Target is out of range.', 409);
    const stats = await getPlayerStats(uid);
    if (!stats || !Number.isFinite(stats.attack) || !Number.isFinite(stats.level)) fail('Player combat stats are unavailable.', 503);
    const last = cooldowns.get(uid) || 0;
    if (now() - last < ACTION_COOLDOWN_MS) fail('Attack is on cooldown.', 429);
    const { current } = enemyFor(enemyId, instanceId);
    cooldowns.set(uid, now());
    const previousHp = current.hp;
    const damage = Math.max(1, Math.min(100_000, Math.floor(stats.attack * (1 + Math.min(720, Math.max(1, stats.level)) * 0.01) - def.defense)));
    current.hp = Math.max(0, current.hp - damage);
    if (current.hp > 0) return { enemyId, instanceId, damage, hp: current.hp, defeated: false };
    current.respawnAt = now() + 30_000;
    const rewardGold = def.goldMin + Math.floor(random() * (def.goldMax - def.goldMin + 1));
    try {
      const reward = await transact(uid, state => {
        state.xp += def.xp;
        if (state.gold + rewardGold > MAX_GOLD) fail('Gold limit reached.', 409);
        state.gold += rewardGold;
        const item = items[def.loot];
        if (item) {
          const existing = state.inventory.find(x => x.itemId === def.loot);
          if (existing) existing.quantity = Math.min(MAX_STACK, existing.quantity + 1);
          else if (state.inventory.length < MAX_INVENTORY_SLOTS) state.inventory.push({ itemId: def.loot, quantity: 1 });
        }
        state.updatedAt = now();
        return { xp: def.xp, gold: rewardGold, loot: item ? def.loot : null };
      });
      return { enemyId, instanceId, damage, hp: 0, defeated: true, respawnAt: current.respawnAt, reward: reward.result };
    } catch (error) {
      // A failed persistence transaction must not consume the monster or its reward.
      current.hp = previousHp;
      current.respawnAt = 0;
      cooldowns.delete(uid);
      throw error;
    }
  }

  async function monsterStrike(uid, enemyId, distance, instanceId = enemyId, maxRange = 1) {
    const def = enemies[enemyId];
    if (!def) fail('Unknown enemy.', 404);
    if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(maxRange) || maxRange < 1 || maxRange > 3 || distance > maxRange) {
      fail('Monster is out of strike range.', 409);
    }
    const stats = await getPlayerStats(uid);
    if (!stats || !Number.isFinite(stats.defense) || !Number.isFinite(stats.maxHp)) {
      fail('Player defensive stats are unavailable.', 503);
    }
    const cooldownKey = `${uid}:${String(instanceId).slice(0, 128)}`;
    const last = monsterStrikeCooldowns.get(cooldownKey) || 0;
    if (now() - last < 1_200) fail('Monster attack is on cooldown.', 429);
    const maxHp = Math.max(1, Math.min(1_000_000, Math.floor(stats.maxHp)));
    const out = await transact(uid, state => {
      const currentMax = Number.isFinite(state.maxHp) ? Math.max(1, Math.min(1_000_000, Math.floor(state.maxHp))) : maxHp;
      const hp = Number.isFinite(state.hp) ? Math.max(0, Math.min(currentMax, Math.floor(state.hp))) : currentMax;
      if (hp <= 0) fail('You are knocked out.', 409);
      const damage = Math.max(1, Math.min(100_000, Math.floor(def.attack - stats.defense)));
      state.maxHp = currentMax;
      state.hp = Math.max(0, hp - damage);
      state.updatedAt = now();
      return { enemyId, instanceId, damage, hp: state.hp, maxHp: currentMax, knockedOut: state.hp === 0 };
    });
    monsterStrikeCooldowns.set(cooldownKey, now());
    return out.result;
  }

  async function pvpAttack(attackerUid, targetUid, distance, maxRange = 2) {
    if (!validId(attackerUid) || !validId(targetUid) || attackerUid === targetUid) fail('Invalid PvP participants.', 400);
    if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(maxRange) || maxRange < 1 || maxRange > 12 || distance > maxRange) fail('Player target is out of range.', 409);
    const last = pvpCooldowns.get(attackerUid) || 0;
    if (now() - last < ACTION_COOLDOWN_MS) fail('PvP attack is on cooldown.', 429);
    const [attacker, target] = await Promise.all([getPlayerStats(attackerUid), getPlayerStats(targetUid)]);
    if (!attacker || !target || !Number.isFinite(attacker.attack) || !Number.isFinite(attacker.level) ||
        !Number.isFinite(target.defense) || !Number.isFinite(target.maxHp)) fail('Player combat stats are unavailable.', 503);
    const maxHp = Math.max(1, Math.min(1_000_000, Math.floor(target.maxHp)));
    const out = await transact(targetUid, state => {
      const currentMax = Number.isFinite(state.maxHp) ? Math.max(1, Math.min(1_000_000, Math.floor(state.maxHp))) : maxHp;
      const hp = Number.isFinite(state.hp) ? Math.max(0, Math.min(currentMax, Math.floor(state.hp))) : currentMax;
      if (hp <= 0) fail('That player is knocked out.', 409);
      const damage = Math.max(1, Math.min(100_000, Math.floor(attacker.attack * (1 + Math.min(720, Math.max(1, attacker.level)) * 0.01) - target.defense)));
      state.maxHp = currentMax;
      state.hp = Math.max(0, hp - damage);
      state.updatedAt = now();
      return { attackerUid, targetUid, damage, hp: state.hp, maxHp: currentMax, knockedOut: state.hp === 0 };
    });
    pvpCooldowns.set(attackerUid, now());
    return out.result;
  }

  return { snapshot: uid => store.read(uid), addItem, grantGold, purchase, sell, createTrade, offerTrade, acceptTrade, cancelTrade, attack, monsterStrike, pvpAttack, catalog: () => clone(items) };
}

module.exports = { createWorldAuthority, createMemoryStore, DEFAULT_ITEMS, DEFAULT_ENEMIES, MAX_GOLD, MAX_STACK, MAX_INVENTORY_SLOTS, ACTION_COOLDOWN_MS };
