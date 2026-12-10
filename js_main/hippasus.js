/**
 * hippasus.js — 無理者 · 希帕索斯 √ 外部擴充模組（v1）
 *
 * 依賴：
 *   - character_constants.js 需提供 HIPPASUS_* 常數
 *   - character_roster.js 需提供 { id:'hippasus', type:'hippasus', ... } 條目
 *   - index.html 只需加入 <script src="hippasus.js"></script>
 *   - index.html 的核心移動迴圈已加入 `!(b.char.type === 'hippasus' && b.hippasusDashing)`
 *     這個條件（與 naoya/ew 等角色的衝刺鎖定寫在同一處），
 *     讓技能一「根號二衝擊」在橫 / 直段衝刺時可以暫時接管位置，不被 AI 自動移動覆蓋。
 *     若忘記加這行，衝刺動畫仍會播放，只是角色移動會跟核心 AI 打架、看起來頓挫。
 *
 * 架構比照 sakura.js：全部邏輯與繪製都在本檔案的 rAF 迴圈內自行處理，
 * 只透過既有的 dealDamage / applyStatus / getAllCombatTargets 等全域函式跟主程式互動。
 */
(function () {
  'use strict';

  const TYPE = 'hippasus';

  // ══════════════════════════════════════════════════════════
  // 常數來源：character_constants.js（唯一）
  // ══════════════════════════════════════════════════════════
  const REQUIRED_CONSTANTS = [
    'HIPPASUS_MAX_HP',
    'HIPPASUS_COS_WAVE_DAMAGE', 'HIPPASUS_COS_WAVE_INTERVAL', 'HIPPASUS_COS_WAVE_SPEED',
    'HIPPASUS_COS_WAVE_RANGE', 'HIPPASUS_COS_WAVE_AMP', 'HIPPASUS_COS_WAVE_OMEGA',
    'HIPPASUS_SQRT2_CD', 'HIPPASUS_SQRT2_MAX_RANGE', 'HIPPASUS_SQRT2_GRAZE_DAMAGE',
    'HIPPASUS_SQRT2_IMPACT_DAMAGE', 'HIPPASUS_SQRT2_MARK_DURATION',
    'HIPPASUS_SQRT2_HORIZONTAL_TIME', 'HIPPASUS_SQRT2_VERTICAL_SPEED',
    'HIPPASUS_FUSE_CD', 'HIPPASUS_FUSE_BASE_DAMAGE', 'HIPPASUS_FUSE_DAMAGE_PER_LAYER_MULT',
    'HIPPASUS_FUSE_OMEGA_BASE', 'HIPPASUS_FUSE_MAX_LAYERS', 'HIPPASUS_FUSE_ITEM_LIFETIME',
    'HIPPASUS_FUSE_ITEM_SPAWN_INTERVAL', 'HIPPASUS_FUSE_ITEM_MAX_ON_FIELD',
    'HIPPASUS_FUSE_PICKUP_RADIUS', 'HIPPASUS_FUSE_PROJECTILE_SPEED', 'HIPPASUS_FUSE_PROJECTILE_RANGE',
    'HIPPASUS_FUSE_HALF_WIDTH_BASE', 'HIPPASUS_FUSE_HALF_WIDTH_PER_LAYER',
    'HIPPASUS_FIB_CD', 'HIPPASUS_FIB_BULLET_DAMAGE', 'HIPPASUS_FIB_BULLET_SPEED',
    'HIPPASUS_FIB_BULLET_TURN_RATE', 'HIPPASUS_FIB_STAGGER', 'HIPPASUS_FIB_MAX_USE_INDEX',
    'HIPPASUS_FIB_BULLET_RADIUS', 'HIPPASUS_FIB_BULLET_LIFETIME',
    'HIPPASUS_VENN_CD', 'HIPPASUS_VENN_DURATION', 'HIPPASUS_VENN_RADIUS', 'HIPPASUS_VENN_CENTER_DIST',
    'HIPPASUS_VENN_INTERSECTION_DMG_MULT', 'HIPPASUS_VENN_INTERSECTION_SLOW', 'HIPPASUS_VENN_SINGLE_SLOW',
    'HIPPASUS_CONVERGENCE_MAX_STACKS', 'HIPPASUS_CONVERGENCE_PER_STACK', 'HIPPASUS_CONVERGENCE_RESET_WINDOW',
    'HIPPASUS_ZENO_WINDOW', 'HIPPASUS_ZENO_WINDOW_DOMAIN_MULT', 'HIPPASUS_ZENO_MAX_CHAIN',
  ];
  const missingConstants = REQUIRED_CONSTANTS.filter(name => {
    try { return (0, eval)(`typeof ${name}`) === 'undefined'; }
    catch (_) { return true; }
  });
  if (missingConstants.length) {
    console.error('[hippasus.js] 找不到希帕索斯的常數，請先把常數補丁貼進 character_constants.js：\n  ' +
      missingConstants.join('\n  '));
    return;
  }

  // ── 常數別名 ──
  const MAX_HP            = HIPPASUS_MAX_HP;

  const COS_DMG           = HIPPASUS_COS_WAVE_DAMAGE;
  const COS_INTERVAL      = HIPPASUS_COS_WAVE_INTERVAL;
  const COS_SPEED         = HIPPASUS_COS_WAVE_SPEED;
  const COS_RANGE         = HIPPASUS_COS_WAVE_RANGE;
  const COS_AMP           = HIPPASUS_COS_WAVE_AMP;
  const COS_OMEGA         = HIPPASUS_COS_WAVE_OMEGA;

  const SQRT2_CD          = HIPPASUS_SQRT2_CD;
  const SQRT2_MAX_RANGE   = HIPPASUS_SQRT2_MAX_RANGE;
  const SQRT2_GRAZE_DMG   = HIPPASUS_SQRT2_GRAZE_DAMAGE;
  const SQRT2_IMPACT_DMG  = HIPPASUS_SQRT2_IMPACT_DAMAGE;
  const SQRT2_MARK_DUR    = HIPPASUS_SQRT2_MARK_DURATION;
  const SQRT2_H_TIME      = HIPPASUS_SQRT2_HORIZONTAL_TIME;
  const SQRT2_V_SPEED     = HIPPASUS_SQRT2_VERTICAL_SPEED;

  const FUSE_CD           = HIPPASUS_FUSE_CD;
  const FUSE_BASE_DMG     = HIPPASUS_FUSE_BASE_DAMAGE;
  const FUSE_LAYER_MULT   = HIPPASUS_FUSE_DAMAGE_PER_LAYER_MULT;
  const FUSE_OMEGA_BASE   = HIPPASUS_FUSE_OMEGA_BASE;
  const FUSE_MAX_LAYERS   = HIPPASUS_FUSE_MAX_LAYERS;
  const FUSE_ITEM_LIFE    = HIPPASUS_FUSE_ITEM_LIFETIME;
  const FUSE_ITEM_SPAWN   = HIPPASUS_FUSE_ITEM_SPAWN_INTERVAL;
  const FUSE_ITEM_MAX     = HIPPASUS_FUSE_ITEM_MAX_ON_FIELD;
  const FUSE_PICKUP_R     = HIPPASUS_FUSE_PICKUP_RADIUS;
  const FUSE_SPEED        = HIPPASUS_FUSE_PROJECTILE_SPEED;
  const FUSE_RANGE        = HIPPASUS_FUSE_PROJECTILE_RANGE;
  const FUSE_HALFW_BASE   = HIPPASUS_FUSE_HALF_WIDTH_BASE;
  const FUSE_HALFW_LAYER  = HIPPASUS_FUSE_HALF_WIDTH_PER_LAYER;

  const FIB_CD            = HIPPASUS_FIB_CD;
  const FIB_DMG           = HIPPASUS_FIB_BULLET_DAMAGE;
  const FIB_SPEED         = HIPPASUS_FIB_BULLET_SPEED;
  const FIB_TURN_RATE     = HIPPASUS_FIB_BULLET_TURN_RATE;
  const FIB_STAGGER       = HIPPASUS_FIB_STAGGER;
  const FIB_MAX_USE_INDEX = HIPPASUS_FIB_MAX_USE_INDEX;
  const FIB_BULLET_R      = HIPPASUS_FIB_BULLET_RADIUS;
  const FIB_BULLET_LIFE   = HIPPASUS_FIB_BULLET_LIFETIME;

  const VENN_CD           = HIPPASUS_VENN_CD;
  const VENN_DURATION     = HIPPASUS_VENN_DURATION;
  const VENN_RADIUS       = HIPPASUS_VENN_RADIUS;
  const VENN_CENTER_DIST  = HIPPASUS_VENN_CENTER_DIST;
  const VENN_INT_DMG_MULT = HIPPASUS_VENN_INTERSECTION_DMG_MULT;
  const VENN_INT_SLOW     = HIPPASUS_VENN_INTERSECTION_SLOW;
  const VENN_SINGLE_SLOW  = HIPPASUS_VENN_SINGLE_SLOW;

  const CONV_MAX_STACKS   = HIPPASUS_CONVERGENCE_MAX_STACKS;
  const CONV_PER_STACK    = HIPPASUS_CONVERGENCE_PER_STACK;
  const CONV_RESET_WINDOW = HIPPASUS_CONVERGENCE_RESET_WINDOW;

  const ZENO_WINDOW        = HIPPASUS_ZENO_WINDOW;
  const ZENO_DOMAIN_MULT   = HIPPASUS_ZENO_WINDOW_DOMAIN_MULT;
  const ZENO_MAX_CHAIN     = HIPPASUS_ZENO_MAX_CHAIN;

  const FIB_SEQUENCE = [1, 1, 2, 3, 5, 8]; // F(1)..F(6)

  // ══════════════════════════════════════════════════════════
  // 全域存取工具（與 sakura.js 相同）
  // ══════════════════════════════════════════════════════════
  function getRoot() {
    try { return (typeof state !== 'undefined' && state) ? state : null; } catch (_) { return null; }
  }
  function getCanvas() {
    try { return (typeof canvas !== 'undefined' && canvas) ? canvas : document.getElementById('arena'); } catch (_) { return null; }
  }
  function getW() {
    try { return (typeof W !== 'undefined' && W > 0) ? W : (getCanvas()?.width || 350); } catch (_) { return 350; }
  }
  function getH() {
    try { return (typeof H !== 'undefined' && H > 0) ? H : (getCanvas()?.height || 350); } catch (_) { return 350; }
  }
  function getWall() {
    try { return (typeof WALL !== 'undefined') ? WALL : 1; } catch (_) { return 1; }
  }
  function getRadius(b) {
    const r = Number(b && b.r);
    if (Number.isFinite(r) && r > 0) return r;
    try { return (typeof RADIUS !== 'undefined') ? RADIUS : 25; } catch (_) { return 25; }
  }
  function getAllTargets() {
    try { if (typeof getAllCombatTargets === 'function') return getAllCombatTargets(); } catch (_) {}
    const r = getRoot();
    return (r && r.balls) || [];
  }
  function getNearestEnemyTo(x, y, excludePlayer) {
    let best = null, bestD = Infinity;
    for (const t of getAllTargets()) {
      if (!t || t.hp <= 0) continue;
      if ((t.player ?? t.ownerPlayer ?? t.owner) === excludePlayer) continue;
      if (t.ewCamouflaged) continue;
      const d = (t.x - x) * (t.x - x) + (t.y - y) * (t.y - y);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }
  function applyDmg(target, dmg, options) {
    try { if (typeof dealDamage === 'function') { dealDamage(target, dmg, options || {}); return; } } catch (_) {}
    if (target && Number.isFinite(target.hp)) target.hp = Math.max(0, target.hp - dmg);
  }
  function applyStatusSafe(target, effect) {
    try { if (typeof applyStatus === 'function') { applyStatus(target, effect); return; } } catch (_) {}
    if (effect.id === 'slow') {
      target.curseSlowTimer = Math.max(target.curseSlowTimer || 0, effect.duration);
      target.curseSlowFactor = effect.strength;
    }
  }
  function playHit(type) {
    try { if (typeof playHitSound === 'function') playHitSound(type); } catch (_) {}
  }
  function pushFlash(x, y, r, color, t) {
    const root = getRoot();
    if (!root || !root.hitFlashes) return;
    root.hitFlashes.push({ x, y, r, alpha: 1, color, t });
  }
  function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    const cx = x1 + dx * t, cy = y1 + dy * t;
    return Math.hypot(px - cx, py - cy);
  }
  function applyContinuousSlow(target, duration, strength, source) {
    if (!target || target.hp <= 0) return;
    let remaining = 0;
    try {
      if (typeof getStatusEffect === 'function') {
        const eff = getStatusEffect(target, 'slow');
        if (eff && Number.isFinite(eff.remaining)) remaining = eff.remaining;
      }
    } catch (_) {}
    if (!remaining && target.curseSlowTimer > 0) remaining = target.curseSlowTimer;
    if (remaining >= duration * 0.5) return;
    applyStatusSafe(target, { id: 'slow', duration, strength, source, stackMode: 'refreshMax' });
  }

  function isFrozen(b, root) {
    if (!b) return true;
    if (root && root.dioWorldGlobalActive && root.dioWorldCaster !== b) return true;
    if (b.obitoInSpace) return true;
    if (b.pucciDiscFrozen) return true;
    if (b.cooldownFreezeTimer > 0) return true;
    if (b.arenaFrozen > 0) return true;
    try { if (typeof hasStatusEffect === 'function' && hasStatusEffect(b, 'cooldownFreeze')) return true; } catch (_) {}
    return false;
  }

  // ══════════════════════════════════════════════════════════
  // 文氏圖領域（供 venn_field 與芝諾悖論的窗口加成共用）
  // ══════════════════════════════════════════════════════════
  function findOwnVennZone(root, player) {
    if (!root || !root.hippasusVennZones) return null;
    return root.hippasusVennZones.find(z => z.owner === player);
  }
  // 0 = 兩圓之外；1 = 只在單圓內；2 = 在交集區
  function vennContainment(zone, x, y) {
    if (!zone) return 0;
    const d1 = Math.hypot(x - zone.x1, y - zone.y1);
    const d2 = Math.hypot(x - zone.x2, y - zone.y2);
    const in1 = d1 <= zone.radius;
    const in2 = d2 <= zone.radius;
    if (in1 && in2) return 2;
    if (in1 || in2) return 1;
    return 0;
  }
  function isInOwnVennZone(b) {
    const root = getRoot();
    const zone = findOwnVennZone(root, b.player);
    if (!zone) return false;
    return vennContainment(zone, b.x, b.y) > 0;
  }
  function isTargetInOwnVennIntersection(b, target) {
    const root = getRoot();
    const zone = findOwnVennZone(root, b.player);
    if (!zone) return false;
    return vennContainment(zone, target.x, target.y) === 2;
  }

  // ══════════════════════════════════════════════════════════
  // 被動一「極限收斂」／輸出傷害統一入口
  // ══════════════════════════════════════════════════════════
  function hippasusOutDamage(b, target, base) {
    let dmg = base;
    const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
    dmg *= 1 + stacks * CONV_PER_STACK;
    if (isTargetInOwnVennIntersection(b, target)) dmg *= VENN_INT_DMG_MULT;
    return dmg;
  }
  function onHippasusHit(b) {
    b.hippasusConvergenceStacks = Math.min(CONV_MAX_STACKS, (b.hippasusConvergenceStacks || 0) + 1);
    b.hippasusConvergenceResetTimer = CONV_RESET_WINDOW;
  }

  // ══════════════════════════════════════════════════════════
  // 被動二「芝諾悖論」：受擊傷害遞減鏈
  // ══════════════════════════════════════════════════════════
  function installZenoShield(b) {
    if (b._zenoInstalled) return;
    b._zenoInstalled = true;

    let realHp = Number(b.hp) || 0;

    Object.defineProperty(b, 'hp', {
      configurable: true,
      enumerable: true,
      get() { return realHp; },
      set(v) {
        if (b._zenoSkipOnce) { b._zenoSkipOnce = false; realHp = Number(v) || 0; return; }
        if (b.opmExecuted) { realHp = Number(v) || 0; return; }

        const nv = Number(v);
        if (!Number.isFinite(nv) || nv >= realHp) {
          realHp = Number.isFinite(nv) ? nv : realHp;
          return;
        }

        const delta = realHp - nv;
        const inWindow = (b.hippasusZenoTimer || 0) > 0;
        let chain = inWindow ? Math.min(ZENO_MAX_CHAIN, (b.hippasusZenoChain || 0) + 1) : 0;
        b.hippasusZenoChain = chain;

        const windowDur = ZENO_WINDOW * (isInOwnVennZone(b) ? ZENO_DOMAIN_MULT : 1);
        b.hippasusZenoTimer = windowDur;

        const mult = chain > 0 ? Math.pow(0.5, chain) : 1;
        const reducedDelta = delta * mult;
        realHp = Math.max(0, realHp - reducedDelta);

        if (chain > 0) {
          const root = getRoot();
          if (root) {
            if (!root.hippasusZenoTexts) root.hippasusZenoTexts = [];
            const labels = ['½', '¼', '⅛'];
            root.hippasusZenoTexts.push({
              x: b.x, y: b.y - getRadius(b) - 6,
              text: labels[Math.min(chain, labels.length) - 1],
              life: 0.7, maxLife: 0.7,
            });
            if (root.hitFlashes) root.hitFlashes.push({ x: b.x, y: b.y, r: 20, alpha: 0.8, color: '#9ad1ff', t: 0.22 });
          }
        }
      }
    });

    b._zenoSkipOnce = true;
    b.hp = realHp;
  }

  // ══════════════════════════════════════════════════════════
  // 狀態初始化
  // ══════════════════════════════════════════════════════════
  function ensureState(b) {
    if (b._hippasusInit) return;
    b._hippasusInit = true;

    // 自訂血量上限（900，低於標準 1000）
    b.customMaxHp = MAX_HP;
    b.hp = MAX_HP;

    b.hippasusCosTimer = 0;

    b.hippasusSqrt2Timer = 0;
    b.hippasusSqrt2Phase = 'idle';
    b.hippasusSqrt2PhaseTimer = 0;
    b.hippasusDashing = false;

    b.hippasusFuseTimer = 0;
    b.hippasusFuseLayers = 0;

    b.hippasusFibTimer = 0;
    b.hippasusFibUseIndex = 0;
    b.hippasusFibQueue = null;

    b.hippasusVennTimer = 0;

    b.hippasusConvergenceStacks = 0;
    b.hippasusConvergenceResetTimer = 0;

    b.hippasusZenoChain = 0;
    b.hippasusZenoTimer = 0;
  }

  // ══════════════════════════════════════════════════════════
  // 普攻「餘弦波」cos_wave
  // ══════════════════════════════════════════════════════════
  function fireCosWave(b, enemy, root) {
    const angle = Math.atan2(enemy.y - b.y, enemy.x - b.x);
    const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
    const amp = COS_AMP * (1 + stacks / CONV_MAX_STACKS); // 被收斂層數放大擺幅
    if (!root.hippasusCosWaves) root.hippasusCosWaves = [];
    root.hippasusCosWaves.push({
      owner: b.player, ownerBall: b,
      x0: b.x, y0: b.y, angle,
      dist: 0, speed: COS_SPEED, maxDist: COS_RANGE,
      amp, omega: COS_OMEGA, dmg: COS_DMG,
      hit: false, age: 0,
    });
    pushFlash(b.x, b.y, 14, '#ffe28b', 0.18);
  }

  function updateCosWaves(dt, root) {
    if (!root.hippasusCosWaves) return;
    const arr = root.hippasusCosWaves;
    for (let i = arr.length - 1; i >= 0; i--) {
      const w = arr[i];
      if (w.hit) { arr.splice(i, 1); continue; }
      w.age += dt;
      w.dist += w.speed * dt;
      if (w.dist >= w.maxDist) { arr.splice(i, 1); continue; }
      const fx = w.x0 + Math.cos(w.angle) * w.dist;
      const fy = w.y0 + Math.sin(w.angle) * w.dist;
      const perp = w.amp * Math.sin(w.omega * w.age);
      const px = fx - Math.sin(w.angle) * perp;
      const py = fy + Math.cos(w.angle) * perp;
      w.px = px; w.py = py; // 給繪製用
      const wall = getWall(), W = getW(), H = getH();
      if (px < wall || px > W - wall || py < wall || py > H - wall) { arr.splice(i, 1); continue; }
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === w.owner) continue;
        if (Math.hypot(foe.x - px, foe.y - py) <= getRadius(foe) + 7) {
          const owner = w.ownerBall;
          const dmg = hippasusOutDamage(owner, foe, w.dmg);
          applyDmg(foe, dmg, { attackerPlayer: w.owner, attackerBall: owner });
          onHippasusHit(owner);
          pushFlash(px, py, 16, '#ffe28b', 0.22);
          playHit('knife');
          w.hit = true;
          break;
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 技能一「根號二衝擊」sqrt2_impact（L 形路徑）
  // ══════════════════════════════════════════════════════════
  function updateSqrt2(b, dt, root) {
    if (b.hippasusSqrt2Phase === 'idle') {
      b.hippasusDashing = false;
      if (b.hippasusSqrt2Timer > 0) { b.hippasusSqrt2Timer -= dt; return; }
      const enemy = getNearestEnemyTo(b.x, b.y, b.player);
      if (!enemy) return;
      if (Math.hypot(enemy.x - b.x, enemy.y - b.y) > SQRT2_MAX_RANGE) return;

      b.hippasusSqrt2Timer = SQRT2_CD;
      b.hippasusSqrt2Phase = 'horizontal';
      b.hippasusSqrt2PhaseTimer = 0;
      b.hippasusDashing = true;
      b.hippasusSqrt2StartX = b.x;
      b.hippasusSqrt2StartY = b.y;
      b.hippasusSqrt2HTargetX = enemy.x;
      b.hippasusSqrt2HasGrazed = false;
      b.hippasusSqrt2Target = enemy;
      b.hippasusSqrt2CornerX = enemy.x;
      b.hippasusSqrt2CornerY = b.y;
      b.hippasusSqrt2VisualTimer = 0;
      pushFlash(b.x, b.y, 24, '#ffd54a', 0.22);
      return;
    }

    if (b.hippasusSqrt2Phase === 'horizontal') {
      b.hippasusSqrt2PhaseTimer += dt;
      const t = Math.min(1, b.hippasusSqrt2PhaseTimer / SQRT2_H_TIME);
      const prevX = b.x;
      const nx = b.hippasusSqrt2StartX + (b.hippasusSqrt2HTargetX - b.hippasusSqrt2StartX) * t;

      if (!b.hippasusSqrt2HasGrazed) {
        for (const foe of getAllTargets()) {
          if (!foe || foe.hp <= 0) continue;
          if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === b.player) continue;
          const dist = pointToSegmentDistance(foe.x, foe.y, prevX, b.y, nx, b.y);
          if (dist < getRadius(foe) + 10) {
            b.hippasusSqrt2HasGrazed = true;
            const dmg = hippasusOutDamage(b, foe, SQRT2_GRAZE_DMG);
            applyDmg(foe, dmg, { attackerPlayer: b.player, attackerBall: b });
            onHippasusHit(b);
            pushFlash(foe.x, foe.y, 18, '#ffd54a', 0.2);
            playHit('knife');
          }
        }
      }
      b.x = nx;

      if (t >= 1) {
        b.hippasusSqrt2Phase = 'vertical';
        b.hippasusSqrt2PhaseTimer = 0;
        b.hippasusSqrt2CornerX = b.x;
        b.hippasusSqrt2CornerY = b.y;
        const tgt = (b.hippasusSqrt2Target && b.hippasusSqrt2Target.hp > 0)
          ? b.hippasusSqrt2Target
          : getNearestEnemyTo(b.x, b.y, b.player);
        b.hippasusSqrt2VTargetY = tgt ? tgt.y : b.y;
        b.hippasusSqrt2VTarget = tgt || null;
        b.hippasusSqrt2HasImpacted = false;
        pushFlash(b.x, b.y, 20, '#fff2c0', 0.2);
      }
      return;
    }

    if (b.hippasusSqrt2Phase === 'vertical') {
      const targetY = b.hippasusSqrt2VTargetY ?? b.y;
      const dir = Math.sign(targetY - b.y) || 1;
      const step = SQRT2_V_SPEED * dt;
      let ny = b.y + dir * step;
      const overshoot = (dir > 0 && ny >= targetY) || (dir < 0 && ny <= targetY);
      if (overshoot) ny = targetY;

      if (!b.hippasusSqrt2HasImpacted) {
        for (const foe of getAllTargets()) {
          if (!foe || foe.hp <= 0) continue;
          if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === b.player) continue;
          const dist = pointToSegmentDistance(foe.x, foe.y, b.x, b.y, b.x, ny);
          if (dist < getRadius(foe) + getRadius(b) * 0.6) {
            b.hippasusSqrt2HasImpacted = true;
            const dmg = hippasusOutDamage(b, foe, SQRT2_IMPACT_DMG);
            applyDmg(foe, dmg, { attackerPlayer: b.player, attackerBall: b });
            onHippasusHit(b);
            foe.hippasusSqrt2MarkTimer = SQRT2_MARK_DUR;
            pushFlash(foe.x, foe.y, 34, '#fff2c0', 0.4);
            playHit('impact');
          }
        }
      }
      b.y = ny;

      const wall = getWall(), W = getW(), H = getH(), r = getRadius(b);
      if (b.x - r < wall) b.x = wall + r;
      if (b.x + r > W - wall) b.x = W - wall - r;
      if (b.y - r < wall) b.y = wall + r;
      if (b.y + r > H - wall) b.y = H - wall - r;

      if (overshoot || b.hippasusSqrt2HasImpacted) {
        b.hippasusSqrt2Phase = 'idle';
        b.hippasusDashing = false;
        b.hippasusSqrt2VisualTimer = 0.35; // L 形殘影短暫停留
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 技能二「cos / sin 疊合函數炮」fuse_wave ＋「×2」場上道具
  // ══════════════════════════════════════════════════════════
  function spawnFuseItem(root) {
    if (!root.hippasusFuseItems) root.hippasusFuseItems = [];
    const wall = getWall(), W = getW(), H = getH();
    const margin = 40;
    root.hippasusFuseItems.push({
      x: wall + margin + Math.random() * Math.max(1, W - wall * 2 - margin * 2),
      y: wall + margin + Math.random() * Math.max(1, H - wall * 2 - margin * 2),
      life: FUSE_ITEM_LIFE, maxLife: FUSE_ITEM_LIFE,
    });
  }

  function updateFuseItems(dt, root) {
    if (!root.hippasusFuseItems) root.hippasusFuseItems = [];
    root.hippasusFuseItemSpawnTimer = (root.hippasusFuseItemSpawnTimer ?? 0) - dt;
    if (root.hippasusFuseItemSpawnTimer <= 0 && root.hippasusFuseItems.length < FUSE_ITEM_MAX) {
      root.hippasusFuseItemSpawnTimer = FUSE_ITEM_SPAWN;
      spawnFuseItem(root);
    }
    const arr = root.hippasusFuseItems;
    for (let i = arr.length - 1; i >= 0; i--) {
      const it = arr[i];
      it.life -= dt;
      if (it.life <= 0) { arr.splice(i, 1); continue; }
      for (const b of (root.balls || [])) {
        if (!b || b.hp <= 0 || !b.char || b.char.type !== TYPE) continue;
        if (b.hippasusFuseLayers >= FUSE_MAX_LAYERS) continue;
        if (Math.hypot(b.x - it.x, b.y - it.y) <= FUSE_PICKUP_R + getRadius(b)) {
          b.hippasusFuseLayers = Math.min(FUSE_MAX_LAYERS, b.hippasusFuseLayers + 1);
          arr.splice(i, 1);
          pushFlash(b.x, b.y, 26, '#8fd6ff', 0.3);
          break;
        }
      }
    }
  }

  function fireFuseWave(b, enemy, root) {
    const layers = b.hippasusFuseLayers || 0;
    const dmg = FUSE_BASE_DMG * Math.pow(FUSE_LAYER_MULT, layers);
    const omega = FUSE_OMEGA_BASE * Math.pow(2, layers);
    const halfWidth = FUSE_HALFW_BASE + layers * FUSE_HALFW_LAYER;
    const angle = Math.atan2(enemy.y - b.y, enemy.x - b.x);
    if (!root.hippasusFuseWaves) root.hippasusFuseWaves = [];
    root.hippasusFuseWaves.push({
      owner: b.player, ownerBall: b,
      x0: b.x, y0: b.y, angle,
      dist: 0, speed: FUSE_SPEED, maxDist: FUSE_RANGE,
      omega, halfWidth, dmg, layers,
      hitSet: new Set(), age: 0,
    });
    b.hippasusFuseLayers = 0;
    pushFlash(b.x, b.y, 40 + layers * 10, '#aee9ff', 0.4);
  }

  function updateFuseWaves(dt, root) {
    if (!root.hippasusFuseWaves) return;
    const arr = root.hippasusFuseWaves;
    for (let i = arr.length - 1; i >= 0; i--) {
      const w = arr[i];
      w.age += dt;
      w.dist += w.speed * dt;
      if (w.dist >= w.maxDist) { arr.splice(i, 1); continue; }
      const t = w.dist / w.speed;
      const fx = w.x0 + Math.cos(w.angle) * w.dist;
      const fy = w.y0 + Math.sin(w.angle) * w.dist;
      const perp = 14 * Math.sin(w.omega * t) + 10 * Math.cos(w.omega * t);
      const px = fx - Math.sin(w.angle) * perp;
      const py = fy + Math.cos(w.angle) * perp;
      w.px = px; w.py = py;
      const wall = getWall(), W = getW(), H = getH();
      if (px < wall || px > W - wall || py < wall || py > H - wall) { arr.splice(i, 1); continue; }
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === w.owner) continue;
        if (w.hitSet.has(foe)) continue;
        if (Math.hypot(foe.x - px, foe.y - py) <= getRadius(foe) + w.halfWidth) {
          w.hitSet.add(foe);
          const owner = w.ownerBall;
          const dmg = hippasusOutDamage(owner, foe, w.dmg);
          applyDmg(foe, dmg, { attackerPlayer: w.owner, attackerBall: owner });
          onHippasusHit(owner);
          pushFlash(px, py, 24, '#aee9ff', 0.28);
          playHit('impact');
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 技能三「費氏數列追蹤彈」fibonacci_seek
  // ══════════════════════════════════════════════════════════
  function startFibQueue(b) {
    const idx = Math.min(FIB_MAX_USE_INDEX - 1, b.hippasusFibUseIndex || 0);
    const count = FIB_SEQUENCE[idx];
    b.hippasusFibQueue = { remaining: count, timer: 0 };
    b.hippasusFibUseIndex = (b.hippasusFibUseIndex || 0) + 1;
    if (b.hippasusFibUseIndex >= FIB_MAX_USE_INDEX) b.hippasusFibUseIndex = 0;
  }

  function spawnFibBullet(b, root, spiralIndex) {
    const enemy = getNearestEnemyTo(b.x, b.y, b.player);
    const baseAngle = enemy
      ? Math.atan2(enemy.y - b.y, enemy.x - b.x)
      : Math.random() * Math.PI * 2;
    const spiralSpread = spiralIndex * 0.35; // 螺旋排序發射角度
    const angle = baseAngle + spiralSpread;
    if (!root.hippasusFibBullets) root.hippasusFibBullets = [];
    root.hippasusFibBullets.push({
      owner: b.player, ownerBall: b,
      x: b.x, y: b.y,
      vx: Math.cos(angle) * FIB_SPEED, vy: Math.sin(angle) * FIB_SPEED,
      target: enemy || null,
      life: FIB_BULLET_LIFE, age: 0,
    });
  }

  function updateFibQueue(b, dt, root) {
    const q = b.hippasusFibQueue;
    if (!q) return;
    q.timer -= dt;
    if (q.timer <= 0) {
      q.timer += FIB_STAGGER;
      const total = FIB_SEQUENCE[Math.max(0, (b.hippasusFibUseIndex || 1) - 1)] || 1;
      spawnFibBullet(b, root, total - q.remaining);
      q.remaining -= 1;
      if (q.remaining <= 0) b.hippasusFibQueue = null;
    }
  }

  function updateFibBullets(dt, root) {
    if (!root.hippasusFibBullets) return;
    const arr = root.hippasusFibBullets;
    const wall = getWall(), W = getW(), H = getH();
    for (let i = arr.length - 1; i >= 0; i--) {
      const bullet = arr[i];
      bullet.age += dt;
      if (bullet.age >= bullet.life) { arr.splice(i, 1); continue; }
      if (!bullet.target || bullet.target.hp <= 0) {
        bullet.target = getNearestEnemyTo(bullet.x, bullet.y, bullet.owner);
      }
      if (bullet.target) {
        const desired = Math.atan2(bullet.target.y - bullet.y, bullet.target.x - bullet.x);
        const current = Math.atan2(bullet.vy, bullet.vx);
        let diff = desired - current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = FIB_TURN_RATE * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
        const newAngle = current + turn;
        bullet.vx = Math.cos(newAngle) * FIB_SPEED;
        bullet.vy = Math.sin(newAngle) * FIB_SPEED;
      }
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.x < wall || bullet.x > W - wall || bullet.y < wall || bullet.y > H - wall) {
        arr.splice(i, 1); continue;
      }
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === bullet.owner) continue;
        if (Math.hypot(foe.x - bullet.x, foe.y - bullet.y) <= getRadius(foe) + FIB_BULLET_R) {
          const owner = bullet.ownerBall;
          const dmg = hippasusOutDamage(owner, foe, FIB_DMG);
          applyDmg(foe, dmg, { attackerPlayer: bullet.owner, attackerBall: owner });
          onHippasusHit(owner);
          pushFlash(bullet.x, bullet.y, 12, '#ffd54a', 0.18);
          playHit('knife');
          arr.splice(i, 1);
          break;
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 大招「數學領域 · 文氏圖交集」venn_field
  // ══════════════════════════════════════════════════════════
  function castVennField(b, root) {
    const enemy = getNearestEnemyTo(b.x, b.y, b.player);
    let angle = 0;
    let midX = b.x, midY = b.y;
    if (enemy) {
      angle = Math.atan2(enemy.y - b.y, enemy.x - b.x);
      midX = (b.x + enemy.x) / 2;
      midY = (b.y + enemy.y) / 2;
    }
    const half = VENN_CENTER_DIST / 2;
    const x1 = midX - Math.cos(angle) * half;
    const y1 = midY - Math.sin(angle) * half;
    const x2 = midX + Math.cos(angle) * half;
    const y2 = midY + Math.sin(angle) * half;

    if (!root.hippasusVennZones) root.hippasusVennZones = [];
    // 同一玩家只保留一個領域
    root.hippasusVennZones = root.hippasusVennZones.filter(z => z.owner !== b.player);
    root.hippasusVennZones.push({
      owner: b.player, ownerBall: b,
      x1, y1, x2, y2, radius: VENN_RADIUS,
      life: VENN_DURATION, maxLife: VENN_DURATION,
    });
    pushFlash(midX, midY, VENN_RADIUS + half, '#ffd54a', 0.5);
  }

  function updateVennZones(dt, root) {
    if (!root.hippasusVennZones) return;
    const arr = root.hippasusVennZones;
    for (let i = arr.length - 1; i >= 0; i--) {
      const z = arr[i];
      z.life -= dt;
      if (z.life <= 0) { arr.splice(i, 1); continue; }
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === z.owner) continue;
        const containment = vennContainment(z, foe.x, foe.y);
        if (containment === 2) {
          applyContinuousSlow(foe, 0.35, 1 - VENN_INT_SLOW, 'hippasus_venn_intersection');
        } else if (containment === 1) {
          applyContinuousSlow(foe, 0.35, 1 - VENN_SINGLE_SLOW, 'hippasus_venn_single');
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 主要邏輯（每顆希帕索斯球每幀呼叫一次）
  // ══════════════════════════════════════════════════════════
  function updateHippasusLogic(b, dt, root) {
    if (isFrozen(b, root)) return;

    // 被動一：收斂層數歸零判定
    if (b.hippasusConvergenceResetTimer > 0) {
      b.hippasusConvergenceResetTimer -= dt;
      if (b.hippasusConvergenceResetTimer <= 0) {
        b.hippasusConvergenceResetTimer = 0;
        b.hippasusConvergenceStacks = 0;
      }
    }
    // 被動二：芝諾窗口倒數
    if (b.hippasusZenoTimer > 0) {
      b.hippasusZenoTimer -= dt;
      if (b.hippasusZenoTimer <= 0) {
        b.hippasusZenoTimer = 0;
        b.hippasusZenoChain = 0;
      }
    }

    // L 形衝刺中：移動與命中都在 updateSqrt2 內處理，暫停其他出手判定
    if (b.hippasusSqrt2Phase !== 'idle') {
      updateSqrt2(b, dt, root);
      return;
    }
    updateSqrt2(b, dt, root); // phase === 'idle'：檢查是否可以發動

    const enemy = getNearestEnemyTo(b.x, b.y, b.player);

    // 普攻「餘弦波」
    if (b.hippasusCosTimer > 0) b.hippasusCosTimer -= dt;
    if (enemy && b.hippasusCosTimer <= 0 && Math.hypot(enemy.x - b.x, enemy.y - b.y) <= COS_RANGE) {
      b.hippasusCosTimer = COS_INTERVAL;
      fireCosWave(b, enemy, root);
    }

    // 技能二：疊合函數炮
    if (b.hippasusFuseTimer > 0) b.hippasusFuseTimer -= dt;
    if (enemy && b.hippasusFuseTimer <= 0) {
      b.hippasusFuseTimer = FUSE_CD;
      fireFuseWave(b, enemy, root);
    }

    // 技能三：費氏數列追蹤彈
    if (b.hippasusFibTimer > 0) b.hippasusFibTimer -= dt;
    if (enemy && b.hippasusFibTimer <= 0 && !b.hippasusFibQueue) {
      b.hippasusFibTimer = FIB_CD;
      startFibQueue(b);
    }
    updateFibQueue(b, dt, root);

    // 大招：文氏圖交集
    if (b.hippasusVennTimer > 0) b.hippasusVennTimer -= dt;
    if (enemy && b.hippasusVennTimer <= 0) {
      b.hippasusVennTimer = VENN_CD;
      castVennField(b, root);
    }
  }

  // ══════════════════════════════════════════════════════════
  // Overlay canvas（比照 sakura.js）
  // ══════════════════════════════════════════════════════════
  const ov = { canvas: null, ctx: null, lastRoot: null, lastTime: 0 };

  function setupOverlay() {
    if (ov.canvas && document.body.contains(ov.canvas)) return;
    const c = document.createElement('canvas');
    c.id = 'hippasus-overlay';
    c.style.cssText = 'position:fixed;pointer-events:none;z-index:19;display:none;';
    document.body.appendChild(c);
    ov.canvas = c;
    ov.ctx = c.getContext('2d');
  }

  function syncOverlay(active) {
    setupOverlay();
    const arena = getCanvas();
    if (!arena || !ov.canvas) return;
    const rect = arena.getBoundingClientRect();
    const W = getW(), H = getH();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    ov.canvas.width = Math.max(1, Math.round(W * dpr));
    ov.canvas.height = Math.max(1, Math.round(H * dpr));
    ov.canvas.style.left = rect.left + 'px';
    ov.canvas.style.top = rect.top + 'px';
    ov.canvas.style.width = rect.width + 'px';
    ov.canvas.style.height = rect.height + 'px';
    ov.canvas.style.display = active ? 'block' : 'none';
  }

  // ── 繪製：餘弦波彈道（金色拖尾） ──
  function drawCosWaves(c, elapsed, root) {
    if (!root.hippasusCosWaves) return;
    for (const w of root.hippasusCosWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const grad = c.createRadialGradient(w.px, w.py, 0, w.px, w.py, 9);
      grad.addColorStop(0, 'rgba(255,245,210,0.95)');
      grad.addColorStop(0.5, 'rgba(255,213,74,0.7)');
      grad.addColorStop(1, 'rgba(255,213,74,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(w.px, w.py, 7, 0, Math.PI * 2); c.fill();
      // 殘影：沿途取樣幾個較舊的點
      c.globalAlpha = 0.5;
      const steps = 5;
      for (let k = 1; k <= steps; k++) {
        const backDist = w.dist - k * 10;
        if (backDist <= 0) break;
        const t = backDist / w.speed;
        const fx = w.x0 + Math.cos(w.angle) * backDist;
        const fy = w.y0 + Math.sin(w.angle) * backDist;
        const perp = w.amp * Math.sin(w.omega * t);
        const px = fx - Math.sin(w.angle) * perp;
        const py = fy + Math.cos(w.angle) * perp;
        c.globalAlpha = 0.45 * (1 - k / steps);
        c.fillStyle = '#ffe28b';
        c.beginPath(); c.arc(px, py, 3.5, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  }

  // ── 繪製：根號二衝擊 L 形路徑 ──
  function drawSqrt2(c, b) {
    const phase = b.hippasusSqrt2Phase;
    const hasVisual = phase !== 'idle' || (b.hippasusSqrt2VisualTimer || 0) > 0;
    if (!hasVisual) return;
    if (phase === 'idle' && b.hippasusSqrt2VisualTimer > 0) {
      // 殘留的殘影淡出，不再更新 VisualTimer 之外的邏輯
    }
    const sx = b.hippasusSqrt2StartX, sy = b.hippasusSqrt2StartY;
    const cx = b.hippasusSqrt2CornerX, cy = b.hippasusSqrt2CornerY;
    if (sx == null || cx == null) return;
    c.save();
    c.strokeStyle = 'rgba(255,213,74,0.85)';
    c.lineWidth = 2.4;
    c.setLineDash([]);
    // 橫段
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(cx, cy);
    c.stroke();
    // 直段（只有進入或走完直段才畫）
    if (phase === 'vertical' || phase === 'idle') {
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    // 斜邊（虛線，√2 的意象）
    c.strokeStyle = 'rgba(255,245,210,0.55)';
    c.lineWidth = 1.4;
    c.setLineDash([6, 5]);
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  // ── 繪製：疊合函數炮雙螺旋波紋 ──
  function drawFuseWaves(c, root) {
    if (!root.hippasusFuseWaves) return;
    for (const w of root.hippasusFuseWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const grad = c.createRadialGradient(w.px, w.py, 0, w.px, w.py, w.halfWidth + 6);
      grad.addColorStop(0, 'rgba(230,250,255,0.9)');
      grad.addColorStop(0.5, 'rgba(142,214,255,0.55)');
      grad.addColorStop(1, 'rgba(142,214,255,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(w.px, w.py, w.halfWidth, 0, Math.PI * 2); c.fill();
      // 雙頻殘影
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const backDist = w.dist - k * 12;
        if (backDist <= 0) break;
        const t = backDist / w.speed;
        const fx = w.x0 + Math.cos(w.angle) * backDist;
        const fy = w.y0 + Math.sin(w.angle) * backDist;
        const perp = 14 * Math.sin(w.omega * t) + 10 * Math.cos(w.omega * t);
        const px = fx - Math.sin(w.angle) * perp;
        const py = fy + Math.cos(w.angle) * perp;
        c.globalAlpha = 0.4 * (1 - k / steps);
        c.fillStyle = k % 2 ? '#bdf0ff' : '#ffffff';
        c.beginPath(); c.arc(px, py, 3, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  }

  // ── 繪製：場上「×2」道具 ──
  function drawFuseItems(c, elapsed, root) {
    if (!root.hippasusFuseItems) return;
    for (const it of root.hippasusFuseItems) {
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 5);
      c.save();
      c.translate(it.x, it.y);
      c.rotate(elapsed * 1.2);
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = `rgba(142,214,255,${0.25 + pulse * 0.15})`;
      c.beginPath(); c.arc(0, 0, 16, 0, Math.PI * 2); c.fill();
      c.restore();
      c.save();
      c.font = 'bold 13px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#eaf9ff';
      c.shadowColor = '#8ed6ff'; c.shadowBlur = 6;
      c.fillText('×2', it.x, it.y);
      c.restore();
    }
  }

  // ── 繪製：費氏數列追蹤彈 ──
  function drawFibBullets(c, root) {
    if (!root.hippasusFibBullets) return;
    for (const bullet of root.hippasusFibBullets) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const grad = c.createRadialGradient(bullet.x, bullet.y, 0, bullet.x, bullet.y, FIB_BULLET_R + 4);
      grad.addColorStop(0, 'rgba(255,245,210,0.95)');
      grad.addColorStop(0.6, 'rgba(255,213,74,0.7)');
      grad.addColorStop(1, 'rgba(255,213,74,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(bullet.x, bullet.y, FIB_BULLET_R + 2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  // ── 繪製：文氏圖領域 ──
  function drawVennZones(c, elapsed, root) {
    if (!root.hippasusVennZones) return;
    for (const z of root.hippasusVennZones) {
      const fade = Math.min(1, z.life / 0.6);
      const pulse = 0.5 + 0.2 * Math.sin(elapsed * 3);
      c.save();
      c.strokeStyle = `rgba(255,213,74,${0.6 * fade})`;
      c.lineWidth = 2;
      c.setLineDash([9, 6]);
      c.beginPath(); c.arc(z.x1, z.y1, z.radius, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(z.x2, z.y2, z.radius, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);

      // 交集區高亮（透過 clip 疊加兩個圓求交集視覺）
      c.save();
      c.beginPath(); c.arc(z.x1, z.y1, z.radius, 0, Math.PI * 2); c.clip();
      c.beginPath(); c.arc(z.x2, z.y2, z.radius, 0, Math.PI * 2);
      c.fillStyle = `rgba(255,236,160,${(0.22 + pulse * 0.08) * fade})`;
      c.fill();
      c.restore();
      c.restore();
    }
  }

  // ── 繪製：√2 印記（純視覺） ──
  function drawSqrt2Marks(c, elapsed, root) {
    for (const b of (root.balls || [])) {
      if (!b || b.hp <= 0 || !(b.hippasusSqrt2MarkTimer > 0)) continue;
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 7);
      c.save();
      c.translate(b.x, b.y - getRadius(b) - 14);
      c.font = 'bold 14px serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = `rgba(255,242,192,${0.8 * pulse})`;
      c.shadowColor = '#ffd54a'; c.shadowBlur = 8;
      c.fillText('√2', 0, 0);
      c.restore();
    }
  }

  // ── 繪製：收斂層數 / 芝諾飄字 ──
  function drawPassiveIndicators(c, elapsed, root) {
    for (const b of (root.balls || [])) {
      if (!b || b.hp <= 0 || !b.char || b.char.type !== TYPE) continue;
      const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
      if (stacks > 0) {
        c.save();
        c.font = 'bold 10px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'top';
        c.fillStyle = '#ffe28b';
        c.shadowColor = '#000'; c.shadowBlur = 2;
        c.fillText(`收斂 ${stacks}/${CONV_MAX_STACKS}`, b.x, b.y + getRadius(b) + 8);
        c.restore();
      }
    }
    if (root.hippasusZenoTexts) {
      for (let i = root.hippasusZenoTexts.length - 1; i >= 0; i--) {
        const txt = root.hippasusZenoTexts[i];
        txt.life -= 1 / 60;
        txt.y -= 0.4;
        if (txt.life <= 0) { root.hippasusZenoTexts.splice(i, 1); continue; }
        const alpha = Math.max(0, txt.life / txt.maxLife);
        c.save();
        c.font = 'bold 15px serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = `rgba(154,209,255,${alpha})`;
        c.shadowColor = '#9ad1ff'; c.shadowBlur = 6;
        c.fillText(txt.text, txt.x, txt.y);
        c.restore();
      }
    }
  }

  function drawAll(elapsed, active, root) {
    const c = ov.ctx;
    if (!c) return;
    const W = getW(), H = getH();
    const dpr = ov.canvas.width / Math.max(1, W);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (!active) return;

    drawVennZones(c, elapsed, root);
    drawFuseItems(c, elapsed, root);
    drawCosWaves(c, elapsed, root);
    drawFuseWaves(c, root);
    drawFibBullets(c, root);

    for (const b of (root.balls || [])) {
      if (!b || !b.char || b.char.type !== TYPE) continue;
      if (b.hp <= 0) continue;
      drawSqrt2(c, b);
    }

    drawSqrt2Marks(c, elapsed, root);
    drawPassiveIndicators(c, elapsed, root);
  }

  // ══════════════════════════════════════════════════════════
  // 主迴圈
  // ══════════════════════════════════════════════════════════
  function cleanupRoot(root) {
    if (!root) return;
    delete root.hippasusCosWaves;
    delete root.hippasusFuseWaves;
    delete root.hippasusFuseItems;
    delete root.hippasusFuseItemSpawnTimer;
    delete root.hippasusFibBullets;
    delete root.hippasusVennZones;
    delete root.hippasusZenoTexts;
  }

  function isBattleActive() {
    const gameScreen = document.getElementById('game-screen');
    if (!gameScreen) return false;
    if (window.getComputedStyle(gameScreen).display === 'none') return false;
    const overlay = document.getElementById('overlay');
    if (overlay && overlay.classList.contains('show')) return false;
    return true;
  }

  function frame(t) {
    const root = getRoot();

    if (root !== ov.lastRoot) {
      cleanupRoot(ov.lastRoot);
      ov.lastRoot = root;
    }

    if (!root || !Array.isArray(root.balls)) {
      syncOverlay(false);
      requestAnimationFrame(frame);
      return;
    }

    if (!isBattleActive()) {
      syncOverlay(false);
      ov.lastTime = t;
      requestAnimationFrame(frame);
      return;
    }

    const dt = Math.min(0.05, Math.max(0, (t - (ov.lastTime || t)) / 1000));
    ov.lastTime = t;

    const elapsed = root.elapsed || (t / 1000);

    const hippasuses = root.balls.filter(b => b && b.hp > 0 && b.char && b.char.type === TYPE);
    for (const b of hippasuses) {
      ensureState(b);
      installZenoShield(b);
      updateHippasusLogic(b, dt, root);
    }

    updateCosWaves(dt, root);
    updateFuseWaves(dt, root);
    updateFuseItems(dt, root);
    updateFibBullets(dt, root);
    updateVennZones(dt, root);

    // √2 印記倒數（掛在任何被命中的對象身上）
    for (const b of (root.balls || [])) {
      if (b && b.hippasusSqrt2MarkTimer > 0) {
        b.hippasusSqrt2MarkTimer -= dt;
        if (b.hippasusSqrt2MarkTimer < 0) b.hippasusSqrt2MarkTimer = 0;
      }
      if (b && b.hp <= 0 && b.char && b.char.type === TYPE) {
        // 死亡時清掉文氏圖領域，避免殘留
        if (root.hippasusVennZones) {
          root.hippasusVennZones = root.hippasusVennZones.filter(z => z.owner !== b.player);
        }
      }
      if (b && b._hippasusInit && (b.hippasusSqrt2VisualTimer || 0) > 0) {
        b.hippasusSqrt2VisualTimer -= dt;
      }
    }

    const active = hippasuses.length > 0
      || (root.hippasusCosWaves && root.hippasusCosWaves.length > 0)
      || (root.hippasusFuseWaves && root.hippasusFuseWaves.length > 0)
      || (root.hippasusFuseItems && root.hippasusFuseItems.length > 0)
      || (root.hippasusFibBullets && root.hippasusFibBullets.length > 0)
      || (root.hippasusVennZones && root.hippasusVennZones.length > 0);

    syncOverlay(active);
    drawAll(elapsed, active, root);

    requestAnimationFrame(frame);
  }

  function start() {
    setupOverlay();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
