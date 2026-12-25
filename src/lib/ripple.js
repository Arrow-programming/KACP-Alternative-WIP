/**
 * Sends a pulse across a button from the point where it was clicked.
 * The pulse is drawn in an overlay on `body`, so the button itself is never modified.
 * @module lib/ripple
 */
const BUTTONS = 'button, [role="button"], .button-primary, .button-secondary, .nav-create, .nav-login, .btn';

document.addEventListener('click', event => {
  const button = event.target.closest?.(BUTTONS);
  if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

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
