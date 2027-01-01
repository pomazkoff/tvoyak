/** Полифиллы для Chrome 79 / Safari 13. Подключаются до гидратации. */

type MutableProto = {
  replaceAll?: (search: string | RegExp, replace: string) => string;
  at?: (index: number) => string | undefined;
};

export function installLegacyPolyfills(
  root: typeof globalThis = globalThis,
): void {
  const g = root as typeof globalThis & { globalThis?: typeof globalThis };
  if (typeof g.globalThis === "undefined") {
    g.globalThis = g;
  }

  const str = String.prototype as unknown as MutableProto;
  if (!str.replaceAll) {
    str.replaceAll = function replaceAll(
      this: string,
      search: string | RegExp,
      replace: string,
    ): string {
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError("replaceAll must be called with a global RegExp");
        }
        return this.replace(search, replace);
      }
      return this.split(String(search)).join(String(replace));
    };
  }

  const objectCtor = Object as ObjectConstructor & {
    hasOwn?: (object: object, key: PropertyKey) => boolean;
  };
  if (!objectCtor.hasOwn) {
    objectCtor.hasOwn = function hasOwn(object: object, key: PropertyKey) {
      return Object.prototype.hasOwnProperty.call(object, key);
    };
  }

  const arr = Array.prototype as unknown as {
    at?: (index: number) => unknown;
  };
  if (!arr.at) {
    arr.at = function at(this: unknown[], index: number) {
      const n = Math.trunc(index) || 0;
      const i = n < 0 ? this.length + n : n;
      return i < 0 || i >= this.length ? undefined : this[i];
    };
  }

  if (!str.at) {
    str.at = function at(this: string, index: number) {
      const n = Math.trunc(index) || 0;
      const i = n < 0 ? this.length + n : n;
      return i < 0 || i >= this.length ? undefined : this.charAt(i);
    };
  }

  const promiseCtor = Promise as PromiseConstructor & {
    allSettled?: typeof Promise.allSettled;
  };
  if (!promiseCtor.allSettled) {
    promiseCtor.allSettled = function allSettled<T>(
      values: Iterable<T | PromiseLike<T>>,
    ) {
      return Promise.all(
        Array.from(values, (value) =>
          Promise.resolve(value).then(
            (v) => ({ status: "fulfilled" as const, value: v }),
            (reason: unknown) => ({ status: "rejected" as const, reason }),
          ),
        ),
      );
    } as typeof Promise.allSettled;
  }
}
