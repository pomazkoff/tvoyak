import { describe, expect, it } from "vitest";
import { installLegacyPolyfills } from "./polyfills";

describe("полифиллы старых браузеров", () => {
  it("ставит replaceAll и allSettled, если их нет", async () => {
    const proto = String.prototype as unknown as {
      replaceAll?: unknown;
    };
    const saved = proto.replaceAll;
    proto.replaceAll = undefined;
    const promiseCtor = Promise as PromiseConstructor & {
      allSettled?: unknown;
    };
    const savedAll = promiseCtor.allSettled;
    promiseCtor.allSettled = undefined as unknown as typeof Promise.allSettled;
    installLegacyPolyfills();
    expect("a-b-a".replaceAll("a", "c")).toBe("c-b-c");
    const settled = await Promise.allSettled([
      Promise.resolve(1),
      Promise.reject(new Error("x")),
    ]);
    expect(settled[0]?.status).toBe("fulfilled");
    expect(settled[1]?.status).toBe("rejected");
    proto.replaceAll = saved;
    promiseCtor.allSettled = savedAll;
  });
});
