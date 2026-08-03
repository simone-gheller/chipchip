import { describe, expect, it } from "vitest";
import { LamportClock } from "./lamport-clock";

describe("LamportClock", () => {
  it("increments by 1 on each local tick", () => {
    const clock = new LamportClock();
    expect(clock.tick()).toBe(1);
    expect(clock.tick()).toBe(2);
    expect(clock.tick()).toBe(3);
  });

  it("jumps to max(local, remote) + 1 on receive", () => {
    const clock = new LamportClock();
    clock.tick(); // 1
    clock.tick(); // 2
    expect(clock.receive(10)).toBe(11);
  });

  it("still advances past its own value when the remote clock is behind", () => {
    const clock = new LamportClock();
    clock.tick(); // 1
    clock.tick(); // 2
    clock.tick(); // 3
    expect(clock.receive(1)).toBe(4);
  });
});
