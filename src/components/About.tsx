import { CheckCircle2, TrendingUp, Users, Award, BarChart2 } from "lucide-react";
import { motion, Variants } from "motion/react";
import { EASE_IN_OUT, EASE_OUT, revealItemX, revealPop, revealSection } from "@/lib/motion";

const features = [
  "Live NSE prices, charts and F&O data",
  "IPO tracker with subscription and GMP",
  "Stock screener and company fundamentals",
  "FII/DII flows and market breadth",
  "Investor and tax calculators",
  "Help in person at our Panipat office",
];

/**
 * `headingLevel` exists because this section is reused on the home page, where
 * the hero already owns the <h1>. Two <h1>s on one document is a real defect,
 * not a lint nit: it breaks the heading outline screen readers navigate by, and
 * it muddies which page a search engine thinks this heading belongs to. On its
 * own /about page this is still the page's main heading, so h1 stays default.
 */
const About = ({ headingLevel = "h1" }: { headingLevel?: "h1" | "h2" } = {}) => {
  const Heading = motion[headingLevel];

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: { duration: 0.5, ease: EASE_OUT },
    },
  };

  const cardVariants: Variants = {
    hidden: { opacity: 0, x: 8 },
    visible: {
      opacity: 1,
      x: 0,
      rotateY: 0,
      transition: { duration: 0.7, ease: EASE_OUT },
    },
  };

  return (
    <section id="about" className="py-12 md:py-24 bg-background overflow-hidden relative">

      <div className="container mx-auto px-4 relative z-10">
        {/* What the site is for, in place of claims about scale */}
        <motion.div
          className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-20 bg-secondary/5 rounded-2xl p-8"
          {...revealSection}
        >
          {[
            { icon: BarChart2, value: "Markets", label: "Live NSE data and charts", color: "text-secondary" },
            { icon: TrendingUp, value: "IPOs", label: "Dates, subscription and GMP", color: "text-brand-gold" },
            { icon: Award, value: "Research", label: "Screens and fundamentals", color: "text-primary" },
            { icon: Users, value: "Panipat", label: "Real people to talk to", color: "text-secondary" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              className="flex flex-col items-center text-center gap-3 group"
              {...revealSection}
              transition={{ delay: i * 0.1, duration: 0.5 }}
            >
              <motion.div
                className="w-12 h-12 rounded-xl bg-white flex items-center justify-center transition-shadow"
                transition={{ duration: 0.5 }}
              >
                <stat.icon className={`w-6 h-6 ${stat.color}`} />
              </motion.div>
              <div>
                <div className={`font-bold text-xl md:text-2xl ${stat.color}`}>{stat.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{stat.label}</div>
              </div>
            </motion.div>
          ))}
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            variants={containerVariants}
          >
            <Heading
              className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-6"
              variants={itemVariants}
            >
              About Rajat Finance
              <motion.span
                className="block text-secondary mt-2"
                {...revealSection}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
               Markets and research, from Panipat
              </motion.span>
            </Heading>

            <motion.p className="text-muted-foreground text-lg mb-6" variants={itemVariants}>
              Rajat Finance is a Panipat firm and an Authorised Person of a SEBI-registered
              stockbroker. We help investors open and run their trading and demat accounts with
              that broker, and we publish free market data and research tools on this site.
            </motion.p>

            <motion.p className="text-muted-foreground mb-8" variants={itemVariants}>
              Whether you are buying your first share or tracking a portfolio, you can look
              something up here and then talk it through with a person at our office. We explain
              how things work; decisions about what to buy or sell stay yours.
            </motion.p>

            <motion.div className="grid sm:grid-cols-2 gap-4" variants={containerVariants}>
              {features.map((feature, index) => (
                <motion.div
                  key={feature}
                  className="flex items-center gap-3 group"
                  variants={itemVariants}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  <motion.div
                    /* motion-exempt: bare scale with no opacity, on a decorative ring that has no
                       content to fade. revealPop would add an opacity channel that does nothing here. */
                    initial={{ scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.5 + index * 0.1, type: "spring" }}
                  >
                    <CheckCircle2 className="w-5 h-5 text-secondary flex-shrink-0 transition-transform" />
                  </motion.div>
                  <span className="text-foreground">{feature}</span>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>

          <motion.div
            className="relative"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            variants={cardVariants}
          >
            <motion.div
              className="bg-hero rounded-2xl p-8 lg:p-12 text-primary-foreground "
              transition={{ type: "spring", stiffness: 300 }}
            >
              <h2 className="font-heading text-2xl font-bold mb-6">Why talk to us in Panipat?</h2>
              <ul className="space-y-4">
                {[
                  { num: 1, title: "Local Expertise", desc: "Team that understands local market dynamics" },
                  { num: 2, title: "Face to face", desc: "Sit down with us to sort out an account or a form" },
                  { num: 3, title: "Quick Resolution", desc: "On-ground support for all your queries" },
                ].map((item, index) => (
                  <motion.li
                    key={item.num}
                    className="flex gap-4 group"
                    {...revealItemX("right")}
                  >
                    <motion.span
                      className="w-8 h-8 bg-secondary rounded-full flex items-center justify-center flex-shrink-0 text-secondary-foreground font-bold"
                      transition={{ type: "spring", stiffness: 300 }}
                    >
                      {item.num}
                    </motion.span>
                    <div>
                      <div className="font-semibold group-hover:text-secondary transition-colors duration-fast">{item.title}</div>
                      <div className="text-primary-foreground/70 text-sm">{item.desc}</div>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </motion.div>

            {/* Decorative elements */}
            <motion.div
              className="absolute -bottom-4 -right-4 w-24 h-24 bg-secondary/20 rounded-2xl -z-10"
              {...revealPop()}
              animate={{ rotate: [0, 5, -5, 0] }}
            />
            <motion.div
              className="absolute -top-4 -left-4 w-16 h-16 bg-brand-gold/20 rounded-xl -z-10"
              {...revealPop()}
              animate={{ rotate: [0, -8, 8, 0] }}
            />
            {/* Extra floating dot */}
            <motion.div
              className="absolute top-1/2 -right-8 w-6 h-6 bg-secondary/40 rounded-full -z-10"
              animate={{ y: [-10, 10, -10], opacity: [0.4, 0.9, 0.4] }}
              transition={{ duration: 3, repeat: Infinity, ease: EASE_IN_OUT }}
            />
          </motion.div>
        </div>

        {/* Vision & Mission */}
        <div className="mt-8 grid md:grid-cols-2 gap-6">
          <motion.div
            className="bg-card rounded-2xl p-6 md:p-8 transition-[color,background-color,border-color,box-shadow]"
            {...revealSection}
          >
            <span className="inline-block text-secondary font-semibold text-xs mb-2">Our Vision</span>
            <p className="text-foreground/90 leading-relaxed">
              Market information as clear and complete as anywhere in India, for every
              investor in Haryana, from a first SIP to a long-held portfolio.
            </p>
          </motion.div>
          <motion.div
            className="bg-card rounded-2xl p-6 md:p-8 hover:border-brand-gold/40 transition-[color,background-color,border-color,box-shadow]"
            {...revealSection}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <span className="inline-block text-secondary font-semibold text-xs mb-2">Our Mission</span>
            <p className="text-foreground/90 leading-relaxed">
              Foster investor confidence through fair practice, transparent
              pricing and personal guidance - so every client in Panipat invests
              with the same edge as those in the metros.
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default About;
