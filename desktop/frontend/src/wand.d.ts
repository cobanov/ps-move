/// <reference types="vite/client" />
declare module "*wand.js" {
  export function model(stage: HTMLElement): {
    draw(
      d: Partial<import("../../../sdk/typescript/index.ts").Device>,
      optical: boolean,
    ): void;
    dispose(): void;
  };
}
