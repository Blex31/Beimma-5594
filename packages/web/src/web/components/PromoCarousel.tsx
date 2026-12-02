import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Package, Store, Truck } from "lucide-react";
import { Link } from "wouter";

const slides = [
  { eyebrow: "For households", title: "Quality produce for everyday living", copy: "Browse fresh produce in practical quantities and order for home.", cta: "Shop retail", href: "/products", icon: Package, tone: "from-[#23676A] to-[#38A3A5]" },
  { eyebrow: "For businesses", title: "A dependable supply partner", copy: "Source produce in bulk for shops, restaurants, hotels and institutions.", cta: "Explore products", href: "/products", icon: Store, tone: "from-[#735A25] to-[#B08A36]" },
  { eyebrow: "Distribution", title: "One catalogue. Flexible fulfilment.", copy: "Plan collection or delivery around your order size and operating needs.", cta: "View orders", href: "/orders", icon: Truck, tone: "from-[#344B68] to-[#527A9D]" },
];

export function PromoCarousel() {
  const [active,setActive] = useState(0);
  const current = slides[active];
  const Icon = current.icon;
  const change = (step:number) => setActive(value => (value + step + slides.length) % slides.length);
  return <section className={`relative mb-8 overflow-hidden rounded-2xl bg-gradient-to-r ${current.tone} p-6 text-white shadow-sm sm:p-9`}>
    <div className="absolute -right-8 -top-10 h-56 w-56 rounded-full border-[28px] border-white/10"/>
    <div className="relative z-10 flex min-h-44 items-center justify-between gap-5">
      <div className="max-w-xl">
        <p className="mb-2 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide">{current.eyebrow}</p>
        <h2 className="text-2xl font-bold leading-tight sm:text-3xl">{current.title}</h2>
        <p className="mt-2 max-w-lg text-sm text-white/85">{current.copy}</p>
        <Link to={current.href}><span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#23676A]">{current.cta}<ArrowRight size={15}/></span></Link>
      </div>
      <div className="hidden h-28 w-28 items-center justify-center rounded-3xl bg-white/15 sm:flex"><Icon size={54}/></div>
    </div>
    <div className="relative z-10 mt-4 flex items-center justify-between">
      <div className="flex gap-1.5">{slides.map((slide,i)=><button key={slide.eyebrow} onClick={()=>setActive(i)} aria-label={`Show slide ${i+1}`} className={`h-1.5 rounded-full transition-all ${i===active?"w-8 bg-white":"w-3 bg-white/45"}`}/>)}</div>
      <div className="flex gap-2"><button onClick={()=>change(-1)} aria-label="Previous slide" className="rounded-full border border-white/40 p-2 hover:bg-white/10"><ChevronLeft size={17}/></button><button onClick={()=>change(1)} aria-label="Next slide" className="rounded-full border border-white/40 p-2 hover:bg-white/10"><ChevronRight size={17}/></button></div>
    </div>
  </section>;
}
