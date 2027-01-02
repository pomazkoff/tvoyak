import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  hrefWithoutPrivatePack,
  privatePackFromSearch,
} from "@/lib/private-packs/home-query";

const homeScreen = readFileSync("src/components/home-screen.tsx", "utf8");
const homePage = readFileSync("src/app/page.tsx", "utf8");

describe("приватный пак на главной", () => {
  it("читает slug только из ?pack=", () => {
    expect(privatePackFromSearch("?pack=kazahi-1")).toBe("kazahi-1");
    expect(privatePackFromSearch("pack=kazahi-1&utm_source=ya")).toBe(
      "kazahi-1",
    );
    expect(privatePackFromSearch("?pack=%20party-3012%20")).toBe("party-3012");
    expect(privatePackFromSearch("?pack=")).toBe("");
    expect(privatePackFromSearch("?pack=+++")).toBe("");
    expect(privatePackFromSearch("?utm_source=ya")).toBe("");
    expect(privatePackFromSearch("")).toBe("");
  });

  it("снимает pack из адреса и оставляет остальные параметры", () => {
    expect(hrefWithoutPrivatePack("/", "?pack=kazahi-1")).toBe("/");
    expect(
      hrefWithoutPrivatePack(
        "/",
        "?utm_source=ya&pack=kazahi-1&utm_medium=cpc",
      ),
    ).toBe("/?utm_source=ya&utm_medium=cpc");
    expect(hrefWithoutPrivatePack("/", "?theme=newyear")).toBe(
      "/?theme=newyear",
    );
  });

  it("на главной нет поля ввода пака, slug берётся из адреса", () => {
    expect(homeScreen).not.toContain("Приватный пак</");
    expect(homeScreen).not.toContain('id="private-pack"');
    expect(homeScreen).not.toContain("party-3012");
    expect(homeScreen).not.toContain("<details");
    expect(homeScreen).toContain("useSearchParams");
    expect(homeScreen).toContain("privatePackFromSearch");
    expect(homeScreen).toContain("hrefWithoutPrivatePack");
    expect(homeScreen).toContain("Приватный пак:");
    expect(homeScreen).toContain("privatePack: privatePack.trim()");
    expect(homePage).toContain("Suspense");
    expect(homePage).toContain("HomeScreenFromUrl");
  });
});
