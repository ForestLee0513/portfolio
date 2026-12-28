import type { HomeContent } from "@/api/home/requests";
import Hero from "./parts/Hero";
import Stats from "./parts/Stats";
import Highlights from "./parts/Highlights";
import Career from "./parts/Career";
import CtaBanner from "./parts/CtaBanner";

export default function Home({ content }: { content: HomeContent }) {
  return (
    <>
      {content.intro && <Hero intro={content.intro} />}
      {content.stats.length > 0 && <Stats stats={content.stats} />}
      {content.highlights.length > 0 && (
        <Highlights title={content.highlightsTitle} highlights={content.highlights} />
      )}
      {(content.career.length > 0 || content.education || content.militaryService) && <Career content={content} />}
      {content.contact && <CtaBanner contact={content.contact} />}
    </>
  );
}
