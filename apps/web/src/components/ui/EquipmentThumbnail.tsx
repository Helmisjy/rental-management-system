'use client';

import type { EquipmentStatus } from '@apexfleet/shared-types';
import { Check, Clock, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getCategoryPhotoUrl,
  getFallbackImageUrl,
} from '@/lib/constants/equipment-ui';

interface EquipmentThumbnailProps {
  category: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  statusBadge?: EquipmentStatus;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-14 h-14 rounded-2xl',
  lg: 'w-16 h-16 rounded-2xl',
};

export function EquipmentThumbnail({
  category,
  photoUrl,
  size = 'sm',
  statusBadge,
}: EquipmentThumbnailProps) {
  const resolvedInitial = photoUrl?.trim() || getCategoryPhotoUrl(category);
  const [src, setSrc] = useState<string>(resolvedInitial);

  useEffect(() => {
    setSrc(photoUrl?.trim() || getCategoryPhotoUrl(category));
  }, [photoUrl, category]);

  return (
    <div className="relative shrink-0">
      <div
        className={`${SIZE_CLASSES[size]} overflow-hidden border border-slate-200 bg-slate-100 shadow-sm`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={category}
          loading="lazy"
          onError={() => setSrc(getFallbackImageUrl(category))}
          className="w-full h-full object-cover object-center block"
        />
      </div>

      {statusBadge && <CornerStatusBadge status={statusBadge} />}
    </div>
  );
}

function CornerStatusBadge({ status }: { status: EquipmentStatus }) {
  if (status === 'ON_RENTAL' || status === 'AVAILABLE') {
    return (
      <span
        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-white shadow-sm"
        title="Operational"
      >
        <Check className="w-3.5 h-3.5 stroke-[3]" />
      </span>
    );
  }

  if (status === 'UNDER_REPAIR') {
    return (
      <span
        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-rose-500 border-2 border-white flex items-center justify-center text-white shadow-sm"
        title="Under Repair"
      >
        <Wrench className="w-3 h-3 stroke-[2.5]" />
      </span>
    );
  }

  return (
    <span
      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-500 border-2 border-white flex items-center justify-center text-white shadow-sm"
      title="Inspection / Reserved"
    >
      <Clock className="w-3 h-3 stroke-[2.5]" />
    </span>
  );
}
