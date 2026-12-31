import sharp from "sharp";
import { describe, expect, it } from "vite-plus/test";
import { transformImage } from "../src/transform.ts";

describe("transformImage", () => {
  it("fills transparent areas with white in JPEGs", async () => {
    const original = await sharp({
      create: { width: 400, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const output = await transformImage(
      original,
      { width: 320, ratio: "1:1", quality: "standard", format: "jpg" },
      [50, 50],
    );
    expect(await sharp(output).metadata()).toMatchObject({
      format: "jpeg",
      width: 300,
      height: 300,
    });
    const { channels } = await sharp(output).stats();
    expect(channels.map((c) => c.min)).toEqual([255, 255, 255]);
  });
});
