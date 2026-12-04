// Every pixel the game draws: the starfield and nebulae, the seven sites, the belt's
// rocks, the Kestrel herself, the HUD, the discovery log, the scan report, and the
// title / pause / results screens. The renderer only reads state; it never changes it.
import {
  ANOMALY, COLORS, FIELD, MISSION_SOLS, SCAN_RANGE, SHIP, VALUE, WIN_SURVEYS,
} from './config.js';
import { createRandom } from './random.js';
import { LOG_PANEL } from './log.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

/** HUD buttons, laid out left to right in the top bar's right end. */
export const BUTTONS = [
  { id: 'sound', label: 'SOUND', x: 1006, y: 14, w: 78, h: 40 },
  { id: 'pause', label: 'PAUSE', x: 1092, y: 14, w: 78, h: 40 },
  { id: 'restart', label: 'RESTART', x: 1178, y: 14, w: 88, h: 40 },
];

const TITLE_FONT = '700 20px "Segoe UI", system-ui, sans-serif';
const FONT = '14px "Segoe UI", system-ui, sans-serif';
const FONT_BOLD = '700 14px "Segoe UI", system-ui, sans-serif';
const FONT_BIG = '700 18px "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '13px ui-monospace, Menlo, Consolas, monospace';
const FONT_MONO_BIG = '700 16px ui-monospace, Menlo, Consolas, monospace';

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = '#101a3d';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = COLORS.hudLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_BOLD;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 10);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w, y - 10);
  ctx.textAlign = 'left';
}

function drawStarfield(ctx, state, elapsed) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, COLORS.spaceEdge);
  g.addColorStop(1, COLORS.space);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (const neb of state.nebulae) {
    const rg = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
    rg.addColorStop(0, `hsla(${neb.hue}, 80%, 55%, ${neb.alpha})`);
    rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(neb.x - neb.r, neb.y - neb.r, neb.r * 2, neb.r * 2);
  }
  for (const star of state.stars) {
    const a = star.bright * (0.65 + 0.35 * Math.sin(elapsed * 1.6 + star.tw));
    ctx.fillStyle = `rgba(225, 235, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ember, the system's star: a small fierce point of light with a halo.
  const sx = 820;
  const sy = 105;
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 46);
  halo.addColorStop(0, 'rgba(255, 190, 90, 0.85)');
  halo.addColorStop(0.25, 'rgba(255, 140, 60, 0.28)');
  halo.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 46, sy - 46, 92, 92);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(sx, sy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Ember (star)', sx + 12, sy + 4);
}

function drawSite(ctx, site, state, elapsed) {
  const pulse = 1 + 0.04 * Math.sin(elapsed * 2 + site.seed);
  const r = site.radius * pulse;
  // Halo for the anomaly and the belt so danger reads at a glance.
  if (site.kind === 'anomaly') {
    const rg = ctx.createRadialGradient(site.x, site.y, 0, site.x, site.y, ANOMALY.radius + site.radius);
    rg.addColorStop(0, 'rgba(192, 127, 255, 0.20)');
    rg.addColorStop(1, 'rgba(192, 127, 255, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(site.x - 160, site.y - 160, 320, 320);
    ctx.strokeStyle = 'rgba(192, 127, 255, 0.5)';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(site.x, site.y, ANOMALY.radius + site.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (site.kind === 'belt') {
    ctx.strokeStyle = 'rgba(255, 154, 77, 0.35)';
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.arc(site.x, site.y, 185, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const grad = ctx.createRadialGradient(
    site.x - r * 0.35, site.y - r * 0.4, r * 0.1, site.x, site.y, r,
  );
  grad.addColorStop(0, site.color);
  grad.addColorStop(1, site.colorDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(site.x, site.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(223, 231, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Procedural surface detail, seeded per site so it never changes between frames.
  const rnd = createRandom(site.seed);
  if (site.kind === 'planet' || site.kind === 'moon') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(site.x, site.y, r, 0, Math.PI * 2);
    ctx.clip();
    if (site.kind === 'planet') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (let i = 0; i < 3; i += 1) {
        const by = site.y - r * 0.6 + i * r * 0.55 + rnd() * 8;
        ctx.beginPath();
        ctx.ellipse(site.x, by, r * 1.05, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let i = 0; i < 6; i += 1) {
        const cx = site.x + (rnd() - 0.5) * r * 1.3;
        const cy = site.y + (rnd() - 0.5) * r * 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, 3 + rnd() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  if (site.kind === 'asteroid') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    for (let i = 0; i < 5; i += 1) {
      const cx = site.x + (rnd() - 0.5) * r * 1.2;
      const cy = site.y + (rnd() - 0.5) * r * 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 3 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (site.kind === 'derelict') {
    // A dead ship: a long hull, a broken spine, blinking dead lights.
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#c8d4f2';
    ctx.fillRect(-26, -6, 52, 12);
    ctx.fillStyle = '#54649e';
    ctx.fillRect(-8, -12, 18, 6);
    ctx.fillStyle = '#ff5d6c';
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 1.2));
    ctx.beginPath();
    ctx.arc(20, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (site.kind === 'anomaly') {
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.strokeStyle = 'rgba(230, 200, 255, 0.8)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.35 + i * 0.22), elapsed * 0.6 + i * 2.1, elapsed * 0.6 + i * 2.1 + 4.2);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (site.kind === 'belt') {
    const rnd2 = createRandom(site.seed + 7);
    ctx.fillStyle = '#d8a06a';
    for (let i = 0; i < 12; i += 1) {
      const a = rnd2() * Math.PI * 2;
      const d = 14 + rnd2() * (r - 18);
      ctx.beginPath();
      ctx.arc(site.x + Math.cos(a) * d, site.y + Math.sin(a) * d, 2 + rnd2() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Name label, always legible; surveyed sites earn a check and a dimmer label.
  ctx.font = FONT_BOLD;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const labelY = site.y + r + 18;
  ctx.fillStyle = site.harvested ? COLORS.teal : COLORS.text;
  ctx.fillText(site.harvested ? `✓ ${site.name}` : site.name, site.x, labelY);
  if (site.scanned && !site.harvested) {
    ctx.font = FONT;
    ctx.fillStyle = COLORS.he3;
    ctx.fillText(`He-3 ${site.yield.he3} · ore ${site.yield.ore}`, site.x, labelY + 16);
  }
  // Selected site: a bright ring and a dashed guide line from the ship.
  if (state.selected === site) {
    ctx.strokeStyle = COLORS.selected;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(site.x, site.y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(site.x, site.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Scan range around the ship, so the player can see when E will answer.
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(state.ship.x, state.ship.y, SCAN_RANGE, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRocks(ctx, state) {
  for (const rock of state.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#8a6a4d';
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i <= points; i += 1) {
      const a = (i / points) * Math.PI * 2;
      const rr = rock.r * (0.8 + 0.2 * Math.sin(rock.seed + i * 2.7));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(223, 231, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawHome(ctx, state, elapsed) {
  const home = state.home;
  ctx.save();
  ctx.translate(home.x, home.y);
  const blink = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
  ctx.strokeStyle = `rgba(255, 217, 77, ${0.5 + 0.4 * blink})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(-home.radius, -home.radius, home.radius * 2, home.radius * 2);
  ctx.fillStyle = '#2a2113';
  ctx.fillRect(-home.radius + 3, -home.radius + 3, home.radius * 2 - 6, home.radius * 2 - 6);
  ctx.fillStyle = COLORS.credits;
  ctx.fillRect(-14, -5, 28, 10);
  ctx.fillStyle = '#0d1531';
  ctx.font = FONT_BOLD;
  ctx.textAlign = 'center';
  ctx.fillText('H', 0, 5);
  ctx.restore();
  ctx.font = FONT_BOLD;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.credits;
  ctx.fillText(home.name, home.x, home.y + home.radius + 18);
  ctx.font = FONT;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('refuel — dock & press D', home.x, home.y + home.radius + 34);
}

function drawShip(ctx, state, elapsed) {
  const ship = state.ship;
  // Engine flame, flickering while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(elapsed * 40) * 5;
    const bx = ship.x - Math.cos(ship.heading) * SHIP.radius;
    const by = ship.y - Math.sin(ship.heading) * SHIP.radius;
    const grad = ctx.createRadialGradient(bx, by, 0, bx, by, flick + 8);
    grad.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 120, 40, 0.6)');
    grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx - Math.cos(ship.heading) * flick * 0.5, by - Math.sin(ship.heading) * flick * 0.5, flick + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Drift trail: a short fading line behind the velocity.
  if (ship.speed > 30) {
    const tx = ship.x - (ship.vx / ship.speed) * 34;
    const ty = ship.y - (ship.vy / ship.speed) * 34;
    const grad = ctx.createLinearGradient(ship.x, ship.y, tx, ty);
    grad.addColorStop(0, 'rgba(127, 227, 255, 0.55)');
    grad.addColorStop(1, 'rgba(127, 227, 255, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  // Hull: a dart silhouette the eye can find in one frame.
  ctx.fillStyle = '#e8eefc';
  ctx.beginPath();
  ctx.moveTo(SHIP.radius + 6, 0);
  ctx.lineTo(-SHIP.radius, -9);
  ctx.lineTo(-SHIP.radius + 5, 0);
  ctx.lineTo(-SHIP.radius, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(-SHIP.radius + 2, -3, 8, 6);
  ctx.fillStyle = '#1b2a55';
  ctx.beginPath();
  ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Low-fuel warning ring.
  if (ship.fuel < 20 && Math.sin(elapsed * 6) > 0) {
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, SHIP.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHud(ctx, state, screen, muted) {
  ctx.fillStyle = COLORS.hud;
  ctx.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
  ctx.fillStyle = COLORS.hudLine;
  ctx.fillRect(0, FIELD.hudHeight - 1, FIELD.width, 1);
  ctx.fillStyle = COLORS.text;
  ctx.font = TITLE_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('KESTREL REACH', 16, 28);
  ctx.font = FONT;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('Survey of the Ember Belt', 16, 48);

  const ship = state.ship;
  bar(ctx, 250, 34, 130, 12, ship.fuel / 100, COLORS.fuel, 'FUEL', `${Math.round(ship.fuel)}`);
  bar(ctx, 400, 34, 110, 12, ship.hull / 100, COLORS.hull, 'HULL', `${Math.max(0, Math.round(ship.hull))}`);
  ctx.font = FONT_BOLD;
  ctx.fillStyle = COLORS.he3;
  ctx.fillText(`He-3 ${state.he3}`, 535, 40);
  ctx.fillStyle = COLORS.ore;
  ctx.fillText(`ORE ${state.ore}`, 625, 40);
  ctx.fillStyle = COLORS.credits;
  ctx.fillText(`CREDITS ${state.credits}`, 715, 40);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`SOL ${state.sol.toFixed(1)} / ${MISSION_SOLS}`, 835, 30);
  ctx.fillStyle = state.surveyed >= WIN_SURVEYS ? COLORS.teal : COLORS.dim;
  ctx.font = FONT;
  ctx.fillText(`SURVEYED ${state.surveyed}/${WIN_SURVEYS}`, 835, 52);

  for (const button of BUTTONS) {
    const hover = false;
    ctx.fillStyle = hover ? '#1a2650' : '#131c3d';
    ctx.fillRect(button.x, button.y, button.w, button.h);
    ctx.strokeStyle = COLORS.hudLine;
    ctx.strokeRect(button.x + 0.5, button.y + 0.5, button.w, button.h);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT_BOLD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let label = button.label;
    if (button.id === 'sound') label = muted ? 'MUTED' : 'SOUND';
    if (button.id === 'pause') label = screen === SCREEN_PAUSED ? 'RESUME' : 'PAUSE';
    ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
}

function drawLog(ctx, state) {
  const panel = LOG_PANEL;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
  ctx.fillStyle = COLORS.hudLine;
  ctx.fillRect(panel.x, panel.y, 1, panel.height);
  let y = panel.y + 30;
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_BIG;
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', panel.x + 16, y);
  y += 22;
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT;
  const objective = `Objective: survey ${WIN_SURVEYS} sites before Sol ${MISSION_SOLS}.`;
  for (const line of wrapText(ctx, objective, panel.width - 32)) {
    ctx.fillText(line, panel.x + 16, y);
    y += 18;
  }
  y += 10;
  ctx.fillStyle = COLORS.hudLine;
  ctx.fillRect(panel.x + 16, y, panel.width - 32, 1);
  y += 24;
  ctx.font = FONT_MONO;
  for (const entry of state.log.entries) {
    if (y > FIELD.height - 125) break;
    ctx.fillStyle = COLORS.teal;
    ctx.fillText(`SOL ${entry.sol.toFixed(1)}`, panel.x + 16, y);
    y += 17;
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT_BOLD;
    ctx.fillText(entry.title, panel.x + 16, y);
    y += 17;
    ctx.fillStyle = COLORS.dim;
    ctx.font = FONT;
    for (const line of wrapText(ctx, entry.body, panel.width - 32)) {
      if (y > FIELD.height - 125) break;
      ctx.fillText(line, panel.x + 16, y);
      y += 17;
    }
    ctx.font = FONT_MONO;
    y += 10;
  }
  // Controls, pinned to the panel's foot.
  ctx.fillStyle = COLORS.faint;
  ctx.font = FONT;
  const controls = [
    'WASD / arrows — thrust',
    'Space — brake',
    'Click — select site',
    'E — scan · D — dock / harvest',
    'P — pause · M — mute · R — restart',
  ];
  let cy = FIELD.height - 16 - (controls.length - 1) * 17;
  for (const line of controls) {
    ctx.fillText(line, panel.x + 16, cy);
    cy += 17;
  }
}

function drawScanReport(ctx, state) {
  const report = state.scanReport;
  // The report answers the scan for a while, then gets out of the way.
  if (!report || state.elapsed - report.at > 8) return;
  const site = report.site;
  const x = 16;
  const y = 420;
  const w = 430;
  const h = 180;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.panelLine;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = COLORS.teal;
  ctx.font = FONT_BIG;
  ctx.textAlign = 'left';
  ctx.fillText(`SCAN REPORT — ${site.name.toUpperCase()}`, x + 16, y + 30);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_BOLD;
  const dist = Math.round(Math.hypot(state.ship.x - site.x, state.ship.y - site.y));
  ctx.fillText(`Distance ${dist} · Hazard: ${site.hazard}`, x + 16, y + 56);
  ctx.fillStyle = COLORS.he3;
  ctx.fillText(`Yield: He-3 ${site.yield.he3}  ·  Ore ${site.yield.ore}  ·  Bonus ${site.yield.bonus} cr`, x + 16, y + 80);
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT;
  let ly = y + 106;
  for (const line of wrapText(ctx, site.blurb, w - 32)) {
    ctx.fillText(line, x + 16, ly);
    ly += 18;
  }
  ctx.fillStyle = site.harvested ? COLORS.teal : COLORS.credits;
  ctx.font = FONT_BOLD;
  ctx.fillText(site.harvested ? '✓ SURVEYED — on the charts' : 'Press D in range to dock & harvest', x + 16, y + h - 14);
}

function dimOverlay(ctx, alpha) {
  ctx.fillStyle = `rgba(4, 7, 18, ${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function centrePanel(ctx, w, h) {
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.panelLine;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  return { x, y, w, h };
}

function drawTitle(ctx, state) {
  dimOverlay(ctx, 0.42);
  // The panel sits on the map's left so the right-hand sites stay visible: the
  // cover still shows the ship, most planets, the HUD and the log at a glance.
  const panel = { x: 36, y: 190, w: 480, h: 430 };
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  ctx.strokeStyle = COLORS.panelLine;
  ctx.lineWidth = 2;
  ctx.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.w, panel.h);
  const cx = panel.x + panel.w / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.credits;
  ctx.font = '700 40px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('KESTREL REACH', cx, panel.y + 66);
  ctx.fillStyle = COLORS.teal;
  ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('— Survey of the Ember Belt —', cx, panel.y + 98);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_BIG;
  const brief = [
    'You fly the survey ship Kestrel.',
    'Seven sites wait in the belt — scan them,',
    'harvest their Helium-3 and ore, and chart',
    'them all before Sol 14. Fuel is the route:',
    'every burn costs, the far sites pay best,',
    'and the Shiver drinks your tanks dry.',
  ];
  let y = panel.y + 140;
  for (const line of brief) {
    ctx.fillText(line, cx, y);
    y += 26;
  }
  y += 12;
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT;
  const controls = [
    'WASD / arrows — thrust    Space — brake    Click — select a site',
    'E — scan    D — dock & harvest at Port Kestrel to refuel',
    'P — pause    M — mute    R — restart',
  ];
  for (const line of controls) {
    ctx.fillText(line, cx, y);
    y += 22;
  }
  y += 18;
  ctx.fillStyle = COLORS.credits;
  ctx.font = FONT_BIG;
  const blink = 0.55 + 0.45 * Math.sin(Date.now() / 350);
  ctx.globalAlpha = blink;
  ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', cx, y);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  dimOverlay(ctx, 0.5);
  const panel = centrePanel(ctx, 420, 160);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PAUSED', FIELD.width / 2, panel.y + 66);
  ctx.fillStyle = COLORS.dim;
  ctx.font = FONT_BIG;
  ctx.fillText('P or click PAUSE to resume', FIELD.width / 2, panel.y + 108);
  ctx.textAlign = 'left';
}

function drawOver(ctx, state) {
  dimOverlay(ctx, 0.6);
  const panel = centrePanel(ctx, 640, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.won ? COLORS.teal : COLORS.danger;
  ctx.font = '700 40px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.won ? 'MISSION COMPLETE' : 'MISSION FAILED', FIELD.width / 2, panel.y + 64);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT_BIG;
  let y = panel.y + 108;
  for (const line of wrapText(ctx, state.overReason, 560)) {
    ctx.fillText(line, FIELD.width / 2, y);
    y += 26;
  }
  y += 18;
  ctx.fillStyle = COLORS.he3;
  ctx.font = FONT_MONO_BIG;
  ctx.fillText(`He-3 ${state.he3}    Ore ${state.ore}    Credits ${state.credits}`, FIELD.width / 2, y);
  y += 30;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`Surveyed ${state.surveyed}/${WIN_SURVEYS} sites    ·    Sol ${state.sol.toFixed(1)} of ${MISSION_SOLS}`, FIELD.width / 2, y);
  y += 44;
  ctx.fillStyle = COLORS.credits;
  ctx.font = FONT_BIG;
  ctx.fillText('PRESS R TO FLY AGAIN', FIELD.width / 2, y);
  ctx.textAlign = 'left';
}

/** Paint one frame. `screen` is one of the SCREEN_* constants. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function render(state, screen, elapsed, muted) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawStarfield(ctx, state, elapsed);
    drawRocks(ctx, state);
    for (const site of state.sites) drawSite(ctx, site, state, elapsed);
    drawScanReport(ctx, state);
    drawHome(ctx, state, elapsed);
    drawShip(ctx, state, elapsed);
    drawLog(ctx, state);
    drawHud(ctx, state, screen, muted);
    if (screen === SCREEN_TITLE) drawTitle(ctx, state);
    if (screen === SCREEN_PAUSED) drawPaused(ctx);
    if (screen === SCREEN_OVER) drawOver(ctx, state);
  }
  return { render };
}
