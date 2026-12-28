import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { getPortfolioProject } from "@/api/portfolio/requests";

import MarkdownContent from "@/components/screens/BlogPost/parts/MarkdownContent";

export default async function PortfolioProjectContent({ id }: { id: string }) {
  const project = await getPortfolioProject(id);
  if (!project) notFound();

  return (
    <>
      <header className="mt-6">
        <Badge variant={project.category === "개인" ? "default" : "secondary"}>
          {project.category} · {project.org}
        </Badge>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {project.name}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {project.role} · {project.period}
        </p>
      </header>

      <div className="mt-8">
        <MarkdownContent markdown={project.markdown} />
      </div>
    </>
  );
}
