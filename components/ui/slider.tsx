"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";

export function Slider({
  value,
  min,
  max,
  step,
  onValueChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onValueChange: (value: number) => void;
  label: string;
}) {
  return (
    <SliderPrimitive.Root
      className="relative flex h-6 w-full touch-none items-center"
      min={min}
      max={max}
      step={step}
      value={[value]}
      onValueChange={([next]) => onValueChange(next)}
      aria-label={label}
    >
      <SliderPrimitive.Track className="relative h-1.5 grow rounded-full bg-white/10">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-cyan" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border border-cyan bg-ink shadow" />
    </SliderPrimitive.Root>
  );
}
