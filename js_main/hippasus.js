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
  // 根號二衝擊的可選調參（character_constants.js 有定義就用，沒定義就用預設值）
  const SQRT2_DIAG_MULT   = (typeof HIPPASUS_SQRT2_DIAGONAL_MULT !== 'undefined') ? HIPPASUS_SQRT2_DIAGONAL_MULT : 1.5;
  const SQRT2_SLANT_TOL   = (typeof HIPPASUS_SQRT2_SLANT_TOLERANCE !== 'undefined') ? HIPPASUS_SQRT2_SLANT_TOLERANCE : 14;
  const SQRT2_PIERCE_EXTRA = (typeof HIPPASUS_SQRT2_PIERCE_EXTRA !== 'undefined') ? HIPPASUS_SQRT2_PIERCE_EXTRA : 90;
  const FIB_LAUNCH_DELAY  = (typeof HIPPASUS_FIB_LAUNCH_DELAY !== 'undefined') ? HIPPASUS_FIB_LAUNCH_DELAY : 0.3;
  const SQRT2_FIRST_LEG   = (typeof HIPPASUS_SQRT2_FIRST_LEG !== 'undefined') ? HIPPASUS_SQRT2_FIRST_LEG : 'short';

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
  // ══════════════════════════════════════════════════════════
  // 通用特效系統（光環 / 火花 / 光刃 / 三角形閃光）：畫在 overlay 上，一律不用文字
  // ══════════════════════════════════════════════════════════
  function fxPush(fx) {
    const root = getRoot();
    if (!root) return;
    if (!root.hippasusFx) root.hippasusFx = [];
    const arr = root.hippasusFx;
    arr.push(fx);
    if (arr.length > 420) arr.splice(0, arr.length - 420);
  }
  function fxRing(x, y, r0, r1, color, life, lw) {
    fxPush({ k: 'ring', x, y, r0, r1, color, life, age: 0, lw: lw || 2 });
  }
  function fxLine(x1, y1, x2, y2, color, life, lw) {
    fxPush({ k: 'line', x1, y1, x2, y2, color, life, age: 0, lw: lw || 3 });
  }
  function fxTri(pts, color, life) {
    fxPush({ k: 'tri', pts, color, life, age: 0 });
  }
  function fxSparks(x, y, n, vMin, vMax, color, life, size, a0, spread) {
    for (let i = 0; i < n; i++) {
      const a = (a0 == null)
        ? Math.random() * Math.PI * 2
        : a0 + (Math.random() - 0.5) * (spread == null ? Math.PI * 2 : spread);
      const v = vMin + Math.random() * (vMax - vMin);
      fxPush({
        k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        color, life: life * (0.6 + Math.random() * 0.6), age: 0, size: size || 2,
      });
    }
  }
  function updateFx(dt, root) {
    const arr = root.hippasusFx;
    if (!arr) return;
    for (let i = arr.length - 1; i >= 0; i--) {
      const f = arr[i];
      f.age += dt;
      if (f.age >= f.life) { arr.splice(i, 1); continue; }
      if (f.k === 'spark') {
        f.x += f.vx * dt; f.y += f.vy * dt;
        const drag = Math.pow(0.02, dt);
        f.vx *= drag; f.vy *= drag;
        if (f.rise) f.vy -= f.rise * dt;
      }
    }
  }
  function drawFx(c, root) {
    const arr = root.hippasusFx;
    if (!arr || !arr.length) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const f of arr) {
      const p = f.age / f.life, a = 1 - p;
      if (f.k === 'ring') {
        const r = f.r0 + (f.r1 - f.r0) * (1 - Math.pow(1 - p, 3));
        c.globalAlpha = a * 0.9;
        c.strokeStyle = f.color; c.lineWidth = Math.max(0.5, f.lw * a);
        c.shadowColor = f.color; c.shadowBlur = 8;
        c.beginPath(); c.arc(f.x, f.y, Math.max(0.5, r), 0, Math.PI * 2); c.stroke();
      } else if (f.k === 'line') {
        c.globalAlpha = a;
        c.shadowColor = f.color; c.shadowBlur = 12;
        c.strokeStyle = f.color; c.lineWidth = Math.max(0.5, f.lw * a);
        c.beginPath(); c.moveTo(f.x1, f.y1); c.lineTo(f.x2, f.y2); c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(0.4, f.lw * a * 0.35);
        c.beginPath(); c.moveTo(f.x1, f.y1); c.lineTo(f.x2, f.y2); c.stroke();
      } else if (f.k === 'tri') {
        c.shadowBlur = 0;
        c.globalAlpha = a * 0.4;
        c.fillStyle = f.color;
        c.beginPath(); c.moveTo(f.pts[0][0], f.pts[0][1]);
        for (let i = 1; i < f.pts.length; i++) c.lineTo(f.pts[i][0], f.pts[i][1]);
        c.closePath(); c.fill();
        c.globalAlpha = a * 0.9;
        c.strokeStyle = f.color; c.lineWidth = 1.6; c.stroke();
      } else { // spark
        c.shadowBlur = 0;
        c.globalAlpha = a;
        c.strokeStyle = f.color; c.lineWidth = Math.max(0.5, f.size * a);
        c.beginPath(); c.moveTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); c.lineTo(f.x, f.y); c.stroke();
      }
    }
    c.restore();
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
    const r = getRadius(b);
    fxRing(b.x, b.y, r + 2, r + 18, '#ffe28b', 0.28, 2);
    if (b.hippasusConvergenceStacks >= CONV_MAX_STACKS) fxSparks(b.x, b.y, 6, 60, 140, '#fff2c0', 0.4, 2);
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
            fxRing(b.x, b.y, getRadius(b), getRadius(b) + 22 + chain * 10, '#9ad1ff', 0.4, 3);
            fxRing(b.x, b.y, getRadius(b) * 0.6, getRadius(b) + 10 + chain * 6, '#e6f4ff', 0.3, 1.6);
            fxSparks(b.x, b.y, 6 + chain * 5, 50, 150, '#cfe8ff', 0.45, 2);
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
    // 吃到「×2」頻率層數：每層 ω 翻倍、傷害 ×FUSE_LAYER_MULT（永久層數，普攻與疊合函數炮都不會消耗）
    const layers = b.hippasusFuseLayers || 0;
    const omega = COS_OMEGA * Math.pow(2, layers);
    const dmg = COS_DMG * Math.pow(FUSE_LAYER_MULT, layers);
    if (!root.hippasusCosWaves) root.hippasusCosWaves = [];
    root.hippasusCosWaves.push({
      owner: b.player, ownerBall: b,
      x0: b.x, y0: b.y, angle,
      dist: 0, speed: COS_SPEED, maxDist: COS_RANGE,
      amp, omega, dmg, layers,
      hit: false, age: 0, trail: [],
    });
    pushFlash(b.x, b.y, 14, '#ffe28b', 0.18);
    fxRing(b.x, b.y, 8, 30, '#ffe28b', 0.25, 2);
    fxSparks(b.x, b.y, 6, 80, 180, '#ffe28b', 0.25, 1.8, angle, 0.8);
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
      if (Math.random() < 0.8) fxSparks(px, py, 1, 8, 30, '#ffe28b', 0.4, 1.6);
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
          fxRing(px, py, 4, 30, '#ffe28b', 0.3, 2.5);
          fxSparks(px, py, 10, 70, 200, '#fff2c0', 0.4, 2);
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
  // ══════════════════════════════════════════════════════════
  // 根號二衝擊「座標檢測」
  //   釋放當下讀取雙方座標：dx = 敵.x − 我.x，dy = 敵.y − 我.y
  //   順序由位置決定（不隨機）：第一段沿「差距較小」的軸對齊（假動作），
  //   第二段才衝撞（真傷害）。想反過來（先走長邊）把 HIPPASUS_SQRT2_FIRST_LEG 設成 'long'。
  //   第二段起點重新讀取敵人座標；敵人若偏離軸線超過容許值，衝撞就轉為斜邊，
  //   斜邊命中的傷害 ×HIPPASUS_SQRT2_DIAGONAL_MULT（比橫／直命中更高）。
  // ══════════════════════════════════════════════════════════
  function sqrt2PickFirstAxis(dx, dy) {
    const xShorter = Math.abs(dx) <= Math.abs(dy);
    const shortFirst = SQRT2_FIRST_LEG !== 'long';
    return (xShorter === shortFirst) ? 'x' : 'y';
  }

  // 敵人相對「第二段應有軸線」的偏移量；超過容許值就是斜線衝撞
  function sqrt2ClassifyStrike(axis, corner, enemyPos) {
    const lateral = axis === 'x'
      ? Math.abs(enemyPos.x - corner.x)   // 先橫後直：第二段應是垂直線 x = corner.x
      : Math.abs(enemyPos.y - corner.y);  // 先直後橫：第二段應是水平線 y = corner.y
    return { lateral, slanted: lateral > SQRT2_SLANT_TOL };
  }

  function sqrt2Finish(b) {
    b.hippasusSqrt2Phase = 'idle';
    b.hippasusDashing = false;
    b.hippasusSqrt2VisualTimer = 0.45;
  }

  function sqrt2StrikeHit(b, foe, slanted) {
    const base = slanted ? SQRT2_IMPACT_DMG * SQRT2_DIAG_MULT : SQRT2_IMPACT_DMG;
    const dmg = hippasusOutDamage(b, foe, base);
    applyDmg(foe, dmg, { attackerPlayer: b.player, attackerBall: b });
    onHippasusHit(b);
    foe.hippasusSqrt2MarkTimer = SQRT2_MARK_DUR;
    pushFlash(foe.x, foe.y, slanted ? 58 : 40, slanted ? '#ffffff' : '#fff2c0', slanted ? 0.55 : 0.45);
    // 斜邊命中用特效表示：三角形閃光＋斜邊光刃＋多層震波＋星芒（斜擊更強）
    const fr = getRadius(foe);
    const col = slanted ? '#ffffff' : '#fff2c0';
    const sx = b.hippasusSqrt2StartX, sy = b.hippasusSqrt2StartY;
    const cx = b.hippasusSqrt2CornerX, cy = b.hippasusSqrt2CornerY;
    fxTri([[sx, sy], [cx, cy], [foe.x, foe.y]], slanted ? '#ffffff' : '#ffd54a', slanted ? 0.6 : 0.4);
    fxLine(sx, sy, foe.x, foe.y, col, slanted ? 0.5 : 0.3, slanted ? 7 : 4);
    fxRing(foe.x, foe.y, fr * 0.5, fr + (slanted ? 90 : 52), col, slanted ? 0.55 : 0.4, slanted ? 4 : 3);
    fxRing(foe.x, foe.y, fr * 0.3, fr + (slanted ? 50 : 28), '#ffd54a', 0.35, 2.5);
    fxSparks(foe.x, foe.y, slanted ? 30 : 16, 90, slanted ? 330 : 230, col, 0.5, 2.4);
    if (slanted) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
        const l0 = fr * 0.8, l1 = fr + 50 + Math.random() * 50;
        fxLine(foe.x + Math.cos(a) * l0, foe.y + Math.sin(a) * l0,
               foe.x + Math.cos(a) * l1, foe.y + Math.sin(a) * l1, '#ffffff', 0.35, 3);
      }
      fxRing(foe.x, foe.y, fr, fr + 130, '#fff6d8', 0.7, 2);
    }
    playHit('impact');
  }

  function updateSqrt2(b, dt, root) {
    const phase = b.hippasusSqrt2Phase;

    // ── 待機 → 發動：依雙方座標決定順序 ──
    if (phase === 'idle') {
      b.hippasusDashing = false;
      if (b.hippasusSqrt2Timer > 0) { b.hippasusSqrt2Timer -= dt; return; }
      const enemy = getNearestEnemyTo(b.x, b.y, b.player);
      if (!enemy) return;
      const dx = enemy.x - b.x, dy = enemy.y - b.y;
      if (Math.hypot(dx, dy) > SQRT2_MAX_RANGE) return;

      const axis = sqrt2PickFirstAxis(dx, dy);
      b.hippasusSqrt2Timer = SQRT2_CD;
      b.hippasusDashing = true;
      b.hippasusSqrt2Phase = 'seg1';
      b.hippasusSqrt2PhaseTimer = 0;
      b.hippasusSqrt2Axis = axis;
      b.hippasusSqrt2StartX = b.x;
      b.hippasusSqrt2StartY = b.y;
      b.hippasusSqrt2Target = enemy;
      b.hippasusSqrt2HasGrazed = false;
      b.hippasusSqrt2HasImpacted = false;
      b.hippasusSqrt2Slanted = false;
      b.hippasusSqrt2VisualTimer = 0;
      b.hippasusSqrt2Afterimages = [];
      if (axis === 'x') {
        b.hippasusSqrt2Seg1Target = enemy.x;
        b.hippasusSqrt2CornerX = enemy.x; b.hippasusSqrt2CornerY = b.y;
      } else {
        b.hippasusSqrt2Seg1Target = enemy.y;
        b.hippasusSqrt2CornerX = b.x; b.hippasusSqrt2CornerY = enemy.y;
      }
      pushFlash(b.x, b.y, 24, '#ffd54a', 0.22);
      fxRing(b.x, b.y, 6, 36, '#ffd54a', 0.3, 2.5);
      fxSparks(b.x, b.y, 8, 60, 160, '#ffe28b', 0.3, 2);
      return;
    }

    // ── 第一段：沿單一軸對齊（另一軸每幀直接指定，不受核心 AI 影響）──
    if (phase === 'seg1') {
      const axis = b.hippasusSqrt2Axis;
      b.hippasusSqrt2PhaseTimer += dt;
      const t = Math.min(1, b.hippasusSqrt2PhaseTimer / SQRT2_H_TIME);
      const px = b.x, py = b.y;
      const sx = b.hippasusSqrt2StartX, sy = b.hippasusSqrt2StartY;
      const target = b.hippasusSqrt2Seg1Target;
      const nx = axis === 'x' ? sx + (target - sx) * t : sx;
      const ny = axis === 'y' ? sy + (target - sy) * t : sy;

      b.hippasusSqrt2Afterimages.push({ x: px, y: py, life: 0.22, maxLife: 0.22 });
      if (!b.hippasusSqrt2HasGrazed) {
        for (const foe of getAllTargets()) {
          if (!foe || foe.hp <= 0) continue;
          if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === b.player) continue;
          if (pointToSegmentDistance(foe.x, foe.y, px, py, nx, ny) < getRadius(foe) + 10) {
            b.hippasusSqrt2HasGrazed = true;
            const dmg = hippasusOutDamage(b, foe, SQRT2_GRAZE_DMG);
            applyDmg(foe, dmg, { attackerPlayer: b.player, attackerBall: b });
            onHippasusHit(b);
            pushFlash(foe.x, foe.y, 18, '#ffd54a', 0.2);
            fxLine(px, py, nx, ny, '#ffd54a', 0.25, 5);
            fxSparks(foe.x, foe.y, 8, 60, 180, '#ffd54a', 0.35, 2);
            playHit('knife');
          }
        }
      }
      b.x = nx; b.y = ny;

      if (t >= 1) {
        // 第一段結束：重新讀取敵人座標，決定第二段的衝撞方向
        const tgt = (b.hippasusSqrt2Target && b.hippasusSqrt2Target.hp > 0)
          ? b.hippasusSqrt2Target
          : getNearestEnemyTo(b.x, b.y, b.player);
        b.hippasusSqrt2CornerX = b.x;
        b.hippasusSqrt2CornerY = b.y;
        if (!tgt) { sqrt2Finish(b); return; }
        const cls = sqrt2ClassifyStrike(axis, { x: b.x, y: b.y }, { x: tgt.x, y: tgt.y });
        let vx = tgt.x - b.x, vy = tgt.y - b.y;
        if (!cls.slanted) { if (axis === 'x') vx = 0; else vy = 0; } // 沒偏離：維持純橫／直
        const len = Math.hypot(vx, vy);
        if (len < 1) { sqrt2Finish(b); return; }
        b.hippasusSqrt2Phase = 'seg2';
        b.hippasusSqrt2DirX = vx / len;
        b.hippasusSqrt2DirY = vy / len;
        b.hippasusSqrt2Len = len + SQRT2_PIERCE_EXTRA; // 衝過敵人後再多衝一段（穿透）
        b.hippasusSqrt2HitSet = new Set();
        b.hippasusSqrt2Traveled = 0;
        b.hippasusSqrt2Slanted = cls.slanted;
        pushFlash(b.x, b.y, 24, cls.slanted ? '#ffffff' : '#fff2c0', 0.24);
        fxRing(b.x, b.y, 4, 28, cls.slanted ? '#ffffff' : '#ffd54a', 0.3, 2.5);
        fxSparks(b.x, b.y, 8, 60, 160, cls.slanted ? '#ffffff' : '#ffd54a', 0.3, 2);
      }
      return;
    }

    // ── 第二段：直線衝撞（純橫／純直，或轉成斜邊）──
    if (phase === 'seg2') {
      const step = Math.min(SQRT2_V_SPEED * dt, b.hippasusSqrt2Len - b.hippasusSqrt2Traveled);
      const px = b.x, py = b.y;
      const nx = px + b.hippasusSqrt2DirX * step;
      const ny = py + b.hippasusSqrt2DirY * step;

      b.hippasusSqrt2Afterimages.push({ x: px, y: py, life: 0.22, maxLife: 0.22 });
      fxSparks(px, py, 2, 20, 70, b.hippasusSqrt2Slanted ? '#ffffff' : '#ffd54a', 0.3, 2);
      // 穿透：路徑上每個目標各命中一次，命中後不停下，繼續衝到終點
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === b.player) continue;
        if (b.hippasusSqrt2HitSet.has(foe)) continue;
        if (pointToSegmentDistance(foe.x, foe.y, px, py, nx, ny) < getRadius(foe) + getRadius(b) * 0.6) {
          b.hippasusSqrt2HitSet.add(foe);
          b.hippasusSqrt2HasImpacted = true;
          sqrt2StrikeHit(b, foe, b.hippasusSqrt2Slanted);
        }
      }
      b.x = nx; b.y = ny;
      b.hippasusSqrt2Traveled += step;
      clampSqrt2Bounds(b);
      const hitWall = Math.abs(b.x - nx) > 0.01 || Math.abs(b.y - ny) > 0.01; // 撞到場邊就收招

      if (hitWall || b.hippasusSqrt2Traveled >= b.hippasusSqrt2Len - 0.01) {
        sqrt2Finish(b);
      }
    }
  }

  function clampSqrt2Bounds(b) {
    const wall = getWall(), W = getW(), H = getH(), r = getRadius(b);
    if (b.x - r < wall) b.x = wall + r;
    if (b.x + r > W - wall) b.x = W - wall - r;
    if (b.y - r < wall) b.y = wall + r;
    if (b.y + r > H - wall) b.y = H - wall - r;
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
    const needMore = (root.balls || []).some(b => b && b.hp > 0 && b.char && b.char.type === TYPE
      && (b.hippasusFuseLayers || 0) < FUSE_MAX_LAYERS);
    if (needMore && root.hippasusFuseItemSpawnTimer <= 0 && root.hippasusFuseItems.length < FUSE_ITEM_MAX) {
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
          fxRing(b.x, b.y, 8, 44, '#8fd6ff', 0.4, 3);
          fxSparks(b.x, b.y, 12, 60, 170, '#dff6ff', 0.45, 2);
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
    // 「×2」層數是永久的：發射疊合函數炮不會消耗層數
    pushFlash(b.x, b.y, 44 + layers * 12, '#aee9ff', 0.45);
    fxRing(b.x, b.y, 10, 70 + layers * 14, '#aee9ff', 0.45, 3.5);
    fxRing(b.x, b.y, 6, 44 + layers * 10, '#ffffff', 0.35, 2);
    fxSparks(b.x, b.y, 14 + layers * 6, 80, 240, '#cfefff', 0.5, 2, angle, 1.6);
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
      fxSparks(px, py, 2, 10, 50, Math.random() < 0.5 ? '#aee9ff' : '#ffffff', 0.45, 1.8);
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
          fxRing(px, py, 6, 46 + w.layers * 8, '#aee9ff', 0.4, 3);
          fxSparks(px, py, 14, 80, 240, '#dff6ff', 0.45, 2);
          playHit('impact');
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // 技能三「費氏數列追蹤彈」fibonacci_seek（v2：修正螺旋/追蹤邏輯）
  // ══════════════════════════════════════════════════════════
  function startFibQueue(b, root) {
    const idx = Math.min(FIB_MAX_USE_INDEX - 1, b.hippasusFibUseIndex || 0);
    const count = FIB_SEQUENCE[idx];
    b.hippasusFibUseIndex = (b.hippasusFibUseIndex || 0) + 1;
    if (b.hippasusFibUseIndex >= FIB_MAX_USE_INDEX) b.hippasusFibUseIndex = 0;
    pushFlash(b.x, b.y, 20, '#ffd54a', 0.2);
    // 每 3 秒只發一輪：這一輪的 F(n) 顆同時在身邊生成，停頓後一起朝敵人飛出（不是陸續多發）
    for (let i = 0; i < count; i++) spawnFibBullet(b, root, i, count);
  }

  // spiralIndex：這顆彈是本輪第幾顆（0-based）；spiralTotal：本輪總數
  // 先在希帕索斯周圍依黃金角螺旋「炸開」出生、初速朝外輻射，
  // 再靠轉向追蹤慢慢拐向敵人——這樣才看得出是好幾顆各自獨立的追蹤彈，
  // 而不是出生就已經鎖死方向、看起來像同一條彈道。
  function spawnFibBullet(b, root, spiralIndex, spiralTotal) {
    const spiralAngle = spiralIndex * GOLDEN_ANGLE;
    const spawnR = 20 + 5 * Math.sqrt(spiralIndex + 1);
    const spawnX = b.x + Math.cos(spiralAngle) * spawnR;
    const spawnY = b.y + Math.sin(spiralAngle) * spawnR;
    if (!root.hippasusFibBullets) root.hippasusFibBullets = [];
    root.hippasusFibBullets.push({
      owner: b.player, ownerBall: b,
      x: spawnX, y: spawnY,
      vx: 0, vy: 0,
      launched: false,
      launchDelay: FIB_LAUNCH_DELAY, // 先在原地停留短暫間隔，之後才鎖定方向直線飛出
      life: FIB_BULLET_LIFE, age: 0,
      trail: [], spiralIndex, spiralTotal,
    });
    pushFlash(spawnX, spawnY, 8, '#fff2c0', 0.12);
    fxRing(spawnX, spawnY, 2, 14, '#fff2c0', 0.25, 1.6);
    fxSparks(spawnX, spawnY, 4, 20, 70, '#ffd54a', 0.3, 1.6);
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

      if (!bullet.launched) {
        bullet.launchDelay -= dt;
        if (bullet.launchDelay > 0) continue; // 短暫間隔內原地停留，不移動也不判定碰撞
        // 間隔結束：只鎖定一次方向，之後就是直線飛行，不會再追蹤轉向
        bullet.launched = true;
        const enemy = getNearestEnemyTo(bullet.x, bullet.y, bullet.owner);
        const angle = enemy
          ? Math.atan2(enemy.y - bullet.y, enemy.x - bullet.x)
          : Math.random() * Math.PI * 2;
        bullet.vx = Math.cos(angle) * FIB_SPEED;
        bullet.vy = Math.sin(angle) * FIB_SPEED;
        fxRing(bullet.x, bullet.y, 3, 16, '#fff2c0', 0.2, 1.6);
        fxSparks(bullet.x, bullet.y, 4, 40, 120, '#ffd54a', 0.25, 1.8, angle, 0.6);
      }

      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.trail.push({ x: bullet.x, y: bullet.y });
      if (Math.random() < 0.6) fxSparks(bullet.x, bullet.y, 1, 6, 24, '#ffd54a', 0.35, 1.4);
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
          fxRing(bullet.x, bullet.y, 3, 24, '#ffd54a', 0.28, 2);
          fxSparks(bullet.x, bullet.y, 8, 60, 180, '#fff2c0', 0.35, 2);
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
    for (const [vx, vy] of [[x1, y1], [x2, y2]]) {
      fxRing(vx, vy, 8, VENN_RADIUS * 1.25, '#ffd54a', 0.6, 3.5);
      fxRing(vx, vy, 4, VENN_RADIUS * 0.8, '#fff2c0', 0.45, 2);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        fxSparks(vx + Math.cos(a) * VENN_RADIUS, vy + Math.sin(a) * VENN_RADIUS, 1, 30, 90, '#ffe9a8', 0.6, 2, a, 0.3);
      }
    }
    fxRing(midX, midY, 6, VENN_RADIUS * 0.6, '#ffffff', 0.5, 3);
    playHit('impact');
  }

  function updateVennZones(dt, root) {
    if (!root.hippasusVennZones) return;
    const arr = root.hippasusVennZones;
    for (let i = arr.length - 1; i >= 0; i--) {
      const z = arr[i];
      z.life -= dt;
      if (z.life <= 0) {
        fxRing(z.x1, z.y1, z.radius, z.radius * 0.4, '#ffd54a', 0.4, 2.5);
        fxRing(z.x2, z.y2, z.radius, z.radius * 0.4, '#ffd54a', 0.4, 2.5);
        arr.splice(i, 1); continue;
      }
      // 交集區粒子上升、圓周粉筆塵飄散
      if (Math.random() < 0.7) {
        for (let tries = 0; tries < 6; tries++) {
          const a = Math.random() * Math.PI * 2, rr = Math.random() * z.radius;
          const px = z.x1 + Math.cos(a) * rr, py = z.y1 + Math.sin(a) * rr;
          if (vennContainment(z, px, py) === 2) {
            fxPush({ k: 'spark', x: px, y: py, vx: (Math.random() - 0.5) * 10, vy: -10 - Math.random() * 20,
                     rise: 30, color: '#fff2c0', life: 0.8, age: 0, size: 1.8 });
            break;
          }
        }
      }
      if (Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        const cx0 = Math.random() < 0.5 ? z.x1 : z.x2, cy0 = cx0 === z.x1 ? z.y1 : z.y2;
        fxPush({ k: 'spark', x: cx0 + Math.cos(a) * z.radius, y: cy0 + Math.sin(a) * z.radius,
                 vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, color: '#ffd54a', life: 0.7, age: 0, size: 1.5 });
      }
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
      startFibQueue(b, root);
    }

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

  function getGridSize() {
    return Math.max(26, Math.min(48, Math.round(Math.min(getW(), getH()) / 11)));
  }

  function drawCoordinatePlane(c, root) {
    const W = getW(), H = getH();
    const cx = W / 2, cy = H / 2;
    const gridSize = getGridSize();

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

      // 交集脈動：由交集向外擴散的光弧（不用文字）
      c.save();
      c.beginPath(); c.arc(z.x1, z.y1, z.radius, 0, Math.PI * 2); c.clip();
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const ph = (elapsed * 0.9 + k / 3) % 1;
        c.strokeStyle = `rgba(255,243,200,${(1 - ph) * 0.55 * fade})`;
        c.lineWidth = 2 * (1 - ph) + 0.6;
        c.beginPath(); c.arc(z.x2, z.y2, z.radius * (0.25 + 0.75 * ph), 0, Math.PI * 2); c.stroke();
      }
      c.restore();

      // 受影響敵人的標記：交集＝旋轉金色雙環＋四個向內箭頭；單圓＝淡青虛線環
      for (const foe of getAllTargets()) {
        if (!foe || foe.hp <= 0) continue;
        if ((foe.player ?? foe.ownerPlayer ?? foe.owner) === z.owner) continue;
        const kind = vennContainment(z, foe.x, foe.y);
        if (kind === 0) continue;
        const fr = getRadius(foe) + 7;
        c.save();
        c.translate(foe.x, foe.y);
        c.rotate(elapsed * (kind === 2 ? 2.2 : -1.2));
        c.globalCompositeOperation = 'lighter';
        if (kind === 2) {
          c.strokeStyle = `rgba(255,236,160,${0.85 * fade})`; c.lineWidth = 2.2; c.setLineDash([10, 5]);
          c.shadowColor = '#ffd54a'; c.shadowBlur = 10;
          c.beginPath(); c.arc(0, 0, fr, 0, Math.PI * 2); c.stroke();
          c.setLineDash([3, 6]); c.strokeStyle = `rgba(255,255,255,${0.7 * fade})`; c.lineWidth = 1.4;
          c.beginPath(); c.arc(0, 0, fr + 6, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
          c.strokeStyle = `rgba(255,213,74,${0.9 * fade})`; c.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            c.rotate(Math.PI / 2);
            c.beginPath();
            c.moveTo(fr + 15, 0); c.lineTo(fr + 6, 0);
            c.moveTo(fr + 10, -4); c.lineTo(fr + 6, 0); c.lineTo(fr + 10, 4);
            c.stroke();
          }
        } else {
          c.strokeStyle = `rgba(160,225,255,${0.6 * fade})`; c.lineWidth = 1.6; c.setLineDash([4, 7]);
          c.beginPath(); c.arc(0, 0, fr, 0, Math.PI * 2); c.stroke();
        }
        c.restore();
      }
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

  // ── 繪製：餘弦波軌跡（畫成虛線函數曲線，像課本畫三角函數圖一樣） ──
  function drawCosWaves(c, elapsed, root) {
    if (!root.hippasusCosWaves) return;
    for (const w of root.hippasusCosWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';

      // 虛線描出完整曲線（從起點到目前位置，依取樣步進重建 y = A·sin(ωt)）
      c.strokeStyle = w.layers > 0 ? 'rgba(190,235,255,0.9)' : 'rgba(255,213,74,0.8)';
      c.lineWidth = 2 + w.layers * 0.6;
      c.setLineDash([7, 6]);
      c.lineDashOffset = -w.age * 40; // 虛線緩慢流動，強化「函數曲線」的動態感
      c.beginPath();
      const sampleStep = 8;
      let started = false;
      for (let d = 0; d <= w.dist; d += sampleStep) {
        const t = d / w.speed;
        const fx = w.x0 + Math.cos(w.angle) * d;
        const fy = w.y0 + Math.sin(w.angle) * d;
        const perp = w.amp * Math.sin(w.omega * t);
        const px = fx - Math.sin(w.angle) * perp;
        const py = fy + Math.cos(w.angle) * perp;
        if (!started) { c.moveTo(px, py); started = true; } else { c.lineTo(px, py); }
      }
      c.stroke();
      c.setLineDash([]);

      // 彈頭光點（標示目前所在位置）
      const grad = c.createRadialGradient(w.px, w.py, 0, w.px, w.py, 11);
      grad.addColorStop(0, 'rgba(255,250,225,0.95)');
      grad.addColorStop(0.45, 'rgba(255,213,74,0.75)');
      grad.addColorStop(1, 'rgba(255,213,74,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(w.px, w.py, 9, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      c.fillStyle = '#fffaf0';
      c.beginPath(); c.arc(w.px, w.py, 3, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  // ── 繪製：根號二衝擊（L 形路徑＋斜邊＋座標讀數 a / b / c） ──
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
    const fade = phase === 'idle' ? Math.max(0, (b.hippasusSqrt2VisualTimer || 0) / 0.45) : 1;
    const inSeg2 = phase === 'seg2' || phase === 'idle';
    const slanted = !!b.hippasusSqrt2Slanted;

    c.save();
    c.globalAlpha = fade;
    // 第一段
    c.strokeStyle = 'rgba(255,213,74,0.9)';
    c.lineWidth = 2.6;
    c.shadowColor = '#ffd54a'; c.shadowBlur = 6;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(cx, cy); c.stroke();
    // 第二段
    if (inSeg2) {
      c.strokeStyle = slanted ? 'rgba(255,255,255,0.95)' : 'rgba(255,213,74,0.9)';
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(b.x, b.y); c.stroke();
    }
    // 直角記號（只有第二段維持純橫／直時才畫）
    if (inSeg2 && !slanted && (b.x !== cx || b.y !== cy)) {
      c.save();
      const inLen = Math.hypot(cx - sx, cy - sy) || 1;
      const outLen = Math.hypot(b.x - cx, b.y - cy) || 1;
      const ix = -(cx - sx) / inLen, iy = -(cy - sy) / inLen;
      const ox = (b.x - cx) / outLen, oy = (b.y - cy) / outLen;
      const sq = 9;
      c.strokeStyle = 'rgba(255,245,210,0.85)';
      c.lineWidth = 1.6;
      c.shadowBlur = 0;
      c.beginPath();
      c.moveTo(cx + ix * sq, cy + iy * sq);
      c.lineTo(cx + ix * sq + ox * sq, cy + iy * sq + oy * sq);
      c.lineTo(cx + ox * sq, cy + oy * sq);
      c.stroke();
      c.restore();
    }
    // 斜邊：移動中是虛線；命中後閃成實線（斜擊更粗更亮）
    if (phase === 'idle' && b.hippasusSqrt2HasImpacted) {
      c.strokeStyle = slanted ? 'rgba(255,255,255,0.95)' : 'rgba(255,245,210,0.75)';
      c.lineWidth = slanted ? 4.2 : 2.4;
      c.shadowColor = slanted ? '#ffffff' : '#ffd54a'; c.shadowBlur = slanted ? 14 : 8;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(b.x, b.y); c.stroke();
    } else {
      c.strokeStyle = 'rgba(255,245,210,0.6)';
      c.lineWidth = 1.4;
      c.shadowBlur = 0;
      c.setLineDash([6, 5]);
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(b.x, b.y); c.stroke();
      c.setLineDash([]);
    }

    // 尺寸刻度（像製圖的標註線）：三邊端點各一小橫線，不使用文字
    const tick = (x1, y1, x2, y2) => {
      const L = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / L * 6, ny = (x2 - x1) / L * 6;
      for (const [qx, qy] of [[x1, y1], [x2, y2]]) {
        c.beginPath(); c.moveTo(qx - nx, qy - ny); c.lineTo(qx + nx, qy + ny); c.stroke();
      }
    };
    c.strokeStyle = 'rgba(255,245,210,0.8)'; c.lineWidth = 1.5; c.shadowBlur = 0;
    tick(sx, sy, cx, cy);
    if (inSeg2) { tick(cx, cy, b.x, b.y); tick(sx, sy, b.x, b.y); }
    c.restore();
  }

  // ── 繪製：疊合函數炮雙螺旋波紋（sin / cos 分量各自成一條虛線函數曲線） ──
  function drawFuseWaves(c, root) {
    if (!root.hippasusFuseWaves) return;
    for (const w of root.hippasusFuseWaves) {
      if (w.px == null) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';

      // 雙曲線：sin 分量與 cos 分量各畫成一條虛線，從起點描到目前位置
      const sampleStep = 7;
      c.lineCap = 'round';
      for (let variant = 0; variant < 2; variant++) {
        c.setLineDash(variant === 0 ? [8, 5] : [4, 6]);
        c.lineDashOffset = -w.age * (variant === 0 ? 50 : 36);
        c.beginPath();
        let started = false;
        for (let d = 0; d <= w.dist; d += sampleStep) {
          const bt = d / w.speed;
          const fx = w.x0 + Math.cos(w.angle) * d;
          const fy = w.y0 + Math.sin(w.angle) * d;
          const perp = variant === 0
            ? 14 * Math.sin(w.omega * bt)
            : 10 * Math.cos(w.omega * bt);
          const px = fx - Math.sin(w.angle) * perp;
          const py = fy + Math.cos(w.angle) * perp;
          if (!started) { c.moveTo(px, py); started = true; } else { c.lineTo(px, py); }
        }
        c.strokeStyle = variant === 0 ? 'rgba(142,214,255,0.8)' : 'rgba(255,255,255,0.65)';
        c.lineWidth = 2 + w.layers * 0.7;
        c.stroke();
      }
      c.setLineDash([]);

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
      if (!bullet.launched) {
        // 間隔內：原地蓄力的小脈衝光點
        const chargeFrac = 1 - Math.max(0, bullet.launchDelay) / FIB_LAUNCH_DELAY;
        c.globalAlpha = 0.5 + chargeFrac * 0.4;
        c.strokeStyle = '#ffe9a8';
        c.lineWidth = 1.4;
        c.beginPath(); c.arc(bullet.x, bullet.y, 3 + chargeFrac * 4, 0, Math.PI * 2); c.stroke();
        c.fillStyle = 'rgba(255,245,210,0.6)';
        c.beginPath(); c.arc(bullet.x, bullet.y, 2, 0, Math.PI * 2); c.fill();
        c.restore();
        continue;
      }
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

  // ── 繪製：√2 印記（旋轉虛線環＋直角三角形符文，無文字） ──
  function drawSqrt2Marks(c, elapsed, root) {
    for (const b of (root.balls || [])) {
      if (!b || b.hp <= 0 || !(b.hippasusSqrt2MarkTimer > 0)) continue;
      const k = Math.min(1, b.hippasusSqrt2MarkTimer / 0.4);
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 7);
      const rr = getRadius(b) + 9;
      c.save();
      c.translate(b.x, b.y);
      c.globalCompositeOperation = 'lighter';
      c.shadowColor = '#ffd54a'; c.shadowBlur = 8;
      c.save();
      c.rotate(elapsed * 1.6);
      c.strokeStyle = `rgba(255,236,160,${0.8 * k})`; c.lineWidth = 1.8; c.setLineDash([5, 5]);
      c.beginPath(); c.arc(0, 0, rr + pulse * 2, 0, Math.PI * 2); c.stroke();
      c.restore();
      c.setLineDash([]);
      // 頭頂直角三角形符文（含直角記號）
      c.translate(0, -rr - 12);
      c.strokeStyle = `rgba(255,245,210,${0.9 * k * pulse})`; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(-8, 6); c.lineTo(8, 6); c.lineTo(8, -6); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(4, 6); c.lineTo(4, 2); c.lineTo(8, 2); c.stroke();
      c.restore();
    }
  }

  // ── 繪製：永久「×2」層數標記（球下方 1~3 個藍色叉叉，不用文字） ──
  function drawFuseLayerMarks(c, elapsed, b) {
    const layers = b.hippasusFuseLayers || 0;
    if (layers <= 0) return;
    const y = b.y + getRadius(b) + 16;
    const gap = 16;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.shadowColor = '#8fd6ff'; c.shadowBlur = 8;
    for (let i = 0; i < layers; i++) {
      const x = b.x + (i - (layers - 1) / 2) * gap;
      const pulse = 0.7 + 0.3 * Math.sin(elapsed * 4 + i);
      c.strokeStyle = `rgba(190,235,255,${0.9 * pulse})`; c.lineWidth = 1.6;
      c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(x - 3, y - 3); c.lineTo(x + 3, y + 3); c.moveTo(x + 3, y - 3); c.lineTo(x - 3, y + 3); c.stroke();
    }
    c.restore();
  }

  // ── 繪製：被動一「極限收斂」環形量表＋環繞光點 ──
  function drawConvergenceRing(c, elapsed, b) {
    const stacks = Math.min(CONV_MAX_STACKS, b.hippasusConvergenceStacks || 0);
    if (stacks <= 0) return;
    const frac = stacks / CONV_MAX_STACKS;
    const r = getRadius(b) + 6;
    c.save();
    c.translate(b.x, b.y);
    // 光暈（層數越高越亮）
    c.globalCompositeOperation = 'lighter';
    const gr = r + 16 + frac * 10;
    const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, gr);
    g.addColorStop(0, `rgba(255,213,74,${0.05 + frac * 0.2})`);
    g.addColorStop(1, 'rgba(255,213,74,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, gr, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'source-over';
    // 量表
    c.save();
    c.rotate(-Math.PI / 2);
    c.strokeStyle = 'rgba(80,60,10,0.4)'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    const grad = c.createLinearGradient(-r, 0, r, 0);
    grad.addColorStop(0, '#ffe28b'); grad.addColorStop(1, '#ffb13a');
    c.strokeStyle = grad; c.lineWidth = 3;
    c.shadowColor = '#ffd54a'; c.shadowBlur = frac >= 1 ? 12 : 4;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2 * frac); c.stroke();
    c.restore();
    // 環繞光點（每 4 層一顆）
    c.globalCompositeOperation = 'lighter';
    const orbs = Math.max(1, Math.ceil(stacks / 4));
    for (let i = 0; i < orbs; i++) {
      const a = elapsed * (2 + frac * 3) + (i / orbs) * Math.PI * 2;
      const rr = r + 6 + Math.sin(elapsed * 3 + i) * 2;
      c.fillStyle = 'rgba(255,236,160,0.9)';
      c.shadowColor = '#ffd54a'; c.shadowBlur = 8;
      c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, 2 + frac * 1.5, 0, Math.PI * 2); c.fill();
    }
    // 滿層：外圈脈衝
    if (stacks >= CONV_MAX_STACKS) {
      const pr = r + 9 + (Math.sin(elapsed * 6) + 1) * 3;
      c.strokeStyle = 'rgba(255,243,200,0.8)'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(0, 0, pr, 0, Math.PI * 2); c.stroke();
    }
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

    if ((root.balls || []).some(b => b && b.hp > 0 && b.char && b.char.type === TYPE)) drawCoordinatePlane(c, root);
    drawVennZones(c, elapsed, root);
    drawFuseItems(c, elapsed, root);
    drawCosWaves(c, elapsed, root);
    drawFuseWaves(c, root);
    drawFibBullets(c, root);

    for (const b of (root.balls || [])) {
      if (!b || !b.char || b.char.type !== TYPE) continue;
      if (b.hp <= 0) continue;
      drawSqrt2(c, elapsed, b);
      drawConvergenceRing(c, elapsed, b);
      drawFuseLayerMarks(c, elapsed, b);
    }

    drawSqrt2Marks(c, elapsed, root);
    drawZenoTexts(c, root);
    drawFx(c, root);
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
    delete root.hippasusFx;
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
    updateFx(dt, root);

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
      || (root.hippasusFx && root.hippasusFx.length > 0)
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
