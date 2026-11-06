import { motion } from "motion/react";
import MintingCoin from "@/components/motion/MintingCoin";
import { revealItem } from "@/lib/motion";

/** Why the mark is a coin: the name, the rupee's origin, and how the mark is drawn. */
export default function CoinStory() {
  return (
    <section aria-labelledby="coin-h" className="container mx-auto px-4 py-24 md:py-32">
      <div className="grid items-start gap-12 md:grid-cols-12">
        <div className="md:col-span-4">
          <MintingCoin size={240} title="The Rajat Finance coin" />
        </div>
        <div className="md:col-span-7 md:col-start-6">
          <motion.h2 id="coin-h" className="font-heading text-[clamp(2.25rem,3.6vw,3.25rem)] leading-[1.02]" {...revealItem(0)}>
            Why our mark is a silver coin
          </motion.h2>
          <motion.p className="mt-8 max-w-[52ch] font-sans text-lg leading-relaxed" {...revealItem(1)}>
            Rajat is the Hindi and Sanskrit word for silver. The rupee began as a silver coin: the rupiya struck under Sher Shah Suri in the
            1540s, its name taken from the Sanskrit rūpya, wrought silver.
          </motion.p>
          <motion.p className="mt-5 max-w-[52ch] font-sans text-lg leading-relaxed" {...revealItem(2)}>
            So the mark is a coin: a milled edge of 72 grooves, an inner ring, and an R cut from EB Garamond, the typeface of this
            site&apos;s headings. It is drawn as outlines, so it prints the same on a visiting card as it shows on a phone.
          </motion.p>
        </div>
      </div>
    </section>
  );
}
