import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AiMarkProps {
  size?: 'sm' | 'lg';
  className?: string;
}

/** The assistant's avatar: a soft-blue tile with sparkles. */
export const AiMark = ({ size = 'sm', className }: AiMarkProps) => (
  <div
    aria-hidden
    className={cn(
      'grid shrink-0 place-items-center bg-blue-100 text-blue-600',
      size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-8 w-8 rounded-lg',
      className,
    )}
  >
    <Sparkles className={size === 'lg' ? 'h-6 w-6' : 'h-4 w-4'} />
  </div>
);
