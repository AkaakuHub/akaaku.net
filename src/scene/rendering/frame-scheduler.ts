interface FrameClock {
  now(): number;
  request(callback: FrameRequestCallback): number;
  cancel(id: number): void;
}

const browserClock: FrameClock = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

export class FrameScheduler {
  private capacity = 2;
  private frame = 0;
  private previous = 0;
  private submitted = 0;
  private waiting = false;
  private running = false;
  private active = true;

  constructor(
    private readonly render: (time: number, seconds: number) => boolean,
    private readonly completed: () => Promise<void>,
    private readonly failed: (error: Error) => void,
    private readonly clock: FrameClock = browserClock,
  ) {}

  request(): void {
    if (!this.active || this.frame || this.waiting) return;
    if (!this.running) this.previous = this.clock.now() - 1000 / 60;
    this.running = true;
    this.frame = this.clock.request(this.tick);
  }

  setActive(active: boolean): void {
    this.active = active;
    if (active) return;
    this.clock.cancel(this.frame);
    this.frame = 0;
    this.waiting = false;
    this.running = false;
  }

  private readonly tick = (time: number): void => {
    this.frame = 0;
    if (!this.active) return;
    if (this.submitted >= this.capacity) {
      this.waiting = true;
      return;
    }
    try {
      const started = this.clock.now();
      const animate = this.render(time, (time - this.previous) / 1000);
      this.previous = time;
      this.submitted++;
      void this.completed().then(() => {
        this.submitted--;
        const elapsed = this.clock.now() - started;
        if (elapsed >= 1000 / 30) this.capacity = 1;
        else if (elapsed <= 1000 / 60) this.capacity = 2;
        if (!this.waiting || !this.active || this.submitted >= this.capacity) return;
        this.waiting = false;
        this.request();
      }, this.fail);
      if (animate) this.request();
      else this.running = false;
    } catch (error) {
      this.fail(error);
    }
  };

  private readonly fail = (error: unknown): void => {
    this.setActive(false);
    this.failed(error instanceof Error ? error : new Error(String(error)));
  };
}
