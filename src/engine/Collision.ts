import type { Rect } from "../types/game";

/**
 * Shrinks a bounding box slightly for fair, responsive arcade hit detection.
 */
export function shrinkRect(r: Rect, padX: number, padY: number): Rect {
  return {
    x: r.x + padX,
    y: r.y + padY,
    w: Math.max(4, r.w - padX * 2),
    h: Math.max(4, r.h - padY * 2),
  };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Checks if player passed dangerously close to an obstacle without colliding.
 */
export function isNearMiss(playerBox: Rect, obstacleBox: Rect, margin = 22): boolean {
  const expanded: Rect = {
    x: obstacleBox.x - margin,
    y: obstacleBox.y - margin,
    w: obstacleBox.w + margin * 2,
    h: obstacleBox.h + margin * 2,
  };
  return rectsIntersect(playerBox, expanded) && !rectsIntersect(playerBox, obstacleBox);
}
