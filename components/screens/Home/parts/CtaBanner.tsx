"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { IconArrowRight } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import type { HomeContent } from "@/api/home/requests";

export default function CtaBanner({ contact }: { contact: NonNullable<HomeContent["contact"]> }) {
  return (
    <section className="px-5 pb-24 sm:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.5 }}
        className="mx-auto flex max-w-5xl flex-col items-start gap-5 rounded-4xl bg-primary px-8 py-12 text-primary-foreground sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 className="text-xl font-bold sm:text-2xl">{contact.title}</h2>
          <p className="mt-2 text-sm text-primary-foreground/80">
            {contact.description}
          </p>
        </div>
        {contact.link && (
          <Button
            size="lg"
            variant="secondary"
            nativeButton={false}
            render={<Link href={contact.link.href} />}
            className="shrink-0"
          >
            {contact.link.label}
            <IconArrowRight data-icon="inline-end" />
          </Button>
        )}
      </motion.div>
    </section>
  );
}
