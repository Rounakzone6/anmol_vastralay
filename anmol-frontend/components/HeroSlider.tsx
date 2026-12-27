'use client';

import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight, Pause, Play } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { trpc } from '@/lib/trpc';
import { sanitizeHref } from '@/lib/sanitizeHtml';

const FALLBACK_BANNERS = [{
  id: 'occasion', title: 'The festive edit',
  subtitle: 'Sarees, suits and occasion wear from our family shop in Baliwan Sagar.',
  buttonText: 'Explore the collection', imageUrl: '/banners/diwali_women_girls.jpg',
  linkUrl: '/collections'
}];

export default function HeroSlider({ initialBanners = [] }: { initialBanners?: any[] }) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const { data: dbBanners } = trpc.banner.getBanners.useQuery(
    { placement: 'HERO' },
    { initialData: initialBanners.length ? initialBanners : undefined }
  );

  const banners = dbBanners && dbBanners.length > 0 ? dbBanners : FALLBACK_BANNERS;

  const index = currentSlide % banners.length;
  const banner = banners[index];
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (manual || isPaused || banners.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setCurrentSlide(n => (n + 1) % banners.length), 8000);
    return () => clearInterval(timer);
  }, [manual, isPaused, banners.length]);

  function step(direction: number) {
    setManual(true);
    setCurrentSlide((index + direction + banners.length) % banners.length);
  }

  return (
    <section aria-label="Featured collections" className="bg-[#491124] text-[#fffaf2] md:grid md:grid-cols-[42%_58%]"
      onMouseEnter={() => setIsPaused(true)} onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)} onBlur={() => setIsPaused(false)}>
      <div className="relative md:col-start-2 md:row-start-1 min-h-[210px] h-[34svh] md:h-auto md:min-h-[min(66svh,660px)]">
        <Image key={banner.id} src={banner.imageUrl} alt={banner.title} fill priority sizes="(min-width:768px) 58vw, 100vw" className="object-cover object-center"/>
      </div>
      <div className="flex flex-col justify-center px-6 py-8 md:py-16 md:px-[5vw]">
        <p className="text-xs uppercase tracking-[.16em] text-[#efd4a3]">Anmol Vastralay · Gopalganj</p>
        <h1 className="mt-5 font-serif text-[clamp(2.3rem,4.2vw,5rem)] leading-[1.02] text-balance">{banner.title}</h1>
        {banner.subtitle && <p className="mt-5 max-w-md leading-7 text-[#f4dedf]">{banner.subtitle}</p>}
        <Link href={sanitizeHref(banner.linkUrl, '/collections')} className="mt-7 flex w-fit items-center gap-4 rounded-md bg-[#fff9ef] px-5 py-3.5 font-semibold text-[#62132a] hover:bg-white">
          {banner.buttonText || 'Explore collection'} <ArrowRight size={18}/>
        </Link>
        {banners.length > 1 && <div className="mt-7 flex items-center gap-2">
          <button aria-label="Previous collection" onClick={() => step(-1)} className="p-3"><ChevronLeft size={18}/></button>
          <span className="text-sm tabular-nums">{index+1} / {banners.length}</span>
          <button aria-label="Next collection" onClick={() => step(1)} className="p-3"><ChevronRight size={18}/></button>
          <button aria-label={manual ? 'Play slideshow' : 'Pause slideshow'} onClick={() => setManual(!manual)} className="p-3">{manual ? <Play size={16}/> : <Pause size={16}/>}</button>
        </div>}
      </div>
    </section>
  );
}
