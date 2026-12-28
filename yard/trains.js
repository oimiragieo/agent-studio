// Trains, and where their wagons can go.
import * as THREE from './vendor/three.js';
import { main, siding, underHill } from './scenery.js';
import { engine, roll, wagon } from './stock.js';

const PITCH = 2.12;
export const SPEED = 3.4;
const LONGEST = 7;

export class Train {
  constructor(world, color, at) {
    this.world = world;
    this.at = at;
    this.engine = engine(color);
    this.wagons = [];
    this.smoke = 0;
    world.scene.add(this.engine);
    this.place();
  }

  /** Lower a new wagon onto the back of the train. */
  couple(kind, { dropped = true } = {}) {
    const w = wagon(kind);
    w.lift = dropped ? 5 : 0;
    this.wagons.push(w);
    this.world.scene.add(w);
    // The tunnel cannot keep up with a very busy session, so the oldest goes early.
    if (this.wagons.length > LONGEST + 4) {
      const [oldest] = this.wagons;
      this.uncouple(oldest);
      oldest.discard();
    }
    if (dropped) this.world.tween(0.9, t => (w.lift = 5 * (1 - t)));
    this.place();
    return w;
  }

  /** Take a wagon out and close the gap it leaves. */
  uncouple(w) {
    const i = this.wagons.indexOf(w);
    if (i < 0) return;
    this.wagons.splice(i, 1);
    for (const behind of this.wagons.slice(i)) behind.slack = (behind.slack ?? 0) + PITCH;
  }

  update(dt, speed = SPEED) {
    this.at += speed * dt;
    // Long trains lose their oldest wagon in the tunnel, where nobody sees it go.
    const oldest = this.wagons[0];
    if (this.wagons.length > LONGEST && underHill(oldest.position, 1)) {
      this.uncouple(oldest);
      oldest.discard();
    }
    for (const w of this.wagons) if (w.slack) w.slack = Math.max(0, w.slack - dt * 2.4);
    this.place();
    this.smoke -= dt * speed;
    if (speed > 0.2 && this.smoke < 0 && !underHill(this.engine.position)) {
      this.smoke = 0.95;
      this.whistle(0);
    }
  }

  whistle(strength = 1) {
    const { chimney } = this.engine;
    for (let i = 0; i <= strength * 4; i++)
      this.world.puff(this.engine.localToWorld(chimney.clone()), strength);
  }

  place() {
    main.place(this.engine, this.at, 1.4);
    roll(this.engine, this.at);
    this.engine.updateMatrixWorld();
    this.wagons.forEach((w, i) => {
      const d = this.at - 2.35 - i * PITCH - (w.slack ?? 0);
      main.place(w, d);
      w.position.y = w.lift;
      roll(w, d);
    });
  }

  remove() {
    this.engine.removeFromParent();
    for (const w of this.wagons) w.discard();
    this.wagons = [];
  }
}

/** The siding: where stopped wagons end up. The oldest leaves when it is full. */
export class Siding {
  constructor(world) {
    this.world = world;
    this.wagons = [];
  }

  async take(w) {
    const from = w.position.clone();
    const turn = w.rotation.y;
    this.wagons.push(w);
    if (this.wagons.length > 6) {
      const gone = this.wagons.shift();
      this.world.tween(0.5, t => gone.scale.setScalar(1 - t * 0.999)).then(() => gone.discard());
      this.wagons.slice(0, -1).forEach((other, i) => {
        const [a, b] = [other.position.x, spot(i).x];
        this.world.tween(1, t => (other.position.x = a + (b - a) * t));
      });
    }
    const to = spot(this.wagons.length - 1);
    // Swing it over by crane: up, across, down.
    await this.world.tween(1.5, (t, linear) => {
      w.position.lerpVectors(from, to, THREE.MathUtils.smootherstep(linear, 0, 1));
      w.position.y = Math.sin(linear * Math.PI) * 4;
      w.rotation.y = turn * (1 - t);
    });
  }

  clear() {
    for (const w of this.wagons) w.discard();
    this.wagons = [];
  }

  show(on) {
    for (const w of this.wagons) w.visible = on;
  }
}
const spot = i => siding.at(1.5 + i * PITCH);
