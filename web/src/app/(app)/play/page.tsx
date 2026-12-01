'use client';

import { Suspense } from 'react';
import { PlayTogether } from '@/components/PlayTogether';
import { Spinner } from '@/components/ui';

export default function PlayPage() {
  return <Suspense fallback={<Spinner />}><PlayTogether /></Suspense>;
}
