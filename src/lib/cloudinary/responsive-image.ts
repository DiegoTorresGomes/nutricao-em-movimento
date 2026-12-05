const versionedUpload =
  /^(https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/)(v\d+\/[^?#\s]+\.(?:avif|jpe?g|png|webp))$/i;

const imageWidths = {
  cover: [360, 640, 768, 960, 1280, 1600],
  card: [320, 480, 640, 800],
  thumbnail: [112, 224, 336],
} as const;

export function responsiveImageProps(
  src: string,
  sizes: string,
  variant: keyof typeof imageWidths = "cover",
) {
  // Restrict rewriting to original versioned uploads. Keep custom, signed,
  // unversioned and previously transformed sources as stored.
  const upload = versionedUpload.exec(src);
  if (!upload) return { src };

  const [, base, asset] = upload;
  const widths = imageWidths[variant];
  const atWidth = (width: number) =>
    `${base}c_scale,w_${width}/f_auto/q_auto/${asset}`;

  return {
    src: atWidth(widths[1]),
    srcSet: widths.map((width) => `${atWidth(width)} ${width}w`).join(", "),
    sizes,
  };
}
