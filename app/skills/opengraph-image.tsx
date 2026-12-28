import { getSkillsHeading } from "@/api/skills/requests";
import { ogImageContentType, ogImageSize, renderOgImage } from "@/lib/og-image";

export const alt = "보유 기술";
export const size = ogImageSize;
export const contentType = ogImageContentType;

export const revalidate = 300;

export default async function Image() {
  const heading = await getSkillsHeading();
  return renderOgImage({
    title: heading?.title || alt,
    description: heading?.description || undefined,
  });
}
