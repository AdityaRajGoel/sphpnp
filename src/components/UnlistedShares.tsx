import type { ReactNode } from "react";
import { TrendingUp, ShieldCheck, Handshake, Sparkles, Star, BadgeCheck, Clock, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { IllustrationFrame } from "@/components/ui/illustration";
import { motion, Variants } from "motion/react";
import { EASE_OUT, revealSection } from "@/lib/motion";

const benefits = [
  { icon: TrendingUp, title: "High Growth Potential", desc: "Invest early in companies before they go public for maximum returns.", stat: "300%+", statLabel: "Avg. Pre-IPO Returns" },
  { icon: ShieldCheck, title: "100% Verified", desc: "We deal only in thoroughly vetted and verified unlisted companies.", stat: "50+", statLabel: "Companies Listed" },
  { icon: Handshake, title: "Expert Guidance", desc: "Our team helps you choose the right unlisted shares based on your goals.", stat: "35+", statLabel: "Years Experience" },
];

const containerVariants: Variants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.1 } } };
const itemVariants: Variants = { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } } };

/**
 * The unlisted page's frame: the hero, then the company grid passed in as children
 * (components/UnlistedCompanyIndex), then benefits and the risk disclaimer. The two
 * hand-picked featured cards that used to sit here duplicated the full grid and are gone.
 */
const UnlistedShares = ({ children }: { children?: ReactNode }) => {
  return (
    <div>
      {/* Hero */}
      <section className="relative py-10 md:py-28 overflow-hidden" style={{ background: "var(--gradient-hero)" }}>
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 opacity-5" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, rgba(255,255,255,0.3) 1px, transparent 0)`, backgroundSize: '30px 30px' }} />
        </div>
        <div className="container mx-auto max-w-6xl px-4 relative z-10 grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div className="text-center lg:text-left">
          <motion.div className="inline-flex items-center gap-2 bg-white/10 rounded-full px-4 py-2 mb-8" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
            <Sparkles className="w-4 h-4 text-brand-gold" />
            <span className="text-primary-foreground/90 text-sm font-medium">Pre-IPO & Unlisted Shares</span>
          </motion.div>
          <motion.h1 className="font-heading text-4xl md:text-5xl lg:text-6xl font-bold text-primary-foreground mb-6 leading-tight" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            Buy and Sell<br />Pre-IPO | Unlisted Shares
          </motion.h1>
          <motion.p className="text-primary-foreground/70 text-lg md:text-xl max-w-2xl mx-auto lg:mx-0 mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
            Grab your chance to invest in India's top companies.
          </motion.p>
          <motion.p className="text-secondary font-semibold text-lg mb-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>Get started with just 1 share.</motion.p>
          <motion.div className="flex flex-wrap justify-center lg:justify-start gap-6 text-primary-foreground/60 text-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
            <div className="flex items-center gap-2"><BadgeCheck className="w-4 h-4 text-secondary" /> Settled to your Demat</div>
            <div className="flex items-center gap-2"><Clock className="w-4 h-4 text-brand-gold" /> Off-market transfer to your demat</div>
            <div className="flex items-center gap-2"><Star className="w-4 h-4 text-brand-gold" /> 5-Star Rated</div>
          </motion.div>
          </div>
          <IllustrationFrame
            slug="market-bridge"
            priority
            sizes="(min-width: 1280px) 560px, (min-width: 1024px) 45vw, 92vw"
            frameClassName="mx-auto w-full max-w-xl lg:max-w-none"
            badge={<p className="text-sm"><span className="block text-[0.6875rem] font-semibold text-muted-foreground">Before the listing bell</span><span className="font-semibold">Pre-IPO &amp; unlisted shares</span></p>}
          />
        </div>
      </section>

      {children}

      {/* Benefits */}
      <section className="py-8 md:py-16 bg-muted/30">
        <div className="container mx-auto px-4">
          <motion.div className="grid md:grid-cols-3 gap-6" variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true }}>
            {benefits.map((b) => (
              <motion.div key={b.title} variants={itemVariants}>
                <Card className="h-full border-border/50 hover:border-secondary/50 transition-[color,background-color,border-color,box-shadow] group">
                  <CardContent className="p-8">
                    <div className="w-14 h-14 bg-secondary/10 rounded-xl flex items-center justify-center mb-5 group-hover:bg-secondary/20 transition-colors"><b.icon className="w-7 h-7 text-secondary" /></div>
                    <h3 className="font-heading text-xl font-semibold text-foreground mb-2">{b.title}</h3>
                    <p className="text-muted-foreground mb-4">{b.desc}</p>
                    <div className="pt-4 border-t border-border/50">
                      <span className="text-2xl font-bold text-secondary">{b.stat}</span>
                      <span className="text-xs text-muted-foreground ml-2">{b.statLabel}</span>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Disclaimer */}
      <section className="py-8 bg-muted/20">
        <div className="container mx-auto px-4">
          <motion.div className="border bg-destructive/5 border-destructive/20 rounded-2xl p-6 md:p-8" {...revealSection}>
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-destructive/10 rounded-xl flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6 text-destructive" />
              </div>
              <div>
                <h3 className="font-heading text-lg font-bold text-foreground mb-2">Important Disclaimer – Unlisted Shares</h3>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p><strong>Unlisted shares are NOT regulated by SEBI or any recognized stock exchange.</strong> Trading in unlisted securities carries significant risks including but not limited to:</p>
                  <ul className="list-disc list-inside space-y-1 ml-2">
                    <li>No regulatory oversight or investor protection from SEBI, NSE, BSE, or any exchange</li>
                    <li>Limited liquidity – you may not be able to sell when you want</li>
                    <li>Prices are not standardized and may vary between dealers</li>
                    <li>Limited or no publicly available financial information</li>
                    <li>No guarantee of listing or IPO – the company may never go public</li>
                    <li>Risk of total loss of investment</li>
                  </ul>
                  <p className="pt-2"><strong>Rajat Finance acts only as a facilitator</strong> for unlisted share transactions. We do not guarantee returns, listing timelines, or the accuracy of company information. Investors are advised to perform their own due diligence and consult a qualified financial advisor before investing.</p>
                  <p className="text-xs text-foreground/80 pt-2">By proceeding, you acknowledge that you understand the risks involved in trading unlisted securities and that such investments are made at your own risk.</p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
};

export default UnlistedShares;
