/**
 * Click and hover feedback that depends on whether a button has a visible box.
 * Boxed buttons get a pulse from the clicked point, drawn in an overlay on `body`.
 * Buttons without a box are marked `data-text-hover`, so only their text reacts (hover.css).
 * @module lib/ripple
 */
const BUTTONS = 'button, [role="button"], .button-primary, .button-secondary, .nav-create, .nav-login, .btn';

const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
const invisible = color => color === 'transparent' || /(,\s*0|\/\s*0%?)\)$/.test(color);

// A box is a border on all four sides (a tab's underline doesn't count) or a solid fill.
function isBoxed(element) {
  const style = getComputedStyle(element);
  const bordered = SIDES.every(side => parseFloat(style[`border${side}Width`]) > 0
    && !['none', 'hidden'].includes(style[`border${side}Style`])
    && !invisible(style[`border${side}Color`]));
  return bordered || !invisible(style.backgroundColor) || style.backgroundImage !== 'none';
}

// True when the text is already the theme green, so hovering needs a different shade.
function isAccent(element) {
  const style = getComputedStyle(element);
  const hex = style.getPropertyValue('--primary').trim().slice(1);
  return style.color === `rgb(${hex.match(/../g)?.map(pair => parseInt(pair, 16)).join(', ')})`;
}

// Links and summaries that act as buttons also need the text-only hover.
const HOVERABLE = `${BUTTONS}, summary, .site-nav a, .nav-account-menu > a, .docs-section-nav a, .notifications-back`;

// Checked as the pointer enters, while the hover transition is still at its resting style.
// Stored as data attributes because React overwrites className when a tab is selected.
document.addEventListener('pointerover', event => {
  const button = event.target.closest?.(HOVERABLE);
  if (!button || button.contains(event.relatedTarget)) return;
  button.toggleAttribute('data-text-hover', !isBoxed(button));
  // Read before the hover color has moved away from its resting value.
  button.toggleAttribute('data-accent', isAccent(button));
}, true);

document.addEventListener('click', event => {
  const button = event.target.closest?.(BUTTONS);
  if (!button || !isBoxed(button) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const rect = button.getBoundingClientRect();
  const style = getComputedStyle(button);
  // Keyboard clicks have no pointer position, so start from the middle.
  const x = event.detail ? event.clientX - rect.left : rect.width / 2;
  const y = event.detail ? event.clientY - rect.top : rect.height / 2;
  // Large enough to reach the farthest corner.
  const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));

  const clip = document.createElement('span');
  clip.setAttribute('aria-hidden', 'true');
  clip.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;`
    + `border-radius:${style.borderRadius};overflow:hidden;pointer-events:none;z-index:2147483647`;
  const pulse = document.createElement('span');
  pulse.style.cssText = `position:absolute;left:${x - radius}px;top:${y - radius}px;width:${radius * 2}px;height:${radius * 2}px;`
    + `border-radius:50%;background:${style.color}`;
  clip.append(pulse);

  // True while the button is still in the same place with nothing covering the clicked point.
  const stillThere = () => {
    if (!button.isConnected) return false;
    if (button.checkVisibility && !button.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const now = button.getBoundingClientRect();
    // A few pixels of slack allows for the hover lift.
    if (['left', 'top', 'width', 'height'].some(side => Math.abs(now[side] - rect[side]) > 3)) return false;
    const top = document.elementFromPoint(rect.left + x, rect.top + y);
    return button.contains(top);
  };

  // Wait a frame so the click has opened or closed whatever it was going to.
  requestAnimationFrame(() => {
    if (!stillThere()) return;
    document.body.append(clip);
    pulse.animate(
      [{ transform: 'scale(0)', opacity: 0.35 }, { transform: 'scale(1)', opacity: 0 }],
      { duration: 500, easing: 'ease-out' },
    ).finished.finally(() => clip.remove());

    // Keep checking, for things that close or move after a delay.
    const watch = () => {
      if (!clip.isConnected) return;
      if (stillThere()) requestAnimationFrame(watch);
      else clip.remove();
    };
    requestAnimationFrame(watch);
  });
}, true);
