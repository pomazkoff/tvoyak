import { describe, expect, it } from "vitest";
import {
  isPrivatePackImage,
  privatePackStoragePath,
} from "@/lib/private-packs/images";

describe("путь картинки приватного пака", () => {
  it("принимает только внутренний путь бакета", () => {
    const path =
      "private-pack://0b0f6a3e-8c1d-4a51-9f3e-2b7c8d9e0f11/1b0f6a3e-8c1d-4a51-9f3e-2b7c8d9e0f11.jpg";
    expect(isPrivatePackImage(path)).toBe(true);
    expect(privatePackStoragePath(path)).toBe(
      "0b0f6a3e-8c1d-4a51-9f3e-2b7c8d9e0f11/1b0f6a3e-8c1d-4a51-9f3e-2b7c8d9e0f11.jpg",
    );
    expect(privatePackStoragePath("private-pack://../secret.jpg")).toBeNull();
    expect(isPrivatePackImage("https://example.com/a.jpg")).toBe(false);
  });
});
