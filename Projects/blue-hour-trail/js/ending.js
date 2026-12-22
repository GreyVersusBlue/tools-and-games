// The ending at the lookout (AU24): when the walker arrives, and when the walker
// has left again. Pure, so test/audio.mjs can hold it under bare Node.
//
// A visit is one arrival. Arrival is within `arrive` metres of the bench (the
// trail's end; the tower stands 13 m past it), and the visit is over only once
// the walker is past `leave`, so standing at the rail and shuffling about never
// arrives twice. The first frame reads where the walker is and fires nothing:
// a page that starts at the lookout (a debug teleport before the first frame,
// a save that ever remembers a place) does not stage an arrival nobody walked.
// The game does not replay the ending; if it ever does, that replay is a new
// visit and walks out of the radius and back in like any other.

export const ARRIVE_R = 6;
export const LEAVE_R = 20;

export function createEnding(center, { arrive = ARRIVE_R, leave = LEAVE_R } = {}) {
  let inside = null;
  return {
    /** 'arrive' on the frame a visit begins, 'leave' on the frame it ends, else null. */
    update(x, z) {
      const d = Math.hypot(x - center.x, z - center.z);
      if (inside === null) { inside = d < arrive; return null; }
      if (!inside && d < arrive) { inside = true; return 'arrive'; }
      if (inside && d > leave) { inside = false; return 'leave'; }
      return null;
    },
    inside: () => inside === true,
  };
}
