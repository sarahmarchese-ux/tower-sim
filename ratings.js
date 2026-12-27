// The tower's star rating: the scoreboard, and the tech tree.
//
// Every tower starts at 1★. Each target below is a population to reach
// and, from 3★ on, something more: rooms the tower must have (`needs`), or
// how many floors high it must stand (`height`). Stars are never
// taken away: a tower that dips back under a target keeps its stars, as in
// SimTower. 2★ at 100 people unlocks shops, hotel rooms, restaurants,
// Housekeeping and the Security office; 3★ at 300 people, with a
// Housekeeping room and a Security office whose staff are hired, unlocks
// basements, Parking and the Snack Bar (rooms.js: `unlocksAt`,
// BASEMENTS_AT_STARS); 4★ at 1,000 people in a tower 25 floors high is for
// express elevators and sky lobbies (docs/milestone-15-plan.md).

const STAR_TARGETS = [
  { stars: 2, population: 100, unlocks: "Shops, hotel rooms, the Restaurant and service rooms unlock." },
  { stars: 3, population: 300, needs: ["housekeeping", "security"], unlocks: "Basements, Parking and the Snack Bar unlock." },
  // Both numbers were looked at in milestone 15's playtest, and kept.
  { stars: 4, population: 1000, height: 25, unlocks: "Express elevators and sky lobbies unlock." },
];

// Rooms a star can need, and how the checklist names them. "Staffed" means
// its staff are hired (the room is occupied), whether or not they're on
// shift right now.
const STAR_NEEDS = {
  housekeeping: "Housekeeping",
  security: "Security office",
};

// The target for a given star rating.
function starTarget(stars) {
  return STAR_TARGETS.find((target) => target.stars === stars);
}

// What it takes to reach a target, for a locked button's reason:
// "grow the tower to 300 people, with Housekeeping and a Security office",
// or "grow the tower to 1,000 people, 25 floors high".
function howToReach(target) {
  const needs = (target.needs || []).map((need) => (need === "security" ? "a Security office" : STAR_NEEDS[need]));
  const extras = [];
  if (target.height) extras.push(`${target.height} floors high`);
  if (needs.length) extras.push(`with ${needs.join(" and ")}`);
  const people = `grow the tower to ${target.population.toLocaleString()} people`;
  return extras.length ? `${people}, ${extras.join(", ")}` : `${people} first`;
}

const Ratings = {
  stars: 1,

  update() {
    const next = this.nextTarget();
    if (!next || People.population() < next.population) return;
    if (!this.checklist(next).every((item) => item.done)) return;
    this.stars = next.stars;
    UI.announce(`${"★".repeat(this.stars)} Your tower is now ${this.stars}-star! ${next.population.toLocaleString()} people live and work here${next.height ? `, ${next.height} floors high` : ""}. ${next.unlocks}`);
  },

  // The next target to aim for, or null once every star is earned.
  nextTarget() {
    return STAR_TARGETS.find((target) => target.stars > this.stars) || null;
  },

  // What a target needs besides people, whether the tower has it, and how
  // the top bar words it: "Housekeeping ✓" for a room (there once it's
  // staffed), "Height: 18 / 25 floors" for a height.
  checklist(target) {
    const items = (target.needs || []).map((need) => {
      const done = World.rooms.some((room) => room.type === need && room.status === "occupied");
      return { text: `${STAR_NEEDS[need]} ${done ? "✓" : "✗"}`, done };
    });
    if (target.height) {
      const height = World.height();
      items.push({ text: `Height: ${height} / ${target.height} floors`, done: height >= target.height });
    }
    return items;
  },
};
