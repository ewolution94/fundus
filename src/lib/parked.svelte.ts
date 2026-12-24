/**
 * A tool's work set aside while something of it is worked on in another tool: Song to video sends its
 * picture to Remove background or Resize & crop, and the song waits here. The other tool's result
 * then offers the way back first (NextTools), and the tool takes its work up again when it opens.
 * One at a time, in memory only: close the tab and it's gone.
 */

class Parked {
  /** The tool that waits. */
  tool = $state<string | null>(null);
  #work: unknown = null;

  park(tool: string, work: unknown) {
    this.tool = tool;
    this.#work = work;
  }

  /** The work back, once; null when nothing of this tool's waits. */
  take<T>(tool: string): T | null {
    if (this.tool !== tool) return null;
    const work = this.#work as T;
    this.tool = null;
    this.#work = null;
    return work;
  }
}

export const parked = new Parked();
