import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { Hero } from "@/components/landing/Hero";
import { Faq, Features, FoodShowcase, HowItWorks, Impact, Join, StatsBand, Testimonials } from "@/components/landing/Sections";

export default function Landing() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <StatsBand />
        <HowItWorks />
        <Features />
        <FoodShowcase />
        <Join />
        <Impact />
        <Testimonials />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
