/**
 * hippasus.js — 無理者 · 希帕索斯 √ 外部擴充模組（v2：特效強化、費氏數列修正、角色球圖示修正）
 *
 * 依賴：
 *   - character_constants.js 需提供 HIPPASUS_* 常數
 *   - character_roster.js 需提供 { id:'hippasus', type:'hippasus', emoji:'🧮', ... } 條目
 *     （角色球圖示是核心 render() 直接用 ch.emoji 當 fallbackEmoji 畫出來的，
 *      純數學符號「√」在部分字型下太細、容易被誤以為「沒有圖示」，所以改用「🧮」）
 *   - index.html 只需加入 <script src="js_main/hippasus.js"></script>
 *   - index.html 的核心移動迴圈已加入 `!(b.char.type === 'hippasus' && b.hippasusDashing)`
 *     這個條件，讓技能一「根號二衝擊」在橫 / 直段衝刺時可以暫時接管位置，不被 AI 自動移動覆蓋。
 *
 * v2 變更：
 *   1. 費氏追蹤彈：修正「螺旋排序」誤解為大角度散射的 bug，改為黃金角螺旋只決定「出生位置」，
 *      彈道從出生瞬間就直接鎖定敵人方向（真正的追蹤彈），並補上彗尾殘影。
 *   2. 全面強化特效：餘弦波彗星拖尾、根號二衝擊手繪感 L 形路徑＋直角記號、
 *      疊合函數炮雙螺旋波紋、文氏圖領域手繪虛線＋方格紋＋交集高亮、
 *      被動收斂改為環形量表、芝諾悖論飄字加震波。
 */
(function () {
  'use strict';

  const TYPE = 'hippasus';
  const GOLDEN_ANGLE = 2.399963229728653; // 137.5077640500378°，費氏螺旋排列用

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
  // 全域存取工具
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
  // ══════════════════════════════════════════════════════════
  // 大招「文氏圖交集」傷害增幅：掛在全域 dealDamage 上，
  // 讓站在交集區內的目標「不論傷害來源」都多吃 ×VENN_INT_DMG_MULT，
  // 而不是只有希帕索斯自己打出的傷害才會被放大。
  // ══════════════════════════════════════════════════════════
  let _hippasusDealDamagePatched = false;
  function installVennDamageHook() {
    if (_hippasusDealDamagePatched) return;
    if (typeof dealDamage !== 'function') return;
    _hippasusDealDamagePatched = true;
    const originalDealDamage = dealDamage;
    dealDamage = function (target, dmg, options) {
      try {
        const root = getRoot();
        if (root && root.hippasusVennZones && target && Number.isFinite(dmg)) {
          const targetPlayer = target.player ?? target.ownerPlayer ?? target.owner;
          for (const z of root.hippasusVennZones) {
            if (z.owner === targetPlayer) continue; // 不放大自己人站在自己領域裡的傷害
            if (vennContainment(z, target.x, target.y) === 2) {
              dmg = dmg * VENN_INT_DMG_MULT;
              break;
            }
          }
        }
      } catch (_) {}
      return originalDealDamage(target, dmg, options);
    };
  }

  // ══════════════════════════════════════════════════════════
  // 被動一「極限收斂」／輸出傷害統一入口
  // ══════════════════════════════════════════════════════════
  function hippasusOutDamage(b, target, base) {
    let dmg = base;
    const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
    dmg *= 1 + stacks * CONV_PER_STACK;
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
              life: 0.8, maxLife: 0.8, chain,
            });
            if (root.hitFlashes) root.hitFlashes.push({ x: b.x, y: b.y, r: 20 + chain * 6, alpha: 0.85, color: '#9ad1ff', t: 0.26 });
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
    b.hippasusCosTrail = [];

    b.hippasusSqrt2Timer = 0;
    b.hippasusSqrt2Phase = 'idle';
    b.hippasusSqrt2PhaseTimer = 0;
    b.hippasusDashing = false;
    b.hippasusSqrt2Afterimages = [];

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
      hit: false, age: 0, trail: [],
    });
    pushFlash(b.x, b.y, 14, '#ffe28b', 0.18);
    playHit('swing');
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
      w.px = px; w.py = py;
      w.trail.push({ x: px, y: py });
      if (w.trail.length > 14) w.trail.shift();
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
          pushFlash(px, py, 20, '#ffe28b', 0.26);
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
      b.hippasusSqrt2Afterimages = [];
      pushFlash(b.x, b.y, 24, '#ffd54a', 0.22);
      return;
    }

    if (b.hippasusSqrt2Phase === 'horizontal') {
      b.hippasusSqrt2PhaseTimer += dt;
      const t = Math.min(1, b.hippasusSqrt2PhaseTimer / SQRT2_H_TIME);
      const prevX = b.x;
      const nx = b.hippasusSqrt2StartX + (b.hippasusSqrt2HTargetX - b.hippasusSqrt2StartX) * t;

      b.hippasusSqrt2Afterimages.push({ x: prevX, y: b.y, life: 0.22, maxLife: 0.22 });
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
        pushFlash(b.x, b.y, 24, '#fff2c0', 0.24);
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

      b.hippasusSqrt2Afterimages.push({ x: b.x, y: b.y, life: 0.22, maxLife: 0.22 });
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
            pushFlash(foe.x, foe.y, 40, '#fff2c0', 0.45);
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
        b.hippasusSqrt2VisualTimer = 0.4; // L 形殘影短暫停留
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
    pushFlash(b.x, b.y, 44 + layers * 12, '#aee9ff', 0.45);
    playHit('impact');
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
      w.px = px; w.py = py; w.t = t; w.fx = fx; w.fy = fy;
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
          pushFlash(px, py, 30, '#aee9ff', 0.3);
          playHit('impact');
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 技能三「費氏數列追蹤彈」fibonacci_seek（v2：修正螺旋/追蹤邏輯）
  // ══════════════════════════════════════════════════════════
  function startFibQueue(b) {
    const idx = Math.min(FIB_MAX_USE_INDEX - 1, b.hippasusFibUseIndex || 0);
    const count = FIB_SEQUENCE[idx];
    b.hippasusFibQueue = { remaining: count, count, fired: 0, timer: 0 };
    b.hippasusFibUseIndex = (b.hippasusFibUseIndex || 0) + 1;
    if (b.hippasusFibUseIndex >= FIB_MAX_USE_INDEX) b.hippasusFibUseIndex = 0;
    pushFlash(b.x, b.y, 20, '#ffd54a', 0.2);
  }

  // spiralIndex：這顆彈是本輪第幾顆（0-based）；spiralTotal：本輪總數
  // 螺旋只用來排列「出生位置」，彈道從一開始就直接朝目標飛（真正的追蹤彈），
  // 不再用螺旋角度去決定飛行方向（舊版 bug：角度偏移過大導致彈道背對敵人）。
  function spawnFibBullet(b, root, spiralIndex, spiralTotal) {
    const enemy = getNearestEnemyTo(b.x, b.y, b.player);
    const spiralAngle = spiralIndex * GOLDEN_ANGLE;
    const spiralR = 6 * Math.sqrt(spiralIndex + 1);
    const spawnX = b.x + Math.cos(spiralAngle) * spiralR;
    const spawnY = b.y + Math.sin(spiralAngle) * spiralR;
    const baseAngle = enemy
      ? Math.atan2(enemy.y - spawnY, enemy.x - spawnX)
      : Math.random() * Math.PI * 2;
    if (!root.hippasusFibBullets) root.hippasusFibBullets = [];
    root.hippasusFibBullets.push({
      owner: b.player, ownerBall: b,
      x: spawnX, y: spawnY,
      vx: Math.cos(baseAngle) * FIB_SPEED, vy: Math.sin(baseAngle) * FIB_SPEED,
      target: enemy || null,
      life: FIB_BULLET_LIFE, age: 0,
      trail: [], spiralIndex, spiralTotal,
    });
    pushFlash(spawnX, spawnY, 8, '#fff2c0', 0.12);
  }

  function updateFibQueue(b, dt, root) {
    const q = b.hippasusFibQueue;
    if (!q) return;
    q.timer -= dt;
    if (q.timer <= 0) {
      q.timer += FIB_STAGGER;
      spawnFibBullet(b, root, q.fired, q.count);
      q.fired += 1;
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
      bullet.trail.push({ x: bullet.x, y: bullet.y });
      if (bullet.trail.length > 10) bullet.trail.shift();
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
          pushFlash(bullet.x, bullet.y, 16, '#ffd54a', 0.2);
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
    root.hippasusVennZones = root.hippasusVennZones.filter(z => z.owner !== b.player);
    root.hippasusVennZones.push({
      owner: b.player, ownerBall: b,
      x1, y1, x2, y2, radius: VENN_RADIUS,
      life: VENN_DURATION, maxLife: VENN_DURATION,
      seed: Math.random() * 1000,
    });
    pushFlash(midX, midY, VENN_RADIUS + half, '#ffd54a', 0.55);
    playHit('impact');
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
          foe._hippasusInVennInt = true;
        } else if (containment === 1) {
          applyContinuousSlow(foe, 0.35, 1 - VENN_SINGLE_SLOW, 'hippasus_venn_single');
          foe._hippasusInVennInt = false;
        } else {
          foe._hippasusInVennInt = false;
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 主要邏輯（每顆希帕索斯球每幀呼叫一次）
  // ══════════════════════════════════════════════════════════
  function updateHippasusLogic(b, dt, root) {
    if (isFrozen(b, root)) return;

    if (b.hippasusConvergenceResetTimer > 0) {
      b.hippasusConvergenceResetTimer -= dt;
      if (b.hippasusConvergenceResetTimer <= 0) {
        b.hippasusConvergenceResetTimer = 0;
        b.hippasusConvergenceStacks = 0;
      }
    }
    if (b.hippasusZenoTimer > 0) {
      b.hippasusZenoTimer -= dt;
      if (b.hippasusZenoTimer <= 0) {
        b.hippasusZenoTimer = 0;
        b.hippasusZenoChain = 0;
      }
    }

    if (b.hippasusSqrt2Phase !== 'idle') {
      updateSqrt2(b, dt, root);
      return;
    }
    updateSqrt2(b, dt, root); // phase === 'idle'：檢查是否可以發動

    const enemy = getNearestEnemyTo(b.x, b.y, b.player);

    if (b.hippasusCosTimer > 0) b.hippasusCosTimer -= dt;
    if (enemy && b.hippasusCosTimer <= 0 && Math.hypot(enemy.x - b.x, enemy.y - b.y) <= COS_RANGE) {
      b.hippasusCosTimer = COS_INTERVAL;
      fireCosWave(b, enemy, root);
    }

    if (b.hippasusFuseTimer > 0) b.hippasusFuseTimer -= dt;
    if (enemy && b.hippasusFuseTimer <= 0) {
      b.hippasusFuseTimer = FUSE_CD;
      fireFuseWave(b, enemy, root);
    }

    if (b.hippasusFibTimer > 0) b.hippasusFibTimer -= dt;
    if (enemy && b.hippasusFibTimer <= 0 && !b.hippasusFibQueue) {
      b.hippasusFibTimer = FIB_CD;
      startFibQueue(b);
    }
    updateFibQueue(b, dt, root);

    if (b.hippasusVennTimer > 0) b.hippasusVennTimer -= dt;
    if (enemy && b.hippasusVennTimer <= 0) {
      b.hippasusVennTimer = VENN_CD;
      castVennField(b, root);
    }
  }

  // ══════════════════════════════════════════════════════════
  // Overlay canvas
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

  // ── 繪製：平面座標圖背景（依場地大小自動縮放，貫穿整場戰鬥，畫在最底層） ──
  function drawArrowHead(c, fromX, fromY, toX, toY, color) {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const size = 6;
    c.save();
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(toX, toY);
    c.lineTo(toX - size * Math.cos(angle - 0.4), toY - size * Math.sin(angle - 0.4));
    c.lineTo(toX - size * Math.cos(angle + 0.4), toY - size * Math.sin(angle + 0.4));
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawCoordinatePlane(c, root) {
    const W = getW(), H = getH();
    const cx = W / 2, cy = H / 2;
    const gridSize = Math.max(26, Math.min(48, Math.round(Math.min(W, H) / 11)));

    c.save();
    // 細格線
    c.strokeStyle = 'rgba(255,213,74,0.10)';
    c.lineWidth = 1;
    for (let gx = cx % gridSize; gx <= W; gx += gridSize) {
      c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke();
    }
    for (let gy = cy % gridSize; gy <= H; gy += gridSize) {
      c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
    }

    // 主座標軸
    c.strokeStyle = 'rgba(255,213,74,0.4)';
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(cx, 6); c.lineTo(cx, H - 6); c.stroke();
    c.beginPath(); c.moveTo(6, cy); c.lineTo(W - 6, cy); c.stroke();
    drawArrowHead(c, cx, 24, cx, 6, 'rgba(255,213,74,0.55)');
    drawArrowHead(c, W - 24, cy, W - 6, cy, 'rgba(255,213,74,0.55)');

    // 軸標籤
    c.font = 'italic bold 13px serif';
    c.fillStyle = 'rgba(255,230,180,0.55)';
    c.textAlign = 'left'; c.textBaseline = 'bottom';
    c.fillText('y', cx + 6, 20);
    c.textAlign = 'right'; c.textBaseline = 'middle';
    c.fillText('x', W - 10, cy - 10);

    // 刻度數字（每兩格一個）
    c.font = '10px monospace';
    c.fillStyle = 'rgba(255,230,180,0.38)';
    const step = gridSize * 2;
    let n = 1;
    for (let gx = cx + step; gx <= W - 4; gx += step, n++) {
      c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText(String(n), gx, cy + 4);
    }
    n = 1;
    for (let gx = cx - step; gx >= 4; gx -= step, n++) {
      c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText(String(-n), gx, cy + 4);
    }
    n = 1;
    for (let gy = cy - step; gy >= 4; gy -= step, n++) {
      c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillText(String(n), cx - 4, gy);
    }
    n = 1;
    for (let gy = cy + step; gy <= H - 4; gy += step, n++) {
      c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillText(String(-n), cx - 4, gy);
    }

    // 原點
    c.fillStyle = 'rgba(255,230,180,0.5)';
    c.textAlign = 'right'; c.textBaseline = 'top';
    c.fillText('O', cx - 4, cy + 4);
    c.restore();
  }

  // ── 繪製：文氏圖領域（手繪虛線＋方格紋＋交集高亮，畫在最底層） ──
  function drawVennZones(c, elapsed, root) {
    if (!root.hippasusVennZones) return;
    for (const z of root.hippasusVennZones) {
      const fade = Math.min(1, z.life / 0.6);
      const pulse = 0.5 + 0.25 * Math.sin(elapsed * 3 + z.seed);

      // 內部淡淡方格紋（只在兩圓內可見），營造「數學稿紙」質感
      c.save();
      c.beginPath(); c.arc(z.x1, z.y1, z.radius, 0, Math.PI * 2);
      c.arc(z.x2, z.y2, z.radius, 0, Math.PI * 2);
      c.clip();
      c.globalAlpha = 0.14 * fade;
      c.strokeStyle = '#ffe9a8';
      c.lineWidth = 1;
      const gridSize = 14;
      const minX = Math.min(z.x1, z.x2) - z.radius, maxX = Math.max(z.x1, z.x2) + z.radius;
      const minY = Math.min(z.y1, z.y2) - z.radius, maxY = Math.max(z.y1, z.y2) + z.radius;
      for (let gx = Math.floor(minX / gridSize) * gridSize; gx <= maxX; gx += gridSize) {
        c.beginPath(); c.moveTo(gx, minY); c.lineTo(gx, maxY); c.stroke();
      }
      for (let gy = Math.floor(minY / gridSize) * gridSize; gy <= maxY; gy += gridSize) {
        c.beginPath(); c.moveTo(minX, gy); c.lineTo(maxX, gy); c.stroke();
      }
      c.restore();

      // 交集區高亮脈動
      c.save();
      c.beginPath(); c.arc(z.x1, z.y1, z.radius, 0, Math.PI * 2); c.clip();
      c.beginPath(); c.arc(z.x2, z.y2, z.radius, 0, Math.PI * 2);
      c.fillStyle = `rgba(255,236,160,${(0.26 + pulse * 0.12) * fade})`;
      c.fill();
      c.restore();

      // 手繪感虛線圓（輕微抖動模擬粉筆線）
      for (const [cx, cy] of [[z.x1, z.y1], [z.x2, z.y2]]) {
        c.save();
        c.strokeStyle = `rgba(255,213,74,${0.7 * fade})`;
        c.lineWidth = 2.2;
        c.lineCap = 'round';
        c.shadowColor = '#ffd54a'; c.shadowBlur = 5;
        const segs = 48;
        c.beginPath();
        for (let k = 0; k <= segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const jitter = Math.sin(a * 7 + z.seed) * 1.1;
          const rr = z.radius + jitter;
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
          if (k % 4 === 0) { c.moveTo(px, py); } else if (k % 4 === 3) { c.lineTo(px, py); }
        }
        c.stroke();
        c.restore();
      }

      // 交集中央顯示倍率標籤
      const midX = (z.x1 + z.x2) / 2, midY = (z.y1 + z.y2) / 2;
      c.save();
      c.font = 'bold 11px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.globalAlpha = (0.55 + pulse * 0.3) * fade;
      c.fillStyle = '#fff6d8';
      c.shadowColor = '#ffd54a'; c.shadowBlur = 6;
      c.fillText(`×${VENN_INT_DMG_MULT}`, midX, midY);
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
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, 20);
      grad.addColorStop(0, `rgba(220,248,255,${0.5 + pulse * 0.2})`);
      grad.addColorStop(0.5, `rgba(142,214,255,${0.3 + pulse * 0.15})`);
      grad.addColorStop(1, 'rgba(142,214,255,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(0, 0, 18, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(190,235,255,${0.6 + pulse * 0.3})`;
      c.lineWidth = 1.4;
      c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke();
      c.restore();
      c.save();
      c.font = 'bold 13px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#eaf9ff';
      c.shadowColor = '#8ed6ff'; c.shadowBlur = 7;
      c.fillText('×2', it.x, it.y);
      c.restore();
    }
  }

  // ── 繪製：餘弦波彗星拖尾 ──
  function drawCosWaves(c, elapsed, root) {
    if (!root.hippasusCosWaves) return;
    for (const w of root.hippasusCosWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';
      // 拖尾曲線（真實取樣點連線，而非離散殘影點）
      if (w.trail.length > 1) {
        c.lineCap = 'round';
        for (let k = 1; k < w.trail.length; k++) {
          const p0 = w.trail[k - 1], p1 = w.trail[k];
          const frac = k / w.trail.length;
          c.strokeStyle = `rgba(255,213,74,${0.08 + frac * 0.5})`;
          c.lineWidth = 1.2 + frac * 3.2;
          c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
        }
      }
      // 彗星頭部光暈
      const grad = c.createRadialGradient(w.px, w.py, 0, w.px, w.py, 13);
      grad.addColorStop(0, 'rgba(255,250,225,0.95)');
      grad.addColorStop(0.45, 'rgba(255,213,74,0.75)');
      grad.addColorStop(1, 'rgba(255,213,74,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(w.px, w.py, 11, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      c.fillStyle = '#fffaf0';
      c.beginPath(); c.arc(w.px, w.py, 3.2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  // ── 繪製：根號二衝擊 L 形路徑（手繪幾何感＋直角記號＋殘影） ──
  function drawSqrt2(c, elapsed, b) {
    // 速度殘影（衝刺中的半透明球體殘像）
    if (b.hippasusSqrt2Afterimages && b.hippasusSqrt2Afterimages.length) {
      const arr = b.hippasusSqrt2Afterimages;
      for (let i = arr.length - 1; i >= 0; i--) {
        const img = arr[i];
        img.life -= 1 / 60;
        if (img.life <= 0) { arr.splice(i, 1); continue; }
        const a = Math.max(0, img.life / img.maxLife);
        c.save();
        c.globalAlpha = a * 0.5;
        c.fillStyle = '#ffd54a';
        c.beginPath(); c.arc(img.x, img.y, getRadius(b) * 0.82, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }

    const phase = b.hippasusSqrt2Phase;
    const hasVisual = phase !== 'idle' || (b.hippasusSqrt2VisualTimer || 0) > 0;
    if (!hasVisual) return;
    const sx = b.hippasusSqrt2StartX, sy = b.hippasusSqrt2StartY;
    const cx = b.hippasusSqrt2CornerX, cy = b.hippasusSqrt2CornerY;
    if (sx == null || cx == null) return;
    const fade = phase === 'idle' ? Math.max(0, (b.hippasusSqrt2VisualTimer || 0) / 0.4) : 1;

    c.save();
    c.globalAlpha = fade;
    // 橫段（手繪雙線效果）
    c.strokeStyle = 'rgba(255,213,74,0.9)';
    c.lineWidth = 2.6;
    c.shadowColor = '#ffd54a'; c.shadowBlur = 6;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(cx, cy); c.stroke();
    // 直段
    if (phase === 'vertical' || phase === 'idle') {
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(b.x, b.y); c.stroke();
    }
    // 直角記號（像幾何證明圖的 90° 方框）
    c.save();
    c.translate(cx, cy);
    const vDirY = Math.sign((b.hippasusSqrt2VTargetY ?? cy) - cy) || 1;
    const hDirX = Math.sign(cx - sx) || 1;
    c.strokeStyle = 'rgba(255,245,210,0.85)';
    c.lineWidth = 1.6;
    const sq = 9;
    c.strokeRect(-hDirX * sq, 0, hDirX * sq, vDirY * sq);
    c.restore();
    // 斜邊（虛線，√2 的意象）
    c.strokeStyle = 'rgba(255,245,210,0.6)';
    c.lineWidth = 1.4;
    c.shadowBlur = 0;
    c.setLineDash([6, 5]);
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(b.x, b.y); c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  // ── 繪製：疊合函數炮雙螺旋波紋（sin / cos 分量各自成一條軌跡） ──
  function drawFuseWaves(c, root) {
    if (!root.hippasusFuseWaves) return;
    for (const w of root.hippasusFuseWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';

      // 雙螺旋：分別重建 sin 分量與 cos 分量的歷史軌跡
      const steps = 26;
      c.lineCap = 'round';
      for (let variant = 0; variant < 2; variant++) {
        c.beginPath();
        let started = false;
        for (let k = steps; k >= 0; k--) {
          const backDist = w.dist - k * 9;
          if (backDist < 0) continue;
          const bt = backDist / w.speed;
          const fx = w.x0 + Math.cos(w.angle) * backDist;
          const fy = w.y0 + Math.sin(w.angle) * backDist;
          const perp = variant === 0
            ? 14 * Math.sin(w.omega * bt)
            : 10 * Math.cos(w.omega * bt);
          const px = fx - Math.sin(w.angle) * perp;
          const py = fy + Math.cos(w.angle) * perp;
          if (!started) { c.moveTo(px, py); started = true; } else { c.lineTo(px, py); }
        }
        c.strokeStyle = variant === 0 ? 'rgba(142,214,255,0.55)' : 'rgba(255,255,255,0.4)';
        c.lineWidth = 2.4 + w.layers * 0.8;
        c.stroke();
      }

      // 波前光球
      const grad = c.createRadialGradient(w.px, w.py, 0, w.px, w.py, w.halfWidth + 8);
      grad.addColorStop(0, 'rgba(235,252,255,0.95)');
      grad.addColorStop(0.5, 'rgba(142,214,255,0.6)');
      grad.addColorStop(1, 'rgba(142,214,255,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(w.px, w.py, w.halfWidth, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  // ── 繪製：費氏數列追蹤彈（金色彗尾＋出生螺旋脈衝） ──
  function drawFibBullets(c, root) {
    if (!root.hippasusFibBullets) return;
    for (const bullet of root.hippasusFibBullets) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      if (bullet.trail.length > 1) {
        c.lineCap = 'round';
        for (let k = 1; k < bullet.trail.length; k++) {
          const p0 = bullet.trail[k - 1], p1 = bullet.trail[k];
          const frac = k / bullet.trail.length;
          c.strokeStyle = `rgba(255,213,74,${0.05 + frac * 0.4})`;
          c.lineWidth = 1 + frac * 2.4;
          c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
        }
      }
      const grad = c.createRadialGradient(bullet.x, bullet.y, 0, bullet.x, bullet.y, FIB_BULLET_R + 5);
      grad.addColorStop(0, 'rgba(255,245,210,0.95)');
      grad.addColorStop(0.6, 'rgba(255,213,74,0.7)');
      grad.addColorStop(1, 'rgba(255,213,74,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(bullet.x, bullet.y, FIB_BULLET_R + 3, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  // ── 繪製：√2 印記（純視覺） ──
  function drawSqrt2Marks(c, elapsed, root) {
    for (const b of (root.balls || [])) {
      if (!b || b.hp <= 0 || !(b.hippasusSqrt2MarkTimer > 0)) continue;
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 7);
      c.save();
      c.translate(b.x, b.y - getRadius(b) - 16);
      c.font = 'bold 15px serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = `rgba(255,242,192,${0.85 * pulse})`;
      c.shadowColor = '#ffd54a'; c.shadowBlur = 9;
      c.fillText('√2', 0, 0);
      c.restore();
    }
  }

  // ── 繪製：被動一「極限收斂」環形量表 ──
  function drawConvergenceRing(c, b) {
    const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
    if (stacks <= 0) return;
    const frac = stacks / CONV_MAX_STACKS;
    const r = getRadius(b) + 6;
    c.save();
    c.translate(b.x, b.y);
    c.rotate(-Math.PI / 2);
    c.strokeStyle = 'rgba(80,60,10,0.4)';
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    const grad = c.createLinearGradient(-r, 0, r, 0);
    grad.addColorStop(0, '#ffe28b');
    grad.addColorStop(1, '#ffb13a');
    c.strokeStyle = grad;
    c.lineWidth = 3;
    c.shadowColor = '#ffd54a'; c.shadowBlur = frac >= 1 ? 10 : 4;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2 * frac); c.stroke();
    c.restore();
  }

  // ── 繪製：芝諾悖論飄字＋震波 ──
  function drawZenoTexts(c, root) {
    if (!root.hippasusZenoTexts) return;
    for (let i = root.hippasusZenoTexts.length - 1; i >= 0; i--) {
      const txt = root.hippasusZenoTexts[i];
      txt.life -= 1 / 60;
      txt.y -= 0.45;
      if (txt.life <= 0) { root.hippasusZenoTexts.splice(i, 1); continue; }
      const alpha = Math.max(0, txt.life / txt.maxLife);
      c.save();
      c.font = `bold ${15 + (txt.chain || 1) * 2}px serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = `rgba(154,209,255,${alpha})`;
      c.shadowColor = '#9ad1ff'; c.shadowBlur = 7;
      c.fillText(txt.text, txt.x, txt.y);
      c.restore();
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

    drawCoordinatePlane(c, root);
    drawVennZones(c, elapsed, root);
    drawFuseItems(c, elapsed, root);
    drawCosWaves(c, elapsed, root);
    drawFuseWaves(c, root);
    drawFibBullets(c, root);

    for (const b of (root.balls || [])) {
      if (!b || !b.char || b.char.type !== TYPE) continue;
      if (b.hp <= 0) continue;
      drawSqrt2(c, elapsed, b);
      drawConvergenceRing(c, b);
    }

    drawSqrt2Marks(c, elapsed, root);
    drawZenoTexts(c, root);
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
    if (!_hippasusDealDamagePatched) installVennDamageHook();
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

    for (const b of (root.balls || [])) {
      if (b && b.hippasusSqrt2MarkTimer > 0) {
        b.hippasusSqrt2MarkTimer -= dt;
        if (b.hippasusSqrt2MarkTimer < 0) b.hippasusSqrt2MarkTimer = 0;
      }
      if (b && b.hp <= 0 && b.char && b.char.type === TYPE) {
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
    installVennDamageHook();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
