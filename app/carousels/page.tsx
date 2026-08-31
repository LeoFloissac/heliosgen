"use client";
import CarouselDashboard from "@/components/carousel/CarouselDashboard";
import { useCarouselSync } from "@/lib/useCarouselSync";
import { useSpaceSync } from "@/lib/useSpaceSync";

export default function CarouselsPage() {
  useCarouselSync();
  // Creating a carousel writes a workspace, so the workflow sync runs here too.
  useSpaceSync();
  return <CarouselDashboard />;
}
