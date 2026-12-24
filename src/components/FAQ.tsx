import { motion } from "motion/react";
import { HelpCircle } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { revealSection } from "@/lib/motion";
type FAQItem = { q: string; a: string };

type FAQProps = {
  title?: string;
  subtitle?: string;
  items: FAQItem[];
  /** A section of the page like any other: no band, no centred banner heading, the page's own spacing. */
  embedded?: boolean;
};

const Questions = ({ items }: { items: FAQItem[] }) => (
  <Accordion type="single" collapsible className="space-y-3">
    {items.map((item, i) => (
      <AccordionItem
        key={i}
        value={`item-${i}`}
        className="bg-card rounded-xl px-5 transition-[box-shadow,color,background-color,border-color] data-[state=open]:border-secondary/40"
      >
        <AccordionTrigger className="text-left font-heading font-semibold text-foreground text-sm md:text-base hover:text-secondary transition-colors py-4 [&[data-state=open]]:text-secondary">
          {item.q}
        </AccordionTrigger>
        <AccordionContent className="text-muted-foreground text-sm leading-relaxed pb-4">
          {item.a}
        </AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>
);

const FAQ = ({ title = "Frequently Asked Questions", subtitle, items, embedded = false }: FAQProps) => {
  if (embedded) {
    return (
      <motion.section {...revealSection} aria-labelledby="faq-heading">
        <h2 id="faq-heading" className="text-h3">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        <div className="mt-4"><Questions items={items} /></div>
      </motion.section>
    );
  }
  return (
    <section className="py-8 md:py-16 bg-muted/20 relative overflow-hidden">

      <div className="container mx-auto px-4 relative z-10">
        <motion.div
          className="text-center mb-12"
          {...revealSection}
        >
          <motion.span className="inline-flex items-center gap-2 text-sm font-semibold text-secondary mb-3">
            <HelpCircle className="w-3.5 h-3.5" />
            FAQ
          </motion.span>
          <h2 className="font-heading text-3xl md:text-4xl font-bold text-foreground mb-2">{title}</h2>
          {subtitle && <p className="text-muted-foreground max-w-xl mx-auto">{subtitle}</p>}
        </motion.div>

        <motion.div
          className="max-w-3xl mx-auto"
          {...revealSection}
          transition={{ delay: 0.1 }}
        >
          <Questions items={items} />
        </motion.div>
      </div>
    </section>
  );
};

export default FAQ;
