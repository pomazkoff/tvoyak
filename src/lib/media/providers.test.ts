import { describe, expect, it } from "vitest";
import {
  firstProvider,
  nextProvider,
  shouldAskTapInsteadOfGivingUp,
} from "@/lib/media/providers";

const vk = "https://vkvideo.ru/video_ext.php?oid=-1&id=2&hash=abc";

describe("firstProvider", () => {
  it("для «только звук» со своим файлом берёт audio, а не YouTube", () => {
    expect(
      firstProvider({
        kind: "video",
        curtain: true,
        audio_url: "/media/clip.mp3",
        youtube_id: "dQw4w9wgGcQ",
        vk_url: vk,
      }),
    ).toBe("none");
    expect(
      firstProvider({
        kind: "music",
        curtain: true,
        audio_url: "https://audio-ssl.itunes.apple.com/preview.m4a",
      }),
    ).toBe("none");
  });

  it("для «Угадайте по звуку» без своего файла начинает с VK", () => {
    expect(
      firstProvider({
        kind: "video",
        curtain: true,
        youtube_id: null,
        vk_url: vk,
        audio_url: null,
      }),
    ).toBe("vk");
  });

  it("без хеша VK переходит к YouTube", () => {
    expect(
      firstProvider({
        kind: "video",
        curtain: true,
        vk_url: "https://vkvideo.ru/video-1_2",
        youtube_id: "abc",
      }),
    ).toBe("youtube");
  });
});

describe("nextProvider и жест, если ролик не заиграл", () => {
  it("после VK уходит на YouTube, если он есть", () => {
    const cell = {
      kind: "video" as const,
      curtain: true,
      vk_url: vk,
      youtube_id: "abc",
    };
    expect(nextProvider(cell, "vk")).toBe("youtube");
    expect(shouldAskTapInsteadOfGivingUp(cell, "vk")).toBe(false);
  });

  it("у VK-только вопроса «Угадайте по звуку» не прячет плеер, а просит нажать", () => {
    const cell = {
      kind: "video" as const,
      curtain: true,
      vk_url: vk,
      youtube_id: null,
      rutube_url: null,
      audio_url: null,
    };
    expect(nextProvider(cell, "vk")).toBe("none");
    expect(shouldAskTapInsteadOfGivingUp(cell, "vk")).toBe(true);
  });

  it("после ошибки YouTube без Rutube тоже просит жест, а не пустой экран", () => {
    expect(
      shouldAskTapInsteadOfGivingUp(
        { kind: "video", curtain: true, youtube_id: "abc" },
        "youtube",
      ),
    ).toBe(true);
  });
});
