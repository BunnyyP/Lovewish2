import { Cake, Heart, Gem, Sparkles, Crown, Gift } from 'lucide-react';

export function CategoryIcon({
  icon,
  className = 'w-5 h-5 text-rose-700',
}: {
  icon?: string;
  className?: string;
}) {
  switch ((icon || '').trim()) {
    case 'Cake':
      return <Cake className={className} />;
    case 'Heart':
      return <Heart className={className} />;
    case 'Gem':
      return <Gem className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Crown':
      return <Crown className={className} />;
    case 'Gift':
      return <Gift className={className} />;
    default:
      if (icon && icon.length <= 4) {
        return <span className="text-lg leading-none">{icon}</span>;
      }
      return <Sparkles className={className} />;
  }
}
